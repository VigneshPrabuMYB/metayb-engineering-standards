// Files AI tools may not change on their own (protect-files guard).
// Kept separate from the guard so tests can import it without reading stdin.

import { baseName, normalisePath } from './guard-io.mjs';

export const PROTECTED_NAMES = new Set([
  'package-lock.json',
  'npm-shrinkwrap.json',
  'pnpm-lock.yaml',
  'yarn.lock',
  'lefthook.yml',
  'eslint.config.mjs',
  '.dependency-cruiser.js',
  '.dependency-cruiser.cjs',
  '.metayb.yml',
  'CODEOWNERS',
  'AGENTS.md',
  'CLAUDE.md',
  'REVIEW.md',
  // the secret scan's allow-list and ignore file (v0.1.1)
  '.gitleaks.toml',
  '.gitleaksignore',
]);

// Guardrail and AI-tool settings: an AI tool must not be able to switch off its own guards.
export const PROTECTED_PATHS = ['.github/', 'zap/', '.metayb/', '.claude/', '.cursor/', '.codex/', '.agents/'];

// Returns a reason string if the path is protected, otherwise null.
export function protectedReason(path) {
  const p = normalisePath(path);
  const name = baseName(p);
  if (PROTECTED_NAMES.has(name)) return `"${name}" is a protected file.`;
  const hit = PROTECTED_PATHS.find((d) => p.startsWith(d) || p.includes(`/${d}`));
  if (hit) return `"${p}" is inside protected "${hit}".`;
  return null;
}
