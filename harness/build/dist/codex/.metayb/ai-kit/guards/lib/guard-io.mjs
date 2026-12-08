// Shared input/output for Metayb AI guards. Node.js only (Windows + macOS).
//
// A guard is called by an AI tool's pre-edit hook with one JSON object on stdin.
// It works out which files the tool wants to write and with what text, then
//   - allows: exit 0 (Cursor: prints {"permission":"allow"}; it treats empty output as invalid)
//   - denies: reason on stderr, exit 2 (blocks in Claude Code, Cursor and Codex);
//             Cursor also gets {"permission":"deny", ...} on stdout
//   - asks:   Claude Code only, JSON on stdout with permissionDecision "ask";
//             tools without an enforced "ask" get a deny that tells the developer
//             to make the change themselves.
//
// Usage: node <guard>.mjs --tool=claude|cursor|codex

import { readFileSync } from 'node:fs';

let currentTool = 'generic';

// Reads --tool= and remembers it for allow/deny/ask output.
export function toolFromArgs(argv = process.argv) {
  const arg = argv.find((a) => a.startsWith('--tool='));
  currentTool = arg ? arg.slice('--tool='.length) : 'generic';
  return currentTool;
}

export function readHookInput() {
  let raw = '';
  try {
    raw = readFileSync(0, 'utf8');
  } catch {
    return {};
  }
  if (!raw.trim()) return {};
  try {
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

// Parse a Codex apply_patch body into edits.
// Recognises "*** Add File: p", "*** Update File: p", "*** Delete File: p", "*** Move to: p";
// added lines start with "+".
export function parsePatch(patch) {
  const edits = [];
  let current = null;
  for (const line of String(patch).split(/\r?\n/)) {
    const header = line.match(/^\*\*\* (?:Add|Update|Delete) File: (.+)$/) || line.match(/^\*\*\* Move to: (.+)$/);
    if (header) {
      current = { path: header[1].trim(), text: '' };
      edits.push(current);
    } else if (current && line.startsWith('+') && !line.startsWith('+++')) {
      current.text += line.slice(1) + '\n';
    }
  }
  return edits;
}

// Returns [{ path, text }] for every file the tool wants to change.
export function editsFromInput(input) {
  const ti = input.tool_input ?? input;
  const edits = [];
  const path = ti.file_path ?? ti.path ?? ti.target_file ?? input.file_path;
  const text = [ti.content, ti.contents, ti.new_string, ti.new_source, ti.code_edit]
    .filter((v) => typeof v === 'string')
    .join('\n');
  if (Array.isArray(ti.edits)) {
    for (const e of ti.edits) {
      edits.push({ path: e.file_path ?? path ?? '', text: String(e.new_string ?? '') });
    }
  }
  if (path || text) edits.push({ path: path ?? '', text });
  // Codex apply_patch: the patch text is in tool_input.command (or input).
  const patch = typeof ti.command === 'string' ? ti.command : typeof ti.input === 'string' ? ti.input : '';
  if (patch.includes('*** ')) edits.push(...parsePatch(patch));
  return edits;
}

export function normalisePath(p) {
  return String(p || '').replace(/\\/g, '/');
}

export function baseName(p) {
  const n = normalisePath(p);
  return n.slice(n.lastIndexOf('/') + 1);
}

export function deny(reason) {
  const message = `Metayb guard: ${reason}`;
  if (currentTool === 'cursor') {
    process.stdout.write(JSON.stringify({ permission: 'deny', user_message: message, agent_message: message }));
  }
  process.stderr.write(`${message}\n`);
  process.exit(2);
}

export function ask(reason, tool = currentTool) {
  if (tool === 'claude') {
    process.stdout.write(
      JSON.stringify({
        hookSpecificOutput: {
          hookEventName: 'PreToolUse',
          permissionDecision: 'ask',
          permissionDecisionReason: `Metayb guard: ${reason} Confirm only if the developer asked for this change.`,
        },
      }),
    );
    process.exit(0);
  }
  deny(`${reason} AI tools may not change this file on their own; the developer must make or confirm this change themselves.`);
}

export function allow() {
  if (currentTool === 'cursor') process.stdout.write(JSON.stringify({ permission: 'allow' }));
  process.exit(0);
}
