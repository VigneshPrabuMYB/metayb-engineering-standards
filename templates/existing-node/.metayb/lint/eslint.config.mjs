// The standards' own lint for an existing project (metayb add, v0.1.2). Assembled from the standards;
// do not edit. It runs next to the project's own lint, never instead of it: `npm run lint:standards`
// (.metayb/checks/standards-lint.mjs) uses this file and the tools installed in .metayb/lint, so the
// project's own ESLint version, plugins or Biome don't matter.
//
// Only rules that hold for any Node or React code: security (the template's rules without its folder
// layout, guidelines/security/areas/) and size. Findings the project had when the rules came in are
// recorded once in .metayb/lint-suppressions.json (counted per file and rule); only new ones fail.
// Inline disable comments are ignored here (noInlineConfig): the way round a rule is an approved
// exception in .metayb/exceptions.yml (rule: eslint:<rule>, files: [...]), applied by standards-lint.

import regexp from 'eslint-plugin-regexp';
import security from 'eslint-plugin-security';
import tseslint from 'typescript-eslint';

// The security area page of each rule (in a project, .metayb/security/areas/).
const area = (n, text) => `${text} (security area ${String(n).padStart(2, '0')})`;
const BODY_LIMIT_1MB_OR_MORE = /^\s*(?:[1-9]\d*(?:\.\d+)?\s*mb|\d+(?:\.\d+)?\s*gb)\s*$/i;

// The same selectors as the template (guardrails/lint/express-react/eslint.config.mjs); a test keeps them equal.
export const SECURITY_SYNTAX = [
  {
    selector: "Property[key.name='contentSecurityPolicy'][value.value=false]",
    message: area(1, 'Content-Security-Policy is switched off. Configure it instead.'),
  },
  {
    selector: `CallExpression[callee.property.name=/^(json|urlencoded|text|raw)$/] Property[key.name='limit'][value.value=${BODY_LIMIT_1MB_OR_MORE}]`,
    message: area(1, 'Body limit of 1 MB or more. Keep the default small; allow more only on the routes that need it.'),
  },
  {
    selector: "CallExpression[callee.property.name='set'][arguments.0.value='trust proxy'][arguments.1.value=true]",
    message: area(2, "'trust proxy' must be a hop count, never true, or clients can fake their IP address."),
  },
  {
    selector:
      'CallExpression[callee.name=/^create(Hash|Hmac)$/][arguments.0.value=/^(md5|sha-?1)$/i], CallExpression[callee.property.name=/^create(Hash|Hmac)$/][arguments.0.value=/^(md5|sha-?1)$/i]',
    message: area(2, 'MD5 and SHA-1 are not acceptable for security. Use a slow hash for passwords, SHA-256 or better otherwise.'),
  },
  {
    selector:
      "CallExpression[callee.property.name=/^(query|execute)$/] > TemplateLiteral[expressions.length>0], CallExpression[callee.property.name=/^(query|execute)$/] > BinaryExpression[operator='+']",
    message: area(5, 'Query text built from a string with values in it. Use parameters (tagged $queryRaw, pg $1 placeholders).'),
  },
  {
    selector:
      "CallExpression[callee.object.name='sql'][callee.property.name='raw'][arguments.0.type=/^(Identifier|BinaryExpression|CallExpression|MemberExpression|ConditionalExpression)$/], CallExpression[callee.object.name='sql'][callee.property.name='raw'] > TemplateLiteral[expressions.length>0]",
    message: area(5, 'sql.raw() inserts text unescaped. Pass constants only; use the sql template for values.'),
  },
  {
    selector: 'MemberExpression[property.name=/^\\$(queryRawUnsafe|executeRawUnsafe)$/]',
    message: area(5, 'String-built SQL. Use the query builder or the $queryRaw`...` tagged template.'),
  },
  {
    selector: "MemberExpression[object.name='Prisma'][property.name='raw']",
    message: area(5, 'Prisma.raw builds SQL from strings. Use Prisma.sql`...` with parameters.'),
  },
  {
    selector: "CallExpression[callee.name='multer']:not(:has(Property[key.name='limits']))",
    message: area(7, 'multer without limits: every limit defaults to unlimited. Set fileSize, files, fields and fieldNestingDepth.'),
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
    message: area(9, 'Session-level advisory lock: with a connection pool it outlives the request. Use pg_try_advisory_xact_lock.'),
  },
  {
    selector:
      "MemberExpression[object.property.name='headers'][property.name='host'], CallExpression[callee.property.name=/^(get|header)$/][arguments.0.value=/^host$/i], VariableDeclarator[init.property.name='headers'] > ObjectPattern > Property[key.name='host']",
    message: area(10, "The request's Host header is set by the client. Build links from the configured site address."),
  },
];

// Browser code (security areas 02 and 06), from the template's apps/web rules.
const STORAGE = '/^(localStorage|sessionStorage)$/';
const TOKENISH = '/token|jwt|auth|bearer|refresh|session/i';
const SECRETISH = '/^(VITE|NEXT_PUBLIC|REACT_APP)_.*(SECRET|PASSWORD|PASSWD|PRIVATE|API_?KEY|CLIENT_?SECRET)/i';
export const WEB_SECURITY_SYNTAX = [
  {
    selector: [
      `CallExpression[callee.property.name='setItem'][callee.object.name=${STORAGE}][arguments.0.value=${TOKENISH}]`,
      `CallExpression[callee.property.name='setItem'][callee.object.property.name=${STORAGE}][arguments.0.value=${TOKENISH}]`,
      `CallExpression[callee.property.name='setItem'][callee.object.name=${STORAGE}][arguments.0.name=${TOKENISH}]`,
      `CallExpression[callee.property.name='setItem'][callee.object.name=${STORAGE}][arguments.1.name=${TOKENISH}]`,
    ].join(', '),
    message: area(2, 'Tokens never go in localStorage or sessionStorage. Keep them in memory or an HttpOnly cookie.'),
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
    message: area(6, 'VITE_, NEXT_PUBLIC_ and REACT_APP_ values are public in the bundle. Secrets stay on the server.'),
  },
];

const CODE = '**/*.{js,jsx,mjs,cjs,ts,tsx,mts,cts}';
export const TESTS = [
  '**/test/**',
  '**/tests/**',
  '**/__tests__/**',
  '**/__mocks__/**',
  '**/e2e/**',
  '**/cypress/**',
  '**/*.{spec,test}.*',
  '**/*.stories.*',
];

export default [
  {
    ignores: [
      '**/node_modules/**',
      '**/dist/**',
      '**/build/**',
      '**/out/**',
      '**/coverage/**',
      '**/generated/**',
      '**/__generated__/**',
      '**/vendor/**',
      '**/public/**',
      '**/*.min.js',
      '**/*.d.ts',
      '**/.*/**', // .next, .nuxt, .vercel, .metayb, .storybook, .husky ...
      'reports/**',
      'commitlint.config.cjs', // the standards' own file
    ],
  },
  {
    files: [CODE],
    languageOptions: {
      parser: tseslint.parser,
      parserOptions: { ecmaVersion: 'latest', sourceType: 'module', ecmaFeatures: { jsx: true } },
    },
    // The project's own disable comments are for its own lint; here they change nothing.
    linterOptions: { noInlineConfig: true, reportUnusedDisableDirectives: 'off', reportUnusedInlineConfigs: 'off' },
    plugins: { security, regexp },
    rules: {
      'no-eval': 'error',
      'no-implied-eval': 'error',
      'no-new-func': 'error',
      'no-restricted-syntax': ['error', ...SECURITY_SYNTAX, ...WEB_SECURITY_SYNTAX],
      'security/detect-non-literal-regexp': 'error',
      'regexp/no-super-linear-backtracking': 'error',
      'regexp/no-super-linear-move': 'error',
      'max-lines': ['error', { max: 300, skipBlankLines: true, skipComments: true }],
      'max-lines-per-function': ['error', { max: 60, skipBlankLines: true, skipComments: true }],
      complexity: ['error', 10],
    },
  },
  // Size rules don't apply to tests, stories and config files.
  {
    files: [...TESTS, '**/*.config.*', '**/*.conf.*'],
    rules: { 'max-lines': 'off', 'max-lines-per-function': 'off', complexity: 'off' },
  },
];
