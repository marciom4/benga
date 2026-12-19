local Proxy  = module('vrp', 'lib/Proxy')
local Tunnel = module('vrp', 'lib/Tunnel')
vRP       = Proxy.getInterface('vRP')
vRPclient = Tunnel.getInterface('vRP')

-- Estado global da partida -------------------------------------------------
Match = {
    state     = 'idle',   -- idle | countdown | plane | running | ending
    queue     = {},       -- [src] = true
    players   = {},       -- [src] = { user_id, name, alive, kills, place, consumables }
    aliveCount = 0,
    startedAt = 0,
    countdownEnd = 0,
    vehicles  = {},       -- net entities criados
    plane     = nil,
}

local function log(...) if Config.Debug then print('[BR]', ...) end end

function GetName(src)
    local user_id = vRP.getUserId(src)
    if user_id then
        local ok, identity = pcall(vRP.getUserIdentity, user_id)
        if ok and identity then
            local first = identity.name or ''
            local last  = identity.firstname or identity.name2 or ''
            local full  = (first .. ' ' .. last):gsub('^%s+', ''):gsub('%s+$', '')
            if full ~= '' then return full end
        end
    end
    return GetPlayerName(src) or ('#' .. tostring(src))
end

function Notify(src, msg, kind)
    TriggerClientEvent('br:notify', src, msg, kind or 'info')
end

function MatchBroadcast(event, ...)
    for src in pairs(Match.players) do TriggerClientEvent(event, src, ...) end
end

function QueueCount()
    local n = 0
    for _ in pairs(Match.queue) do n = n + 1 end
    return n
end

local function PushProfile(src)
    local user_id = vRP.getUserId(src)
    if not user_id then return end
    local d = DB.Get(user_id)
    TriggerClientEvent('br:profile', src, {
        user_id = user_id, name = GetName(src),
        coins = d.coins, kills = d.kills, deaths = d.deaths, wins = d.wins, matches = d.matches,
        skins = d.skins, equipped = d.equipped,
    })
end
_G.PushProfile = PushProfile

local function BroadcastLobby()
    TriggerClientEvent('br:lobbyState', -1, {
        state = Match.state, queue = QueueCount(), min = Config.MinPlayers, max = Config.MaxPlayers,
        countdown = Match.state == 'countdown' and math.max(0, Match.countdownEnd - os.time()) or 0,
        alive = Match.aliveCount,
    })
end
_G.BroadcastLobby = BroadcastLobby

local function AliveUpdate()
    local n = 0
    for _, p in pairs(Match.players) do if p.alive then n = n + 1 end end
    Match.aliveCount = n
    MatchBroadcast('br:alive', n)
    return n
end

-- Fila ---------------------------------------------------------------------
function JoinQueue(src)
    if Match.players[src] then return Notify(src, 'Você já está na partida.', 'error') end
    if Match.state == 'plane' or Match.state == 'running' or Match.state == 'ending' then
        Match.queue[src] = true
        TriggerClientEvent('br:queued', src, true)
        Notify(src, 'Partida em andamento. Você entra na próxima!', 'info')
        BroadcastLobby()
        return
    end
    if QueueCount() >= Config.MaxPlayers then return Notify(src, 'Fila cheia.', 'error') end
    Match.queue[src] = true
    TriggerClientEvent('br:queued', src, true)
    Notify(src, 'Você entrou na fila do Battle Royale.', 'success')
    BroadcastLobby()
    CheckCountdown()
end

function LeaveQueue(src)
    if Match.queue[src] then
        Match.queue[src] = nil
        TriggerClientEvent('br:queued', src, false)
        Notify(src, 'Você saiu da fila.', 'info')
        BroadcastLobby()
    end
end

function CheckCountdown()
    if Match.state ~= 'idle' then return end
    if QueueCount() < Config.MinPlayers then return end
    Match.state = 'countdown'
    Match.countdownEnd = os.time() + Config.Countdown
    BroadcastLobby()
    CreateThread(function()
        while Match.state == 'countdown' do
            if QueueCount() < Config.MinPlayers then
                Match.state = 'idle'
                for s in pairs(Match.queue) do Notify(s, 'Jogadores insuficientes, contagem cancelada.', 'error') end
                BroadcastLobby()
                return
            end
            if os.time() >= Match.countdownEnd then
                StartMatch()
                return
            end
            BroadcastLobby()
            Wait(1000)
        end
    end)
end

-- Início -------------------------------------------------------------------
function StartMatch(force)
    if Match.state == 'plane' or Match.state == 'running' or Match.state == 'ending' then return false end
    local list = {}
    for src in pairs(Match.queue) do
        if GetPlayerPed(src) ~= 0 then list[#list + 1] = src end
    end
    if #list == 0 or (#list < Config.MinPlayers and not force) then
        Match.state = 'idle'
        BroadcastLobby()
        return false
    end

    Match.queue, Match.players = {}, {}
    Match.state = 'plane'
    Match.startedAt = os.time()

    SetRoutingBucketPopulationEnabled(Config.MatchBucket, false)
    SetRoutingBucketEntityLockdownMode(Config.MatchBucket, 'relaxed')

    -- rota do avião passando pelo centro do mapa
    local ang = math.random() * math.pi * 2
    local c, L = Config.Map.center, Config.Plane.pathLength
    local from = vector3(c.x - math.cos(ang) * L, c.y - math.sin(ang) * L, Config.Plane.altitude)
    local to   = vector3(c.x + math.cos(ang) * L, c.y + math.sin(ang) * L, Config.Plane.altitude)
    Match.plane = { from = from, to = to, speed = Config.Plane.speed }

    for _, src in ipairs(list) do
        local user_id = vRP.getUserId(src)
        if user_id then
            Match.players[src] = {
                user_id = user_id, name = GetName(src), alive = true, kills = 0,
                consumables = { bandage = 0, medkit = 0, armor = 0 },
            }
            SetPlayerRoutingBucket(src, Config.MatchBucket)
        end
    end

    AliveUpdate()
    Loot.Generate()
    Zone.Start()

    local d = DB
    for src, p in pairs(Match.players) do
        local data = d.Get(p.user_id)
        TriggerClientEvent('br:matchStart', src, {
            plane = Match.plane,
            loot = Loot.Snapshot(),
            equipped = data.equipped,
            alive = Match.aliveCount,
        })
    end

    BroadcastLobby()
    StartTimedEvents()
    log('partida iniciada com', Match.aliveCount, 'jogadores')
    return true
end

-- Veículos e airdrops no tempo certo ----------------------------------------
local customVehicles = {}

function SpawnMatchVehicle(v)
    local hash = GetHashKey(v.model)
    local c = v.coords
    local veh = CreateVehicleServerSetter(hash, 'automobile', c.x, c.y, c.z + 0.5, c.w or 0.0)
    local t = 0
    while not DoesEntityExist(veh) and t < 50 do Wait(50) t = t + 1 end
    if not DoesEntityExist(veh) then return end
    SetEntityRoutingBucket(veh, Config.MatchBucket)
    Match.vehicles[#Match.vehicles + 1] = veh
    MatchBroadcast('br:vehicleSpawned', NetworkGetNetworkIdFromEntity(veh), { x = c.x, y = c.y, z = c.z }, v.model)
end

function StartTimedEvents()
    local all = {}
    for _, v in ipairs(Config.Vehicles) do all[#all + 1] = v end
    for _, v in ipairs(customVehicles) do all[#all + 1] = v end
    table.sort(all, function(a, b) return (a.spawnAt or 0) < (b.spawnAt or 0) end)

    local drops = {}
    for _, a in ipairs(Config.Airdrops) do drops[#drops + 1] = { at = a.at, done = false } end

    CreateThread(function()
        local idx = 1
        local startedAt = Match.startedAt
        while (Match.state == 'plane' or Match.state == 'running') and Match.startedAt == startedAt do
            local elapsed = os.time() - startedAt
            while all[idx] and (all[idx].spawnAt or 0) <= elapsed do
                SpawnMatchVehicle(all[idx])
                idx = idx + 1
            end
            for _, dr in ipairs(drops) do
                if not dr.done and elapsed >= dr.at then
                    dr.done = true
                    Loot.SpawnAirdrop()
                end
            end
            Wait(1000)
        end
    end)
end

-- Morte / eliminação ---------------------------------------------------------
local function Placement()
    return Match.aliveCount + 1
end

function Eliminate(src, killerSrc, cause)
    local p = Match.players[src]
    if not p or not p.alive then return end
    p.alive = false
    p.place = Placement()
    AliveUpdate()

    local killer = killerSrc and Match.players[killerSrc]
    if killer and killer.alive and killerSrc ~= src then
        killer.kills = killer.kills + 1
        DB.AddCoins(killer.user_id, Config.Rewards.kill)
        TriggerClientEvent('br:kills', killerSrc, killer.kills)
        Notify(killerSrc, ('+%d coins por eliminar %s'):format(Config.Rewards.kill, p.name), 'success')
    else
        killer = nil
    end

    MatchBroadcast('br:killfeed', {
        killer = killer and killer.name or nil,
        victim = p.name,
        cause = cause or (killer and 'kill' or 'zone'),
    })

    GiveEndRewards(src, p, false)
    TriggerClientEvent('br:eliminated', src, {
        place = p.place, kills = p.kills, killer = killer and killer.name or nil,
        killerSrc = killer and killerSrc or nil, total = TableCount(Match.players),
    })

    if Match.aliveCount <= 1 and (Match.state == 'running' or Match.state == 'plane') then
        FinishMatch()
    end
end

function TableCount(t) local n = 0 for _ in pairs(t) do n = n + 1 end return n end

function GiveEndRewards(src, p, winner)
    if p.rewarded then return end
    p.rewarded = true
    local coins = Config.Rewards.participation
    if winner then coins = coins + Config.Rewards.win
    elseif p.place and p.place <= 5 then coins = coins + Config.Rewards.top5
    elseif p.place and p.place <= 10 then coins = coins + Config.Rewards.top10 end
    DB.AddCoins(p.user_id, coins)
    DB.AddStats(p.user_id, { kills = p.kills, deaths = winner and 0 or 1, wins = winner and 1 or 0, matches = 1 })
    p.earned = coins + p.kills * Config.Rewards.kill
    PushProfile(src)
end

function FinishMatch()
    if Match.state == 'ending' or Match.state == 'idle' then return end
    Match.state = 'ending'
    Zone.Stop()

    local winnerSrc, winner
    for src, p in pairs(Match.players) do
        if p.alive then winnerSrc, winner = src, p break end
    end
    if winner then
        winner.place = 1
        GiveEndRewards(winnerSrc, winner, true)
        TriggerClientEvent('br:victory', winnerSrc, { kills = winner.kills, earned = winner.earned })
        TriggerClientEvent('br:notify', -1, ('🏆 %s venceu o Battle Royale com %d kills!'):format(winner.name, winner.kills), 'success')
    end
    MatchBroadcast('br:matchEnding', { winner = winner and winner.name or nil, time = Config.EndScreenTime })
    BroadcastLobby()

    SetTimeout(Config.EndScreenTime * 1000, function() ResetMatch() end)
end

function RemoveFromMatch(src, sendToLobby)
    local p = Match.players[src]
    if not p then return end
    if p.alive and (Match.state == 'running' or Match.state == 'plane') then
        Eliminate(src, nil, 'quit')
    end
    Match.players[src] = nil
    if GetPlayerPed(src) ~= 0 then
        SetPlayerRoutingBucket(src, 0)
        if sendToLobby ~= false then TriggerClientEvent('br:backToLobby', src) end
    end
    AliveUpdate()
end

function ResetMatch()
    for src in pairs(Match.players) do
        if GetPlayerPed(src) ~= 0 then
            SetPlayerRoutingBucket(src, 0)
            TriggerClientEvent('br:backToLobby', src)
        end
    end
    for _, veh in ipairs(Match.vehicles) do
        if DoesEntityExist(veh) then DeleteEntity(veh) end
    end
    Loot.Clear()
    Zone.Stop()
    Match.players, Match.vehicles = {}, {}
    Match.aliveCount = 0
    Match.state = 'idle'
    BroadcastLobby()
    CheckCountdown()
end

-- Eventos do cliente ---------------------------------------------------------
RegisterNetEvent('br:joinQueue', function() JoinQueue(source) end)
RegisterNetEvent('br:leaveQueue', function() LeaveQueue(source) end)

RegisterNetEvent('br:requestProfile', function()
    local src = source
    PushProfile(src)
    BroadcastLobby()
end)

RegisterNetEvent('br:leaveMatch', function()
    RemoveFromMatch(source, true)
end)

RegisterNetEvent('br:landed', function()
    local src = source
    local p = Match.players[src]
    if p and Match.state == 'plane' then
        p.jumped = true
        -- quando todos saltaram a partida passa para "running"
        local all = true
        for _, pl in pairs(Match.players) do if pl.alive and not pl.jumped then all = false break end end
        if all then Match.state = 'running' BroadcastLobby() end
    end
end)

RegisterNetEvent('br:died', function(killerServerId, cause)
    local src = source
    local p = Match.players[src]
    if not p or not p.alive then return end
    local killer = tonumber(killerServerId)
    if killer and not Match.players[killer] then killer = nil end
    Eliminate(src, killer, cause)
end)

-- garante que após o avião a partida esteja "running" mesmo se alguém travar
CreateThread(function()
    while true do
        Wait(2000)
        if Match.state == 'plane' and Match.plane then
            local flight = (Config.Plane.pathLength * 2) / Config.Plane.speed
            if os.time() - Match.startedAt > flight + 10 then
                Match.state = 'running'
                BroadcastLobby()
            end
        end
    end
end)

AddEventHandler('playerDropped', function()
    local src = source
    Match.queue[src] = nil
    if Match.players[src] then RemoveFromMatch(src, false) end
    BroadcastLobby()
end)

-- vRPex: carrega perfil quando o jogador spawna
AddEventHandler('vRP:playerSpawn', function(user_id, src, first_spawn)
    DB.Load(user_id)
    SetTimeout(2000, function() PushProfile(src) BroadcastLobby() end)
end)

AddEventHandler('vRP:playerLeave', function(user_id, src)
    DB.Unload(user_id)
end)

CreateThread(function()
    Wait(1500)
    local loot, vehs = DB.LoadCustomSpots()
    Loot.AddCustomSpots(loot)
    for _, v in ipairs(vehs) do
        customVehicles[#customVehicles + 1] = { model = v.model, coords = vector4(v.x, v.y, v.z, v.h), spawnAt = v.spawn_at or 0 }
    end
    print(('[vrp_battleroyale] pronto - %d pontos de loot extras, %d spawns de veículos extras'):format(#loot, #vehs))
end)

function AddCustomVehicle(v) customVehicles[#customVehicles + 1] = v end

-- comandos rápidos
RegisterCommand('br', function(src) if src > 0 then TriggerClientEvent('br:openLobby', src) end end)
RegisterCommand('sairbr', function(src) if src > 0 then RemoveFromMatch(src, true) end end)
