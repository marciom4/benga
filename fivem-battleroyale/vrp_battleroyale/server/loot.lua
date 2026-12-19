Loot = {
    spots = {},     -- [id] = { id, x, y, z, item, exact, airdrop, items }
    nextId = 1,
    custom = {},
}

local function newId()
    local id = Loot.nextId
    Loot.nextId = Loot.nextId + 1
    return id
end

function Loot.AddCustomSpots(list)
    for _, s in ipairs(list) do Loot.custom[#Loot.custom + 1] = vector3(s.x, s.y, s.z) end
end

function Loot.Generate()
    Loot.spots, Loot.nextId = {}, 1
    for _, poi in ipairs(Config.LootPOIs) do
        for _ = 1, poi.count do
            local a = math.random() * math.pi * 2
            local r = math.sqrt(math.random()) * poi.radius
            local id = newId()
            Loot.spots[id] = {
                id = id,
                x = poi.coords.x + math.cos(a) * r,
                y = poi.coords.y + math.sin(a) * r,
                z = poi.coords.z,
                item = BR.WeightedPick(Config.LootTable).item,
            }
        end
    end
    for _, c in ipairs(Loot.custom) do
        local id = newId()
        Loot.spots[id] = { id = id, x = c.x, y = c.y, z = c.z, exact = true, item = BR.WeightedPick(Config.LootTable).item }
    end
end

function Loot.Snapshot()
    local out = {}
    for id, s in pairs(Loot.spots) do
        out[#out + 1] = { id = id, x = s.x, y = s.y, z = s.z, item = s.item, exact = s.exact, airdrop = s.airdrop }
    end
    return out
end

function Loot.Clear()
    Loot.spots = {}
end

function Loot.SpawnAirdrop(at)
    local z = Zone.Current()
    local pos = at
    if not pos then
        local a = math.random() * math.pi * 2
        local r = math.sqrt(math.random()) * math.max(10.0, z.radius * 0.8)
        pos = vector3(z.center.x + math.cos(a) * r, z.center.y + math.sin(a) * r, 50.0)
    end
    local id = newId()
    local items = { BR.WeightedPick(Config.AirdropLoot).item }
    for _, e in ipairs(Config.AirdropExtras) do items[#items + 1] = e end
    local spot = { id = id, x = pos.x, y = pos.y, z = pos.z, airdrop = true, items = items, item = items[1],
                   landsAt = os.time() + Config.AirdropFallTime }
    Loot.spots[id] = spot
    MatchBroadcast('br:airdrop', { id = id, x = spot.x, y = spot.y, z = spot.z, item = spot.item, fall = Config.AirdropFallTime })
    for src in pairs(Match.players) do
        Notify(src, '📦 Um AIRDROP está caindo! Veja no mapa.', 'warning')
    end
end

-- Entrega de itens -----------------------------------------------------------
local function giveItem(src, p, itemId)
    local it = Config.Items[itemId]
    if not it then return false end
    if it.type == 'weapon' then
        if Config.UseVRPWeapons then
            vRPclient._giveWeapons(src, { [it.weapon] = { ammo = it.ammo } })
            TriggerClientEvent('br:applySkin', src, it.weapon)
        else
            TriggerClientEvent('br:giveWeapon', src, it.weapon, it.ammo)
        end
    elseif it.type == 'ammo' then
        TriggerClientEvent('br:giveAmmo', src, it.ammoType, it.amount)
    else
        local c = Config.Consumables[it.type]
        local cur = p.consumables[it.type] or 0
        if cur >= c.max then
            Notify(src, ('Você já tem o máximo de %s.'):format(it.label), 'error')
            return false
        end
        p.consumables[it.type] = math.min(c.max, cur + (it.amount or 1))
        TriggerClientEvent('br:consumables', src, p.consumables)
    end
    return true
end

RegisterNetEvent('br:pickup', function(id)
    local src = source
    local p = Match.players[src]
    local spot = Loot.spots[id]
    if not p or not p.alive or not spot then return end
    if Match.state ~= 'running' and Match.state ~= 'plane' then return end
    if spot.airdrop and spot.landsAt and os.time() < spot.landsAt then
        return Notify(src, 'O airdrop ainda está caindo!', 'error')
    end

    local ped = GetPlayerPed(src)
    local pc = GetEntityCoords(ped)
    if BR.Dist2D(pc, spot) > (spot.airdrop and 4.0 or Config.PickupDistance + 1.5) then return end

    if spot.airdrop then
        for _, itemId in ipairs(spot.items) do giveItem(src, p, itemId) end
        Notify(src, 'Você abriu o airdrop!', 'success')
    else
        if not giveItem(src, p, spot.item) then return end
        Notify(src, ('Pegou: %s'):format(BR.ItemLabel(spot.item)), 'success')
    end

    Loot.spots[id] = nil
    MatchBroadcast('br:lootRemoved', id)
end)

-- Consumíveis ---------------------------------------------------------------
RegisterNetEvent('br:useConsumable', function(kind)
    local src = source
    local p = Match.players[src]
    if not p or not p.alive or not Config.Consumables[kind] then return end
    if (p.consumables[kind] or 0) <= 0 then return Notify(src, 'Você não tem esse item.', 'error') end
    if p.using then return end
    p.consumables[kind] = p.consumables[kind] - 1
    p.using = kind
    TriggerClientEvent('br:consumables', src, p.consumables)
    TriggerClientEvent('br:doConsumable', src, kind)
end)

-- devolve o item se o jogador cancelou o uso
RegisterNetEvent('br:cancelConsumable', function(kind)
    local src = source
    local p = Match.players[src]
    if not p or not p.alive or p.using ~= kind then return end
    p.using = nil
    p.consumables[kind] = math.min(Config.Consumables[kind].max, (p.consumables[kind] or 0) + 1)
    TriggerClientEvent('br:consumables', src, p.consumables)
end)

RegisterNetEvent('br:consumableDone', function()
    local p = Match.players[source]
    if p then p.using = nil end
end)
