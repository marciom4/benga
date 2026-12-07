'use strict';

const lock = require('./lock');

module.exports = {
  ...lock,
  name: 'unlock',
  description: 'Desbloqueia o envio de mensagens em um canal',
  descriptionEn: 'Unlocks a channel',
  execute: (ctx) => lock.setLock(ctx, false),
};
