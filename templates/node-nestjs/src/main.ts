import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import { configureApp } from './app.setup';
import { AppConfig, AppLogger } from './core';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bufferLogs: true });
  await configureApp(app);
  const config = app.get(AppConfig);
  await app.listen(config.port);
  app.get(AppLogger).info('app started', { port: config.port, env: config.nodeEnv });
}

void bootstrap();
