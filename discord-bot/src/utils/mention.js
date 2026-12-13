'use strict';

/**
 * Menção de quem fez uma ação. Ações do painel feitas pelo login com senha (dono ou cliente)
 * não têm usuário do Discord: nesses casos mostra o nome em negrito em vez de <@id>.
 */
const isUserId = (id) => /^\d{15,25}$/.test(String(id || ''));
const mention = (who) => (isUserId(who?.id) ? `<@${who.id}>` : `**${who?.tag || who?.username || 'Painel'}**`);
const mentionWithTag = (who) => (isUserId(who?.id) ? `<@${who.id}> (${who.tag})` : `**${who?.tag || 'Painel'}**`);

module.exports = { isUserId, mention, mentionWithTag };
