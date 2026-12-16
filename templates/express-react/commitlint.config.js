// Metayb commit message rules (coding-standards/git.md). Assembled from the standards.
//   <type>(<scope>): <what changed, imperative, 10-72 chars>
//   <body: why>
//   Refs: <TICKET>     optional; checked against ticket_pattern in .metayb.yml when present

const { loadMetayb, ticketRegex } = require('./.metayb/checks/lib/project.cjs');

// A subject made only of these words says nothing about the work ("minor fixes", "update stuff").
const VAGUE = new Set([
  'fix',
  'fixes',
  'fixed',
  'fixing',
  'update',
  'updates',
  'updated',
  'updating',
  'change',
  'changes',
  'changed',
  'wip',
  'minor',
  'misc',
  'stuff',
  'done',
  'final',
  'temp',
  'some',
  'small',
  'few',
  'more',
  'various',
  'things',
  'thing',
  'code',
  'it',
  'this',
  'that',
  'the',
  'a',
  'an',
  'and',
  'of',
  'to',
  'in',
  'for',
  'bug',
  'bugs',
  'issue',
  'issues',
  'work',
  'stuffs',
  'tweaks',
  'tweak',
  'cleanup',
  'improvements',
]);

function subjectNotVague({ subject }) {
  const words = (subject ?? '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
  const vague = words.length > 0 && words.every((w) => VAGUE.has(w));
  return [
    !vague,
    'the subject must say what changed and why it matters, e.g. "return 404 when a note belongs to another user"',
  ];
}

function refsTicket({ raw }, _when, pattern) {
  if (!pattern) return [true];
  const regex = new RegExp(`^(?:${pattern})$`);
  const refs = [...(raw ?? '').matchAll(/^Refs:\s*(.+)$/gim)].flatMap((m) => m[1].split(/[,\s]+/).filter(Boolean));
  const bad = refs.filter((r) => !regex.test(r));
  return [bad.length === 0, `Refs must match ticket_pattern ${pattern} (.metayb.yml): ${bad.join(', ')}`];
}

const ticket = ticketRegex(loadMetayb(__dirname));

module.exports = {
  extends: ['@commitlint/config-conventional'],
  plugins: [{ rules: { 'metayb/subject-not-vague': subjectNotVague, 'metayb/refs-ticket': refsTicket } }],
  rules: {
    'type-enum': [
      2,
      'always',
      ['feat', 'fix', 'test', 'refactor', 'docs', 'chore', 'perf', 'build', 'ci', 'style', 'revert'],
    ],
    'scope-case': [2, 'always', 'kebab-case'],
    'subject-min-length': [2, 'always', 10],
    'subject-max-length': [2, 'always', 72],
    'subject-full-stop': [2, 'never', '.'],
    'body-max-line-length': [2, 'always', 100],
    'metayb/subject-not-vague': [2, 'always'],
    'metayb/refs-ticket': [2, 'always', ticket.source ?? ''],
  },
};
