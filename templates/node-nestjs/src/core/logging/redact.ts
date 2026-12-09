// Masks sensitive values at any depth before anything is logged (guidelines/LOGGING-AND-PII.md).
// Add a key here when a new sensitive field appears; never log around it.

const SECRET_KEYS = [
  'password',
  'passwd',
  'secret',
  'token',
  'accesstoken',
  'refreshtoken',
  'idtoken',
  'apikey',
  'authorization',
  'cookie',
  'setcookie',
  'clientsecret',
  'privatekey',
  'databaseurl',
];
const PERSONAL_KEYS = ['email', 'phone', 'mobile', 'address', 'dateofbirth', 'dob'];

export const REDACTED = '[REDACTED]';
const MAX_DEPTH = 8;

const normalise = (key: string) => key.toLowerCase().replace(/[^a-z]/g, '');

function maskPersonal(value: unknown): string {
  const text = String(value);
  const at = text.indexOf('@');
  if (at > 0) return `${text[0]}***${text.slice(at)}`;
  return text.length > 2 ? `${'*'.repeat(text.length - 2)}${text.slice(-2)}` : '**';
}

function isSecretKey(key: string): boolean {
  const k = normalise(key);
  return SECRET_KEYS.some((s) => k === s || k.endsWith(s));
}

function isPersonalKey(key: string): boolean {
  const k = normalise(key);
  return PERSONAL_KEYS.some((s) => k === s || k.endsWith(s));
}

/** Returns a copy of value with secrets replaced and personal fields masked. Never mutates. */
export function redact(value: unknown, depth = 0, seen = new WeakSet<object>()): unknown {
  if (value === null || typeof value !== 'object') return value;
  if (depth >= MAX_DEPTH || seen.has(value)) return '[TRUNCATED]';
  seen.add(value);
  if (Array.isArray(value)) return value.map((v) => redact(v, depth + 1, seen));
  if (value instanceof Error) return { name: value.name, message: value.message };
  return Object.fromEntries(Object.entries(value).map(([key, v]) => [key, redactField(key, v, depth, seen)]));
}

function redactField(key: string, value: unknown, depth: number, seen: WeakSet<object>): unknown {
  if (isSecretKey(key)) return REDACTED;
  if (isPersonalKey(key) && value !== null && value !== undefined) return maskPersonal(value);
  return redact(value, depth + 1, seen);
}
