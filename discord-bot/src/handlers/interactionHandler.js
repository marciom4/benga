'use strict';

const { MessageFlags } = require('discord.js');
const tickets = require('../systems/tickets');
const central = require('../systems/ticketCentral');
const store = require('../systems/store');
const registration = require('../systems/registration');
const forms = require('../systems/forms');
const suggestions = require('../systems/suggestions');
const roles = require('../systems/roles');
const commandHandler = require('./commandHandler');
const { quick } = require('../utils/messageBuilder');
const { t } = require('../utils/i18n');
const logger = require('../utils/logger')('interactions');

/**
 * Component / modal routes. Key = "<prefix>:<action>", handler receives (interaction, ...args).
 * Custom IDs follow the format prefix:action:arg1:arg2.
 */
const routes = {
  // Tickets
  'tk:open': (i, categoryId) => tickets.handleOpenRequest(i, categoryId),
  'tk:select': (i) => tickets.handleOpenRequest(i, i.values[0]),
  'tk:form': (i, categoryId) => tickets.handleFormSubmit(i, categoryId),
  'tk:close': (i) => tickets.handleCloseButton(i),
  'tk:closeform': (i) => tickets.handleCloseSubmit(i),
  'tk:claim': (i) => tickets.handleClaim(i),
  'tk:add': (i) => tickets.handleMemberPrompt(i, 'add'),
  'tk:remove': (i) => tickets.handleMemberPrompt(i, 'remove'),
  'tk:addsel': (i) => tickets.handleMemberSelect(i, 'add'),
  'tk:removesel': (i) => tickets.handleMemberSelect(i, 'remove'),
  'tk:rate': (i, id, stars) => tickets.handleRateButton(i, id, stars),
  'tk:ratec': (i, id, stars) => tickets.handleRateSubmit(i, id, stars),
  'tk:leave': (i) => central.handleLeave(i),
  'tk:leaveok': (i) => central.handleLeaveConfirm(i),
  'tk:dmhelp': (i) => central.handleDmHelp(i),
  'tk:callmember': (i) => central.handleCallMember(i),
  'tk:callstaff': (i) => central.handleCallStaff(i),
  'tk:greet': (i) => central.handleGreet(i),
  'tk:quick': (i) => central.handleQuick(i),
  'tk:transfer': (i) => central.handleTransfer(i),
  'tk:transfersel': (i) => central.handleTransferSelect(i),
  'tk:move': (i) => central.handleMove(i),
  'tk:movesel': (i) => central.handleMoveSelect(i),
  'tk:rename': (i) => central.handleRename(i),
  'tk:renameform': (i) => central.handleRenameSubmit(i),
  // Loja
  'lj:pick': (i) => store.handlePick(i),
  // Entrega do bot DRN
  'bd:form': (i, id) => require('../systems/botDelivery').handleForm(i, id),
  'bd:submit': (i, id) => require('../systems/botDelivery').handleSubmit(i, id),
  'bd:here': (i, id) => require('../systems/botDelivery').handleHere(i, id),
  'bd:heresub': (i, id) => require('../systems/botDelivery').handleHereSubmit(i, id),
  'lj:qty': (i, idx) => store.handleQtySubmit(i, idx),
  'lj:proof': (i) => store.handleProof(i),
  'lj:proofform': (i) => store.handleProofSubmit(i),
  'lj:paid': (i, id) => store.handleDecision(i, id, 'paid'),
  'lj:deliver': (i, id) => store.handleDecision(i, id, 'delivered'),
  'lj:cancel': (i, id) => store.handleDecision(i, id, 'cancelled'),
  'lj:check': (i, id) => store.handlePixButton(i, 'check', id),
  'lj:code': (i, id) => store.handlePixButton(i, 'code', id),
  'lj:newpix': (i, id) => store.handlePixButton(i, 'newpix', id),
  // Registration
  'rg:start': (i) => registration.handleStart(i),
  'rg:next': (i, page) => registration.handleNext(i, page),
  'rg:form': (i, page) => registration.handleFormSubmit(i, page),
  'rg:approve': (i, id) => registration.handleApprove(i, id),
  'rg:reject': (i, id) => registration.handleRejectButton(i, id),
  'rg:rejectform': (i, id) => registration.handleRejectSubmit(i, id),
  // Forms
  'fm:open': (i, formId) => forms.handleOpen(i, formId),
  'fm:submit': (i, formId) => forms.handleSubmit(i, formId),
  'fm:approve': (i, id) => forms.handleApprove(i, id),
  'fm:reject': (i, id) => forms.handleRejectButton(i, id),
  'fm:rejectform': (i, id) => forms.handleRejectSubmit(i, id),
  // Suggestions
  'sg:new': (i, anon) => suggestions.handleNew(i, anon),
  'sg:form': (i, anon) => suggestions.handleFormSubmit(i, anon),
  'sg:up': (i, id) => suggestions.handleVote(i, id, 'up'),
  'sg:down': (i, id) => suggestions.handleVote(i, id, 'down'),
  'sg:decide': (i, id, status) => suggestions.handleDecideButton(i, id, status),
  'sg:decideform': (i, id, status) => suggestions.handleDecideSubmit(i, id, status),
  // Sorteios
  'gw:join': (i, id) => require('../systems/giveaways').handleJoin(i, id),
  // Verificação (captcha)
  'vf:start': (i) => require('../systems/verification').handleStart(i),
  'vf:answer': (i) => require('../systems/verification').handleAnswerButton(i),
  'vf:submit': (i) => require('../systems/verification').handleSubmit(i),
  // Whitelist
  'wl:start': (i) => require('../systems/whitelist').handleStart(i),
  'wl:cancel': (i) => require('../systems/whitelist').handleCancel(i),
  'wl:pick': (i, step) => require('../systems/whitelist').handlePick(i, step),
  'wl:ask': (i, step) => require('../systems/whitelist').handleAsk(i, step),
  'wl:text': (i, step) => require('../systems/whitelist').handleText(i, step),
  'wl:approve': (i, id) => require('../systems/whitelist').handleApprove(i, id),
  'wl:reject': (i, id) => require('../systems/whitelist').handleRejectButton(i, id),
  'wl:rejectform': (i, id) => require('../systems/whitelist').handleRejectSubmit(i, id),
  // Farm
  'fa:open': (i) => require('../systems/farm').handleOpen(i),
  'fa:reg': (i) => require('../systems/farm').handleRegister(i),
  'fa:refresh': (i) => require('../systems/farm').handleRefresh(i),
  'fa:submit': (i, userId) => require('../systems/farm').handleSubmit(i, userId),
  'fa:ok': (i, id) => require('../systems/farm').handleDecide(i, id, true),
  'fa:no': (i, id) => require('../systems/farm').handleDecide(i, id, false),
  // Ações
  'ac:new': (i) => require('../systems/actions').handleNew(i),
  'ac:size': (i, size) => require('../systems/actions').handleSize(i, size),
  'ac:create': (i, size) => require('../systems/actions').handleCreate(i, size),
  'ac:join': (i, id) => require('../systems/actions').handleJoin(i, id),
  'ac:win': (i, id) => require('../systems/actions').handleFinish(i, id, 'won'),
  'ac:lose': (i, id) => require('../systems/actions').handleFinish(i, id, 'lost'),
  'ac:cancel': (i, id) => require('../systems/actions').handleFinish(i, id, 'cancelled'),
  // Baú
  'bau:in': (i) => require('../systems/chest').handleIn(i),
  'bau:out': (i) => require('../systems/chest').handleOut(i),
  'bau:hist': (i) => require('../systems/chest').handleHistory(i),
  'bau:inform': (i) => require('../systems/chest').handleSubmit(i, 'in'),
  'bau:outform': (i) => require('../systems/chest').handleSubmit(i, 'out'),
  // Vendas
  'vd:new': (i) => require('../systems/sales').handleNew(i),
  'vd:form': (i) => require('../systems/sales').handleSubmit(i),
  'vd:mine': (i) => require('../systems/sales').handleMine(i),
  'vd:cancel': (i, id) => require('../systems/sales').handleCancel(i, id),
  // Enquetes, eventos, bate-ponto e avaliações
  'pl:v': (i, id, opt) => require('../systems/polls').handleVote(i, id, opt),
  'ev:yes': (i, id) => require('../systems/events').handleRsvp(i, 'yes', id),
  'ev:maybe': (i, id) => require('../systems/events').handleRsvp(i, 'maybe', id),
  'ev:no': (i, id) => require('../systems/events').handleRsvp(i, 'no', id),
  'pt:in': (i) => require('../systems/duty').handleIn(i),
  'pt:out': (i) => require('../systems/duty').handleOut(i),
  'pt:me': (i) => require('../systems/duty').handleMe(i),
  'rv:new': (i) => require('../systems/reviews').openModal(i),
  'rv:form': (i) => require('../systems/reviews').handleSubmit(i),
  // Role panels
  'rp:sel': (i, panelId) => roles.handleSelect(i, panelId),
};

// Interactions that are valid outside a guild (DMs).
const DM_ALLOWED = new Set(['tk:rate', 'tk:ratec', 'bd:form', 'bd:submit', 'bd:here', 'bd:heresub']);

async function handle(interaction) {
  if (interaction.isChatInputCommand()) return commandHandler.handleSlash(interaction);
  if (!interaction.isButton() && !interaction.isAnySelectMenu() && !interaction.isModalSubmit()) return;

  const [prefix, action, ...args] = interaction.customId.split(':');
  let key = `${prefix}:${action}`;
  let handler = routes[key];
  let handlerArgs = args;
  if (!handler && prefix === 'rp' && interaction.isButton()) {
    key = 'rp:button';
    handler = (i, panelId, roleId) => roles.handleButton(i, panelId, roleId);
    handlerArgs = [action, ...args];
  }
  if (!handler) return; // not ours (e.g. collectors)
  if (!interaction.inGuild() && !DM_ALLOWED.has(key)) return;

  try {
    await handler(interaction, ...handlerArgs);
  } catch (err) {
    logger.error(`Erro na interação ${interaction.customId}`, err);
    const payload = { embeds: [quick.error(t(interaction.guildId, 'cmd.error', { error: err.message }))], flags: MessageFlags.Ephemeral };
    if (interaction.deferred || interaction.replied) await interaction.followUp(payload).catch(() => null);
    else await interaction.reply(payload).catch(() => null);
  }
}

module.exports = { handle, routes };
