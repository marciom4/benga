'use strict';

const crypto = require('crypto');
const settings = require('../services/settingsService');
const { economy: repo } = require('../database/repositories/community');

/** Economia simples: daily, trabalhar, pagar e loja de cargos. */
const DAY = 86_400_000;

const fmt = (guildId, n) => {
  const c = settings.get(guildId, 'economy');
  return `${c.emoji} **${Number(n).toLocaleString('pt-BR')}** ${c.currency}`;
};

function daily(guildId, userId) {
  const cfg = settings.get(guildId, 'economy');
  const cur = repo.get(guildId, userId);
  const wait = cur.last_daily + 20 * 3600_000 - Date.now(); // 20 h, para não precisar acertar o horário exato
  if (wait > 0) return { ok: false, wait };
  const balance = repo.add(guildId, userId, cfg.daily, { field: 'daily', at: Date.now() });
  return { ok: true, amount: cfg.daily, balance };
}

function work(guildId, userId) {
  const cfg = settings.get(guildId, 'economy');
  const cur = repo.get(guildId, userId);
  const wait = cur.last_work + cfg.workCooldownMinutes * 60_000 - Date.now();
  if (wait > 0) return { ok: false, wait };
  const amount = cfg.workMin + crypto.randomInt(0, cfg.workMax - cfg.workMin + 1);
  const balance = repo.add(guildId, userId, amount, { field: 'work', at: Date.now() });
  return { ok: true, amount, balance };
}

function pay(guildId, from, to, amount) {
  if (!Number.isInteger(amount) || amount < 1) return { ok: false, reason: 'Valor inválido.' };
  if (from === to) return { ok: false, reason: 'Você não pode pagar a si mesmo.' };
  if (!repo.transfer(guildId, from, to, amount)) return { ok: false, reason: 'Saldo insuficiente.' };
  return { ok: true, balance: repo.get(guildId, from).balance };
}

async function buy(member, index) {
  const { guild } = member;
  const cfg = settings.get(guild.id, 'economy');
  const item = cfg.shop[index];
  if (!item) return { ok: false, reason: 'Esse item não existe na loja.' };
  const role = item.roleId ? guild.roles.cache.get(item.roleId) : null;
  if (item.roleId) {
    if (!role?.editable) return { ok: false, reason: 'O cargo desse item não existe mais ou está acima do bot. Avise a equipe.' };
    if (member.roles.cache.has(role.id)) return { ok: false, reason: 'Você já tem esse cargo.' };
  }
  const balance = repo.add(guild.id, member.id, -item.price, { min: 0 });
  if (balance === null) return { ok: false, reason: `Saldo insuficiente. Custa ${fmt(guild.id, item.price)}.` };
  if (role) {
    const ok = await member.roles.add(role, `Comprou na loja: ${item.name}`).then(() => true).catch(() => false);
    if (!ok) { repo.add(guild.id, member.id, item.price); return { ok: false, reason: 'Não consegui dar o cargo. Seu dinheiro foi devolvido.' }; }
  }
  return { ok: true, item, balance };
}

module.exports = { daily, work, pay, buy, fmt, DAY };
