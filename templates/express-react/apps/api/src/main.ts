import { createApp } from './app.js';
import { loadConfig } from './core/index.js';

const SHUTDOWN_GRACE_MS = 10_000;

function start(): void {
  const config = loadConfig();
  const { app, services, close } = createApp(config);
  const server = app.listen(config.port, () =>
    services.logger.info('app started', { port: config.port, env: config.nodeEnv }),
  );

  const stop = (signal: string) => {
    services.logger.info('app stopping', { signal });
    setTimeout(() => process.exit(1), SHUTDOWN_GRACE_MS).unref();
    server.close(() => void close().finally(() => process.exit(0)));
  };
  process.once('SIGTERM', () => stop('SIGTERM'));
  process.once('SIGINT', () => stop('SIGINT'));
}

start();
