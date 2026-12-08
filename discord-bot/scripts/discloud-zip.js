'use strict';

/**
 * Gera "discloud-upload.zip" pronto para enviar à Discloud (plano grátis: somente o bot).
 * Inclui: discloud.config, package.json, package-lock.json, src/ e um .env com MODE=bot.
 * Sem PANEL_URL (painel no PC): inclui também a pasta data/ com as configurações feitas no painel local.
 * Com PANEL_URL (modo ponte, painel no Render): data/ fica de fora, para um novo envio não apagar
 * os dados do bot que está online. Use "npm run discloud -- --with-data" para enviá-la mesmo assim.
 * Não inclui node_modules (a Discloud instala as dependências).
 * Uso: npm run discloud      (pare o bot local antes!)
 */
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'discloud-upload.zip');

const die = (msg) => { console.error(`\n✖ ${msg}\n`); process.exit(1); };

// ───────────── Checks ─────────────
const envPath = path.join(ROOT, '.env');
if (!fs.existsSync(envPath)) die('Arquivo .env não encontrado. Copie o .env.example para .env e preencha-o.');
const envText = fs.readFileSync(envPath, 'utf8');
const envGet = (k) => (envText.match(new RegExp(`^${k}=(.*)$`, 'm')) || [])[1]?.trim() || '';
if (!envGet('DISCORD_TOKEN')) die('DISCORD_TOKEN está vazio no .env.');
if (!/^\d{15,25}$/.test(envGet('DISCORD_CLIENT_ID'))) die('DISCORD_CLIENT_ID está vazio ou inválido no .env.');

const panelUrl = envGet('PANEL_URL');
if (panelUrl) {
  if (!/^https:\/\/[^/]+/.test(panelUrl)) die('PANEL_URL deve ser o endereço https do painel (ex.: https://meu-painel.onrender.com).');
  if (envGet('BRIDGE_SECRET').length < 32) die('BRIDGE_SECRET precisa ter pelo menos 32 caracteres (o mesmo valor configurado no painel).');
}
const withData = !panelUrl || process.argv.includes('--with-data');

const dbRel = (envGet('DATABASE_PATH') || './data/bot.sqlite').replace(/^\.\//, '');
const wal = path.join(ROOT, `${dbRel}-wal`);
if (fs.existsSync(wal) && fs.statSync(wal).size > 0) {
  // Pending changes left by a bot that was closed without Ctrl+C: write them into the database file.
  // If the bot is still running, SQLite reports the database as busy and we stop.
  let busy = true;
  try {
    const Database = require('better-sqlite3');
    const db = new Database(path.join(ROOT, dbRel), { timeout: 2000 });
    busy = db.pragma('wal_checkpoint(TRUNCATE)')[0].busy !== 0;
    db.close();
  } catch (err) { busy = true; console.error(`  (detalhe: ${err.message})`); }
  if (busy || (fs.existsSync(wal) && fs.statSync(wal).size > 0)) {
    die('O banco de dados está em uso. Feche o bot/painel que está rodando no PC (Ctrl+C na janela dele) e rode este comando de novo.');
  }
}

// The uploaded .env runs the bot only (the free plan does not host websites).
const setVar = (text, key, value) => (new RegExp(`^${key}=.*$`, 'm').test(text)
  ? text.replace(new RegExp(`^${key}=.*$`, 'm'), `${key}=${value}`)
  : `${text.replace(/\n*$/, '\n')}${key}=${value}\n`);
const uploadEnv = setVar(setVar(envText, 'MODE', 'bot'), 'DASHBOARD_ENABLED', 'false');

// ───────────── File list ─────────────
const files = [];
const add = (rel) => {
  const abs = path.join(ROOT, rel);
  if (!fs.existsSync(abs)) return;
  if (fs.statSync(abs).isDirectory()) {
    for (const name of fs.readdirSync(abs)) {
      if (name.endsWith('-wal') || name.endsWith('-shm') || name === '.DS_Store') continue;
      add(path.join(rel, name));
    }
  } else {
    files.push({ name: rel.split(path.sep).join('/'), data: fs.readFileSync(abs) });
  }
};
['discloud.config', 'package.json', 'package-lock.json', 'src'].forEach(add);
if (!files.some((f) => f.name === 'discloud.config')) die('discloud.config não encontrado na pasta do projeto.');
files.push({ name: '.env', data: Buffer.from(uploadEnv) });
const dataDir = path.dirname(dbRel);
const hasData = withData && fs.existsSync(path.join(ROOT, dbRel));
if (hasData) add(dataDir);

// ───────────── Minimal ZIP writer (deflate) ─────────────
const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const now = new Date();
const dosTime = (now.getHours() << 11) | (now.getMinutes() << 5) | Math.floor(now.getSeconds() / 2);
const dosDate = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();

const locals = [];
const centrals = [];
let offset = 0;
for (const f of files) {
  const name = Buffer.from(f.name, 'utf8');
  const compressed = zlib.deflateRawSync(f.data, { level: 9 });
  const crc = crc32(f.data);
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(20, 4);
  local.writeUInt16LE(0x0800, 6); // UTF-8 names
  local.writeUInt16LE(8, 8); // deflate
  local.writeUInt16LE(dosTime, 10);
  local.writeUInt16LE(dosDate, 12);
  local.writeUInt32LE(crc, 14);
  local.writeUInt32LE(compressed.length, 18);
  local.writeUInt32LE(f.data.length, 22);
  local.writeUInt16LE(name.length, 26);
  local.writeUInt16LE(0, 28);
  locals.push(local, name, compressed);

  const central = Buffer.alloc(46);
  central.writeUInt32LE(0x02014b50, 0);
  central.writeUInt16LE(20, 4);
  central.writeUInt16LE(20, 6);
  central.writeUInt16LE(0x0800, 8);
  central.writeUInt16LE(8, 10);
  central.writeUInt16LE(dosTime, 12);
  central.writeUInt16LE(dosDate, 14);
  central.writeUInt32LE(crc, 16);
  central.writeUInt32LE(compressed.length, 20);
  central.writeUInt32LE(f.data.length, 24);
  central.writeUInt16LE(name.length, 28);
  central.writeUInt32LE(offset, 42);
  centrals.push(central, name);
  offset += local.length + name.length + compressed.length;
}
const centralSize = centrals.reduce((n, b) => n + b.length, 0);
const end = Buffer.alloc(22);
end.writeUInt32LE(0x06054b50, 0);
end.writeUInt16LE(files.length, 8);
end.writeUInt16LE(files.length, 10);
end.writeUInt32LE(centralSize, 12);
end.writeUInt32LE(offset, 16);
fs.writeFileSync(OUT, Buffer.concat([...locals, ...centrals, end]));

const kb = Math.round(fs.statSync(OUT).size / 1024);
console.log(`\n✔ Gerado: ${path.relative(process.cwd(), OUT) || OUT} (${files.length} arquivos, ${kb} KB)`);
if (hasData) console.log('  Inclui o banco de dados com as configurações feitas no painel.');
else if (!withData) console.log('  Modo ponte: o banco de dados NÃO foi incluído (os dados ficam no bot online).');
else console.log('  Atenção: nenhum banco de dados encontrado. O bot vai começar com as configurações padrão.');
console.log(panelUrl
  ? `  O bot vai se conectar ao painel em ${panelUrl}. Seu .env local não foi alterado.`
  : '  O .env do ZIP roda somente o bot (MODE=bot). Seu .env local não foi alterado.');
console.log('  Não compartilhe este arquivo: ele contém o token do bot.\n');
