-- Loot no chão, airdrops, veículos e consumíveis -----------------------------
local spots = {}      -- [id] = { id, x, y, z, item, exact, airdrop, groundZ, obj }
local airdrops = {}   -- [id] = { obj, chute, blip, landAt }

local PROPS = {
    ammo    = 'prop_ld_ammo_pack_01',
    bandage = 'prop_ld_health_pack',
    medkit  = 'prop_ld_health_pack',
    armor   = 'prop_bodyarmour_03',
    airdrop = 'prop_mil_crate_01',
    chute   = 'p_cargo_chute_s',
}

local function hexToRgb(hex)
    hex = hex:gsub('#', '')
    return tonumber(hex:sub(1, 2), 16), tonumber(hex:sub(3, 4), 16), tonumber(hex:sub(5, 6), 16)
end

local function loadModel(hash)
    if not IsModelInCdimage(hash) then return false end
    RequestModel(hash)
    local t = 0
    while not HasModelLoaded(hash) and t < 100 do Wait(20) t = t + 1 end
    return HasModelLoaded(hash)
end

local function modelFor(itemId)
    local it = Config.Items[itemId]
    if not it then return GetHashKey(PROPS.ammo) end
    if it.type == 'weapon' then
        local m = GetWeapontypeModel(GetHashKey(it.weapon))
        if m and m ~= 0 then return m end
        return GetHashKey(PROPS.ammo)
    end
    return GetHashKey(PROPS[it.type] or PROPS.ammo)
end

local function deleteObj(s)
    if s.obj and DoesEntityExist(s.obj) then DeleteObject(s.obj) end
    s.obj = nil
end

function LootClear()
    for _, s in pairs(spots) do deleteObj(s) end
    for _, a in pairs(airdrops) do
        if a.obj and DoesEntityExist(a.obj) then DeleteObject(a.obj) end
        if a.chute and DoesEntityExist(a.chute) then DeleteObject(a.chute) end
        if a.blip then RemoveBlip(a.blip) end
    end
    spots, airdrops = {}, {}
    for _, b in pairs(BRC.vehBlips or {}) do RemoveBlip(b) end
    BRC.vehBlips = {}
end

function LootSetSnapshot(list)
    LootClear()
    for _, s in ipairs(list or {}) do spots[s.id] = s end
end

RegisterNetEvent('br:lootRemoved', function(id)
    local s = spots[id]
    if s then deleteObj(s) spots[id] = nil end
    local a = airdrops[id]
    if a then
        if a.obj and DoesEntityExist(a.obj) then DeleteObject(a.obj) end
        if a.chute and DoesEntityExist(a.chute) then DeleteObject(a.chute) end
        if a.blip then RemoveBlip(a.blip) end
        airdrops[id] = nil
    end
end)

-- Streaming dos props perto do jogador --------------------------------------
CreateThread(function()
    while true do
        if BRC.inMatch then
            local p = GetEntityCoords(PlayerPedId())
            for _, s in pairs(spots) do
                if not s.airdrop then
                    local d = math.sqrt((p.x - s.x) ^ 2 + (p.y - s.y) ^ 2)
                    if d < Config.LootRenderDistance then
                        if not s.groundZ then
                            if s.exact then
                                s.groundZ = s.z
                            else
                                RequestCollisionAtCoord(s.x, s.y, s.z)
                                local ok, gz = GetGroundZFor_3dCoord(s.x, s.y, s.z + 25.0, false)
                                if ok then s.groundZ = gz end
                            end
                        end
                        if s.groundZ and not s.obj then
                            local hash = modelFor(s.item)
                            if loadModel(hash) then
                                s.obj = CreateObjectNoOffset(hash, s.x, s.y, s.groundZ + 0.15, false, false, false)
                                SetEntityCollision(s.obj, false, false)
                                FreezeEntityPosition(s.obj, true)
                                SetEntityRotation(s.obj, 90.0, 0.0, math.random(0, 359) + 0.0, 2, true)
                                SetModelAsNoLongerNeeded(hash)
                            end
                        end
                    elseif s.obj then
                        deleteObj(s)
                    end
                end
            end
            Wait(500)
        else
            Wait(1000)
        end
    end
end)

local function draw3DText(x, y, z, text)
    local onScreen, sx, sy = World3dToScreen2d(x, y, z)
    if not onScreen then return end
    SetTextScale(0.32, 0.32)
    SetTextFont(4)
    SetTextProportional(true)
    SetTextColour(255, 255, 255, 230)
    SetTextOutline()
    SetTextCentre(true)
    BeginTextCommandDisplayText('STRING')
    AddTextComponentSubstringPlayerName(text)
    EndTextCommandDisplayText(sx, sy)
end

-- Brilho, prompt e coleta ----------------------------------------------------
CreateThread(function()
    while true do
        local sleep = 400
        if BRC.inMatch and BRC.alive and not BRC.inPlane then
            local ped = PlayerPedId()
            local p = GetEntityCoords(ped)
            local best, bestD = nil, 999.0
            for id, s in pairs(spots) do
                local z = s.groundZ
                if s.airdrop then
                    local a = airdrops[id]
                    z = a and a.groundZ and GetGameTimer() >= a.landAt and a.groundZ or nil
                end
                if z then
                    local d = #(p - vector3(s.x, s.y, z))
                    if d < 25.0 then
                        sleep = 0
                        local it = Config.Items[s.item]
                        local r, g, b = hexToRgb(BR.RarityColor(s.airdrop and 'mitica' or (it and it.rarity)))
                        DrawMarker(25, s.x, s.y, z + 0.03, 0, 0, 0, 0, 0, 0, 0.9, 0.9, 0.9, r, g, b, 140, false, false, 2, false, nil, nil, false)
                        if d < bestD then best, bestD = s, d end
                    end
                end
            end
            local reach = best and (best.airdrop and 3.5 or Config.PickupDistance)
            if best and bestD < reach then
                local z = best.airdrop and airdrops[best.id].groundZ or best.groundZ
                local label = best.airdrop and 'AIRDROP' or BR.ItemLabel(best.item)
                draw3DText(best.x, best.y, z + 0.6, ('~g~[E]~w~ %s'):format(label))
                if IsControlJustPressed(0, 38) and not IsPedInAnyVehicle(ped, false) then
                    TriggerServerEvent('br:pickup', best.id)
                    Wait(250)
                end
            end
        end
        Wait(sleep)
    end
end)

-- Airdrops ----------------------------------------------------------------------
RegisterNetEvent('br:airdrop', function(d)
    spots[d.id] = { id = d.id, x = d.x, y = d.y, z = d.z, item = d.item, airdrop = true }
    local a = { landAt = GetGameTimer() + d.fall * 1000 }
    airdrops[d.id] = a

    a.blip = AddBlipForCoord(d.x, d.y, 0.0)
    SetBlipSprite(a.blip, 94)
    SetBlipColour(a.blip, 46)
    SetBlipScale(a.blip, 1.0)
    BeginTextCommandSetBlipName('STRING')
    AddTextComponentSubstringPlayerName('Airdrop')
    EndTextCommandSetBlipName(a.blip)
    PlaySoundFrontend(-1, 'Out_Of_Area', 'DLC_Lowrider_Relay_Race_Sounds', true)

    CreateThread(function()
        local crateHash, chuteHash = GetHashKey(PROPS.airdrop), GetHashKey(PROPS.chute)
        loadModel(crateHash) loadModel(chuteHash)
        -- espera chegar perto o suficiente para ter colisão do chão
        local gz
        while airdrops[d.id] and not gz do
            RequestCollisionAtCoord(d.x, d.y, 100.0)
            local ok, z = GetGroundZFor_3dCoord(d.x, d.y, 1000.0, false)
            if ok then gz = z end
            Wait(500)
        end
        if not airdrops[d.id] then return end
        a.groundZ = gz
        local startZ = gz + 300.0
        a.obj = CreateObject(crateHash, d.x, d.y, startZ, false, false, false)
        a.chute = CreateObject(chuteHash, d.x, d.y, startZ, false, false, false)
        AttachEntityToEntity(a.chute, a.obj, 0, 0.0, 0.0, 0.2, 0.0, 0.0, 0.0, false, false, false, false, 2, true)
        FreezeEntityPosition(a.obj, true)
        SetEntityCollision(a.obj, false, false)
        local flared = false
        while airdrops[d.id] do
            local t = math.min(1.0, 1.0 - (a.landAt - GetGameTimer()) / (d.fall * 1000))
            local z = startZ + (gz - startZ) * t
            SetEntityCoordsNoOffset(a.obj, d.x, d.y, z, false, false, false)
            if t >= 1.0 then
                if a.chute and DoesEntityExist(a.chute) then DeleteObject(a.chute) a.chute = nil end
                SetEntityCollision(a.obj, true, true)
                if not flared then
                    flared = true
                    -- sinalizador vermelho
                    ShootSingleBulletBetweenCoords(d.x + 1.5, d.y, gz + 1.0, d.x + 1.5, d.y, gz, 0, true, GetHashKey('WEAPON_FLARE'), 0, true, false, -1.0)
                end
                break
            end
            Wait(0)
        end
    end)
end)

-- Veículos ----------------------------------------------------------------------
BRC.vehBlips = {}
RegisterNetEvent('br:vehicleSpawned', function(netId, c, model)
    local blip = AddBlipForCoord(c.x, c.y, c.z)
    SetBlipSprite(blip, 225)
    SetBlipColour(blip, 2)
    SetBlipScale(blip, 0.8)
    BeginTextCommandSetBlipName('STRING')
    AddTextComponentSubstringPlayerName('Veículo')
    EndTextCommandSetBlipName(blip)
    BRC.vehBlips[netId] = blip
    SetTimeout(Config.VehicleBlipTime * 1000, function()
        if BRC.vehBlips[netId] then RemoveBlip(BRC.vehBlips[netId]) BRC.vehBlips[netId] = nil end
    end)
    -- garante tanque cheio e destrancado
    CreateThread(function()
        local t = 0
        while not NetworkDoesEntityExistWithNetworkId(netId) and t < 40 do Wait(250) t = t + 1 end
        local veh = NetToVeh(netId)
        if veh ~= 0 then
            SetVehicleDoorsLocked(veh, 1)
            SetVehicleFuelLevel(veh, 100.0)
            SetVehicleOnGroundProperly(veh)
        end
    end)
end)

-- Consumíveis -------------------------------------------------------------------
local ANIMS = {
    bandage = { dict = 'oddjobs@bailbond_hobotwitchy', anim = 'base' },
    medkit  = { dict = 'amb@medic@standing@tendtodead@idle_a', anim = 'idle_a' },
    armor   = { dict = 'clothingtie', anim = 'try_tie_negative_a' },
}

local function useKey(kind)
    if not BRC.inMatch or not BRC.alive or BRC.inPlane or BRC.busy then return end
    if (BRC.consumables[kind] or 0) <= 0 then
        SendUI('notify', { msg = 'Você não tem ' .. BR.ItemLabel(kind) .. '.', kind = 'error' })
        return
    end
    TriggerServerEvent('br:useConsumable', kind)
end

RegisterNetEvent('br:doConsumable', function(kind)
    local cfg = Config.Consumables[kind]
    local ped = PlayerPedId()
    BRC.busy = true
    local a = ANIMS[kind]
    RequestAnimDict(a.dict)
    local t = 0
    while not HasAnimDictLoaded(a.dict) and t < 50 do Wait(20) t = t + 1 end
    TaskPlayAnim(ped, a.dict, a.anim, 3.0, 3.0, cfg.time, 49, 0, false, false, false)
    SendUI('progress', { label = BR.ItemLabel(kind), time = cfg.time })

    local endAt = GetGameTimer() + cfg.time
    local cancelled = false
    while GetGameTimer() < endAt do
        DisableControlAction(0, 24, true) -- atirar
        DisableControlAction(0, 25, true) -- mirar
        DisableControlAction(0, 21, true) -- correr
        if IsPedRagdoll(ped) or IsEntityDead(ped) or IsPedInAnyVehicle(ped, false) and kind ~= 'bandage'
            or IsControlJustPressed(0, 73) then -- X cancela
            cancelled = true
            break
        end
        Wait(0)
    end
    StopAnimTask(ped, a.dict, a.anim, 1.0)
    SendUI('progress', nil)
    BRC.busy = false

    if cancelled then
        TriggerServerEvent('br:cancelConsumable', kind)
        return
    end
    TriggerServerEvent('br:consumableDone')
    if cfg.heal then
        local hp = GetEntityHealth(ped)
        SetEntityHealth(ped, math.max(hp, math.min(cfg.maxHealth, hp + cfg.heal)))
    end
    if cfg.armor then
        SetPedArmour(ped, math.min(100, GetPedArmour(ped) + cfg.armor))
    end
end)

RegisterCommand('br_bandage', function() useKey('bandage') end, false)
RegisterCommand('br_medkit', function() useKey('medkit') end, false)
RegisterCommand('br_armor', function() useKey('armor') end, false)
RegisterKeyMapping('br_bandage', 'Battle Royale: usar bandagem', 'keyboard', Config.Keys.bandage)
RegisterKeyMapping('br_medkit', 'Battle Royale: usar kit médico', 'keyboard', Config.Keys.medkit)
RegisterKeyMapping('br_armor', 'Battle Royale: usar colete', 'keyboard', Config.Keys.armor)
