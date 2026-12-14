/**
 * Tests for status-set badge rules in the consistency check (0.4.0): a
 * badge rule is checked like a cell-status rule, on the full record's
 * keys (steps included), and its problems are marked on its set.
 *
 * @module
 */
import { describe, expect, it } from 'vitest';

import { DashboardSchema } from '@/domain/config/dashboard';
import { branchRules } from '@/domain/config/placement';
import { PRESET_IDS } from '@/domain/config/statusSets';
import { all, exists } from '@/domain/model/ruleBuilders';
import { presetById } from '@/domain/statuses/presets';

import { configProblems } from './problems';

const badge = (path: string) => ({
  id: 'flagged',
  name: 'flagged',
  color: '#64748b',
  icon: 'flag',
  rule: all(exists(path)),
});

const board = (path: string) =>
  DashboardSchema.parse({
    id: 'd',
    name: 'd',
    stages: [{ id: 'dev', name: 'Dev', rules: branchRules('dev') }],
    rows: [{ type: 'github', id: 'web', repo: 'a/web', displayName: 'web' }],
    customStatusSets: [
      {
        ...presetById(PRESET_IDS.githubDeployTest),
        id: 'mine',
        name: 'Mine',
        badges: [badge(path)],
      },
    ],
    settings: { statusSets: { github: 'mine' } },
  });

const problemsOf = (path: string) =>
  configProblems(board(path))
    .filter((p) => p.severity === 'problem')
    .map((p) => [p.level, p.message]);

describe('badge rules in the consistency check', () => {
  it('accepts a badge rule over a step key', () => {
    expect(
      problemsOf(
        "$.items[?@.name == 'ci / Scan'].steps[?@.state == 'succeeded']",
      ),
    ).toEqual([]);
  });

  it("reports a badge rule's unknown step key on its set", () => {
    expect(
      problemsOf("$.items[?@.name == 'ci / Scan'].steps[?@.status == 'x']"),
    ).toEqual([
      [
        { kind: 'statusSet', id: 'mine' },
        'Mine: badge flagged rule: GitHub gives no item key steps.status',
      ],
    ]);
  });
});
