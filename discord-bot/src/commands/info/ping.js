'use strict';

const { quick } = require('../../utils/messageBuilder');

module.exports = {
  name: 'ping',
  description: 'Mostra a latência do bot',
  descriptionEn: 'Shows bot latency',
  options: [],
  async execute(ctx) {
    const start = Date.now();
    await ctx.defer(true);
    await ctx.reply({ embeds: [quick.info(`🏓 Gateway: **${ctx.client.ws.ping}ms** • API: **${Date.now() - start}ms**`)] }, { ephemeral: true });
  },
};
