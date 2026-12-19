fx_version 'cerulean'
game 'gta5'
lua54 'yes'

name 'vrp_battleroyale'
description 'Battle Royale PvP para base vRPex: lobby, avião, zona, loot, veículos, airdrops, caixas de skins e painel admin'
version '1.0.0'

ui_page 'html/index.html'

shared_scripts {
    '@vrp/lib/utils.lua',
    'config.lua',
    'shared.lua'
}

server_scripts {
    '@oxmysql/lib/MySQL.lua',
    'server/db.lua',
    'server/main.lua',
    'server/loot.lua',
    'server/zone.lua',
    'server/crates.lua',
    'server/admin.lua'
}

client_scripts {
    'client/main.lua',
    'client/plane.lua',
    'client/zone.lua',
    'client/loot.lua',
    'client/hud.lua',
    'client/admin.lua'
}

files {
    'html/index.html',
    'html/style.css',
    'html/app.js'
}

dependencies {
    'vrp',
    'oxmysql'
}
