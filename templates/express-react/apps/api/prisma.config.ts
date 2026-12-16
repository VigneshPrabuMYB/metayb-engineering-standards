// Prisma CLI settings (generate, migrate). The app reads DATABASE_URL through src/core/config.
// Locally, DATABASE_URL comes from .env (never committed; see env.example).

import { defineConfig } from 'prisma/config';

try {
  process.loadEnvFile();
} catch {
  // No .env file: use the environment as it is.
}

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: { url: process.env.DATABASE_URL ?? '' },
});
