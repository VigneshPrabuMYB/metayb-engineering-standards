// The one database client (DATA-AND-DATABASE.md). Prisma 7 with the node-postgres driver adapter.
// It connects on the first query, so the app (and tests that need no database) start without PostgreSQL.
// Features never use it in routes or services: only their repository does, through ScopedAccess.

import { PrismaPg } from '@prisma/adapter-pg';
import type { AppConfig } from '../config/config.js';
import { PrismaClient } from '../../generated/prisma/client.js';

export type Database = PrismaClient;

export function createDatabase(config: AppConfig): Database {
  return new PrismaClient({ adapter: new PrismaPg({ connectionString: config.databaseUrl }), errorFormat: 'minimal' });
}
