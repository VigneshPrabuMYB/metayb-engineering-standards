// The ONLY code that reads the environment (AGENTS.md rule 3). Validated once at startup: the app
// refuses to start with a missing or invalid value, and the error names the variable, never its
// value. Every variable is listed in env.example.

import { z } from 'zod';
import { type ProjectSettings, projectEnv as defaultProjectEnv } from './project.js';

const LOG_LEVELS = ['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'] as const;
export type LogLevel = (typeof LOG_LEVELS)[number];

const int = (min: number, max: number) => z.coerce.number().int().min(min).max(max);
const url = z.url({ protocol: /^https?$/ });
const list = z
  .string()
  .default('')
  .transform((value) =>
    value
      .split(',')
      .map((v) => v.trim())
      .filter(Boolean),
  );

const Env = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: int(1, 65535).default(3000),
  LOG_LEVEL: z.enum(LOG_LEVELS).default('info'),
  DATABASE_URL: z.string().regex(/^postgres(ql)?:\/\//),
  AUTH_ISSUER: url,
  AUTH_AUDIENCE: z.string().min(1),
  AUTH_JWKS_URI: url.optional(),
  AUTH_ROLES_CLAIM: z.string().min(1).default('roles'),
  // The stable user ID claim: oid with Entra ID, sub elsewhere. Never email (decided 2026-12-14).
  AUTH_USER_ID_CLAIM: z
    .string()
    .regex(/^[a-z_]+$/)
    .refine((claim) => !claim.includes('email'))
    .default('oid'),
  CORS_ORIGINS: list,
  BODY_LIMIT: z
    .string()
    .regex(/^\d+(kb|mb)$/)
    .default('100kb'),
  RATE_LIMIT_PER_MINUTE: int(1, 1_000_000).default(120),
  // How many proxies in front of the app set X-Forwarded-For. 0 = trust none (decided 2026-12-14).
  TRUST_PROXY_HOPS: z.string().regex(/^\d+$/).default('0').transform(Number).pipe(z.number().int().min(0).max(10)),
  HTTP_ALLOWED_HOSTS: list,
  HTTP_TIMEOUT_MS: int(100, 60_000).default(5000),
});

export interface AppConfig {
  readonly nodeEnv: 'development' | 'test' | 'production';
  readonly isProduction: boolean;
  readonly port: number;
  readonly logLevel: LogLevel;
  readonly databaseUrl: string;
  readonly auth: { issuer: string; audience: string; jwksUri?: string; rolesClaim: string; userIdClaim: string };
  readonly security: { corsOrigins: string[]; bodyLimit: string; rateLimitPerMinute: number; trustProxyHops: number };
  readonly http: { allowedHosts: string[]; timeoutMs: number };
  /** The project's own variables, declared in config/project.ts. */
  readonly project: Readonly<ProjectSettings>;
}

export class ConfigError extends Error {}

const freeze = <T extends object>(value: T): Readonly<T> => Object.freeze(value);

const issueNames = (result: { success: boolean; error?: z.ZodError }): string[] =>
  result.error ? result.error.issues.map((issue) => String(issue.path[0])) : [];

/**
 * Validates the given environment (default: process.env) against the core variables and the
 * project's own (config/project.ts), and returns frozen settings.
 */
export function loadConfig(
  source: Record<string, string | undefined> = process.env,
  projectEnv: z.ZodObject = defaultProjectEnv,
): AppConfig {
  const clashes = Object.keys(projectEnv.shape).filter((name) => name in Env.shape);
  if (clashes.length > 0) {
    throw new ConfigError(`${clashes.join(', ')} is a core setting: rename it in src/core/config/project.ts.`);
  }
  const defined = Object.fromEntries(Object.entries(source).filter(([, v]) => v !== undefined && v !== ''));
  const parsed = Env.safeParse(defined);
  const project = projectEnv.safeParse(defined);
  if (!parsed.success || !project.success) {
    const names = [...new Set([...issueNames(parsed), ...issueNames(project)])].sort();
    throw new ConfigError(`Invalid or missing environment variables: ${names.join(', ')}. See env.example.`);
  }
  const env = parsed.data;
  return freeze({
    nodeEnv: env.NODE_ENV,
    isProduction: env.NODE_ENV === 'production',
    port: env.PORT,
    logLevel: env.LOG_LEVEL,
    databaseUrl: env.DATABASE_URL,
    auth: freeze({
      issuer: env.AUTH_ISSUER.replace(/\/$/, ''),
      audience: env.AUTH_AUDIENCE,
      ...(env.AUTH_JWKS_URI ? { jwksUri: env.AUTH_JWKS_URI } : {}),
      rolesClaim: env.AUTH_ROLES_CLAIM,
      userIdClaim: env.AUTH_USER_ID_CLAIM,
    }),
    security: freeze({
      corsOrigins: env.CORS_ORIGINS,
      bodyLimit: env.BODY_LIMIT,
      rateLimitPerMinute: env.RATE_LIMIT_PER_MINUTE,
      trustProxyHops: env.TRUST_PROXY_HOPS,
    }),
    http: freeze({ allowedHosts: env.HTTP_ALLOWED_HOSTS, timeoutMs: env.HTTP_TIMEOUT_MS }),
    project: freeze(project.data as ProjectSettings),
  });
}
