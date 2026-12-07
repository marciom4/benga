'use strict';

const config = require('../config');

const LEVELS = { error: 0, warn: 1, info: 2, debug: 3 };
const COLORS = { error: '\x1b[31m', warn: '\x1b[33m', info: '\x1b[36m', debug: '\x1b[90m' };
const RESET = '\x1b[0m';
const current = LEVELS[config.logLevel] ?? LEVELS.info;

function format(level, scope, args) {
  const time = new Date().toISOString();
  const parts = args.map((a) => {
    if (a instanceof Error) return a.stack || a.message;
    if (typeof a === 'object') {
      try {
        return JSON.stringify(a);
      } catch {
        return String(a);
      }
    }
    return String(a);
  });
  const color = process.stdout.isTTY ? COLORS[level] : '';
  const reset = process.stdout.isTTY ? RESET : '';
  return `${color}${time} ${level.toUpperCase().padEnd(5)}${reset} [${scope}] ${parts.join(' ')}`;
}

function createLogger(scope = 'app') {
  const log = (level) => (...args) => {
    if (LEVELS[level] > current) return;
    const line = format(level, scope, args);
    if (level === 'error') console.error(line);
    else if (level === 'warn') console.warn(line);
    else console.log(line);
  };
  return { error: log('error'), warn: log('warn'), info: log('info'), debug: log('debug'), child: (s) => createLogger(`${scope}:${s}`) };
}

module.exports = createLogger;
module.exports.createLogger = createLogger;
