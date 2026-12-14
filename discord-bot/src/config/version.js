'use strict';

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

/**
 * Identifica a versão do código, para o painel (Render) saber se o bot (Discloud) está na mesma versão.
 * schema = número da última migração do banco; build = resumo do código do servidor (muda a cada atualização).
 */
const SRC = path.join(__dirname, '..');
const SKIP = new Set([path.join(SRC, 'dashboard', 'public'), path.join(SRC, 'resources')]);

function files(dir) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const p = path.join(dir, e.name);
    if (SKIP.has(p)) continue;
    if (e.isDirectory()) out.push(...files(p));
    else if (e.name.endsWith('.js')) out.push(p);
  }
  return out;
}

let build = 'desconhecido';
try {
  const h = crypto.createHash('sha1');
  for (const f of files(SRC)) h.update(path.relative(SRC, f)).update(fs.readFileSync(f));
  build = h.digest('hex').slice(0, 8);
} catch { /* sem acesso aos arquivos: segue sem resumo */ }

const migrations = require('../database/schema');
const schema = migrations[migrations.length - 1].version;

module.exports = { schema, build, label: `v${schema} (${build})` };
