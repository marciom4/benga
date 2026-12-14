'use strict';

const { Events } = require('discord.js');
const logs = require('../systems/logs');
const tempVoice = require('../systems/tempVoice');

module.exports = {
  name: Events.VoiceStateUpdate,
  async execute(oldState, newState) {
    const guild = newState.guild || oldState.guild;
    const member = newState.member || oldState.member;
    if (member?.id === guild.members.me?.id) require('../systems/voiceStay').onOwnVoiceState(oldState, newState);
    if (oldState.channelId === newState.channelId) return; // mudo, câmera etc.
    await tempVoice.onVoiceState(oldState, newState).catch(() => null);
    if (!member || member.user.bot) return;
    const name = `**${member.displayName}** (${member.user.username})`;
    let entry;
    if (!oldState.channelId) entry = { title: '🔊 Entrou em call', summary: `${name} entrou em <#${newState.channelId}>` };
    else if (!newState.channelId) entry = { title: '🔇 Saiu da call', summary: `${name} saiu de <#${oldState.channelId}>` };
    else entry = { title: '🔁 Trocou de call', summary: `${name} foi de <#${oldState.channelId}> para <#${newState.channelId}>` };
    // Sai de uma sala temporária que acabou de ser apagada: o nome do canal some, então guarda o id.
    await logs.log(guild, 'voice', { ...entry, actorId: member.id, targetId: member.id, data: { from: oldState.channelId, to: newState.channelId } });
  },
};
