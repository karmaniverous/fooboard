/**
 * Tests for problems found while reading: translation problems grouped by
 * key with a count and a sample, and the dismissable window hint naming
 * the row's own reader setting and fixed in the row's settings.
 *
 * @module
 */
import { describe, expect, it } from 'vitest';

import { BUILTIN_SOURCES } from '@/domain/model/builtinSources';

import { problem } from './problem';
import {
  isWindowHint,
  readLimit,
  SAMPLE_LENGTH,
  translationProblems,
  windowHint,
} from './runtime';

const [github] = BUILTIN_SOURCES;

describe('translationProblems', () => {
  it('groups by key, counting and sampling', () => {
    const problems = translationProblems(github, [
      {
        key: 'state',
        scope: 'item',
        kind: 'untranslated',
        sample: { status: 'odd' },
      },
      {
        key: 'state',
        scope: 'item',
        kind: 'untranslated',
        sample: { status: 'odder' },
      },
      { key: 'branch', scope: 'record', kind: 'multiple-values', sample: 1 },
    ]);
    expect(problems.map((p) => p.message)).toEqual([
      'GitHub source rule: no translation matched item key state (2× e.g. {"status":"odd"})',
      'GitHub source rule: copy found several values for key branch (1× e.g. 1)',
    ]);
    expect(
      problems.every((p) => p.level.kind === 'dashboard' && !p.dismissable),
    ).toBe(true);
    expect(problems[0].target).toEqual({
      kind: 'source',
      provider: 'github',
      key: 'state',
    });
  });
});

describe('translation problem samples', () => {
  it('quote at most SAMPLE_LENGTH characters of the raw data', () => {
    const long = 'x'.repeat(SAMPLE_LENGTH * 2);
    const [p] = translationProblems(github, [
      { key: 'state', scope: 'record', kind: 'untranslated', sample: long },
    ]);
    const quoted = JSON.stringify(long).slice(0, SAMPLE_LENGTH);
    expect(p.message.endsWith(`e.g. ${quoted})`)).toBe(true);
  });
});

describe('windowHint', () => {
  it("marks the empty cell, names the row's own Runs per repo, is fixed in the row's settings and can be dismissed", () => {
    const hint = windowHint(
      { rowId: 'web', stageId: 'dev' },
      { provider: 'github', runsPerRepo: 200 },
    );
    expect(hint).toMatchObject({
      level: { kind: 'cell', rowId: 'web', stageId: 'dev' },
      target: {
        kind: 'settings',
        place: { level: 'row', rowId: 'web' },
        field: 'runsPerRepo',
      },
      dismissable: true,
    });
    expect(hint.message).toContain('read 200 runs,');
    expect(hint.message).toContain("the row's settings (Runs per repo)");
    expect(isWindowHint(hint)).toBe(true);
  });

  it("names an Amplify row's Jobs per branch", () => {
    const hint = windowHint(
      { rowId: 'site', stageId: 'prod' },
      { provider: 'amplify', jobsPerBranch: 7 },
    );
    expect(readLimit({ provider: 'amplify', jobsPerBranch: 7 })).toBe(
      '7 jobs per branch',
    );
    expect(hint.message).toContain('read 7 jobs per branch,');
    expect(hint.target).toEqual({
      kind: 'settings',
      place: { level: 'row', rowId: 'site' },
      field: 'jobsPerBranch',
    });
  });

  it('tells a window hint from other problems', () => {
    const [translation] = translationProblems(github, [
      { key: 'state', scope: 'record', kind: 'untranslated', sample: 1 },
    ]);
    expect(isWindowHint(translation)).toBe(false);
    const settingsProblem = problem({ kind: 'row', id: 'web' }, 'x', true, {
      target: {
        kind: 'settings',
        place: { level: 'row', rowId: 'web' },
        field: 'runsPerRepo',
      },
    });
    expect(isWindowHint(settingsProblem)).toBe(false);
  });
});
