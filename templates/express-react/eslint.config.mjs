// Metayb ESLint config for express-react (AGENTS.md rules 3, 4 and 6). Assembled from the standards.
// One config at the repository root for both workspaces: apps/api (Express) and, from phase C, apps/web.
//
// Each concern has ONE owner folder in apps/api/src/core. Its libraries are banned everywhere else, by
// concern, naming every common package (PLAN R14), so swapping a library inside its src/core
// folder needs no change here. Disabling these rules inline is a lint error, unless the line cites a
// live exception from .metayb/exceptions.yml (governance/exceptions.md): `-- EX-001`.

import { createRequire } from 'node:module';
import { relative, resolve } from 'node:path';
import js from '@eslint/js';
import comments from '@eslint-community/eslint-plugin-eslint-comments/configs';
import regexp from 'eslint-plugin-regexp';
import reactHooks from 'eslint-plugin-react-hooks';
import security from 'eslint-plugin-security';
import { defineConfig, globalIgnores } from 'eslint/config';
import tseslint from 'typescript-eslint';
import vitest from '@vitest/eslint-plugin';

/** @type {Record<string, { owner: string, what: string, packages: string[] }>} package entries are regex sources */
const CONCERNS = {
  auth: {
    owner: 'apps/api/src/core/auth',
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
    owner: 'apps/api/src/core/security',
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
      'express-session',
      'rate-limiter-flexible',
    ],
  },
  config: {
    owner: 'apps/api/src/core/config',
    what: 'Environment and settings',
    packages: ['dotenv', 'dotenv-[^/]+', 'env-var', 'envalid', 'convict', 'config', '@t3-oss/env-[^/]+'],
  },
  logging: {
    owner: 'apps/api/src/core/logging',
    what: 'Logging',
    packages: [
      'pino',
      'pino-[^/]+',
      'winston',
      'winston-[^/]+',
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
    owner: 'apps/api/src/core/db (and the feature repository)',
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
      'typeorm',
      'sequelize',
      'sequelize-typescript',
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
    owner: 'apps/api/src/core/http',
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

// Features declare routes as data (route(...) in src/core/routing) and never see the request or response.
const FEATURE_BANS = [
  {
    name: 'express',
    message: 'Features never touch req or res: declare routes with route() from src/core (AGENTS.md rule 3).',
  },
  { name: 'body-parser', message: 'Body parsing and its limits live in src/core/security.' },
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
  message:
    'Outbound HTTP lives only in src/core/http (allowlist, timeouts, no redirects). Use the http service from core.',
};

// Security patterns from the MYB Secure Development Toolkit (R17). Each message names the security
// area page (guidelines/security/areas/; in a project, .metayb/security/areas/).
const area = (n, text) => `${text} (security area ${String(n).padStart(2, '0')})`;
const BODY_LIMIT_1MB_OR_MORE = /^\s*(?:[1-9]\d*(?:\.\d+)?\s*mb|\d+(?:\.\d+)?\s*gb)\s*$/i;
const SECURITY_SYNTAX = [
  {
    selector: "Property[key.name='contentSecurityPolicy'][value.value=false]",
    message: area(1, 'Content-Security-Policy is switched off. Configure it instead.'),
  },
  {
    selector: `CallExpression[callee.property.name=/^(json|urlencoded|text|raw)$/] Property[key.name='limit'][value.value=${BODY_LIMIT_1MB_OR_MORE}]`,
    message: area(
      1,
      'Body limit of 1 MB or more. Keep BODY_LIMIT (100kb); allow more only on the routes that need it.',
    ),
  },
  {
    selector: "CallExpression[callee.property.name='set'][arguments.0.value='trust proxy'][arguments.1.value=true]",
    message: area(2, "'trust proxy' must be a hop count, never true, or clients can fake their IP address."),
  },
  {
    selector:
      'CallExpression[callee.name=/^create(Hash|Hmac)$/][arguments.0.value=/^(md5|sha-?1)$/i], CallExpression[callee.property.name=/^create(Hash|Hmac)$/][arguments.0.value=/^(md5|sha-?1)$/i]',
    message: area(
      2,
      'MD5 and SHA-1 are not acceptable for security. Use a slow hash for passwords, SHA-256 or better otherwise.',
    ),
  },
  {
    selector:
      "CallExpression[callee.property.name=/^(query|execute)$/] > TemplateLiteral[expressions.length>0], CallExpression[callee.property.name=/^(query|execute)$/] > BinaryExpression[operator='+']",
    message: area(
      5,
      'Query text built from a string with values in it. Use parameters (Prisma tagged $queryRaw, pg $1 placeholders).',
    ),
  },
  {
    selector:
      "CallExpression[callee.object.name='sql'][callee.property.name='raw'][arguments.0.type=/^(Identifier|BinaryExpression|CallExpression|MemberExpression|ConditionalExpression)$/], CallExpression[callee.object.name='sql'][callee.property.name='raw'] > TemplateLiteral[expressions.length>0]",
    message: area(5, 'sql.raw() inserts text unescaped. Pass constants only; use the sql template for values.'),
  },
  {
    selector: "CallExpression[callee.name='multer']:not(:has(Property[key.name='limits']))",
    message: area(
      7,
      'multer without limits: every limit defaults to unlimited. Set fileSize, files, fields and fieldNestingDepth.',
    ),
  },
  {
    selector:
      "CallExpression[callee.property.name='use'] > CallExpression[callee.property.name=/^(single|array|fields|any|none)$/]",
    message: area(7, 'multer mounted with use(): put it on the upload routes only, never as global middleware.'),
  },
  {
    selector: "Property[key.name='rejectUnauthorized'][value.value=false]",
    message: area(8, 'TLS certificate checking switched off. Fix the certificate trust instead.'),
  },
  {
    selector: "AssignmentExpression[left.property.name='NODE_TLS_REJECT_UNAUTHORIZED']",
    message: area(8, 'NODE_TLS_REJECT_UNAUTHORIZED switches off TLS checking for the whole process.'),
  },
  {
    selector:
      'Literal[value=/pg_(try_)?advisory_lock\\s*\\(/], TemplateElement[value.raw=/pg_(try_)?advisory_lock\\s*\\(/]',
    message: area(
      9,
      'Session-level advisory lock: with a connection pool it outlives the request. Use pg_try_advisory_xact_lock.',
    ),
  },
  {
    selector:
      "MemberExpression[object.property.name='headers'][property.name='host'], CallExpression[callee.property.name=/^(get|header)$/][arguments.0.value=/^host$/i], VariableDeclarator[init.property.name='headers'] > ObjectPattern > Property[key.name='host']",
    message: area(10, "The request's Host header is set by the client. Build links from the configured site address."),
  },
  {
    selector: "VariableDeclarator[init.name='process'] > ObjectPattern > Property[key.name='env']",
    message: area(11, 'Read settings from src/core/config, not process.env (destructuring included).'),
  },
];

const MATH_RANDOM = {
  object: 'Math',
  property: 'random',
  message: area(2, 'Math.random() is not cryptographically secure. Use crypto.randomUUID() or crypto.randomBytes().'),
};

const RESTRICTED_SYNTAX = [
  ...SECURITY_SYNTAX,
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
  'security/*',
  'regexp/*',
  'vitest/no-disabled-tests',
  'vitest/no-focused-tests',
  '@eslint-community/eslint-comments/*',
  'metayb/*',
];

// ---------- locked rules: disabled only with a live exception (decided 2026-12-15) ----------

const { citedIds, liveException, parseRegister } = createRequire(import.meta.url)(
  './.metayb/checks/lib/exceptions.cjs',
);
const isLocked = (rule) =>
  LOCKED_RULES.some((locked) => (locked.endsWith('/*') ? rule.startsWith(locked.slice(0, -1)) : rule === locked));

/** "eslint-disable-next-line a, b -- EX-001 why" -> { rules: ['a', 'b'], note: 'EX-001 why' }; undefined for other comments. */
function directive(text) {
  const value = text.trim();
  const kind = ['eslint-disable-next-line', 'eslint-disable-line', 'eslint-disable'].find((k) => value.startsWith(k));
  if (!kind) return undefined;
  const rest = value.slice(kind.length);
  if (rest !== '' && !/^\s/.test(rest)) return undefined;
  const cut = rest.indexOf('--');
  const list = cut === -1 ? rest : rest.slice(0, cut);
  return {
    rules: list
      .split(',')
      .map((r) => r.trim())
      .filter(Boolean),
    note: cut === -1 ? '' : rest.slice(cut + 2),
  };
}

const registers = new Map();
function register(file) {
  if (!registers.has(file)) {
    const { existsSync, readFileSync } = createRequire(import.meta.url)('node:fs');
    registers.set(file, existsSync(file) ? parseRegister(readFileSync(file, 'utf8')) : []);
  }
  return registers.get(file);
}

const lockedDisable = {
  meta: {
    type: 'problem',
    docs: { description: 'A locked rule may be disabled only on a line citing a live exception (EX-NNN)' },
    schema: [{ type: 'object', properties: { registerFile: { type: 'string' } }, additionalProperties: false }],
  },
  create(context) {
    const file = relative(context.cwd, context.filename).split('\\').join('/');
    const entries = register(resolve(context.cwd, context.options[0]?.registerFile ?? '.metayb/exceptions.yml'));
    return {
      Program() {
        for (const comment of context.sourceCode.getAllComments()) {
          const found = directive(comment.value);
          for (const rule of (found?.rules ?? []).filter(isLocked)) {
            const ids = citedIds(found.note);
            const checks = ids.map((id) => liveException(entries, id, `eslint:${rule}`, file));
            if (checks.some((c) => c.ok)) continue;
            const why = checks.map((c) => c.why).join('; ');
            context.report({
              loc: comment.loc,
              message: `${rule} is locked: cite a live exception (-- EX-NNN) from .metayb/exceptions.yml${why ? ` (${why})` : ''}`,
            });
          }
        }
      },
    };
  },
};

const API = 'apps/api';
const WEB = 'apps/web';
const WEB_SRC = [`${WEB}/src/**/*.{ts,tsx}`];
const WEB_TESTS = [`${WEB}/src/**/test/**/*.{ts,tsx}`, `${WEB}/src/**/*.spec.{ts,tsx}`];

// apps/web (security area 06; patterns from the MYB SD toolkit's front-end rules, R17).
const STORAGE = '/^(localStorage|sessionStorage)$/';
const TOKENISH = '/token|jwt|auth|bearer|refresh|session/i';
const SECRETISH = '/^(VITE|NEXT_PUBLIC)_.*(SECRET|PASSWORD|PASSWD|PRIVATE|API_?KEY|CLIENT_?SECRET)/i';
const WEB_SECURITY_SYNTAX = [
  {
    selector: [
      `CallExpression[callee.property.name='setItem'][callee.object.name=${STORAGE}][arguments.0.value=${TOKENISH}]`,
      `CallExpression[callee.property.name='setItem'][callee.object.property.name=${STORAGE}][arguments.0.value=${TOKENISH}]`,
      `CallExpression[callee.property.name='setItem'][callee.object.name=${STORAGE}][arguments.0.name=${TOKENISH}]`,
      `CallExpression[callee.property.name='setItem'][callee.object.name=${STORAGE}][arguments.1.name=${TOKENISH}]`,
    ].join(', '),
    message: area(
      2,
      'Tokens never go in localStorage or sessionStorage. Keep them in memory (the AuthClient adapter).',
    ),
  },
  {
    selector: `AssignmentExpression > MemberExpression.left[object.name=${STORAGE}]`,
    message: area(2, 'Writing to browser storage by property. Tokens never go in localStorage or sessionStorage.'),
  },
  {
    selector:
      "JSXAttribute[name.name='dangerouslySetInnerHTML']:not(:has(CallExpression[callee.property.name='sanitize']))",
    message: area(6, 'dangerouslySetInnerHTML only with sanitised HTML, such as DOMPurify.sanitize(html).'),
  },
  {
    selector:
      "JSXOpeningElement:has(JSXAttribute[name.name='target'][value.value='_blank']):not(:has(JSXAttribute[name.name='rel']))",
    message: area(6, 'Links with target="_blank" also get rel="noopener noreferrer" (Checkmarx reports its absence).'),
  },
  {
    selector: `MemberExpression[object.object.type='MetaProperty'][property.name=${SECRETISH}], MemberExpression[object.property.name='env'][property.name=${SECRETISH}]`,
    message: area(6, 'VITE_ and NEXT_PUBLIC_ values are public in the bundle. Secrets stay on the server.'),
  },
];
const WEB_ENV_ONLY_IN_CONFIG = {
  selector: "MemberExpression[object.type='MetaProperty'][property.name='env']",
  message: 'Read settings through apps/web/src/core/config (loadWebConfig), never import.meta.env.',
};
const WEB_HTTP_LIBS = {
  regex: '^(?:axios|ky|got|superagent|node-fetch|undici|cross-fetch|isomorphic-fetch|ofetch)(?:/.*)?$',
  message: 'API calls go through apps/web/src/core/api (createApiClient): token, no cookies, response contracts.',
};
const WEB_DEEP_CORE = {
  regex: '(?:^|/)core/[^/]+/',
  message: 'Import the web core only from its public entry (src/core/index.ts).',
};
const WEB_FETCH_BAN = {
  name: 'fetch',
  message: 'API calls go through apps/web/src/core/api (createApiClient), never fetch directly.',
};
const TESTS = [`${API}/src/**/test/**/*.ts`, `${API}/src/**/*.spec.ts`, `${API}/test/**/*.ts`];

// Boundary tags (coding-standards/testing.md, APPLICATION-MD.md). App-level tests use only the app
// tags. Every kind of work has a spec (decided 2026-12-16): APIs, jobs, data changes and integrations
// are tested in the API, pages in the web app; each set below is what that app's tests may use.
const APP_TAGS = ['auth', 'limits', 'errors', 'abuse'];
const API_TAGS = [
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
const JOB_TAGS = ['trigger', 'caller', 'runs-once', 'failure'];
const DATA_CHANGE_TAGS = ['scope', 'rollback', 'timing', 'approval'];
const INTEGRATION_TAGS = ['outputs'];
const TAGS = [...new Set([...API_TAGS, ...JOB_TAGS, ...DATA_CHANGE_TAGS, ...INTEGRATION_TAGS])];
const PAGE_TAGS = ['access', 'data', 'inputs', 'states', 'edge-cases', 'storage', 'pii'];
const SPEC_ID = '[a-z][a-z0-9-]*\\.[a-z][a-z0-9-]*'; // <feature>.<name>, e.g. notes.get, notes.list-page
const OPERATION_TITLE = `^\\[${SPEC_ID}\\]\\[(?:${TAGS.join('|')})\\] \\S`;
const PAGE_TITLE = `^\\[${SPEC_ID}\\]\\[(?:${PAGE_TAGS.join('|')})\\] \\S`;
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
    'apps/*/dist/',
    'apps/*/coverage/',
    'apps/*/src/generated/',
    'reports/',
    'coverage/',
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
    plugins: { metayb: { rules: { 'locked-disable': lockedDisable } } },
    rules: {
      'no-eval': 'error',
      'no-implied-eval': 'error',
      'no-new-func': 'error',
      'metayb/locked-disable': 'error',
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
    files: [`${API}/src/**/*.ts`],
    rules: {
      'no-restricted-imports': importRule(),
      'no-restricted-properties': [
        'error',
        {
          object: 'process',
          property: 'env',
          message: 'Read settings from the config core passes in (src/core/config), never process.env.',
        },
        MATH_RANDOM,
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
    files: [`${API}/src/**/*.ts`],
    plugins: { security, regexp },
    rules: {
      'security/detect-non-literal-regexp': 'error',
      'regexp/no-super-linear-backtracking': 'error',
      'regexp/no-super-linear-move': 'error',
    },
  },
  {
    files: [`${API}/src/modules/**/*.ts`, `${API}/src/shared/**/*.ts`],
    rules: { 'no-restricted-imports': importRule({ feature: true }) },
  },
  {
    files: [`${API}/src/**/*.repository.ts`],
    rules: { 'no-restricted-imports': importRule({ feature: true, allow: ['db'] }) },
  },
  ...Object.keys(CONCERNS).map((key) => ({
    files: [`${API}/src/core/${key}/**/*.ts`],
    rules: { 'no-restricted-imports': importRule({ allow: [key] }) },
  })),
  { files: [`${API}/src/core/config/**/*.ts`], rules: { 'no-restricted-properties': ['error', MATH_RANDOM] } },
  {
    files: [`${API}/src/core/http/**/*.ts`, `${API}/src/core/auth/**/*.ts`],
    rules: { 'no-restricted-globals': 'off' },
  },

  // ---------- apps/web ----------
  {
    files: WEB_SRC,
    plugins: { security, regexp },
    rules: {
      'no-restricted-syntax': ['error', ...WEB_SECURITY_SYNTAX, WEB_ENV_ONLY_IN_CONFIG],
      'no-restricted-globals': ['error', WEB_FETCH_BAN],
      'no-restricted-imports': ['error', { patterns: [WEB_HTTP_LIBS, WEB_DEEP_CORE] }],
      'no-restricted-properties': ['error', MATH_RANDOM],
      'no-console': 'error',
      'max-lines': ['error', { max: 300, skipBlankLines: true, skipComments: true }],
      'max-lines-per-function': ['error', { max: 60, skipBlankLines: true, skipComments: true }],
      complexity: ['error', 10],
      'security/detect-non-literal-regexp': 'error',
      'regexp/no-super-linear-backtracking': 'error',
      'regexp/no-super-linear-move': 'error',
    },
  },
  {
    // Hooks only at the top level of a component or hook; effects list every value they use.
    files: WEB_SRC,
    plugins: { 'react-hooks': reactHooks },
    rules: { 'react-hooks/rules-of-hooks': 'error', 'react-hooks/exhaustive-deps': 'error' },
  },
  {
    files: [`${WEB}/src/core/**/*.{ts,tsx}`],
    rules: { 'no-restricted-imports': ['error', { patterns: [WEB_HTTP_LIBS] }] },
  },
  { files: [`${WEB}/src/core/config/**/*.ts`], rules: { 'no-restricted-syntax': ['error', ...WEB_SECURITY_SYNTAX] } },
  {
    files: [`${WEB}/src/core/api/**/*.ts`, `${WEB}/src/core/auth/**/*.{ts,tsx}`],
    rules: { 'no-restricted-globals': 'off', 'no-restricted-imports': 'off' },
  },
  {
    files: WEB_TESTS,
    plugins: { vitest },
    rules: {
      ...vitest.configs.recommended.rules,
      'vitest/no-disabled-tests': 'error',
      'vitest/no-focused-tests': 'error',
      'vitest/expect-expect': ['error', { assertFunctionNames: ['expect', 'expect*', '**.expect'] }],
      // Vitest's expect(value, message) names the failing case; the rule's default (1) comes from Jest.
      'vitest/valid-expect': ['error', { maxArgs: 2 }],
      'no-restricted-globals': 'off',
      'no-restricted-imports': 'off',
      'max-lines': 'off',
      'max-lines-per-function': 'off',
    },
  },

  // ---------- tests ----------
  {
    files: TESTS,
    plugins: { vitest },
    rules: {
      ...vitest.configs.recommended.rules,
      'vitest/no-disabled-tests': 'error',
      'vitest/no-focused-tests': 'error',
      'vitest/expect-expect': ['error', { assertFunctionNames: ['expect', 'expect*', '**.expect'] }],
      // Vitest's expect(value, message) names the failing case; the rule's default (1) comes from Jest.
      'vitest/valid-expect': ['error', { maxArgs: 2 }],
      'no-restricted-imports': ['error', { patterns: [ALWAYS_BANNED] }],
      'no-restricted-properties': 'off',
      'no-restricted-globals': 'off',
      'max-lines': 'off',
    },
  },
  // Boundary test names start with the spec id (or `app`) and a known tag (TDD.md, testing.md).
  {
    files: [`${API}/**/*.boundary.spec.ts`],
    rules: { 'vitest/valid-title': titleRule(OPERATION_TITLE, 'start with [<feature>.<name>][<tag>]') },
  },
  {
    files: [`${WEB}/**/*.boundary.spec.tsx`],
    rules: { 'vitest/valid-title': titleRule(PAGE_TITLE, 'start with [<feature>.<name>][<page tag>]') },
  },
  {
    files: [`${API}/test/app/**/*.spec.ts`],
    rules: { 'vitest/valid-title': titleRule(APP_TITLE, 'start with [app][auth|limits|errors|abuse]') },
  },
]);
