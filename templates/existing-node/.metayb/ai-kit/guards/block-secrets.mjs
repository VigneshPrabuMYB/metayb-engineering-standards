#!/usr/bin/env node
// Metayb AI guard: refuse edits that add secrets or touch .env files.
// Called by the pre-edit hook of Claude Code, Cursor and Codex. Node.js only (Windows + macOS).
// Usage: node block-secrets.mjs --tool=claude|cursor|codex   (hook JSON on stdin)
// Exit 0 = allow, exit 2 = deny (reason on stderr).

import { allow, baseName, deny, editsFromInput, readHookInput, toolFromArgs } from './lib/guard-io.mjs';
import { findSecrets, isEnvFile } from './lib/secrets.mjs';

toolFromArgs(); // sets the output format (Cursor wants JSON); the checks are the same for every tool
const edits = editsFromInput(readHookInput());

for (const { path, text } of edits) {
  const name = baseName(path);
  if (name && isEnvFile(name)) {
    deny(
      `refusing to edit "${name}". .env files are never written by AI tools or committed. ` +
        'Add the variable name with a safe example value to env.example instead; the developer sets real values locally.',
    );
  }
  const secrets = findSecrets(text);
  if (secrets.length > 0) {
    deny(
      `the change to "${name || 'a file'}" looks like it contains a secret (${secrets.join(', ')}). ` +
        'Never write secrets into files. Read them from configuration (src/core/config) and list the variable in env.example.',
    );
  }
}

allow();
