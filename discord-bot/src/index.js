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

  // Antes de abrir o banco: se ele sumiu ou é mais antigo que a cópia da DM do dono, restaura a cópia.
  const cloudBackup = require('./services/cloudBackup');
  if (config.mode !== 'panel') await cloudBackup.restoreIfNeeded();

  database.init(config.storage.databasePath);
  logger.info(`Banco de dados: ${config.storage.databasePath}`);
  logger.info(`Versão do código: ${require('./config/version').label}`);

  // ── MODE=panel: only the web panel; the bot connects to it through the bridge ──
  if (config.mode === 'panel') {
    const { createServer } = require('./dashboard/server');
    const { createPanelBridge } = require('./bridge/panelBridge');
    const web = createServer(null, { bridge: createPanelBridge() });
    await web.listen();
    logger.info('Modo painel: aguardando a conexão do bot pela ponte.');
    registerShutdown(async () => {
      web.io.close();
      web.server.close();
    });
    return;
  }

  const stats = require('./services/statsService');
  const { createClient } = require('./bot/client');
  const scheduler = require('./systems/scheduler');

  stats.start();
  const client = createClient();
  let web = null;
  let bridge = null;
  if (config.mode === 'all') {
    const { createServer } = require('./dashboard/server');
    web = createServer(client);
    await web.listen();
  } else if (config.bridge.panelUrl) {
    const { startBotBridge } = require('./bridge/botBridge');
    bridge = startBotBridge(client);
    logger.info(`Modo bot: o painel fica em ${config.bridge.panelUrl} (conectando pela ponte).`);
  } else {
    logger.info('Modo bot: painel web desativado, executando somente o bot.');
  }
  await client.login(config.discord.token);

  // Bots extras conectados pelo dono no painel (rodam neste mesmo processo).
  const manager = require('./bot/manager');
  const registry = require('./bot/registry');
  await manager.startAll().catch((err) => logger.error('Falha ao iniciar bots extras', err));
  registry.markBooted();
  cloudBackup.start();

  registerShutdown(async () => {
    scheduler.stop();
    cloudBackup.stop();
    // Última cópia antes de desligar (no máximo 8 s, para não travar o desligamento).
    await Promise.race([cloudBackup.backupNow(), new Promise((r) => setTimeout(r, 8000))]).catch(() => null);
    await require('./bot/manager').stopAll().catch(() => null);
    stats.stop();
    bridge?.close();
    web?.io.close();
    web?.server.close();
    await client.destroy().catch(() => null);
  });
}

function registerShutdown(cleanup) {
  let shuttingDown = false;
  const shutdown = async (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info(`Recebido ${signal}, encerrando...`);
    await cleanup().catch(() => null);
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
