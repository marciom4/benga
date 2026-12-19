-- Estado do cliente ----------------------------------------------------------
BRC = {
    inMatch   = false,
    alive     = false,
    inPlane   = false,
    spectating = false,
    kills     = 0,
    equipped  = {},
    profile   = nil,
    consumables = { bandage = 0, medkit = 0, armor = 0 },
    busy      = false,
    nuiOpen   = nil,
}

function SendUI(action, data)
    SendNUIMessage({ action = action, data = data })
end

function UIFocus(name)
    BRC.nuiOpen = name
    SetNuiFocus(name ~= nil, name ~= nil)
end

RegisterNetEvent('br:notify', function(msg, kind) SendUI('notify', { msg = msg, kind = kind }) end)
RegisterNetEvent('br:announce', function(text) SendUI('announce', { text = text }) end)

-- Armas e skins --------------------------------------------------------------
function ApplySkin(weaponName)
    local skinId = BRC.equipped[weaponName]
    local ped = PlayerPedId()
    local hash = GetHashKey(weaponName)
    if not HasPedGotWeapon(ped, hash, false) then return end
    if not skinId then return end
    local skin = Config.Skins[skinId]
    if not skin then return end
    if skin.tint then SetPedWeaponTintIndex(ped, hash, skin.tint) end
    for _, comp in ipairs(skin.components or {}) do
        GiveWeaponComponentToPed(ped, hash, GetHashKey(comp))
    end
end

RegisterNetEvent('br:giveWeapon', function(weapon, ammo)
    local ped = PlayerPedId()
    local hash = GetHashKey(weapon)
    if HasPedGotWeapon(ped, hash, false) then
        AddAmmoToPed(ped, hash, ammo)
    else
        GiveWeaponToPed(ped, hash, ammo, false, true)
    end
    ApplySkin(weapon)
end)

RegisterNetEvent('br:applySkin', function(weapon) Wait(300) ApplySkin(weapon) end)

RegisterNetEvent('br:giveAmmo', function(ammoType, amount)
    AddPedAmmoByType(PlayerPedId(), GetHashKey(ammoType), amount)
end)

RegisterNetEvent('br:equipped', function(eq)
    BRC.equipped = eq or {}
    for weapon in pairs(BRC.equipped) do ApplySkin(weapon) end
end)

-- Perfil / lobby -------------------------------------------------------------
RegisterNetEvent('br:profile', function(p)
    BRC.profile = p
    BRC.equipped = p.equipped or {}
    SendUI('profile', p)
end)

RegisterNetEvent('br:lobbyState', function(s) SendUI('lobbyState', s) end)
RegisterNetEvent('br:queued', function(v) SendUI('queued', v) end)

RegisterNetEvent('br:openLobby', function() OpenLobby() end)

function OpenLobby()
    if BRC.inMatch and BRC.alive then
        SendUI('notify', { msg = 'Use F7 quando estiver morto ou /sairbr para abandonar.', kind = 'info' })
        return
    end
    TriggerServerEvent('br:requestProfile')
    SendUI('openLobby', {
        crates = Config.Crates, skins = Config.Skins, rarities = Config.Rarities,
        inMatch = BRC.inMatch,
    })
    UIFocus('lobby')
end

RegisterCommand('+br_lobby', function()
    if BRC.inMatch and not BRC.alive then
        TriggerServerEvent('br:leaveMatch')
    else
        OpenLobby()
    end
end, false)
RegisterCommand('-br_lobby', function() end, false)
RegisterKeyMapping('+br_lobby', 'Battle Royale: Lobby / sair da partida', 'keyboard', Config.Keys.lobbyMenu)

RegisterNUICallback('close', function(_, cb) UIFocus(nil) cb('ok') end)
RegisterNUICallback('joinQueue', function(_, cb) TriggerServerEvent('br:joinQueue') cb('ok') end)
RegisterNUICallback('leaveQueue', function(_, cb) TriggerServerEvent('br:leaveQueue') cb('ok') end)
RegisterNUICallback('openCrate', function(d, cb) TriggerServerEvent('br:openCrate', d.id) cb('ok') end)
RegisterNUICallback('equipSkin', function(d, cb) TriggerServerEvent('br:equipSkin', d.id) cb('ok') end)
RegisterNUICallback('ranking', function(_, cb) TriggerServerEvent('br:requestRanking') cb('ok') end)
RegisterNUICallback('leaveMatch', function(_, cb) TriggerServerEvent('br:leaveMatch') UIFocus(nil) cb('ok') end)

RegisterNetEvent('br:crateResult', function(r) SendUI('crateResult', r) end)
RegisterNetEvent('br:ranking', function(r) SendUI('ranking', r) end)

-- Início / fim de partida ------------------------------------------------------
local function cleanPed()
    local ped = PlayerPedId()
    RemoveAllPedWeapons(ped, true)
    SetEntityHealth(ped, GetEntityMaxHealth(ped))
    SetPedArmour(ped, 0)
    ClearPedBloodDamage(ped)
end

RegisterNetEvent('br:matchStart', function(data)
    UIFocus(nil)
    BRC.inMatch, BRC.alive, BRC.kills = true, true, 0
    BRC.spectating = false
    BRC.equipped = data.equipped or {}
    BRC.consumables = { bandage = 0, medkit = 0, armor = 0 }
    cleanPed()
    SendUI('matchStart', { alive = data.alive })
    SendUI('consumables', BRC.consumables)
    LootSetSnapshot(data.loot)
    StartPlane(data.plane)
end)

RegisterNetEvent('br:alive', function(n) SendUI('alive', n) end)
RegisterNetEvent('br:kills', function(n) BRC.kills = n SendUI('kills', n) end)
RegisterNetEvent('br:killfeed', function(k) SendUI('killfeed', k) end)
RegisterNetEvent('br:consumables', function(c) BRC.consumables = c SendUI('consumables', c) end)

RegisterNetEvent('br:victory', function(d)
    SendUI('victory', d)
    PlaySoundFrontend(-1, 'Mission_Pass_Notify', 'DLC_HEISTS_GENERAL_FRONTEND_SOUNDS', true)
end)

RegisterNetEvent('br:matchEnding', function(d) SendUI('matchEnding', d) end)

RegisterNetEvent('br:backToLobby', function()
    StopSpectate()
    StopPlane()
    ZoneClear()
    LootClear()
    BRC.inMatch, BRC.alive = false, false
    DoScreenFadeOut(500)
    Wait(600)
    local ped = PlayerPedId()
    if IsEntityDead(ped) then
        local c = Config.Lobby
        NetworkResurrectLocalPlayer(c.x, c.y, c.z, c.w, true, false)
        ped = PlayerPedId()
    end
    cleanPed()
    SetEntityVisible(ped, true, false)
    FreezeEntityPosition(ped, false)
    SetEntityInvincible(ped, false)
    SetEntityCoords(ped, Config.Lobby.x, Config.Lobby.y, Config.Lobby.z, false, false, false, false)
    SetEntityHeading(ped, Config.Lobby.w)
    SendUI('matchEnd', {})
    Wait(500)
    DoScreenFadeIn(800)
end)

-- Morte e espectador ----------------------------------------------------------
local spectateTargets, spectateIndex = {}, 1

function StopSpectate()
    if BRC.spectating then
        NetworkSetInSpectatorMode(false, PlayerPedId())
        BRC.spectating = false
        BRC.specTarget = nil
        SendUI('spectate', nil)
    end
end

local function spectatePlayer(serverId)
    local pl = GetPlayerFromServerId(serverId)
    if pl == -1 then return false end
    local ped = GetPlayerPed(pl)
    if ped == 0 or IsEntityDead(ped) then return false end
    NetworkSetInSpectatorMode(true, ped)
    BRC.spectating = true
    BRC.specTarget = serverId
    SendUI('spectate', { name = GetPlayerName(pl) })
    return true
end

local function nextSpectate(dir)
    spectateTargets = {}
    for _, pl in ipairs(GetActivePlayers()) do
        if pl ~= PlayerId() and not IsEntityDead(GetPlayerPed(pl)) then
            spectateTargets[#spectateTargets + 1] = GetPlayerServerId(pl)
        end
    end
    if #spectateTargets == 0 then return end
    spectateIndex = ((spectateIndex - 1 + dir) % #spectateTargets) + 1
    spectatePlayer(spectateTargets[spectateIndex])
end

RegisterNetEvent('br:eliminated', function(d)
    BRC.alive = false
    SendUI('eliminated', d)
    CreateThread(function()
        Wait(2500)
        local ped = PlayerPedId()
        local c = GetEntityCoords(ped)
        if IsEntityDead(ped) then
            NetworkResurrectLocalPlayer(c.x, c.y, c.z + 0.5, GetEntityHeading(ped), true, false)
            ped = PlayerPedId()
        end
        SetEntityHealth(ped, GetEntityMaxHealth(ped))
        ClearPedTasksImmediately(ped)
        RemoveAllPedWeapons(ped, true)
        SetEntityInvincible(ped, true)
        SetEntityVisible(ped, false, false)
        FreezeEntityPosition(ped, true)
        SetEntityCollision(ped, false, false)
        if not (d.killerSrc and spectatePlayer(d.killerSrc)) then nextSpectate(1) end
    end)
end)

-- detecção de morte
CreateThread(function()
    local reported = false
    while true do
        if BRC.inMatch and BRC.alive then
            local ped = PlayerPedId()
            -- vRPex deixa o jogador em "coma" com 101 de vida em vez de morto
            if IsEntityDead(ped) or IsPedFatallyInjured(ped) or GetEntityHealth(ped) <= 101 then
                if not reported then
                    reported = true
                    local killerPed = GetPedSourceOfDeath(ped)
                    local killerId
                    if killerPed and killerPed ~= 0 and killerPed ~= ped then
                        if IsEntityAVehicle(killerPed) then killerPed = GetPedInVehicleSeat(killerPed, -1) end
                        if IsPedAPlayer(killerPed) then
                            killerId = GetPlayerServerId(NetworkGetPlayerIndexFromPed(killerPed))
                        end
                    end
                    local cause = killerId and 'kill' or (BRC.outsideZone and 'zone' or 'fall')
                    TriggerServerEvent('br:died', killerId, cause)
                end
            else
                reported = false
            end
            Wait(100)
        else
            reported = false
            Wait(500)
        end
    end
end)

-- controles do espectador
CreateThread(function()
    while true do
        if BRC.spectating then
            if IsControlJustPressed(0, 174) then nextSpectate(-1) end -- seta esquerda
            if IsControlJustPressed(0, 175) then nextSpectate(1) end  -- seta direita
            Wait(0)
        else
            Wait(300)
        end
    end
end)

CreateThread(function()
    while true do
        Wait(1500)
        if BRC.spectating then
            local pl = BRC.specTarget and GetPlayerFromServerId(BRC.specTarget) or -1
            if pl == -1 or IsEntityDead(GetPlayerPed(pl)) then
                BRC.spectating = false
                nextSpectate(1)
                if not BRC.spectating then NetworkSetInSpectatorMode(false, PlayerPedId()) SendUI('spectate', nil) end
            end
        end
    end
end)

-- Utilidades admin -----------------------------------------------------------
RegisterNetEvent('br:teleport', function(c)
    local ped = PlayerPedId()
    SetEntityCoords(ped, c.x + 1.0, c.y, c.z, false, false, false, false)
end)

RegisterNetEvent('br:adminHeal', function()
    local ped = PlayerPedId()
    SetEntityHealth(ped, GetEntityMaxHealth(ped))
    SetPedArmour(ped, 100)
end)

-- durante a partida desativa recompensa de armas de NPCs e regen
CreateThread(function()
    while true do
        if BRC.inMatch then
            SetPlayerHealthRechargeMultiplier(PlayerId(), 0.0)
            Wait(1000)
        else
            Wait(2000)
        end
    end
end)

AddEventHandler('onResourceStop', function(res)
    if res ~= GetCurrentResourceName() then return end
    SetNuiFocus(false, false)
    StopSpectate()
end)

CreateThread(function()
    Wait(3000)
    TriggerServerEvent('br:requestProfile')
end)
