-- Camada de banco (oxmysql). Tabelas em sql/battleroyale.sql
DB = {}

local cache = {} -- [user_id] = { coins, kills, deaths, wins, matches, skins = {[skin]=true}, equipped = {[weapon]=skin} }

function DB.Load(user_id)
    if cache[user_id] then return cache[user_id] end
    local row = MySQL.single.await('SELECT * FROM br_players WHERE user_id = ?', { user_id })
    if not row then
        MySQL.insert.await('INSERT INTO br_players (user_id) VALUES (?)', { user_id })
        row = { coins = 0, kills = 0, deaths = 0, wins = 0, matches = 0 }
    end
    local data = {
        coins = row.coins or 0, kills = row.kills or 0, deaths = row.deaths or 0,
        wins = row.wins or 0, matches = row.matches or 0,
        skins = {}, equipped = {},
    }
    local skins = MySQL.query.await('SELECT skin, equipped FROM br_skins WHERE user_id = ?', { user_id }) or {}
    for _, s in ipairs(skins) do
        local def = Config.Skins[s.skin]
        if def then
            data.skins[s.skin] = true
            if s.equipped == 1 or s.equipped == true then data.equipped[def.weapon] = s.skin end
        end
    end
    cache[user_id] = data
    return data
end

function DB.Get(user_id) return cache[user_id] or DB.Load(user_id) end

function DB.Unload(user_id) cache[user_id] = nil end

function DB.AddCoins(user_id, amount)
    local d = DB.Get(user_id)
    d.coins = math.max(0, d.coins + amount)
    MySQL.update('UPDATE br_players SET coins = ? WHERE user_id = ?', { d.coins, user_id })
    return d.coins
end

function DB.TryCoins(user_id, amount)
    local d = DB.Get(user_id)
    if d.coins < amount then return false end
    DB.AddCoins(user_id, -amount)
    return true
end

function DB.AddStats(user_id, stats)
    local d = DB.Get(user_id)
    d.kills   = d.kills   + (stats.kills or 0)
    d.deaths  = d.deaths  + (stats.deaths or 0)
    d.wins    = d.wins    + (stats.wins or 0)
    d.matches = d.matches + (stats.matches or 0)
    MySQL.update('UPDATE br_players SET kills = ?, deaths = ?, wins = ?, matches = ? WHERE user_id = ?',
        { d.kills, d.deaths, d.wins, d.matches, user_id })
end

function DB.GiveSkin(user_id, skin)
    local d = DB.Get(user_id)
    if d.skins[skin] then return false end
    d.skins[skin] = true
    MySQL.insert('INSERT INTO br_skins (user_id, skin, equipped) VALUES (?, ?, 0)', { user_id, skin })
    return true
end

function DB.EquipSkin(user_id, skin)
    local d = DB.Get(user_id)
    local def = Config.Skins[skin]
    if not def or not d.skins[skin] then return false end
    local current = d.equipped[def.weapon]
    if current == skin then
        -- clicar de novo desequipa
        d.equipped[def.weapon] = nil
        MySQL.update('UPDATE br_skins SET equipped = 0 WHERE user_id = ? AND skin = ?', { user_id, skin })
        return true
    end
    if current then
        MySQL.update('UPDATE br_skins SET equipped = 0 WHERE user_id = ? AND skin = ?', { user_id, current })
    end
    d.equipped[def.weapon] = skin
    MySQL.update('UPDATE br_skins SET equipped = 1 WHERE user_id = ? AND skin = ?', { user_id, skin })
    return true
end

function DB.Ranking(limit)
    return MySQL.query.await('SELECT user_id, wins, kills, matches FROM br_players ORDER BY wins DESC, kills DESC LIMIT ?', { limit or 10 }) or {}
end

-- Pontos extras salvos pelo painel admin
function DB.LoadCustomSpots()
    local loot = MySQL.query.await('SELECT x, y, z FROM br_lootspots') or {}
    local vehs = MySQL.query.await('SELECT model, x, y, z, h, spawn_at FROM br_vehicle_spawns') or {}
    return loot, vehs
end

function DB.AddLootSpot(x, y, z)
    MySQL.insert('INSERT INTO br_lootspots (x, y, z) VALUES (?, ?, ?)', { x, y, z })
end

function DB.AddVehicleSpawn(model, x, y, z, h, spawnAt)
    MySQL.insert('INSERT INTO br_vehicle_spawns (model, x, y, z, h, spawn_at) VALUES (?, ?, ?, ?, ?, ?)', { model, x, y, z, h, spawnAt })
end
