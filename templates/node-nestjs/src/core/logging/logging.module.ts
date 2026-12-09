import { Global, Module } from '@nestjs/common';
import type { Logger } from 'pino';
import { AppConfig } from '../config/config';
import { AppLogger, AuditLogger, createPinoLogger } from './logger';

export const PINO = Symbol('PINO');

@Global()
@Module({
  providers: [
    { provide: PINO, useFactory: (config: AppConfig) => createPinoLogger(config.logLevel), inject: [AppConfig] },
    { provide: AppLogger, useFactory: (pinoLogger: Logger) => new AppLogger(pinoLogger), inject: [PINO] },
    { provide: AuditLogger, useFactory: (pinoLogger: Logger) => new AuditLogger(pinoLogger), inject: [PINO] },
  ],
  exports: [AppLogger, AuditLogger],
})
export class LoggingModule {}
