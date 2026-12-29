'use strict';
// Shared by the Metayb checks and commitlint.config.js: reads .metayb.yml and the other small YAML
// files the checks use. No dependencies, so the checks run before `npm ci` has finished anything.
//
// The YAML reader understands only what these files use: `key: value`, nested maps, lists of
// scalars or of maps, quoted strings, comments, and `[]`. Anything else is an error with a line
// number, never a guess.

const { existsSync, readFileSync } = require('node:fs');
const { join } = require('node:path');

class YamlError extends Error {}

function stripComment(text) {
  let quote = null;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quote) {
      if (ch === quote) quote = null;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (ch === '#' && (i === 0 || /\s/.test(text[i - 1]))) {
      return text.slice(0, i);
    }
  }
  return text;
}

function toLines(source) {
  return source
    .split(/\r?\n/)
    .map((raw, i) => {
      const text = stripComment(raw).replace(/\s+$/, '');
      return { no: i + 1, indent: text.length - text.trimStart().length, text: text.trim() };
    })
    .filter((line) => line.text !== '');
}

function scalar(raw, no) {
  if (raw === '[]') return [];
  if (raw === '{}') return {};
  if (/^['"]/.test(raw)) {
    const q = raw[0];
    if (raw.length < 2 || raw[raw.length - 1] !== q) throw new YamlError(`line ${no}: unclosed quote`);
    const inner = raw.slice(1, -1);
    return q === "'" ? inner.replace(/''/g, "'") : inner.replace(/\\(["\\])/g, '$1');
  }
  if (/^[[{|>&*!]/.test(raw)) throw new YamlError(`line ${no}: this YAML form is not supported here`);
  return raw;
}

const KEY = /^([A-Za-z0-9_.-]+):(?:\s+(.*))?$/;

function parseBlock(lines, start, indent) {
  return lines[start].text.startsWith('-') ? parseList(lines, start, indent) : parseMap(lines, start, indent);
}

function parseMap(lines, start, indent) {
  const map = {};
  let i = start;
  while (i < lines.length && lines[i].indent === indent) {
    const line = lines[i];
    const m = KEY.exec(line.text);
    if (!m) throw new YamlError(`line ${line.no}: expected "key: value"`);
    i++;
    if (m[2] !== undefined) {
      map[m[1]] = scalar(m[2], line.no);
    } else if (i < lines.length && lines[i].indent > indent) {
      [map[m[1]], i] = parseBlock(lines, i, lines[i].indent);
    } else {
      map[m[1]] = null;
    }
  }
  return [map, checkDedent(lines, i, indent)];
}

function parseList(lines, start, indent) {
  const list = [];
  let i = start;
  while (i < lines.length && lines[i].indent === indent && lines[i].text.startsWith('-')) {
    const line = lines[i];
    const rest = line.text.replace(/^-\s*/, '');
    if (rest === '') throw new YamlError(`line ${line.no}: empty list item`);
    if (KEY.test(rest)) {
      // "- key: value" starts a map whose keys sit two columns further in.
      const item = { ...line, indent: indent + 2, text: rest };
      const [map, next] = parseMap([item, ...lines.slice(i + 1)], 0, indent + 2);
      list.push(map);
      i = i + next;
    } else {
      list.push(scalar(rest, line.no));
      i++;
    }
  }
  return [list, checkDedent(lines, i, indent)];
}

function checkDedent(lines, i, indent) {
  if (i < lines.length && lines[i].indent > indent) throw new YamlError(`line ${lines[i].no}: unexpected indentation`);
  return i;
}

/** Parse the small YAML subset described above. Throws with a line number on anything else. */
function parseYaml(source) {
  const lines = toLines(source);
  if (lines.length === 0) return {};
  if (lines[0].indent !== 0) throw new YamlError(`line ${lines[0].no}: unexpected indentation`);
  const [value, next] = parseMap(lines, 0, 0);
  if (next < lines.length) throw new YamlError(`line ${lines[next].no}: unexpected indentation`);
  return value;
}

function readYamlFile(path) {
  try {
    return parseYaml(readFileSync(path, 'utf8'));
  } catch (err) {
    if (err instanceof YamlError) throw new YamlError(`${path}, ${err.message}`);
    throw err;
  }
}

/** The project's .metayb.yml (empty object when missing). */
function loadMetayb(root = process.cwd()) {
  const path = join(root, '.metayb.yml');
  return existsSync(path) ? readYamlFile(path) : {};
}

/** The ticket key regex from .metayb.yml. Each project must set it (decided 2026-12-09). */
function ticketRegex(meta) {
  const source = meta && typeof meta.ticket_pattern === 'string' ? meta.ticket_pattern.trim() : '';
  if (!source || source === 'TODO') {
    return { error: 'ticket_pattern is not set in .metayb.yml. The pod lead sets it once per project, in quotes, e.g. ticket_pattern: \'[A-Z][A-Z0-9]+-[0-9]+\'' };
  }
  try {
    return { regex: new RegExp(`^(?:${source})$`), source };
  } catch {
    return { error: `ticket_pattern "${source}" in .metayb.yml is not a valid regular expression.` };
  }
}

module.exports = { parseYaml, readYamlFile, loadMetayb, ticketRegex, YamlError };
