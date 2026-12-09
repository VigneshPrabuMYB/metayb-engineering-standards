// The one logger (guidelines/LOGGING-AND-PII.md): JSON lines via pino, every entry redacted,
// every entry tagged with the request ID. `audit` is a separate channel for audit records.

import { Injectable, type LoggerService } from '@nestjs/common';
import pino, { type DestinationStream, type Logger } from 'pino';
import { redact } from './redact';
import { currentRequestId } from './request-context';

export type LogLevel = 'fatal' | 'error' | 'warn' | 'info' | 'debug' | 'trace' | 'silent';
export type LogFields = Record<string, unknown>;

export function createPinoLogger(level: LogLevel, destination?: DestinationStream): Logger {
  return pino(
    {
      level,
      base: undefined,
      timestamp: pino.stdTimeFunctions.isoTime,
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

@Injectable()
export class AppLogger implements LoggerService {
  constructor(private readonly pinoLogger: Logger) {}

  /** A logger for one area, e.g. logger.child('notes'). */
  child(context: string): AppLogger {
    return new AppLogger(this.pinoLogger.child({ context }));
  }

  info(message: string, fields: LogFields = {}): void {
    this.pinoLogger.info(fields, message);
  }

  warn(message: string, fields: LogFields = {}): void {
    this.pinoLogger.warn(fields, message);
  }

  error(message: string, fields: LogFields | string = {}): void {
    this.pinoLogger.error(typeof fields === 'string' ? { trace: '[omitted]' } : fields, message);
  }

  debug(message: string, fields: LogFields = {}): void {
    this.pinoLogger.debug(fields, message);
  }

  /** Nest's own messages (startup, routes) arrive here. */
  log(message: string, context?: string): void {
    this.pinoLogger.info({ context }, message);
  }

  verbose(message: string, context?: string): void {
    this.pinoLogger.trace({ context }, message);
  }
}

/** Audit channel: who did what to which record. Never contains record contents. */
@Injectable()
export class AuditLogger {
  private readonly channel: Logger;

  constructor(pinoLogger: Logger) {
    this.channel = pinoLogger.child({ channel: 'audit' });
  }

  record(event: string, fields: LogFields): void {
    this.channel.info({ event, ...fields }, event);
  }
}
