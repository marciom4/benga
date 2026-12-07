'use strict';

const fs = require('node:fs');
const path = require('node:path');
const Database = require('better-sqlite3');
const migrations = require('./schema');
const logger = require('../utils/logger')('database');

let db = null;

function migrate(database) {
  database.exec(`CREATE TABLE IF NOT EXISTS schema_migrations (
    version INTEGER PRIMARY KEY, name TEXT NOT NULL, applied_at INTEGER NOT NULL
  )`);
  const applied = new Set(database.prepare('SELECT version FROM schema_migrations').all().map((r) => r.version));
  for (const m of migrations) {
    if (applied.has(m.version)) continue;
    const run = database.transaction(() => {
      database.exec(m.sql);
      database.prepare('INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)').run(m.version, m.name, Date.now());
    });
    run();
    logger.info(`Migração aplicada: ${m.version} (${m.name})`);
  }
}

function init(file) {
  if (db) return db;
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
  db = new Database(file);
  db.pragma('journal_mode = WAL');
  db.pragma('synchronous = NORMAL');
  db.pragma('foreign_keys = ON');
  db.pragma('busy_timeout = 5000');
  migrate(db);
  return db;
}

function get() {
  if (!db) throw new Error('Banco de dados não inicializado. Chame database.init() primeiro.');
  return db;
}

function close() {
  if (db) db.close();
  db = null;
}

/** Safe JSON parse with fallback. */
function parse(value, fallback = null) {
  if (value === null || value === undefined) return fallback;
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
}

const json = (value) => JSON.stringify(value ?? null);

module.exports = { init, get, close, parse, json };
