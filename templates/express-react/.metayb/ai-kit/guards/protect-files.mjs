#!/usr/bin/env node
// Metayb AI guard: AI tools may not change lockfiles, .github/, guardrail configs,
// the project file or CODEOWNERS unless the developer confirms.
// Claude Code: asks the developer. Cursor / Codex (no enforced "ask"): denies and tells
// the developer to make the change themselves.
// Usage: node protect-files.mjs --tool=claude|cursor|codex   (hook JSON on stdin)

import { allow, ask, editsFromInput, readHookInput, toolFromArgs } from './lib/guard-io.mjs';
import { protectedReason } from './lib/protected.mjs';

const tool = toolFromArgs();
for (const { path } of editsFromInput(readHookInput())) {
  const reason = path && protectedReason(path);
  if (reason) ask(reason, tool);
}
allow();
