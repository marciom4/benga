'use strict';

const config = require('./config');
const database = require('./database');
const logger = require('./utils/logger')('main');

async function main() {
  const problems = config.validate();
  if (problems.length) {
    logger.error('Configuração inválida. Verifique o arquivo .env:');
    for (const p of problems) logger.error(` • ${p}`);
    process.exit(1);
  }

  database.init(config.storage.databasePath);
  logger.info(`Banco de dados: ${config.storage.databasePath}`);

  const stats = require('./services/statsService');
  const { createClient } = require('./bot/client');
  const scheduler = require('./systems/scheduler');

  stats.start();
  const client = createClient();
  let web = null;
  if (config.web.enabled) {
    const { createServer } = require('./dashboard/server');
    web = createServer(client);
    await web.listen();
  } else {
    logger.info('Painel web desativado (DASHBOARD_ENABLED=false): executando somente o bot.');
  }
  await client.login(config.discord.token);

  let shuttingDown = false;
  const shutdown = async (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info(`Recebido ${signal}, encerrando...`);
    scheduler.stop();
    stats.stop();
    web?.io.close();
    web?.server.close();
    await client.destroy().catch(() => null);
    database.close();
    process.exit(0);
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

process.on('unhandledRejection', (err) => logger.error('Promise rejeitada sem tratamento', err));
process.on('uncaughtException', (err) => logger.error('Exceção não capturada', err));

main().catch((err) => {
  logger.error('Falha ao iniciar', err);
  process.exit(1);
});
