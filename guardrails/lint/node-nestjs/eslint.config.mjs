// Metayb ESLint config for node-nestjs (AGENTS.md rules 3, 4 and 6). Assembled from the standards.
//
// Each concern has ONE owner folder in src/core. Its libraries are banned everywhere else, by
// concern, naming every common package (PLAN R14), so swapping a library inside its src/core
// folder needs no change here. Disabling these rules inline is itself a lint error.

import js from '@eslint/js';
import comments from '@eslint-community/eslint-plugin-eslint-comments/configs';
import jest from 'eslint-plugin-jest';
import { defineConfig, globalIgnores } from 'eslint/config';
import tseslint from 'typescript-eslint';

/** @type {Record<string, { owner: string, what: string, packages: string[] }>} package entries are regex sources */
const CONCERNS = {
  auth: {
    owner: 'src/core/auth',
    what: 'Authentication, tokens and password hashing',
    packages: [
      'jsonwebtoken',
      'jose',
      'jwt-decode',
      'jws',
      'jwa',
      'jwks-rsa',
      'express-jwt',
      'passport',
      'passport-[^/]+',
      '@nestjs/passport',
      '@nestjs/jwt',
      'express-session',
      'cookie-session',
      'bcrypt',
      'bcryptjs',
      'argon2',
      '@node-rs/argon2',
      '@node-rs/bcrypt',
      'scrypt-js',
      'openid-client',
      'oidc-provider',
      'keycloak-connect',
      '@azure/msal-node',
      '@auth/[^/]+',
      'next-auth',
      'lucia',
      'better-auth',
    ],
  },
  security: {
    owner: 'src/core/security',
    what: 'Security headers, CORS, cookies, CSRF and rate limits',
    packages: [
      'helmet',
      'cors',
      'cookie-parser',
      'cookie',
      'csurf',
      'csrf',
      'csrf-csrf',
      'lusca',
      'hpp',
      'express-rate-limit',
      'express-slow-down',
      'rate-limiter-flexible',
      '@nestjs/throttler',
    ],
  },
  config: {
    owner: 'src/core/config',
    what: 'Environment and settings',
    packages: [
      'dotenv',
      'dotenv-[^/]+',
      '@nestjs/config',
      'env-var',
      'envalid',
      'convict',
      'config',
      '@t3-oss/env-[^/]+',
    ],
  },
  logging: {
    owner: 'src/core/logging',
    what: 'Logging',
    packages: [
      'pino',
      'pino-[^/]+',
      'nestjs-pino',
      'winston',
      'winston-[^/]+',
      'nest-winston',
      'bunyan',
      'log4js',
      'morgan',
      'loglevel',
      'signale',
      'tslog',
      'consola',
      'debug',
    ],
  },
  db: {
    owner: 'src/core/db (and the feature repository)',
    what: 'Database clients, drivers and ORMs',
    packages: [
      'pg',
      'pg-[^/]+',
      'postgres',
      'prisma',
      '@prisma/[^/]+',
      '(?:\\.{1,2}/)+(?:[^/]+/)*generated/prisma(?:/.*)?',
      'mysql',
      'mysql2',
      'mariadb',
      'sqlite3',
      'better-sqlite3',
      'mssql',
      'tedious',
      'oracledb',
      'mongodb',
      'mongoose',
      '@nestjs/mongoose',
      'typeorm',
      '@nestjs/typeorm',
      'sequelize',
      'sequelize-typescript',
      '@nestjs/sequelize',
      '@mikro-orm/[^/]+',
      'knex',
      'kysely',
      'drizzle-orm',
      'objection',
      'redis',
      'ioredis',
      '@redis/[^/]+',
    ],
  },
  http: {
    owner: 'src/core/http',
    what: 'Outbound HTTP and raw sockets',
    packages: [
      'axios',
      'got',
      'node-fetch',
      'undici',
      'superagent',
      'request',
      'request-promise(?:-native)?',
      'needle',
      'ky',
      'ofetch',
      'cross-fetch',
      'isomorphic-fetch',
      '@nestjs/axios',
      '(?:node:)?https?',
      '(?:node:)?http2',
      '(?:node:)?net',
      '(?:node:)?tls',
      '(?:node:)?dgram',
    ],
  },
};

const ALWAYS_BANNED = {
  group: ['child_process', 'node:child_process', 'vm', 'node:vm'],
  message: 'Running shell commands or dynamic code is not allowed in the app (command injection).',
};

const NEST_EXCEPTIONS = [
  'HttpException',
  'BadRequestException',
  'UnauthorizedException',
  'ForbiddenException',
  'NotFoundException',
  'ConflictException',
  'GoneException',
  'PayloadTooLargeException',
  'UnprocessableEntityException',
  'InternalServerErrorException',
  'NotImplementedException',
  'ServiceUnavailableException',
  'RequestTimeoutException',
  'MethodNotAllowedException',
  'NotAcceptableException',
  'PreconditionFailedException',
  'BadGatewayException',
  'GatewayTimeoutException',
  'ImATeapotException',
  'MisdirectedException',
  'HttpVersionNotSupportedException',
  'UnsupportedMediaTypeException',
];

const FEATURE_BANS = [
  {
    name: '@nestjs/common',
    importNames: ['Req', 'Res', 'Request', 'Response', 'Headers', 'Next'],
    message:
      'Features read input only through validated DTOs and decorators from src/core; headers and cookies belong to src/core/security.',
  },
  {
    name: '@nestjs/common',
    importNames: NEST_EXCEPTIONS,
    message: 'Throw the typed errors exported by src/core (ERROR-HANDLING.md).',
  },
  { name: 'express', message: 'Features never touch the raw request or response; use DTOs and src/core.' },
];

function importRule({ allow = [], feature = false } = {}) {
  const patterns = Object.entries(CONCERNS)
    .filter(([key]) => !allow.includes(key))
    .map(([, c]) => ({
      regex: `^(?:${c.packages.join('|')})(?:/.*)?$`,
      message: `${c.what} live only in ${c.owner} (AGENTS.md rule 3). Use what src/core/index.ts exports.`,
    }));
  patterns.push(ALWAYS_BANNED);
  return ['error', { paths: feature ? FEATURE_BANS : [], patterns }];
}

const FETCH_BAN = {
  name: 'fetch',
  message: 'Outbound HTTP lives only in src/core/http (allowlist, timeouts, no redirects). Inject HttpClient.',
};

const RESTRICTED_SYNTAX = [
  {
    selector: 'MemberExpression[property.name=/^\\$(queryRawUnsafe|executeRawUnsafe)$/]',
    message:
      'String-built SQL is not allowed (DATA-AND-DATABASE.md). Use the query builder or the $queryRaw`...` tagged template.',
  },
  {
    selector: "MemberExpression[object.name='Prisma'][property.name='raw']",
    message: 'Prisma.raw builds SQL from strings. Use Prisma.sql`...` with parameters.',
  },
];

// Rules that may never be switched off inline (decided 2026-12-09; exceptions log comes in M3).
const LOCKED_RULES = [
  'no-restricted-imports',
  'no-restricted-properties',
  'no-restricted-globals',
  'no-restricted-syntax',
  'no-console',
  'no-eval',
  'no-implied-eval',
  'no-new-func',
  'max-lines',
  'max-lines-per-function',
  'complexity',
  '@typescript-eslint/ban-ts-comment',
  '@typescript-eslint/no-explicit-any',
  'jest/no-disabled-tests',
  'jest/no-focused-tests',
  '@eslint-community/eslint-comments/*',
];

const TESTS = ['src/**/test/**/*.ts', 'src/**/*.spec.ts', 'test/**/*.ts'];

// Boundary tags (coding-standards/testing.md). App-level tests use only the app tags.
const APP_TAGS = ['auth', 'limits', 'errors', 'abuse'];
const TAGS = [
  ...APP_TAGS,
  'data-owner',
  'roles',
  'inputs',
  'edge-cases',
  'response',
  'db-schema',
  'integrations',
  'uploads',
  'audit',
  'pii',
];
const API_ID = '[a-z][a-z0-9-]*\\.[a-z][a-z0-9-]*'; // <feature>.<action>, e.g. notes.get
const OPERATION_TITLE = `^\\[${API_ID}\\]\\[(?:${TAGS.join('|')})\\] \\S`;
const APP_TITLE = `^\\[app\\]\\[(?:${APP_TAGS.join('|')})\\] \\S`;
// Only test names (it/test) are checked; describe titles are free-form.
const titleRule = (pattern, message) => ['error', { mustMatch: { it: [pattern, message], test: [pattern, message] } }];
const NODE_GLOBALS = {
  module: 'readonly',
  require: 'readonly',
  process: 'readonly',
  __dirname: 'readonly',
  console: 'readonly',
};

export default defineConfig([
  globalIgnores([
    'node_modules/',
    'dist/',
    'reports/',
    'coverage/',
    'src/generated/',
    'test-auth/',
    '.metayb/',
    '.agents/',
    '.claude/',
    '.cursor/',
    '.codex/',
  ]),
  { linterOptions: { reportUnusedDisableDirectives: 'error' } },
  js.configs.recommended,
  tseslint.configs.recommended,
  comments.recommended,
  {
    rules: {
      'no-eval': 'error',
      'no-implied-eval': 'error',
      'no-new-func': 'error',
      '@eslint-community/eslint-comments/no-restricted-disable': ['error', ...LOCKED_RULES],
      '@eslint-community/eslint-comments/no-unlimited-disable': 'error',
      '@eslint-community/eslint-comments/no-use': [
        'error',
        { allow: ['eslint-disable', 'eslint-disable-line', 'eslint-disable-next-line', 'eslint-enable'] },
      ],
    },
  },
  {
    files: ['**/*.{js,cjs}'],
    languageOptions: { sourceType: 'commonjs', globals: NODE_GLOBALS },
    rules: { '@typescript-eslint/no-require-imports': 'off' }, // CommonJS config files
  },
  { files: ['**/*.mjs'], languageOptions: { globals: NODE_GLOBALS } },

  // ---------- application code ----------
  {
    files: ['src/**/*.ts'],
    rules: {
      'no-restricted-imports': importRule(),
      'no-restricted-properties': [
        'error',
        {
          object: 'process',
          property: 'env',
          message: 'Read settings from AppConfig (src/core/config), never process.env.',
        },
      ],
      'no-restricted-globals': ['error', FETCH_BAN],
      'no-restricted-syntax': ['error', ...RESTRICTED_SYNTAX],
      'no-console': 'error',
      'max-lines': ['error', { max: 300, skipBlankLines: true, skipComments: true }],
      'max-lines-per-function': ['error', { max: 60, skipBlankLines: true, skipComments: true }],
      complexity: ['error', 10],
    },
  },
  {
    files: ['src/modules/**/*.ts', 'src/shared/**/*.ts'],
    rules: { 'no-restricted-imports': importRule({ feature: true }) },
  },
  {
    files: ['src/**/*.repository.ts'],
    rules: { 'no-restricted-imports': importRule({ feature: true, allow: ['db'] }) },
  },
  ...Object.keys(CONCERNS).map((key) => ({
    files: [`src/core/${key}/**/*.ts`],
    rules: { 'no-restricted-imports': importRule({ allow: [key] }) },
  })),
  { files: ['src/core/config/**/*.ts'], rules: { 'no-restricted-properties': 'off' } },
  { files: ['src/core/http/**/*.ts', 'src/core/auth/**/*.ts'], rules: { 'no-restricted-globals': 'off' } },

  // ---------- tests ----------
  {
    files: TESTS,
    ...jest.configs['flat/recommended'],
    rules: {
      ...jest.configs['flat/recommended'].rules,
      'jest/no-disabled-tests': 'error',
      'jest/no-focused-tests': 'error',
      'jest/expect-expect': ['error', { assertFunctionNames: ['expect', 'expect*', '**.expect'] }],
      'no-restricted-imports': ['error', { patterns: [ALWAYS_BANNED] }],
      'no-restricted-properties': 'off',
      'no-restricted-globals': 'off',
      'max-lines': 'off',
    },
  },
  // Boundary test names start with the API id (or `app`) and a known tag (TDD.md, testing.md).
  {
    files: ['**/*.boundary.spec.ts'],
    rules: { 'jest/valid-title': titleRule(OPERATION_TITLE, 'start with [<feature>.<action>][<tag>]') },
  },
  {
    files: ['test/app/**/*.spec.ts'],
    rules: { 'jest/valid-title': titleRule(APP_TITLE, 'start with [app][auth|limits|errors|abuse]') },
  },
]);
