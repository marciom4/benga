'use strict';

const express = require('express');
const { asyncHandler: h } = require('../utils/httpError');
const { requireModule: mod, requireFull } = require('../dashboard/middleware/guildAccess');
const { actionLimiter } = require('../dashboard/middleware/rateLimits');
const guilds = require('../controllers/guildsController');
const settings = require('../controllers/settingsController');
const tickets = require('../controllers/ticketsController');
const messages = require('../controllers/messagesController');
const autoMessages = require('../controllers/autoMessagesController');
const announcements = require('../controllers/announcementsController');
const registration = require('../controllers/registrationController');
const forms = require('../controllers/formsController');
const moderation = require('../controllers/moderationController');
const logs = require('../controllers/logsController');
const roles = require('../controllers/rolesController');
const suggestions = require('../controllers/suggestionsController');
const permissions = require('../controllers/permissionsController');
const aiCtl = require('../controllers/aiController');
const protection = require('../controllers/protectionController');
const levelsCtl = require('../controllers/levelsController');
const giveawaysCtl = require('../controllers/giveawaysController');
const voiceCtl = require('../controllers/voiceController');
const whitelistCtl = require('../controllers/whitelistController');
const farmCtl = require('../controllers/farmController');
const chestCtl = require('../controllers/chestController');
const salesCtl = require('../controllers/salesController');
const storeCtl = require('../controllers/storeController');
const actionsCtl = require('../controllers/actionsController');
const fivemCtl = require('../controllers/fivemController');
const activityCtl = require('../controllers/activityController');
const communityCtl = require('../controllers/communityController');
const engageCtl = require('../controllers/engageController');

// Mounted at /api/guilds/:guildId (after loadGuild).
const router = express.Router({ mergeParams: true });

// Guild data
router.get('/', h(guilds.info));
router.get('/channels', h(guilds.channels));
router.get('/roles', h(guilds.roles));
router.get('/emojis', h(guilds.emojis));
router.get('/members', h(guilds.members));
router.get('/overview', mod('overview'), h(guilds.overview));

// Settings (per-module access is checked inside the controller)
router.get('/settings', h(settings.getAll));
router.get('/settings/:module', h(settings.getOne));
router.put('/settings/:module', h(settings.update));

// Tickets
router.get('/tickets', mod('tickets'), h(tickets.list));
router.get('/tickets/stats', mod('tickets'), h(tickets.stats));
router.get('/tickets/:ticketId', mod('tickets'), h(tickets.get));
router.get('/tickets/:ticketId/transcript', mod('tickets'), h(tickets.transcript));
router.post('/tickets/:ticketId/close', mod('tickets'), actionLimiter, h(tickets.close));
router.get('/ticket-panels', mod('tickets'), h(tickets.panels));
router.post('/ticket-panels', mod('tickets'), h(tickets.createPanel));
router.put('/ticket-panels/:panelId', mod('tickets'), h(tickets.updatePanel));
router.delete('/ticket-panels/:panelId', mod('tickets'), h(tickets.deletePanel));
router.post('/ticket-panels/:panelId/publish', mod('tickets'), actionLimiter, h(tickets.publishPanel));
router.post('/ticket-panels/:panelId/categories', mod('tickets'), h(tickets.createCategory));
router.put('/ticket-categories/:categoryId', mod('tickets'), h(tickets.updateCategory));
router.delete('/ticket-categories/:categoryId', mod('tickets'), h(tickets.deleteCategory));

// Inteligência artificial
router.get('/ai/stats', mod('ai'), h(aiCtl.stats));
router.get('/ai/events', mod('ai'), h(aiCtl.events));
router.post('/ai/test', mod('ai'), actionLimiter, h(aiCtl.test));

// Proteção (automod, anti-raid, anti-nuke, verificação)
router.get('/protection/status', mod('protection'), h(protection.status));
router.get('/protection/events', mod('protection'), h(protection.events));
router.post('/protection/raid/stop', mod('protection'), actionLimiter, h(protection.stopRaid));
router.post('/protection/lockdown', mod('protection'), actionLimiter, h(protection.lockdown));
router.post('/protection/preset', mod('protection'), actionLimiter, h(protection.preset));
router.post('/protection/automod/test', mod('protection'), h(protection.testAutomod));
router.post('/protection/verification/publish', mod('protection'), actionLimiter, h(protection.publishVerification));

// Níveis e sorteios
router.get('/levels/leaderboard', mod('levels'), h(levelsCtl.leaderboard));
router.post('/levels/adjust', mod('levels'), actionLimiter, h(levelsCtl.adjust));
router.post('/levels/reset', mod('levels'), requireFull, h(levelsCtl.resetAll));
router.get('/giveaways', mod('giveaways'), h(giveawaysCtl.list));
router.post('/giveaways', mod('giveaways'), actionLimiter, h(giveawaysCtl.create));
router.post('/giveaways/:giveawayId/end', mod('giveaways'), actionLimiter, h(giveawaysCtl.end));
router.post('/giveaways/:giveawayId/reroll', mod('giveaways'), actionLimiter, h(giveawaysCtl.reroll));
router.post('/giveaways/:giveawayId/cancel', mod('giveaways'), actionLimiter, h(giveawaysCtl.cancel));
router.get('/voice/status', mod('voice'), h(voiceCtl.status));
router.post('/voice/counters/refresh', mod('voice'), actionLimiter, h(voiceCtl.refreshCounters));
router.post('/voice/channels', mod('voice'), actionLimiter, h(voiceCtl.createChannel));
router.get('/voice/stay', mod('voice'), h(voiceCtl.stayStatus));
router.get('/whitelist/status', mod('whitelist'), h(whitelistCtl.status));
router.get('/whitelist/responses', mod('whitelist'), h(whitelistCtl.list));
router.post('/whitelist/responses/:responseId/decide', mod('whitelist'), actionLimiter, h(whitelistCtl.decide));
router.post('/whitelist/publish', mod('whitelist'), actionLimiter, h(whitelistCtl.publish));
router.get('/farm/status', mod('farm'), h(farmCtl.status));
router.get('/farm/entries', mod('farm'), h(farmCtl.list));
router.get('/farm/ranking', mod('farm'), h(farmCtl.ranking));
router.post('/farm/entries/:entryId/decide', mod('farm'), actionLimiter, h(farmCtl.decide));
router.post('/farm/publish', mod('farm'), actionLimiter, h(farmCtl.publish));
// Enquetes
router.get('/polls', mod('polls'), h(engageCtl.pollList));
router.post('/polls', mod('polls'), actionLimiter, h(engageCtl.pollCreate));
router.post('/polls/:id/close', mod('polls'), actionLimiter, h(engageCtl.pollClose));
router.delete('/polls/:id', mod('polls'), actionLimiter, h(engageCtl.pollRemove));
// Eventos
router.get('/events', mod('events'), h(engageCtl.eventList));
router.post('/events', mod('events'), actionLimiter, h(engageCtl.eventCreate));
router.get('/events/:id/attendees', mod('events'), h(engageCtl.eventAttendees));
router.post('/events/:id/close', mod('events'), actionLimiter, h(engageCtl.eventClose));
router.post('/events/:id/open', mod('events'), actionLimiter, h(engageCtl.eventOpen));
router.post('/events/:id/end', mod('events'), actionLimiter, h(engageCtl.eventEnd));
router.post('/events/:id/cancel', mod('events'), actionLimiter, h(engageCtl.eventCancel));
router.delete('/events/:id', mod('events'), actionLimiter, h(engageCtl.eventRemove));
// Equipes e bate-ponto
router.get('/teams', mod('teams'), h(engageCtl.teamsOverview));
router.get('/teams/history', mod('teams'), h(engageCtl.dutyHistory));
router.post('/teams', mod('teams'), actionLimiter, h(engageCtl.teamCreate));
router.put('/teams/:id', mod('teams'), actionLimiter, h(engageCtl.teamUpdate));
router.delete('/teams/:id', mod('teams'), actionLimiter, h(engageCtl.teamRemove));
router.post('/duty/out', mod('teams'), actionLimiter, h(engageCtl.dutyForceOut));
router.post('/duty/publish', mod('teams'), actionLimiter, h(engageCtl.dutyPublish));
// Avaliações
router.get('/reviews', mod('reviews'), h(engageCtl.reviewList));
router.delete('/reviews/:id', mod('reviews'), actionLimiter, h(engageCtl.reviewRemove));
router.post('/reviews/publish', mod('reviews'), actionLimiter, h(engageCtl.reviewPublish));
// Relatórios
router.get('/reports', mod('reports'), h(engageCtl.reportView));
router.get('/reports/csv', mod('reports'), h(engageCtl.reportCsv));
router.post('/reports/send', mod('reports'), actionLimiter, h(engageCtl.reportSend));
router.get('/chest', mod('chest'), h(chestCtl.overview));
router.get('/chest/moves', mod('chest'), h(chestCtl.moves));
router.post('/chest/move', mod('chest'), actionLimiter, h(chestCtl.move));
router.post('/chest/rename', mod('chest'), actionLimiter, h(chestCtl.rename));
router.post('/chest/remove', mod('chest'), actionLimiter, h(chestCtl.remove));
router.post('/chest/publish', mod('chest'), actionLimiter, h(chestCtl.publish));
router.get('/sales', mod('sales'), h(salesCtl.overview));
router.get('/sales/list', mod('sales'), h(salesCtl.list));
router.get('/sales/export', mod('sales'), h(salesCtl.exportCsv));
router.post('/sales', mod('sales'), actionLimiter, h(salesCtl.create));
router.post('/sales/:saleId/cancel', mod('sales'), actionLimiter, h(salesCtl.cancel));
router.post('/sales/publish', mod('sales'), actionLimiter, h(salesCtl.publish));
router.get('/store', mod('store'), h(storeCtl.overview));
router.get('/store/orders', mod('store'), h(storeCtl.list));
router.get('/store/export', mod('store'), h(storeCtl.exportCsv));
router.post('/store/orders/:orderId/decide', mod('store'), actionLimiter, h(storeCtl.decide));
router.post('/store/publish', mod('store'), actionLimiter, h(storeCtl.publish));
router.get('/store/pix', mod('store'), requireFull, h(storeCtl.pixStatus));
router.post('/store/pix', mod('store'), requireFull, actionLimiter, h(storeCtl.pixSave));
router.post('/store/pix/remove', mod('store'), requireFull, h(storeCtl.pixRemove));
router.get('/actions/status', mod('actions'), h(actionsCtl.status));
router.get('/actions/list', mod('actions'), h(actionsCtl.list));
router.get('/actions/:actionId', mod('actions'), h(actionsCtl.get));
router.post('/actions/:actionId/finish', mod('actions'), actionLimiter, h(actionsCtl.finish));
router.post('/actions/publish', mod('actions'), actionLimiter, h(actionsCtl.publish));
router.get('/fivem', mod('fivem'), h(fivemCtl.overview));
router.get('/fivem/token', mod('fivem'), requireFull, h(fivemCtl.token));
router.post('/fivem/token', mod('fivem'), requireFull, actionLimiter, h(fivemCtl.regenerate));
router.get('/fivem/script', mod('fivem'), requireFull, h(fivemCtl.download));
router.get('/fivem/links', mod('fivem'), h(fivemCtl.listLinks));
router.delete('/fivem/links/:discordId', mod('fivem'), requireFull, h(fivemCtl.removeLink));
router.post('/fivem/status/publish', mod('fivem'), actionLimiter, h(fivemCtl.publishStatus));
router.post('/voice/stay/apply', mod('voice'), actionLimiter, h(voiceCtl.stayApply));
router.get('/activity/summary', mod('activity'), h(activityCtl.summary));
router.get('/activity/voice', mod('activity'), h(activityCtl.voice));
router.get('/activity/invites', mod('activity'), h(activityCtl.invites));
router.get('/custom-commands', mod('customCommands'), h(communityCtl.listCommands));
router.post('/custom-commands', mod('customCommands'), actionLimiter, h(communityCtl.saveCommand));
router.delete('/custom-commands/:commandId', mod('customCommands'), actionLimiter, h(communityCtl.deleteCommand));
router.get('/feeds', mod('notifications'), h(communityCtl.listFeeds));
router.post('/feeds', mod('notifications'), actionLimiter, h(communityCtl.saveFeed));
router.delete('/feeds/:feedId', mod('notifications'), actionLimiter, h(communityCtl.deleteFeed));
router.post('/feeds/:feedId/test', mod('notifications'), actionLimiter, h(communityCtl.testFeed));
router.get('/community/birthdays', mod('community'), h(communityCtl.birthdaysList));
router.get('/community/economy', mod('community'), h(communityCtl.economyTop));
router.post('/community/economy/adjust', mod('community'), actionLimiter, h(communityCtl.economyAdjust));
router.post('/community/economy/reset', mod('community'), requireFull, h(communityCtl.economyReset));
router.get('/backups', mod('backups'), h(communityCtl.listBackups));
router.post('/backups', mod('backups'), requireFull, h(communityCtl.createBackup));
router.get('/backups/:backupId/preview', mod('backups'), h(communityCtl.previewBackup));
router.get('/backups/:backupId/download', mod('backups'), requireFull, h(communityCtl.downloadBackup));
router.post('/backups/:backupId/restore', mod('backups'), requireFull, h(communityCtl.restoreBackup));
router.delete('/backups/:backupId', mod('backups'), requireFull, h(communityCtl.deleteBackup));

// Message center
router.post('/messages/send', mod('messages'), actionLimiter, h(messages.send));
router.get('/messages/sent', mod('messages'), h(messages.listSent));
router.post('/messages/load', mod('messages'), h(messages.load));
router.put('/messages/:messageId', mod('messages'), actionLimiter, h(messages.edit));
router.delete('/messages/sent/:sentId', mod('messages'), actionLimiter, h(messages.deleteSent));
router.post('/messages/dm', mod('messages'), actionLimiter, h(messages.directMessage));
router.get('/templates', h((req, res) => {
  if (!req.access.modules.some((m) => ['messages', 'announcements'].includes(m))) return res.status(403).json({ error: 'Sem acesso.' });
  return messages.listTemplates(req, res);
}));
router.post('/templates', mod('messages'), h(messages.saveTemplate));
router.delete('/templates/:templateId', mod('messages'), h(messages.deleteTemplate));
router.get('/scheduled', mod('messages'), h(messages.listScheduled));
router.post('/scheduled', mod('messages'), h(messages.createScheduled));
router.delete('/scheduled/:jobId', mod('messages'), h(messages.cancelScheduled));
router.get('/auto-messages', mod('messages'), h(autoMessages.list));
router.post('/auto-messages', mod('messages'), h(autoMessages.save));
router.post('/auto-messages/:autoId/toggle', mod('messages'), h(autoMessages.toggle));
router.post('/auto-messages/:autoId/run', mod('messages'), actionLimiter, h(autoMessages.runNow));
router.delete('/auto-messages/:autoId', mod('messages'), h(autoMessages.remove));

// Announcements
router.get('/announcements', mod('announcements'), h(announcements.list));
router.get('/announcements/:announcementId', mod('announcements'), h(announcements.get));
router.post('/announcements', mod('announcements'), actionLimiter, h(announcements.create));

// Registration
router.get('/registration/questions', mod('registration'), h(registration.getQuestions));
router.put('/registration/questions', mod('registration'), h(registration.saveQuestions));
router.post('/registration/publish', mod('registration'), actionLimiter, h(registration.publish));
router.get('/registrations', mod('registration'), h(registration.list));
router.post('/registrations/:registrationId/decision', mod('registration'), actionLimiter, h(registration.decide));

// Forms
router.get('/forms', mod('forms'), h(forms.list));
router.post('/forms', mod('forms'), h(forms.save));
router.delete('/forms/:formId', mod('forms'), h(forms.remove));
router.post('/forms/:formId/publish', mod('forms'), actionLimiter, h(forms.publish));
router.get('/form-responses', mod('forms'), h(forms.listResponses));
router.post('/form-responses/:responseId/decision', mod('forms'), actionLimiter, h(forms.decide));
router.get('/set-recruiters', mod('forms'), h(forms.recruiters));
router.get('/absences', mod('forms'), h(forms.listAbsences));
router.post('/absences/:absenceId/end', mod('forms'), actionLimiter, h(forms.endAbsence));

// Moderation
router.get('/moderation/cases', mod('moderation'), h(moderation.listCases));
router.get('/moderation/warnings', mod('moderation'), h(moderation.listWarnings));
router.delete('/moderation/warnings/:warningId', mod('moderation'), h(moderation.removeWarning));
router.get('/moderation/users/:userId', mod('moderation'), h(moderation.userHistory));
router.post('/moderation/action', mod('moderation'), actionLimiter, h(moderation.action));

// Logs & audit
router.get('/logs', mod('logs'), h(logs.list));
router.get('/audit', mod('audit'), h(logs.auditList));

// Roles
router.get('/role-panels', mod('roles'), h(roles.listPanels));
router.post('/role-panels', mod('roles'), h(roles.savePanel));
router.delete('/role-panels/:panelId', mod('roles'), h(roles.deletePanel));
router.post('/role-panels/:panelId/publish', mod('roles'), actionLimiter, h(roles.publishPanel));
router.get('/temp-roles', mod('roles'), h(roles.listTemp));
router.post('/temp-roles', mod('roles'), actionLimiter, h(roles.giveTemp));
router.delete('/temp-roles/:recordId', mod('roles'), h(roles.removeTemp));

// Suggestions
router.get('/suggestions', mod('suggestions'), h(suggestions.list));
router.post('/suggestions/publish', mod('suggestions'), actionLimiter, h(suggestions.publish));
router.post('/suggestions/:suggestionId/decision', mod('suggestions'), actionLimiter, h(suggestions.decide));

// Panel permissions (full administrators only)
router.get('/permissions', requireFull, h(permissions.list));
router.put('/permissions', requireFull, h(permissions.save));
router.delete('/permissions/:roleId', requireFull, h(permissions.remove));

module.exports = router;
