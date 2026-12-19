-- Painel admin ---------------------------------------------------------------
local function isAdmin(src)
    local user_id = vRP.getUserId(src)
    return user_id and vRP.hasPermission(user_id, Config.AdminPerm)
end

RegisterCommand('bradmin', function(src)
    if src == 0 then return end
    if not isAdmin(src) then return Notify(src, 'Sem permissão.', 'error') end
    TriggerClientEvent('br:openAdmin', src)
end)

local function playerList()
    local out = {}
    for _, id in ipairs(GetPlayers()) do
        local src = tonumber(id)
        local p = Match.players[src]
        out[#out + 1] = {
            src = src, user_id = vRP.getUserId(src), name = GetName(src),
            inMatch = p ~= nil, alive = p and p.alive or false, kills = p and p.kills or 0,
            queued = Match.queue[src] == true,
        }
    end
    return out
end

RegisterNetEvent('br:adminData', function()
    local src = source
    if not isAdmin(src) then return end
    TriggerClientEvent('br:adminData', src, {
        state = Match.state, alive = Match.aliveCount, queue = QueueCount(),
        zone = Zone.active and Zone.Payload() or nil,
        players = playerList(),
    })
end)

RegisterNetEvent('br:adminAction', function(action, data)
    local src = source
    if not isAdmin(src) then return end
    data = data or {}
    local target = tonumber(data.target)

    if action == 'start' then
        if Match.state == 'idle' or Match.state == 'countdown' then
            if not StartMatch(true) then Notify(src, 'Ninguém na fila.', 'error') end
        else Notify(src, 'Já existe uma partida em andamento.', 'error') end

    elseif action == 'stop' then
        if Match.state ~= 'idle' then
            MatchBroadcast('br:notify', 'A partida foi encerrada por um administrador.', 'error')
            ResetMatch()
        end

    elseif action == 'skipZone' then
        Zone.Skip()

    elseif action == 'airdrop' then
        if Zone.active then Loot.SpawnAirdrop() else Notify(src, 'Nenhuma partida ativa.', 'error') end

    elseif action == 'airdropHere' then
        if Zone.active then Loot.SpawnAirdrop(GetEntityCoords(GetPlayerPed(src))) end

    elseif action == 'forceQueueAll' then
        for _, id in ipairs(GetPlayers()) do
            local s = tonumber(id)
            if not Match.players[s] then Match.queue[s] = true TriggerClientEvent('br:queued', s, true) end
        end
        BroadcastLobby()
        CheckCountdown()

    elseif action == 'giveCoins' and target then
        local user_id = vRP.getUserId(target)
        local amount = math.floor(tonumber(data.amount) or 0)
        if user_id and amount ~= 0 then
            DB.AddCoins(user_id, amount)
            PushProfile(target)
            Notify(target, ('Você recebeu %d BR Coins.'):format(amount), 'success')
        end

    elseif action == 'kick' and target then
        RemoveFromMatch(target, true)

    elseif action == 'kill' and target then
        if Match.players[target] then Eliminate(target, nil, 'admin') end

    elseif action == 'tpTo' and target then
        local ped = GetPlayerPed(target)
        if ped ~= 0 then
            SetPlayerRoutingBucket(src, GetPlayerRoutingBucket(target))
            TriggerClientEvent('br:teleport', src, GetEntityCoords(ped))
        end

    elseif action == 'bring' and target then
        local ped = GetPlayerPed(src)
        TriggerClientEvent('br:teleport', target, GetEntityCoords(ped))

    elseif action == 'heal' and target then
        TriggerClientEvent('br:adminHeal', target)

    elseif action == 'announce' and data.text and data.text ~= '' then
        TriggerClientEvent('br:announce', -1, tostring(data.text):sub(1, 140))

    elseif action == 'saveLoot' then
        local c = GetEntityCoords(GetPlayerPed(src))
        DB.AddLootSpot(c.x, c.y, c.z - 0.9)
        Loot.AddCustomSpots({ { x = c.x, y = c.y, z = c.z - 0.9 } })
        Notify(src, 'Ponto de loot salvo.', 'success')

    elseif action == 'saveVehicle' then
        local ped = GetPlayerPed(src)
        local c = GetEntityCoords(ped)
        local h = GetEntityHeading(ped)
        local model = tostring(data.model or 'sanchez')
        local at = math.floor(tonumber(data.spawnAt) or 0)
        DB.AddVehicleSpawn(model, c.x, c.y, c.z, h, at)
        AddCustomVehicle({ model = model, coords = vector4(c.x, c.y, c.z, h), spawnAt = at })
        Notify(src, ('Spawn de %s salvo (aparece em %ds).'):format(model, at), 'success')

    elseif action == 'spawnVehicle' then
        local ped = GetPlayerPed(src)
        local c = GetEntityCoords(ped)
        SpawnMatchVehicle({ model = tostring(data.model or 'sanchez'), coords = vector4(c.x + 3.0, c.y, c.z, GetEntityHeading(ped)) })
    end

    -- atualiza o painel
    TriggerClientEvent('br:adminData', src, {
        state = Match.state, alive = Match.aliveCount, queue = QueueCount(),
        zone = Zone.active and Zone.Payload() or nil, players = playerList(),
    })
end)
