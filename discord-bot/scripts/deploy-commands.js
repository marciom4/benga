'use strict';

// Registers slash commands without starting the bot: npm run deploy
const config = require('../src/config');

const problems = config.validate({ requireWeb: false });
if (problems.length) {
  console.error(problems.join('\n'));
  process.exit(1);
}

require('../src/database').init(config.storage.databasePath);
const { deployCommands } = require('../src/handlers/commandHandler');

deployCommands()
  .then((n) => {
    console.log(`✔ ${n} comandos registrados.`);
    process.exit(0);
  })
  .catch((err) => {
    console.error('Falha ao registrar comandos:', err);
    process.exit(1);
  });
