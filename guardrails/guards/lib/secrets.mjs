// Secret detection for the Metayb block-secrets guard.
// Deliberately small and readable: high-confidence patterns only. Gitleaks in the
// pre-commit hook is the broader net. Never print the matched value.

export const SECRET_PATTERNS = [
  { name: 'private key', re: /-----BEGIN (?:RSA |EC |DSA |OPENSSH |PGP |ENCRYPTED )?PRIVATE KEY-----/ },
  { name: 'AWS access key ID', re: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/ },
  { name: 'GitHub token', re: /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{36,}\b|\bgithub_pat_[A-Za-z0-9_]{60,}\b/ },
  { name: 'Slack token', re: /\bxox[abprs]-[A-Za-z0-9-]{10,}\b/ },
  { name: 'Google API key', re: /\bAIza[0-9A-Za-z_-]{35}\b/ },
  { name: 'Stripe live key', re: /\b(?:sk|rk)_live_[0-9A-Za-z]{20,}\b/ },
  { name: 'Anthropic or OpenAI API key', re: /\bsk-(?:ant-)?[A-Za-z0-9_-]{32,}\b/ },
  { name: 'JSON Web Token', re: /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/ },
  { name: 'connection string with password', re: /\b[a-z][a-z0-9+.-]*:\/\/[^\s:/@'"]+:([^\s@'"]{6,})@[^\s'"]+/i, placeholderGroup: 1 },
  {
    name: 'hard-coded credential',
    re: /\b(?:password|passwd|pwd|secret|api[_-]?key|access[_-]?token|auth[_-]?token|client[_-]?secret|private[_-]?key)\b["']?\s*[:=]\s*["']([^"'\s]{8,})["']/i,
    placeholderGroup: 1,
  },
];

// Values that are clearly placeholders, not secrets.
const PLACEHOLDER = /^(?:<.*>|\$\{.*\}|\{\{.*\}\}|x{4,}|\*{4,}|\.{3,}|changeme|change[-_]me|example|placeholder|your[-_].*|dummy|test|todo|redacted|replace[-_]?me|process\.env\..*)$/i;

export function isPlaceholder(value) {
  return PLACEHOLDER.test(String(value).trim()) || /example|placeholder|changeme|your[-_]/i.test(String(value));
}

// Returns the names of the patterns found in text (no values).
export function findSecrets(text) {
  const found = [];
  for (const p of SECRET_PATTERNS) {
    const m = String(text).match(p.re);
    if (!m) continue;
    if (p.placeholderGroup && isPlaceholder(m[p.placeholderGroup])) continue;
    found.push(p.name);
  }
  return found;
}

// .env files of any kind, except the committed example file.
export function isEnvFile(name) {
  if (/^(?:env\.example|\.env\.example|\.env\.sample|\.env\.template)$/i.test(name)) return false;
  return /^\.env(?:\..+)?$/i.test(name);
}
