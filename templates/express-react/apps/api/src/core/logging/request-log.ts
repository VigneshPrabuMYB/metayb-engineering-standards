// One log line per request (pino-http): method, path without the query string, status, duration and
// the request ID. Bodies, headers and query strings are never logged.

import type { RequestHandler } from 'express';
import { pinoHttp } from 'pino-http';
import type { Logger } from './logger.js';
import { currentRequestId } from './request-context.js';

export function requestLog(logger: Logger): RequestHandler {
  return pinoHttp({
    logger: logger.pino.child({ context: 'http' }),
    genReqId: (req) => currentRequestId() ?? String(req.id ?? ''),
    quietReqLogger: true,
    customLogLevel: (_req, res, err) =>
      err || res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info',
    customSuccessMessage: () => 'request finished',
    customErrorMessage: () => 'request failed',
    serializers: {
      req: (req: { method?: string; url?: string }) => ({ method: req.method, path: (req.url ?? '').split('?')[0] }),
      res: (res: { statusCode?: number }) => ({ status: res.statusCode }),
      err: () => undefined, // the error handler logs errors once, with their errorId
    },
  });
}
