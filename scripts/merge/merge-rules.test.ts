import { describe, expect, test } from 'vitest';
import { confirmationNeeded, type PullRequest, reasonsNotToMerge } from './merge-rules.ts';

const check = (name: string, conclusion = 'SUCCESS', startedAt = '2026-01-01T10:00:00Z') => ({
  name,
  status: 'COMPLETED',
  conclusion,
  startedAt,
});

const required = ['Code', 'Security'];
const ready: PullRequest = {
  state: 'OPEN',
  isDraft: false,
  baseRefName: 'main',
  mergeable: 'MERGEABLE',
  statusCheckRollup: [check('Code'), check('Security')],
};

const reasons = (changes: Partial<PullRequest>, newOnMain: string[] = []) =>
  reasonsNotToMerge({ ...ready, ...changes }, required, newOnMain);

test('a pull request that passed every check may merge', () => {
  expect(reasons({})).toEqual([]);
});

describe('merging is refused when', () => {
  test.each(['FAILURE', 'CANCELLED', 'SKIPPED', 'TIMED_OUT', 'NEUTRAL'])(
    'a check ended as %s',
    (conclusion) => {
      expect(
        reasons({ statusCheckRollup: [check('Code', conclusion), check('Security')] }),
      ).toEqual([`Code: ${conclusion.toLowerCase()}`]);
    },
  );

  test('a check is still running', () => {
    const running = { ...check('Code', ''), status: 'IN_PROGRESS' };
    expect(reasons({ statusCheckRollup: [running, check('Security')] })).toEqual([
      'Code: in_progress',
    ]);
  });

  test('a check that passed before is waiting to run again', () => {
    const waiting = { ...check('Code', '', '0001-01-01T00:00:00Z'), status: 'QUEUED' };
    expect(reasons({ statusCheckRollup: [check('Code'), waiting, check('Security')] })).toEqual([
      'Code: queued',
    ]);
  });

  test('a required check never ran', () => {
    expect(reasons({ statusCheckRollup: [check('Code')] })).toEqual(['Security: did not run']);
  });

  test('a check outside the required list failed', () => {
    const checks = [check('Code'), check('Security'), check('New check', 'FAILURE')];
    expect(reasons({ statusCheckRollup: checks })).toEqual(['New check: failure']);
  });

  test('main has newer code that these checks never saw', () => {
    expect(reasons({}, ['docs/plan.md', 'server/app.ts'])).toEqual([
      'main has newer code (server/app.ts): bring the branch up to date',
    ]);
  });

  test('main has a lot of newer code, naming only the first few files', () => {
    const files = ['a.ts', 'b.ts', 'c.ts', 'd.ts', 'e.ts'];
    expect(reasons({}, files)).toEqual([
      'main has newer code (a.ts, b.ts, c.ts and 2 more): bring the branch up to date',
    ]);
  });

  test.each([
    ['it is a draft', { isDraft: true }, 'it is a draft'],
    ['it is closed', { state: 'CLOSED' }, 'it is closed'],
    ['it targets another branch', { baseRefName: 'f0-checks' }, 'it targets f0-checks, not main'],
    ['it conflicts with main', { mergeable: 'CONFLICTING' }, 'mergeable: conflicting'],
  ])('%s', (_, changes, reason) => {
    expect(reasons(changes)).toEqual([reason]);
  });
});

test('only the latest run of a check counts', () => {
  const early = '2026-01-01T10:00:00Z';
  const late = '2026-01-01T11:00:00Z';
  const fixed = [
    check('Code', 'SUCCESS', late),
    check('Code', 'FAILURE', early),
    check('Security'),
  ];
  const broken = [
    check('Code', 'SUCCESS', early),
    check('Code', 'FAILURE', late),
    check('Security'),
  ];
  expect(reasons({ statusCheckRollup: fixed })).toEqual([]);
  expect(reasons({ statusCheckRollup: broken })).toEqual(['Code: failure']);
});

test('newer documents on main do not hold up a merge', () => {
  expect(reasons({}, ['docs/plan.md', 'hub/index.html', 'CLAUDE.md'])).toEqual([]);
});

describe('a pull request that changes the checks themselves', () => {
  const commit = 'abc1234def';

  test('names every changed check and how to accept them', () => {
    const question = confirmationNeeded(['biome.json', '.gitleaksignore'], commit, undefined);
    expect(question).toContain('biome.json');
    expect(question).toContain('.gitleaksignore');
    expect(question).toContain('--accept-checks=abc1234def');
  });

  test('may merge once accepted at exactly this commit', () => {
    expect(confirmationNeeded(['biome.json'], commit, commit)).toBeUndefined();
  });

  test('must be accepted again after a new push', () => {
    expect(confirmationNeeded(['biome.json'], commit, 'an-older-commit')).toContain('biome.json');
  });

  test('is the only kind that needs accepting', () => {
    expect(confirmationNeeded([], commit, undefined)).toBeUndefined();
  });
});
