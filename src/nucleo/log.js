import pino from 'pino';

const enProduccion = process.env.NODE_ENV === 'production';

export const log = pino({
  level: process.env.LOG_LEVEL || 'info',
  ...(enProduccion
    ? {}
    : { transport: { target: 'pino-pretty', options: { translateTime: 'HH:MM:ss', ignore: 'pid,hostname' } } }),
});
