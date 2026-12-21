'use strict';

/**
 * Offline self-check (no Discord token needed):
 *  - syntax of every source file
 *  - every slash command builds valid JSON
 *  - default settings pass validation
 *  - both locales define the same keys
 *  - the web server can be created
 * Usage: npm run check
 */
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { execFileSync } = require('node:child_process');
const Module = require('node:module');

process.env.SESSION_SECRET ||= 'check-only-secret-check-only-secret-0000';
process.env.DISCORD_CLIENT_ID ||= '000000000000000000';
const SRC = path.join(__dirname, '..', 'src');
let failures = 0;
const ok = (msg) => console.log(`  ✔ ${msg}`);
const fail = (msg) => { failures += 1; console.error(`  ✖ ${msg}`); };

function walk(dir, out = []) {
  for (const name of fs.readdirSync(dir)) {
    const p = path.join(dir, name);
    if (fs.statSync(p).isDirectory()) walk(p, out);
    else if (p.endsWith('.js')) out.push(p);
  }
  return out;
}

console.log('Sintaxe');
const files = walk(SRC);
for (const file of files) {
  try {
    if (file.includes(`${path.sep}public${path.sep}`)) {
      // Browser ES modules: let Node detect the module syntax.
      execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' });
    } else {
      // CommonJS: compile in-process without running it (one process per file is slow on Windows).
      new vm.Script(Module.wrap(fs.readFileSync(file, 'utf8')), { filename: file });
    }
  } catch (err) {
    const detail = err.stderr ? err.stderr.toString().split('\n').slice(0, 4).join(' ') : err.message;
    fail(`${path.relative(SRC, file)}: ${detail}`);
  }
}
ok(`${files.length} arquivos verificados`);

console.log('Banco de dados');
require(path.join(SRC, 'database')).init(':memory:');
ok('migrações aplicadas em memória');

console.log('Comandos');
const handler = require(path.join(SRC, 'handlers/commandHandler'));
handler.loadCommands();
for (const cmd of handler.commands.values()) {
  try {
    handler.toSlashJSON(cmd);
  } catch (err) {
    fail(`/${cmd.name}: ${err.message}`);
  }
}
ok(`${handler.commands.size} comandos: ${[...handler.commands.keys()].join(', ')}`);

console.log('Configurações padrão');
const schemas = require(path.join(SRC, 'validators/schemas'));
const { DEFAULT_SETTINGS } = require(path.join(SRC, 'config/constants'));
for (const [module, value] of Object.entries(DEFAULT_SETTINGS)) {
  const r = schemas.settings[module]?.safeParse(value);
  if (!r) fail(`sem schema para ${module}`);
  else if (!r.success) fail(`${module}: ${r.error.issues.map((i) => i.message).join('; ')}`);
}
ok('todas as configurações padrão são válidas');

console.log('Traduções');
const pt = require(path.join(SRC, 'locales/pt-BR'));
const en = require(path.join(SRC, 'locales/en-US'));
const onlyPt = Object.keys(pt).filter((k) => !(k in en));
const onlyEn = Object.keys(en).filter((k) => !(k in pt));
if (onlyPt.length) fail(`chaves ausentes em en-US: ${onlyPt.join(', ')}`);
if (onlyEn.length) fail(`chaves ausentes em pt-BR: ${onlyEn.join(', ')}`);
ok(`${Object.keys(pt).length} chaves em cada idioma`);

console.log('Servidor web');
const { createClient } = require(path.join(SRC, 'bot/client'));
const { createServer } = require(path.join(SRC, 'dashboard/server'));
createServer(createClient());
ok('Express + Socket.IO inicializados');

if (failures) {
  console.error(`\n${failures} problema(s) encontrado(s).`);
  process.exit(1);
}
// A Discloud (pelo GitHub) instala as dependências pelo package.json da raiz do repositório.
{
  const fs = require('node:fs');
  const path = require('node:path');
  const rootPkg = path.resolve(__dirname, '../../package.json');
  if (fs.existsSync(rootPkg)) {
    const a = JSON.stringify(require(rootPkg).dependencies || {});
    const b = JSON.stringify(require('../package.json').dependencies || {});
    if (a !== b) { console.error('  ✖ As dependências do package.json da raiz estão diferentes das de discord-bot/package.json.'); process.exit(1); }
    console.log('  ✔ package.json da raiz igual ao do bot');
  }
}
console.log('\nTudo certo.');
process.exit(0);
