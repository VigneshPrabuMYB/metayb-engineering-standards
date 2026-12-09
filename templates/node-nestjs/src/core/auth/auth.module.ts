import { type DynamicModule, Global, Module } from '@nestjs/common';
import { APP_GUARD, DiscoveryModule } from '@nestjs/core';
import { AppConfig } from '../config/config';
import { AccessGuard } from './access.guard';
import { Authorizer, type Policy, PolicyRegistry } from './policy';
import { RouteCheck } from './route-check';
import { OidcJwtVerifier, TokenVerifier } from './token-verifier';

@Global()
@Module({
  imports: [DiscoveryModule],
  providers: [
    PolicyRegistry,
    Authorizer,
    RouteCheck,
    {
      provide: TokenVerifier,
      useFactory: (config: AppConfig) => new OidcJwtVerifier(config.auth),
      inject: [AppConfig],
    },
    { provide: APP_GUARD, useClass: AccessGuard },
  ],
  exports: [PolicyRegistry, Authorizer, RouteCheck, TokenVerifier],
})
export class AuthModule {}

/** A feature registers its policy: imports: [PolicyModule.forFeature(notesPolicy)]. */
@Module({})
export class PolicyModule {
  static forFeature(...policies: Policy[]): DynamicModule {
    return {
      module: PolicyModule,
      providers: [
        {
          provide: Symbol('metayb:policies'),
          useFactory: (registry: PolicyRegistry) => {
            for (const policy of policies) registry.add(policy);
            return policies.length;
          },
          inject: [PolicyRegistry],
        },
      ],
    };
  }
}
