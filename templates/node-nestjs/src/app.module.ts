import { Module } from '@nestjs/common';
import { AuthModule, ConfigModule, DbModule, HttpModule, LoggingModule, SecurityModule } from './core';
import { HealthController } from './health.controller';

// Order matters for global guards: SecurityModule (rate limit, CSRF) runs before AuthModule (login, policy).
@Module({
  imports: [ConfigModule, LoggingModule, SecurityModule, AuthModule, DbModule, HttpModule],
  controllers: [HealthController],
})
export class AppModule {}
