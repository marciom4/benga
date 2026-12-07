'use strict';

const { announcements, scheduled } = require('../database/repositories/messages');
const messages = require('../systems/messages');
const audit = require('../services/auditService');
const schemas = require('../validators/schemas');
const { HttpError, validate, pagination, paged } = require('../utils/httpError');
const { parseRunAt, checkChannels, wrapSync } = require('./messagesController');
const { id } = require('./ticketsController');

function list(req, res) {
  const p = pagination(req.query);
  res.json(paged(announcements.list(req.guild.id, p), p));
}

function get(req, res) {
  const ann = announcements.find(req.guild.id, id(req.params.announcementId));
  if (!ann) throw new HttpError(404, 'Anúncio não encontrado.');
  res.json(ann);
}

async function create(req, res) {
  const data = validate(schemas.announcement, req.body);
  if ((data.mention === 'everyone' || data.mention === 'here') && !req.access.full) {
    throw new HttpError(403, 'Apenas administradores podem mencionar @everyone/@here.');
  }
  wrapSync(() => checkChannels(req.guild, data.channel_ids));
  const runAt = data.schedule_at ? parseRunAt(req.guild.id, data.schedule_at) : null;
  const ann = announcements.create({
    guild_id: req.guild.id, title: data.title, channel_ids: data.channel_ids, payload: data.payload, mention: data.mention,
    status: runAt ? 'scheduled' : 'sending', scheduled_for: runAt, author_id: req.actor.id,
  });
  audit.record({ guildId: req.guild.id, actor: req.actor, action: runAt ? 'announcement.schedule' : 'announcement.send', module: 'announcements', key: data.title, newValue: { channels: data.channel_ids, mention: data.mention || null, runAt } });

  if (runAt) {
    scheduled.create({
      guild_id: req.guild.id, kind: 'announcement', channel_ids: data.channel_ids, payload: data.payload, mention: data.mention,
      run_at: runAt, repeat_minutes: data.repeat_minutes, announcement_id: ann.id, created_by: req.actor.id,
    });
    return res.status(201).json(announcements.find(req.guild.id, ann.id));
  }
  const result = await messages.deliverAnnouncement(req.guild, ann);
  return res.status(201).json({ ...announcements.find(req.guild.id, ann.id), delivery: result });
}

module.exports = { list, get, create };
