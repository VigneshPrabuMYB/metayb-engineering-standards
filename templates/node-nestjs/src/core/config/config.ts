// The ONLY code that reads the environment (guidelines STANDARDS.md rule 3). Validated once at
// startup: the app refuses to start with a missing or invalid value, and the error names the
// variable, never its value. Every variable is listed in env.example.

import { plainToInstance, Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, IsUrl, Matches, Max, Min, validateSync } from 'class-validator';
import type { LogLevel } from '../logging/logger';

const LOG_LEVELS = ['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'] as const;

class EnvVars {
  @IsIn(['development', 'test', 'production'])
  NODE_ENV = 'development';

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(65535)
  PORT: number = 3000;

  @IsIn(LOG_LEVELS)
  LOG_LEVEL: LogLevel = 'info';

  @Matches(/^postgres(ql)?:\/\//, { message: 'must be a postgres:// connection string' })
  DATABASE_URL!: string;

  @IsUrl({ require_tld: false, require_protocol: true })
  AUTH_ISSUER!: string;

  @IsString()
  AUTH_AUDIENCE!: string;

  @IsOptional()
  @IsUrl({ require_tld: false, require_protocol: true })
  AUTH_JWKS_URI?: string;

  @IsString()
  AUTH_ROLES_CLAIM = 'roles';

  @IsOptional()
  @IsString()
  CORS_ORIGINS?: string;

  @Matches(/^\d+(kb|mb)$/, { message: 'must look like 100kb or 1mb' })
  BODY_LIMIT = '100kb';

  @Type(() => Number)
  @IsInt()
  @Min(1)
  RATE_LIMIT_PER_MINUTE: number = 120;

  @IsIn(['true', 'false'])
  TRUST_PROXY = 'false';

  @IsOptional()
  @IsString()
  HTTP_ALLOWED_HOSTS?: string;

  @Type(() => Number)
  @IsInt()
  @Min(100)
  @Max(60000)
  HTTP_TIMEOUT_MS: number = 5000;
}

const list = (value?: string) =>
  (value ?? '')
    .split(',')
    .map((v) => v.trim())
    .filter(Boolean);

/** Typed, frozen settings. Inject AppConfig; never read process.env elsewhere. */
export class AppConfig {
  readonly nodeEnv: 'development' | 'test' | 'production';
  readonly isProduction: boolean;
  readonly port: number;
  readonly logLevel: LogLevel;
  readonly databaseUrl: string;
  readonly auth: { issuer: string; audience: string; jwksUri?: string; rolesClaim: string };
  readonly security: { corsOrigins: string[]; bodyLimit: string; rateLimitPerMinute: number; trustProxy: boolean };
  readonly http: { allowedHosts: string[]; timeoutMs: number };

  constructor(env: EnvVars) {
    this.nodeEnv = env.NODE_ENV as AppConfig['nodeEnv'];
    this.isProduction = this.nodeEnv === 'production';
    this.port = env.PORT;
    this.logLevel = env.LOG_LEVEL;
    this.databaseUrl = env.DATABASE_URL;
    this.auth = {
      issuer: env.AUTH_ISSUER.replace(/\/$/, ''),
      audience: env.AUTH_AUDIENCE,
      jwksUri: env.AUTH_JWKS_URI,
      rolesClaim: env.AUTH_ROLES_CLAIM,
    };
    this.security = {
      corsOrigins: list(env.CORS_ORIGINS),
      bodyLimit: env.BODY_LIMIT,
      rateLimitPerMinute: env.RATE_LIMIT_PER_MINUTE,
      trustProxy: env.TRUST_PROXY === 'true',
    };
    this.http = { allowedHosts: list(env.HTTP_ALLOWED_HOSTS), timeoutMs: env.HTTP_TIMEOUT_MS };
    Object.freeze(this);
  }
}

export class ConfigError extends Error {}

/** Validates the given environment (default: process.env) and returns the settings. */
export function loadConfig(source: NodeJS.ProcessEnv = process.env): AppConfig {
  const defined = Object.fromEntries(Object.entries(source).filter(([, v]) => v !== undefined && v !== ''));
  const env = plainToInstance(EnvVars, defined, { enableImplicitConversion: true, exposeDefaultValues: true });
  const errors = validateSync(env, { skipMissingProperties: false });
  if (errors.length > 0) {
    const names = errors.map((e) => e.property).sort();
    throw new ConfigError(`Invalid or missing environment variables: ${names.join(', ')}. See env.example.`);
  }
  return new AppConfig(env);
}
