-- Sistema de caixas de skins -------------------------------------------------
local opening = {}

local function rollSkin(crate)
    local pool = {}
    for _, skinId in ipairs(crate.items) do
        local skin = Config.Skins[skinId]
        if skin then
            local rar = Config.Rarities[skin.rarity] or Config.Rarities.comum
            pool[#pool + 1] = { id = skinId, weight = rar.weight }
        end
    end
    return BR.WeightedPick(pool).id
end

RegisterNetEvent('br:openCrate', function(crateId)
    local src = source
    local user_id = vRP.getUserId(src)
    local crate = Config.Crates[crateId]
    if not user_id or not crate then return end
    if opening[src] and os.time() - opening[src] < 7 then return end

    if not DB.TryCoins(user_id, crate.price) then
        return Notify(src, 'BR Coins insuficientes.', 'error')
    end
    opening[src] = os.time()

    local won = rollSkin(crate)
    local isNew = DB.GiveSkin(user_id, won)
    local refund = 0
    if not isNew then
        refund = math.floor(crate.price * Config.DuplicateRefund)
        DB.AddCoins(user_id, refund)
    end

    -- lista para a roleta (o item vencedor fica na posição 45)
    local reel = {}
    for i = 1, 55 do reel[i] = rollSkin(crate) end
    reel[45] = won

    TriggerClientEvent('br:crateResult', src, { crate = crateId, won = won, reel = reel, isNew = isNew, refund = refund })

    local skin = Config.Skins[won]
    if skin and (skin.rarity == 'mitica' or skin.rarity == 'lendaria') then
        SetTimeout(7000, function()
            TriggerClientEvent('br:notify', -1, ('✨ %s tirou %s (%s)!'):format(GetName(src), skin.label, Config.Rarities[skin.rarity].label), 'success')
        end)
    end
    SetTimeout(7000, function() PushProfile(src) end)
end)

RegisterNetEvent('br:equipSkin', function(skinId)
    local src = source
    local user_id = vRP.getUserId(src)
    if not user_id then return end
    if DB.EquipSkin(user_id, skinId) then
        PushProfile(src)
        local d = DB.Get(user_id)
        if Match.players[src] then TriggerClientEvent('br:equipped', src, d.equipped) end
    end
end)

RegisterNetEvent('br:requestRanking', function()
    local src = source
    local rows = DB.Ranking(15)
    local out = {}
    for i, r in ipairs(rows) do
        local name = '#' .. r.user_id
        local ok, identity = pcall(vRP.getUserIdentity, r.user_id)
        if ok and identity and identity.name then
            name = (identity.name .. ' ' .. (identity.firstname or identity.name2 or '')):gsub('%s+$', '')
        end
        out[i] = { pos = i, name = name, wins = r.wins, kills = r.kills, matches = r.matches }
    end
    TriggerClientEvent('br:ranking', src, out)
end)

AddEventHandler('playerDropped', function() opening[source] = nil end)
