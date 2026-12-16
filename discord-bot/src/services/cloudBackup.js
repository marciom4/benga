'use strict';

/**
 * Cópia automática do banco de dados no Discord (DM do dono do bot).
 *
 * Na Discloud, reenviar o bot troca todos os arquivos: se a pasta data/ não for junto (ou for uma
 * cópia antiga), tudo o que foi feito no painel some. Para isso não acontecer:
 *  • a cada 30 minutos (só quando algo mudou) o bot manda uma cópia compactada do banco para a DM do dono;
 *  • ao ligar, antes de abrir o banco, ele confere a cópia mais nova da DM. Se o banco local não existe
 *    ou é mais antigo que essa cópia, a cópia é restaurada. O banco anterior fica guardado como ".antes-<data>".
 */
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const { REST, Routes } = require('discord.js');
const config = require('../config');
const logger = require('../utils/logger')('backup-nuvem');

const FILE_RE = /^drn-banco-(\d{13})\.sqlite\.gz$/;
const KEEP = 3;
const INTERVAL = 15 * 60_000;
const MAX_BYTES = 9.5 * 1024 * 1024;
const SUPPRESS_NOTIFICATIONS = 1 << 12;

let rest = null;
let target = null; // { channelId, botUserId }
let lastChanges = -1;
let timer = null;
let running = false;
let warnedSize = false;
let checked = false; // só faz cópias depois de conferir a DM ao ligar (para nunca sobrescrever cópias boas com um banco vazio)

const enabled = () => config.storage.cloudBackup !== false && !!config.discord.token && config.storage.databasePath !== ':memory:';

function api() {
  rest ??= new REST({ version: '10', timeout: 15_000 }).setToken(config.discord.token);
  return rest;
}

async function ownerId() {
  if (config.discord.ownerIds?.[0]) return config.discord.ownerIds[0];
  const app = await api().get(Routes.currentApplication());
  return app.team?.owner_user_id || app.owner?.id || null;
}

async function resolveTarget() {
  if (target) return target;
  const [me, owner] = await Promise.all([api().get(Routes.user()), ownerId()]);
  if (!owner) throw new Error('não encontrei o dono do bot (preencha OWNER_IDS no .env)');
  const dm = await api().post(Routes.userChannels(), { body: { recipient_id: owner } });
  target = { channelId: dm.id, botUserId: me.id };
  return target;
}

/** Mensagens de backup na DM, da mais nova para a mais antiga. */
async function listBackups() {
  const t = await resolveTarget();
  const messages = await api().get(Routes.channelMessages(t.channelId), { query: new URLSearchParams({ limit: '100' }) });
  const out = [];
  for (const m of messages) {
    if (m.author?.id !== t.botUserId) continue;
    const file = (m.attachments || []).find((a) => FILE_RE.test(a.filename));
    if (file) out.push({ messageId: m.id, stamp: Number(file.filename.match(FILE_RE)[1]), url: file.url, size: file.size });
  }
  return out.sort((a, b) => b.stamp - a.stamp);
}

const META_SQL = 'CREATE TABLE IF NOT EXISTS app_meta (key TEXT PRIMARY KEY, value TEXT)';

function localStamp(file) {
  if (!fs.existsSync(file)) return -1;
  const Database = require('better-sqlite3');
  let db;
  try {
    db = new Database(file, { readonly: true, fileMustExist: true });
    const row = db.prepare("SELECT value FROM app_meta WHERE key = 'cloud_backup_at'").get();
    return Number(row?.value) || 0;
  } catch {
    return 0; // banco de uma versão antiga (sem a marca): mantém
  } finally {
    db?.close();
  }
}

function checkSqlite(file) {
  const Database = require('better-sqlite3');
  const db = new Database(file, { readonly: true, fileMustExist: true });
  try {
    const ok = db.pragma('quick_check', { simple: true });
    if (ok !== 'ok') throw new Error(`cópia corrompida (${ok})`);
    db.prepare('SELECT COUNT(*) FROM schema_migrations').get();
  } finally {
    db.close();
  }
}

/** Guarda só os 2 bancos anteriores mais novos (".antes-..."), para não encher o disco. */
function cleanOld(file) {
  const dir = path.dirname(file);
  const base = `${path.basename(file)}.antes-`;
  const olds = fs.readdirSync(dir).filter((n) => n.startsWith(base) && !n.endsWith('-wal') && !n.endsWith('-shm')).sort().reverse();
  for (const n of olds.slice(2)) for (const ext of ['', '-wal', '-shm']) fs.rmSync(path.join(dir, n + ext), { force: true });
  for (const n of fs.readdirSync(dir)) if (n.startsWith(`${path.basename(file)}.copia-`)) fs.rmSync(path.join(dir, n), { force: true });
}

const stampText = (ms) => new Date(ms).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });

/** Ao ligar (antes de abrir o banco): restaura a cópia da DM se o banco local estiver ausente ou mais antigo. */
async function restoreIfNeeded() {
  if (!enabled()) return false;
  const file = config.storage.databasePath;
  try {
    const backups = await listBackups();
    checked = true;
    if (!backups.length) {
      logger.info('Backup na nuvem: nenhuma cópia na DM do dono ainda (a primeira sai em alguns minutos).');
      return false;
    }
    const newest = backups[0];
    const local = localStamp(file);
    if (local >= newest.stamp) return false;
    if (local === 0) {
      // Banco local de antes desta função: não dá para saber qual é o mais novo, então fica o local.
      logger.info('Backup na nuvem: banco local sem marca de cópia, mantendo o banco local.');
      return false;
    }
    logger.warn(local < 0
      ? `Banco de dados não encontrado. Restaurando a cópia de ${stampText(newest.stamp)} da DM do dono...`
      : `O banco de dados enviado é mais antigo que a cópia de ${stampText(newest.stamp)}. Restaurando a cópia...`);
    const res = await fetch(newest.url, { signal: AbortSignal.timeout(30_000) });
    if (!res.ok) throw new Error(`download falhou (HTTP ${res.status})`);
    const data = zlib.gunzipSync(Buffer.from(await res.arrayBuffer()));
    if (data.subarray(0, 16).toString('latin1') !== 'SQLite format 3\u0000') throw new Error('o arquivo baixado não é um banco de dados');
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const tmp = `${file}.restaurando`;
    fs.writeFileSync(tmp, data);
    checkSqlite(tmp);
    for (const ext of ['-wal', '-shm']) fs.rmSync(tmp + ext, { force: true });
    if (local >= 0) {
      const keep = `${file}.antes-${new Date().toISOString().replace(/[:.]/g, '-')}`;
      fs.renameSync(file, keep);
      for (const ext of ['-wal', '-shm']) if (fs.existsSync(file + ext)) fs.renameSync(file + ext, keep + ext);
      logger.info(`Banco anterior guardado em ${path.basename(keep)}`);
    }
    fs.renameSync(tmp, file);
    cleanOld(file);
    logger.info(`Banco de dados restaurado da cópia de ${stampText(newest.stamp)}.`);
    return true;
  } catch (err) {
    logger.warn(`Backup na nuvem: não deu para conferir/restaurar a cópia (${err.message}). Seguindo com o banco local; as cópias automáticas ficam pausadas até o bot reiniciar.`);
    return false;
  }
}

/** Cópias que podem ser apagadas: ficam as 3 mais novas e a última de cada um dos últimos 7 dias. */
function pruneList(backups) {
  const keep = new Set(backups.slice(0, KEEP).map((b) => b.messageId));
  const days = new Set();
  for (const b of backups) {
    const day = new Date(b.stamp).toISOString().slice(0, 10);
    if (Date.now() - b.stamp < 7 * 86_400_000 && !days.has(day)) { days.add(day); keep.add(b.messageId); }
  }
  return backups.filter((b) => !keep.has(b.messageId));
}

/** Manda uma cópia do banco para a DM do dono (só se algo mudou desde a última). */
async function backupNow({ force = false } = {}) {
  if (!enabled() || running || !checked) return null;
  const db = require('../database').get();
  const changes = db.prepare('SELECT total_changes() AS n').get().n;
  if (!force && changes === lastChanges) return null;
  running = true;
  const tmp = `${config.storage.databasePath}.copia-${Date.now()}`;
  try {
    const stamp = Date.now();
    db.exec(META_SQL);
    db.prepare("INSERT INTO app_meta (key, value) VALUES ('cloud_backup_at', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(String(stamp));
    await db.backup(tmp);
    const gz = zlib.gzipSync(fs.readFileSync(tmp), { level: 9 });
    if (gz.length > MAX_BYTES) {
      if (!warnedSize) logger.warn(`Backup na nuvem: o banco compactado tem ${(gz.length / 1048576).toFixed(1)} MB, acima do limite do Discord. Diminua LOG_RETENTION_DAYS.`);
      warnedSize = true;
      return null;
    }
    const t = await resolveTarget();
    await api().post(Routes.channelMessages(t.channelId), {
      body: {
        content: `🗄️ **Cópia automática do banco de dados** (${stampText(stamp)})\nNão apague: se o bot for reenviado sem a pasta \`data\`, ele se restaura sozinho a partir daqui.`,
        flags: SUPPRESS_NOTIFICATIONS,
        attachments: [{ id: 0, filename: `drn-banco-${stamp}.sqlite.gz` }],
      },
      files: [{ name: `drn-banco-${stamp}.sqlite.gz`, data: gz }],
    });
    lastChanges = db.prepare('SELECT total_changes() AS n').get().n;
    // Apaga as cópias antigas (fica com as 3 mais novas).
    const old = pruneList(await listBackups());
    for (const b of old) await api().delete(Routes.channelMessage(t.channelId, b.messageId)).catch(() => null);
    logger.info(`Backup na nuvem enviado (${(gz.length / 1024).toFixed(0)} KB).`);
    return stamp;
  } catch (err) {
    logger.warn(`Backup na nuvem falhou: ${err.message}`);
    return null;
  } finally {
    running = false;
    fs.rm(tmp, { force: true }, () => null);
  }
}

function start() {
  if (!enabled() || timer) return;
  setTimeout(() => backupNow(), 3 * 60_000).unref?.();
  timer = setInterval(() => backupNow(), INTERVAL);
  timer.unref?.();
}

function stop() {
  clearInterval(timer);
  timer = null;
}

module.exports = { pruneList, restoreIfNeeded, backupNow, start, stop, enabled, FILE_RE };
