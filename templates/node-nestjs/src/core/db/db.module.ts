import { Global, Module } from '@nestjs/common';
import { PrismaService } from './prisma.service';
import { ScopedAccess } from './scoped-access';

@Global()
@Module({ providers: [PrismaService, ScopedAccess], exports: [PrismaService, ScopedAccess] })
export class DbModule {}
