// The one database client (DATA-AND-DATABASE.md). Prisma 7 with the node-postgres driver adapter.
// It connects on the first query, so the app (and tests that need no database) start without PostgreSQL.
// Features never use it in controllers or services: only their repository does, through ScopedAccess.

import { Injectable, type OnModuleDestroy } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { AppConfig } from '../config/config';
import { PrismaClient } from '../../generated/prisma/client';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleDestroy {
  constructor(config: AppConfig) {
    super({
      adapter: new PrismaPg({ connectionString: config.databaseUrl }),
      errorFormat: 'minimal',
    });
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
