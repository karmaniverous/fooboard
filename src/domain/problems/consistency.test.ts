/**
 * Tests for the consistency check over nested keys (a step's keys are
 * known, an unknown step key is reported, every rule of the `ci` example
 * passes) and the unused-source note: one per source, naming at most
 * PLACES_LISTED places.
 *
 * @module
 */
import { describe, expect, it } from 'vitest';

import { builtinSourceFor } from '@/domain/model/builtinSources';
import { all, exists, is } from '@/domain/model/ruleBuilders';
import { always } from '@/domain/rules/always';
import { ciStatusSet } from '@/test/ciExample';

import { PLACES_LISTED, siteProblems, unusedSourceNotes } from './consistency';
import type { RuleSite } from './sites';

const site = (id: string, rule = all(is('$.branch', 'main'))): RuleSite => ({
  level: { kind: 'stage', id },
  target: { kind: 'stage', id },
  what: 'Amplify stage rule',
  provider: 'amplify',
  rule,
  scope: 'record',
  sharedBy: ['web'],
});

const github = builtinSourceFor('github');

/** A GitHub status rule testing `path`. */
const statusSite = (
  path: string,
  scope: RuleSite['scope'] = 'record',
): RuleSite => ({
  level: { kind: 'statusSet', id: 'ci' },
  target: { kind: 'statusSet', id: 'ci' },
  what: 'status Deployed',
  provider: 'github',
  rule: all(exists(path)),
  scope,
});

describe('siteProblems over steps', () => {
  it.each([
    "$.items[?@.name == 'ci / Deploy'].steps[?@.name == 'Test' && @.state == 'failed']",
    '$.items[*].steps[*].link',
    '$.items[*].steps[*].completedAt',
  ])('accepts %s', (path) => {
    expect(siteProblems(statusSite(path), github)).toEqual([]);
  });

  it('accepts a step key in an item rule', () => {
    expect(
      siteProblems(statusSite('$.steps[*].state', 'item'), github),
    ).toEqual([]);
  });

  it("reads `$` in an item rule's filter as the job, not the record", () => {
    expect(
      siteProblems(statusSite('$.steps[?@.name == $.name]', 'item'), github),
    ).toEqual([]);
    expect(
      siteProblems(
        statusSite('$.steps[?@.name == $.workflow]', 'item'),
        github,
      ).map((p) => p.message),
    ).toEqual(['status Deployed: GitHub gives no item key workflow']);
  });

  it('reports an unknown step key', () => {
    const problems = siteProblems(
      statusSite("$.items[*].steps[?@.status == 'failure']"),
      github,
    );
    expect(problems.map((p) => p.message)).toEqual([
      'status Deployed: GitHub gives no item key steps.status',
    ]);
  });

  it('accepts every rule of the ci example', () => {
    const rules = [ciStatusSet.items, ...ciStatusSet.cell.map((c) => c.rule)];
    expect(
      rules.flatMap((rule, i) =>
        siteProblems(
          { ...statusSite('$'), rule, scope: i === 0 ? 'item' : 'record' },
          github,
        ),
      ),
    ).toEqual([]);
  });
});

describe('unusedSourceNotes', () => {
  it('names at most PLACES_LISTED places, then says there are more', () => {
    const many = Array.from({ length: PLACES_LISTED + 1 }, (_, i) =>
      site(`s${String(i)}`),
    );
    const [note] = unusedSourceNotes(many, [{ id: 'web', type: 'github' }]);
    const named = Array.from(
      { length: PLACES_LISTED },
      (_, i) => `stage s${String(i)}`,
    ).join(', ');
    expect(note.message).toBe(
      `Amplify rules where no row reads Amplify, so unused: ${named}, ...`,
    );
    expect(note.severity).toBe('note');
  });

  it('ignores empty rules and rules a row of their source reaches', () => {
    expect(
      unusedSourceNotes(
        [site('a', always), site('b')],
        [{ id: 'web', type: 'amplify' }],
      ),
    ).toEqual([]);
  });
});
