/**
 * Tests for branch-rule problems (0.4.0 Design *Window hint and
 * problems*): a branch rule whose checks can't run is reported at the
 * settings level that holds it, with that setting as the place to fix
 * it, as item-rule problems are.
 *
 * @module
 */
import { describe, expect, it } from 'vitest';

import { DashboardSchema } from '@/domain/config/dashboard';

import { configProblems } from './problems';

const base = {
  id: 'd',
  name: 'd',
  stages: [{ id: 'dev', name: 'Dev' }],
};
const amplifyRow = {
  type: 'amplify',
  id: 'site',
  repo: 'a/site',
  displayName: 'site',
  pinnedApps: [{ region: 'us-east-1', appId: 'x' }],
};
const all3 = (d: unknown) => configProblems(DashboardSchema.parse(d));

describe('branch rule problems', () => {
  it('are reported at the settings level that holds the rule', () => {
    const bad = {
      checks: [{ path: '$.branchName', operator: 'regex', value: '(' }],
    };
    const found = all3({
      ...base,
      rows: [amplifyRow],
      rowGroups: [
        {
          id: 'web',
          label: 'Web',
          memberIds: ['site'],
          settings: { branchRule: bad },
        },
      ],
    }).filter((p) => p.message.startsWith('branch rule:'));
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({
      level: { kind: 'rowGroup', id: 'web' },
      target: {
        kind: 'settings',
        place: { level: 'rowGroup', groupId: 'web' },
        field: 'branchRule',
      },
    });
  });
});
