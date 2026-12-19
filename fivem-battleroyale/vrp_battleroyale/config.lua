Config = {}

---------------------------------------------------------------------
-- GERAL
---------------------------------------------------------------------
Config.Debug          = false
Config.AdminPerm      = 'admin.permissao'   -- permissão vRPex para abrir o painel admin (/bradmin)
Config.MatchBucket    = 777                 -- routing bucket da partida (lobby fica no 0)
Config.MinPlayers     = 2                   -- mínimo na fila para iniciar contagem
Config.MaxPlayers     = 100
Config.Countdown      = 45                  -- segundos de contagem após atingir o mínimo
Config.EndScreenTime  = 12                  -- segundos da tela de fim antes de voltar ao lobby
Config.UseVRPWeapons  = false               -- true = entrega armas via vRPclient.giveWeapons (se sua base exigir)

-- Lobby (onde o jogador volta após a partida)
Config.Lobby = vector4(-1037.73, -2737.82, 20.17, 330.0)

-- Teclas (o jogador pode trocar em Configurações > Teclas > FiveM)
Config.Keys = {
    lobbyMenu = 'F7',
    pickup    = 'E',
    bandage   = '5',
    medkit    = '6',
    armor     = '7',
}

---------------------------------------------------------------------
-- MAPA / AVIÃO
---------------------------------------------------------------------
Config.Map = {
    center = vector3(1650.0, 3700.0, 40.0),   -- Sandy Shores / Grapeseed / Harmony
    radius = 1700.0,                          -- raio da zona inicial
}

Config.Plane = {
    model       = 'titan',
    altitude    = 650.0,
    speed       = 75.0,       -- m/s
    pathLength  = 2300.0,     -- distância do centro até a ponta da rota
    autoJumpPct = 0.95,       -- salta automaticamente ao chegar em 95% da rota
}

---------------------------------------------------------------------
-- ZONA (fases)
---------------------------------------------------------------------
-- wait   = segundos até a zona começar a fechar
-- shrink = segundos que leva fechando
-- radius = raio final da fase
-- damage = dano por segundo fora da zona
Config.ZonePhases = {
    { wait = 120, shrink = 60, radius = 1100.0, damage = 1  },
    { wait = 90,  shrink = 50, radius = 650.0,  damage = 2  },
    { wait = 75,  shrink = 45, radius = 380.0,  damage = 4  },
    { wait = 60,  shrink = 40, radius = 200.0,  damage = 6  },
    { wait = 45,  shrink = 35, radius = 90.0,   damage = 8  },
    { wait = 35,  shrink = 30, radius = 30.0,   damage = 10 },
    { wait = 25,  shrink = 25, radius = 0.0,    damage = 15 },
}
Config.ZoneColor     = { r = 40,  g = 140, b = 255, a = 90 }
Config.NextZoneColor = { r = 255, g = 255, b = 255, a = 50 }

---------------------------------------------------------------------
-- RECOMPENSAS (BR Coins, usadas para abrir caixas)
---------------------------------------------------------------------
Config.Rewards = {
    kill          = 15,
    win           = 150,
    top5          = 40,
    top10         = 20,
    participation = 5,
}

---------------------------------------------------------------------
-- LOOT
---------------------------------------------------------------------
-- Itens possíveis. type: weapon | ammo | bandage | medkit | armor
Config.Items = {
    -- armas
    pistol      = { type = 'weapon', weapon = 'WEAPON_PISTOL',          label = 'Pistola',           ammo = 36,  rarity = 'comum'    },
    combatpist  = { type = 'weapon', weapon = 'WEAPON_COMBATPISTOL',    label = 'Pistola de Combate',ammo = 36,  rarity = 'comum'    },
    heavypist   = { type = 'weapon', weapon = 'WEAPON_HEAVYPISTOL',     label = 'Pistola Pesada',    ammo = 36,  rarity = 'rara'     },
    deagle      = { type = 'weapon', weapon = 'WEAPON_PISTOL50',        label = 'Pistola .50',       ammo = 27,  rarity = 'rara'     },
    microsmg    = { type = 'weapon', weapon = 'WEAPON_MICROSMG',        label = 'Micro SMG',         ammo = 64,  rarity = 'comum'    },
    smg         = { type = 'weapon', weapon = 'WEAPON_SMG',             label = 'SMG',               ammo = 90,  rarity = 'rara'     },
    assaultsmg  = { type = 'weapon', weapon = 'WEAPON_ASSAULTSMG',      label = 'SMG de Assalto',    ammo = 90,  rarity = 'epica'    },
    pump        = { type = 'weapon', weapon = 'WEAPON_PUMPSHOTGUN',     label = 'Escopeta',          ammo = 16,  rarity = 'rara'     },
    sawnoff     = { type = 'weapon', weapon = 'WEAPON_SAWNOFFSHOTGUN',  label = 'Cano Serrado',      ammo = 16,  rarity = 'comum'    },
    ak          = { type = 'weapon', weapon = 'WEAPON_ASSAULTRIFLE',    label = 'AK-47',             ammo = 90,  rarity = 'epica'    },
    carbine     = { type = 'weapon', weapon = 'WEAPON_CARBINERIFLE',    label = 'Carabina M4',       ammo = 90,  rarity = 'epica'    },
    special     = { type = 'weapon', weapon = 'WEAPON_SPECIALCARBINE',  label = 'G36C',              ammo = 90,  rarity = 'lendaria' },
    bullpup     = { type = 'weapon', weapon = 'WEAPON_BULLPUPRIFLE',    label = 'Bullpup',           ammo = 90,  rarity = 'epica'    },
    sniper      = { type = 'weapon', weapon = 'WEAPON_SNIPERRIFLE',     label = 'Sniper',            ammo = 15,  rarity = 'lendaria' },
    marksman    = { type = 'weapon', weapon = 'WEAPON_MARKSMANRIFLE',   label = 'Marksman',          ammo = 24,  rarity = 'lendaria' },
    heavysniper = { type = 'weapon', weapon = 'WEAPON_HEAVYSNIPER',     label = 'Sniper Pesada',     ammo = 12,  rarity = 'mitica'   },
    combatmg    = { type = 'weapon', weapon = 'WEAPON_COMBATMG',        label = 'Metralhadora',      ammo = 200, rarity = 'mitica'   },
    knife       = { type = 'weapon', weapon = 'WEAPON_KNIFE',           label = 'Faca',              ammo = 0,   rarity = 'comum'    },
    bat         = { type = 'weapon', weapon = 'WEAPON_BAT',             label = 'Taco',              ammo = 0,   rarity = 'comum'    },

    -- munição
    ammo_pistol  = { type = 'ammo', ammoType = 'AMMO_PISTOL',  label = 'Munição de Pistola',  amount = 36, rarity = 'comum' },
    ammo_smg     = { type = 'ammo', ammoType = 'AMMO_SMG',     label = 'Munição de SMG',      amount = 60, rarity = 'comum' },
    ammo_shotgun = { type = 'ammo', ammoType = 'AMMO_SHOTGUN', label = 'Cartuchos',           amount = 16, rarity = 'comum' },
    ammo_rifle   = { type = 'ammo', ammoType = 'AMMO_RIFLE',   label = 'Munição de Fuzil',    amount = 60, rarity = 'comum' },
    ammo_sniper  = { type = 'ammo', ammoType = 'AMMO_SNIPER',  label = 'Munição de Sniper',   amount = 10, rarity = 'rara'  },
    ammo_mg      = { type = 'ammo', ammoType = 'AMMO_MG',      label = 'Munição de MG',       amount = 100, rarity = 'epica' },

    -- consumíveis
    bandage = { type = 'bandage', label = 'Bandagem',     amount = 2, rarity = 'comum'  },
    medkit  = { type = 'medkit',  label = 'Kit Médico',   amount = 1, rarity = 'rara'   },
    armor   = { type = 'armor',   label = 'Colete',       amount = 1, rarity = 'rara'   },
}

-- Efeito dos consumíveis
Config.Consumables = {
    bandage = { time = 3000, heal = 20, maxHealth = 175, max = 10 },  -- vida do GTA vai de 100 a 200
    medkit  = { time = 6000, heal = 100, maxHealth = 200, max = 3 },
    armor   = { time = 4000, armor = 100, max = 2 },
}

-- Chance (peso) de cada item aparecer em um ponto de loot comum
Config.LootTable = {
    { item = 'pistol',       weight = 14 },
    { item = 'combatpist',   weight = 10 },
    { item = 'heavypist',    weight = 6  },
    { item = 'deagle',       weight = 4  },
    { item = 'microsmg',     weight = 9  },
    { item = 'smg',          weight = 7  },
    { item = 'assaultsmg',   weight = 4  },
    { item = 'pump',         weight = 6  },
    { item = 'sawnoff',      weight = 6  },
    { item = 'ak',           weight = 4  },
    { item = 'carbine',      weight = 4  },
    { item = 'bullpup',      weight = 3  },
    { item = 'special',      weight = 2  },
    { item = 'sniper',       weight = 1.5 },
    { item = 'marksman',     weight = 1  },
    { item = 'knife',        weight = 3  },
    { item = 'bat',          weight = 2  },
    { item = 'ammo_pistol',  weight = 14 },
    { item = 'ammo_smg',     weight = 12 },
    { item = 'ammo_shotgun', weight = 9  },
    { item = 'ammo_rifle',   weight = 12 },
    { item = 'ammo_sniper',  weight = 3  },
    { item = 'bandage',      weight = 16 },
    { item = 'medkit',       weight = 6  },
    { item = 'armor',        weight = 7  },
}

-- Pontos de interesse: o loot é espalhado aleatoriamente no raio de cada POI
-- (a altura do chão é calculada no cliente). Use o painel admin para
-- adicionar pontos exatos (salvos no banco).
Config.LootPOIs = {
    { label = 'Aeroporto de Sandy',   coords = vector3(1730.0, 3290.0, 41.0),  radius = 120.0, count = 45 },
    { label = 'Sandy Shores',         coords = vector3(1900.0, 3720.0, 32.0),  radius = 200.0, count = 70 },
    { label = 'Delegacia Sandy',      coords = vector3(1853.0, 3686.0, 34.0),  radius = 40.0,  count = 15 },
    { label = 'Liquor Ace',           coords = vector3(1395.0, 3600.0, 35.0),  radius = 60.0,  count = 18 },
    { label = 'Yellow Jack',          coords = vector3(1990.0, 3050.0, 47.0),  radius = 60.0,  count = 15 },
    { label = 'Grapeseed',            coords = vector3(2450.0, 4970.0, 46.0),  radius = 160.0, count = 45 },
    { label = 'Pista de Grapeseed',   coords = vector3(2130.0, 4790.0, 41.0),  radius = 100.0, count = 25 },
    { label = 'Harmony',              coords = vector3(590.0, 2740.0, 42.0),   radius = 110.0, count = 30 },
    { label = 'Larry\'s RV',          coords = vector3(1224.0, 2725.0, 38.0),  radius = 60.0,  count = 15 },
    { label = 'Rex Diner',            coords = vector3(2560.0, 2580.0, 38.0),  radius = 70.0,  count = 18 },
    { label = 'Pedreira',             coords = vector3(2950.0, 2790.0, 40.0),  radius = 140.0, count = 35 },
    { label = 'Galilee',              coords = vector3(1330.0, 4310.0, 38.0),  radius = 80.0,  count = 18 },
    { label = 'Stab City',            coords = vector3(70.0, 3700.0, 39.0),    radius = 80.0,  count = 25 },
}
Config.LootRenderDistance = 90.0
Config.PickupDistance     = 2.5

---------------------------------------------------------------------
-- AIRDROPS (loot raro)
---------------------------------------------------------------------
-- at = segundos após o início da partida
Config.Airdrops = {
    { at = 180 },
    { at = 420 },
    { at = 660 },
}
Config.AirdropLoot = {
    { item = 'heavysniper', weight = 3 },
    { item = 'combatmg',    weight = 3 },
    { item = 'special',     weight = 4 },
    { item = 'marksman',    weight = 4 },
}
Config.AirdropExtras = { 'armor', 'medkit', 'medkit', 'ammo_rifle', 'ammo_sniper', 'ammo_mg' }
Config.AirdropFallTime = 25 -- segundos caindo até tocar o chão

---------------------------------------------------------------------
-- VEÍCULOS (spawnam na "hora certa")
---------------------------------------------------------------------
-- spawnAt = segundos após o início da partida (0 = já aparece quando os jogadores pulam)
-- Use o painel admin "Salvar spawn de veículo aqui" para adicionar mais pontos.
Config.Vehicles = {
    { model = 'sanchez',  coords = vector4(1735.0, 3295.0, 41.1, 195.0),  spawnAt = 0   },
    { model = 'bfinjection', coords = vector4(1745.0, 3300.0, 41.1, 195.0), spawnAt = 0 },
    { model = 'rebel2',   coords = vector4(1960.0, 3740.0, 32.2, 120.0),  spawnAt = 0   },
    { model = 'sandking', coords = vector4(1985.0, 3060.0, 46.9, 60.0),   spawnAt = 60  },
    { model = 'bodhi2',   coords = vector4(2440.0, 4980.0, 46.0, 45.0),   spawnAt = 0   },
    { model = 'mesa3',    coords = vector4(600.0, 2730.0, 42.0, 0.0),     spawnAt = 60  },
    { model = 'blazer',   coords = vector4(1225.0, 2720.0, 38.0, 90.0),   spawnAt = 0   },
    { model = 'dune',     coords = vector4(2545.0, 2590.0, 37.9, 20.0),   spawnAt = 120 },
    { model = 'kamacho',  coords = vector4(2950.0, 2790.0, 40.0, 300.0),  spawnAt = 180 },
    { model = 'sanchez2', coords = vector4(1330.0, 4310.0, 38.0, 70.0),   spawnAt = 120 },
    { model = 'insurgent2', coords = vector4(1850.0, 2585.0, 45.7, 270.0), spawnAt = 300 }, -- veículo blindado no meio do jogo
}
Config.VehicleBlipTime = 20 -- segundos que o blip do veículo fica no mapa quando ele aparece

---------------------------------------------------------------------
-- SKINS E CAIXAS
---------------------------------------------------------------------
-- tint: 0 normal | 1 verde | 2 ouro | 3 rosa | 4 militar | 5 LSPD | 6 laranja | 7 platina
Config.Rarities = {
    comum    = { label = 'Comum',    color = '#b0c3d9', weight = 60 },
    rara     = { label = 'Rara',     color = '#4b69ff', weight = 25 },
    epica    = { label = 'Épica',    color = '#8847ff', weight = 10 },
    lendaria = { label = 'Lendária', color = '#eb4b4b', weight = 4  },
    mitica   = { label = 'Mítica',   color = '#e4ae39', weight = 1  },
}

Config.Skins = {
    pistol_green   = { label = 'Pistola Selva',        weapon = 'WEAPON_PISTOL',         tint = 1, rarity = 'comum' },
    pistol_pink    = { label = 'Pistola Rosa Choque',  weapon = 'WEAPON_PISTOL',         tint = 3, rarity = 'rara' },
    pistol_luxe    = { label = 'Pistola Yusuf',        weapon = 'WEAPON_PISTOL',         tint = 0, components = { 'COMPONENT_PISTOL_VARMOD_LUXE' }, rarity = 'epica' },
    combat_lspd    = { label = 'Combate LSPD',         weapon = 'WEAPON_COMBATPISTOL',   tint = 5, rarity = 'comum' },
    combat_low     = { label = 'Combate Lowrider',     weapon = 'WEAPON_COMBATPISTOL',   tint = 0, components = { 'COMPONENT_COMBATPISTOL_VARMOD_LOWRIDER' }, rarity = 'rara' },
    heavy_luxe     = { label = 'Pistola Pesada Etched',weapon = 'WEAPON_HEAVYPISTOL',    tint = 0, components = { 'COMPONENT_HEAVYPISTOL_VARMOD_LUXE' }, rarity = 'epica' },
    micro_orange   = { label = 'Micro SMG Laranja',    weapon = 'WEAPON_MICROSMG',       tint = 6, rarity = 'comum' },
    micro_luxe     = { label = 'Micro SMG Yusuf',      weapon = 'WEAPON_MICROSMG',       tint = 0, components = { 'COMPONENT_MICROSMG_VARMOD_LUXE' }, rarity = 'epica' },
    smg_army       = { label = 'SMG Militar',          weapon = 'WEAPON_SMG',            tint = 4, rarity = 'comum' },
    smg_luxe       = { label = 'SMG Yusuf',            weapon = 'WEAPON_SMG',            tint = 0, components = { 'COMPONENT_SMG_VARMOD_LUXE' }, rarity = 'lendaria' },
    pump_low       = { label = 'Escopeta Lowrider',    weapon = 'WEAPON_PUMPSHOTGUN',    tint = 0, components = { 'COMPONENT_PUMPSHOTGUN_VARMOD_LOWRIDER' }, rarity = 'epica' },
    pump_gold      = { label = 'Escopeta Dourada',     weapon = 'WEAPON_PUMPSHOTGUN',    tint = 2, rarity = 'rara' },
    ak_army        = { label = 'AK Militar',           weapon = 'WEAPON_ASSAULTRIFLE',   tint = 4, rarity = 'comum' },
    ak_platinum    = { label = 'AK Platina',           weapon = 'WEAPON_ASSAULTRIFLE',   tint = 7, rarity = 'epica' },
    ak_gold        = { label = 'AK Dourada',           weapon = 'WEAPON_ASSAULTRIFLE',   tint = 2, components = { 'COMPONENT_ASSAULTRIFLE_VARMOD_LUXE' }, rarity = 'mitica' },
    m4_lspd        = { label = 'M4 LSPD',              weapon = 'WEAPON_CARBINERIFLE',   tint = 5, rarity = 'comum' },
    m4_pink        = { label = 'M4 Rosa',              weapon = 'WEAPON_CARBINERIFLE',   tint = 3, rarity = 'rara' },
    m4_luxe        = { label = 'M4 Yusuf Dourada',     weapon = 'WEAPON_CARBINERIFLE',   tint = 2, components = { 'COMPONENT_CARBINERIFLE_VARMOD_LUXE' }, rarity = 'mitica' },
    g36_low        = { label = 'G36C Lowrider',        weapon = 'WEAPON_SPECIALCARBINE', tint = 0, components = { 'COMPONENT_SPECIALCARBINE_VARMOD_LOWRIDER' }, rarity = 'lendaria' },
    bullpup_low    = { label = 'Bullpup Gilded',       weapon = 'WEAPON_BULLPUPRIFLE',   tint = 0, components = { 'COMPONENT_BULLPUPRIFLE_VARMOD_LOW' }, rarity = 'lendaria' },
    sniper_luxe    = { label = 'Sniper Etched Wood',   weapon = 'WEAPON_SNIPERRIFLE',    tint = 0, components = { 'COMPONENT_SNIPERRIFLE_VARMOD_LUXE' }, rarity = 'lendaria' },
    sniper_plat    = { label = 'Sniper Platina',       weapon = 'WEAPON_SNIPERRIFLE',    tint = 7, rarity = 'epica' },
}

-- price em BR Coins. items = lista de skins que podem sair (a chance segue a raridade)
Config.Crates = {
    caixa_basica = {
        label = 'Caixa Básica', price = 50, color = '#4b69ff',
        items = { 'pistol_green', 'combat_lspd', 'micro_orange', 'smg_army', 'ak_army', 'm4_lspd', 'pistol_pink', 'pump_gold', 'm4_pink', 'pistol_luxe', 'combat_low' },
    },
    caixa_operacao = {
        label = 'Caixa Operação', price = 120, color = '#8847ff',
        items = { 'smg_army', 'ak_army', 'm4_pink', 'pump_gold', 'sniper_plat', 'ak_platinum', 'heavy_luxe', 'micro_luxe', 'pump_low', 'smg_luxe', 'sniper_luxe', 'g36_low' },
    },
    caixa_royale = {
        label = 'Caixa Royale', price = 300, color = '#e4ae39',
        items = { 'ak_platinum', 'pump_low', 'micro_luxe', 'heavy_luxe', 'smg_luxe', 'g36_low', 'bullpup_low', 'sniper_luxe', 'ak_gold', 'm4_luxe' },
    },
}
Config.DuplicateRefund = 0.35 -- skin repetida devolve 35% do preço da caixa em coins
