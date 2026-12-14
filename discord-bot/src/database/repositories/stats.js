'use strict';

const { get } = require('../index');

const FIELDS = ['messages', 'joins', 'leaves', 'commands', 'tickets_opened', 'tickets_closed', 'registrations', 'mod_actions', 'suggestions', 'automod', 'voice_minutes'];

module.exports = {
  FIELDS,
  increment(guildId, date, field, amount = 1) {
    if (!FIELDS.includes(field)) throw new Error(`Campo de estatística inválido: ${field}`);
    get().prepare(`INSERT INTO stats_daily (guild_id, date, ${field}) VALUES (?, ?, ?)
      ON CONFLICT(guild_id, date) DO UPDATE SET ${field} = ${field} + excluded.${field}`).run(guildId, date, amount);
  },
  range(guildId, fromDate) {
    if (guildId) return get().prepare('SELECT * FROM stats_daily WHERE guild_id = ? AND date >= ? ORDER BY date').all(guildId, fromDate);
    return get().prepare(`SELECT date, ${FIELDS.map((f) => `SUM(${f}) AS ${f}`).join(', ')} FROM stats_daily WHERE date >= ? GROUP BY date ORDER BY date`).all(fromDate);
  },
  totals(guildId) {
    const sel = FIELDS.map((f) => `COALESCE(SUM(${f}),0) AS ${f}`).join(', ');
    if (guildId) return get().prepare(`SELECT ${sel} FROM stats_daily WHERE guild_id = ?`).get(guildId);
    return get().prepare(`SELECT ${sel} FROM stats_daily`).get();
  },
};
