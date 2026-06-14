type Level = 'debug' | 'info' | 'warn' | 'error';
const LEVELS: Record<Level, number> = { debug: 10, info: 20, warn: 30, error: 40 };
const min = LEVELS[(process.env.LOG_LEVEL as Level) || 'info'] ?? 20;

function emit(level: Level, msg: string, extra?: object) {
  if (LEVELS[level] < min) return;
  const line = { t: new Date().toISOString(), level, msg, ...extra };
  // eslint-disable-next-line no-console
  (level === 'error' ? console.error : console.log)(JSON.stringify(line));
}

export const logger = {
  debug: (m: string, e?: object) => emit('debug', m, e),
  info: (m: string, e?: object) => emit('info', m, e),
  warn: (m: string, e?: object) => emit('warn', m, e),
  error: (m: string, e?: object) => emit('error', m, e),
};
