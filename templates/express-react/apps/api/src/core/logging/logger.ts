// The one logger (guidelines/LOGGING-AND-PII.md): JSON lines via pino, every entry redacted,
// every entry tagged with the request ID. `audit` is a separate channel for audit records.

import { pino, stdTimeFunctions, type DestinationStream, type Logger as Pino } from 'pino';
import type { LogLevel } from '../config/config.js';
import { redact } from './redact.js';
import { currentRequestId } from './request-context.js';

export type LogFields = Record<string, unknown>;
/** Where log lines go (default: stdout). */
export type LogDestination = DestinationStream;

export function createPinoLogger(level: LogLevel, destination?: DestinationStream): Pino {
  return pino(
    {
      level,
      base: undefined,
      timestamp: stdTimeFunctions.isoTime,
      messageKey: 'message',
      formatters: {
        level: (label) => ({ level: label }),
        log: (fields) => redact(fields) as Record<string, unknown>,
      },
      mixin: () => {
        const requestId = currentRequestId();
        return requestId ? { requestId } : {};
      },
    },
    destination,
  );
}

export class Logger {
  constructor(readonly pino: Pino) {}

  /** A logger for one area, e.g. logger.child('notes'). */
  child(context: string): Logger {
    return new Logger(this.pino.child({ context }));
  }

  info(message: string, fields: LogFields = {}): void {
    this.pino.info(fields, message);
  }

  warn(message: string, fields: LogFields = {}): void {
    this.pino.warn(fields, message);
  }

  error(message: string, fields: LogFields = {}): void {
    this.pino.error(fields, message);
  }

  debug(message: string, fields: LogFields = {}): void {
    this.pino.debug(fields, message);
  }
}

/** Audit channel: who did what to which record. Never contains record contents. */
export class AuditLogger {
  private readonly channel: Pino;

  constructor(pinoLogger: Pino) {
    this.channel = pinoLogger.child({ channel: 'audit' });
  }

  record(event: string, fields: LogFields): void {
    this.channel.info({ event, ...fields }, event);
  }
}
