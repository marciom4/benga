'use strict';

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

/**
 * Monta o resource "drn_bridge" para a cidade, já com o endereço e a chave do servidor.
 * O zip é feito aqui mesmo (sem compressão), para não precisar de biblioteca extra.
 */

const SERVER_LUA = path.join(__dirname, '..', 'resources', 'fivem', 'drn_bridge', 'server.lua');

const FRAMEWORKS = {
  creative: { label: 'vRP Creative', vrp: true, whitelist: 'UPDATE accounts SET whitelist = 1 WHERE id = ?' },
  vrpex: { label: 'vRPex', vrp: true, whitelist: 'UPDATE vrp_users SET whitelisted = 1 WHERE id = ?' },
  qbcore: { label: 'QBCore', vrp: false, whitelist: null },
  esx: { label: 'ESX', vrp: false, whitelist: null },
  standalone: { label: 'Sem framework (ID do servidor)', vrp: false, whitelist: null },
};

const luaStr = (v) => `"${String(v).replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n')}"`;

function manifest(fw) {
  return `fx_version "cerulean"
game "gta5"
lua54 "yes"

name "drn_bridge"
description "Liga a cidade ao bot DRN do Discord"
version "1.0.0"

server_scripts {
${FRAMEWORKS[fw].vrp ? '  "@vrp/lib/utils.lua",\n' : ''}${FRAMEWORKS[fw].whitelist ? '  "@oxmysql/lib/MySQL.lua",\n' : ''}  "config.lua",
  "server.lua",
}
`;
}

function configLua({ apiUrl, token, framework, checkOnConnect }) {
  const fw = FRAMEWORKS[framework];
  return `Config = {}

-- Não mexa nestas duas linhas: foram geradas pelo painel do bot.
-- Se você gerar uma chave nova no painel, baixe o script de novo.
Config.ApiUrl = ${luaStr(apiUrl)}
Config.Token = ${luaStr(token)}

-- Framework da cidade: "creative", "vrpex", "qbcore", "esx" ou "standalone"
Config.Framework = ${luaStr(framework)}

-- De quantos em quantos segundos o script confere quem está online (mínimo 10)
Config.SyncInterval = 20

-- QBCore: usar o citizenid como ID (false = usa o cid, se existir)
Config.QBCoreUseCitizenId = false

-- Só deixa entrar quem tem o cargo de aprovado no Discord (configure o cargo no painel)
Config.CheckOnConnect = ${checkOnConnect ? 'true' : 'false'}
-- Se o bot estiver fora do ar, deixar entrar mesmo assim?
Config.AllowIfBotOffline = true

-- Quando a equipe aprova a whitelist no Discord, libera o ID no banco da cidade.
-- Confira se a tabela e a coluna são essas na sua base antes de ligar.
Config.Whitelist = {
  Enabled = ${fw.whitelist ? 'true' : 'false'},
  Query = ${luaStr(fw.whitelist || 'UPDATE users SET whitelisted = 1 WHERE id = ?')},
  Apply = function(gameId, discordId)
    MySQL.update.await(Config.Whitelist.Query, { tonumber(gameId) or gameId })
  end,
}

-- Mostra erros de conexão no console
Config.Debug = true
`;
}

// ───────────────────────────── Zip (store) ─────────────────────────────

function zip(files) {
  const parts = [];
  const central = [];
  let offset = 0;
  const time = 0; const date = (2026 - 1980) << 9 | 1 << 5 | 1;
  for (const [name, content] of files) {
    const data = Buffer.from(content, 'utf8');
    const nameBuf = Buffer.from(name, 'utf8');
    const crc = zlib.crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(0x0800, 6); local.writeUInt16LE(0, 8);
    local.writeUInt16LE(time, 10); local.writeUInt16LE(date, 12); local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(data.length, 18); local.writeUInt32LE(data.length, 22); local.writeUInt16LE(nameBuf.length, 26); local.writeUInt16LE(0, 28);
    parts.push(local, nameBuf, data);
    const cen = Buffer.alloc(46);
    cen.writeUInt32LE(0x02014b50, 0); cen.writeUInt16LE(20, 4); cen.writeUInt16LE(20, 6); cen.writeUInt16LE(0x0800, 8); cen.writeUInt16LE(0, 10);
    cen.writeUInt16LE(time, 12); cen.writeUInt16LE(date, 14); cen.writeUInt32LE(crc, 16); cen.writeUInt32LE(data.length, 20); cen.writeUInt32LE(data.length, 24);
    cen.writeUInt16LE(nameBuf.length, 28); cen.writeUInt32LE(offset, 42);
    central.push(cen, nameBuf);
    offset += 30 + nameBuf.length + data.length;
  }
  const cenBuf = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(cenBuf.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, cenBuf, end]);
}

function buildResource({ apiUrl, token, framework = 'creative', checkOnConnect = false }) {
  if (!FRAMEWORKS[framework]) throw new Error('Framework inválido.');
  return zip([
    ['drn_bridge/fxmanifest.lua', manifest(framework)],
    ['drn_bridge/config.lua', configLua({ apiUrl, token, framework, checkOnConnect })],
    ['drn_bridge/server.lua', fs.readFileSync(SERVER_LUA, 'utf8')],
  ]);
}

module.exports = { FRAMEWORKS, buildResource, configLua, manifest };
