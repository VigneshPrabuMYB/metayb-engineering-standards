// npm run verify: no pending (todo) tests reach a PR (decided 2026-12-09). Generated pending tests
// are fine while working; `.skip` / `.only` are already lint errors.

import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const { applyBaseline, passLine } = createRequire(import.meta.url)('./lib/baseline.cjs');

const TODO = /\b(?:it|test|describe)\.todo\s*\(/;
// .tsx too: page boundary tests live in the web app (every kind of work has a spec, 2026-12-16).
const TEST_FILE = /\.(?:spec|test)\.[cm]?[jt]sx?$/;
export const isTestFile = (path) => TEST_FILE.test(path);
const SKIP_DIRS = new Set(['node_modules', 'dist', 'generated', 'coverage', 'reports', '.git', '.metayb']);

/** @param {{ path: string, text: string }[]} files  @returns {string[]} "path:line" for each todo test */
export function findTodoTests(files) {
  const found = [];
  for (const { path, text } of files) {
    text.split(/\r?\n/).forEach((line, i) => {
      if (TODO.test(line)) found.push(`${path}:${i + 1}`);
    });
  }
  return found;
}

function* testFiles(dir) {
  if (!existsSync(dir)) return;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = `${dir}/${entry.name}`;
    if (entry.isDirectory() && !SKIP_DIRS.has(entry.name)) yield* testFiles(path);
    else if (entry.isFile() && TEST_FILE.test(entry.name)) yield path;
  }
}

function main() {
  const files = [...testFiles('.')].map((path) => ({ path, text: readFileSync(join(path), 'utf8') }));
  const found = applyBaseline('check-todo-tests', findTodoTests(files));
  if (found.length > 0) {
    console.error(`check-todo-tests: pending tests must be written before a PR (write-boundary-tests):\n  ${found.join('\n  ')}`);
    process.exit(1);
  }
  console.log(passLine('check-todo-tests', found, 'no pending tests.'));
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
