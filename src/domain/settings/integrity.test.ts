/**
 * Tests for the settings a place may not hold (spec.md §3.11
 * *Fallbacks*; 0.4.0 Decisions 129.1 and 130.5): another source's
 * per-source setting, or an AWS key on a GitHub row; a reader setting at
 * a column, column group or cell, or another source's on a row, rejected
 * by the dashboard schema at its path; and the places that may hold
 * them.
 *
 * @module
 */
import { describe, expect, it } from 'vitest';

import { DashboardSchema } from '@/domain/config/dashboard';

describe('rowSettingsIssues', () => {
  it.each([
    [
      "the other source's status set",
      { settings: { statusSets: { amplify: 'amplify' } } },
      ['rows', 0, 'settings', 'statusSets', 'amplify'],
      'a github row cannot set the amplify status set',
    ],
    [
      "the other source's item rule, in a cell",
      { cellSettings: { dev: { itemRules: { amplify: { checks: [] } } } } },
      ['rows', 0, 'cellSettings', 'dev', 'itemRules', 'amplify'],
      'a github row cannot set the amplify item rule',
    ],
    [
      'an AWS key',
      { settings: { awsKey: 'aws' } },
      ['rows', 0, 'settings', 'awsKey'],
      'a GitHub row reads no AWS key',
    ],
  ])('rejects %s on a GitHub row', (_label, extra, path, message) => {
    const parsed = DashboardSchema.safeParse({
      id: 'd1',
      name: 'Dashboard 1',
      credentials: [{ id: 'aws', kind: 'aws', label: 'aws' }],
      stages: [{ id: 'dev', name: 'dev' }],
      rows: [
        { type: 'github', id: 'r', repo: 'acme/r', displayName: 'r', ...extra },
      ],
    });
    expect(parsed.error?.issues).toEqual([
      expect.objectContaining({ path, message }),
    ]);
  });
});

/** A dashboard with a GitHub row `gh`, an Amplify row `site`, a column
 * `dev` in a column group `pre`, and `change` applied. */
const dashboardWith = (change: Record<string, unknown>) =>
  DashboardSchema.safeParse({
    id: 'd1',
    name: 'Dashboard 1',
    stages: [{ id: 'dev', name: 'dev' }],
    columnGroups: [{ id: 'pre', memberIds: ['dev'] }],
    rows: [
      { type: 'github', id: 'gh', repo: 'acme/gh', displayName: 'gh' },
      {
        type: 'amplify',
        id: 'site',
        displayName: 'site',
        pinnedApps: [{ region: 'us-east-1', appId: 'a1' }],
      },
    ],
    ...change,
  });

describe('the reader settings', () => {
  it.each([
    [
      'a column',
      { stages: [{ id: 'dev', name: 'dev', settings: { runsPerRepo: 200 } }] },
      ['stages', 0, 'settings', 'runsPerRepo'],
      "a column cannot set Runs per repo: a row's reads serve all its cells",
    ],
    [
      'a column group',
      {
        columnGroups: [
          { id: 'pre', memberIds: ['dev'], settings: { jobsPerBranch: 5 } },
        ],
      },
      ['columnGroups', 0, 'settings', 'jobsPerBranch'],
      "a column group cannot set Jobs per branch: a row's reads serve all its cells",
    ],
    [
      'a cell',
      {
        rows: [
          {
            type: 'github',
            id: 'gh',
            repo: 'acme/gh',
            displayName: 'gh',
            cellSettings: { dev: { skipPullRequests: false } },
          },
        ],
      },
      ['rows', 0, 'cellSettings', 'dev', 'skipPullRequests'],
      "a cell cannot set Skip pull-request runs: a row's reads serve all its cells",
    ],
    [
      'a GitHub reader field on an Amplify row',
      {
        rows: [
          {
            type: 'amplify',
            id: 'site',
            displayName: 'site',
            pinnedApps: [{ region: 'us-east-1', appId: 'a1' }],
            settings: { runsPerRepo: 200 },
          },
        ],
      },
      ['rows', 0, 'settings', 'runsPerRepo'],
      'an Amplify row cannot set Runs per repo, which GitHub rows read',
    ],
    [
      'an Amplify reader field on a GitHub row',
      {
        rows: [
          {
            type: 'github',
            id: 'gh',
            repo: 'acme/gh',
            displayName: 'gh',
            settings: { branchRule: { checks: [] } },
          },
        ],
      },
      ['rows', 0, 'settings', 'branchRule'],
      'a GitHub row cannot set Branch rule, which Amplify rows read',
    ],
  ])('are refused on %s', (_label, change, path, message) => {
    expect(dashboardWith(change).error?.issues).toEqual([
      expect.objectContaining({ path, message }),
    ]);
  });

  it('are held by the dashboard, a row group (either source) and a row of their source', () => {
    const parsed = dashboardWith({
      settings: { runsPerRepo: 200, jobsPerBranch: 5 },
      rowGroups: [
        {
          id: 'all',
          memberIds: ['gh', 'site'],
          settings: { skipPullRequests: false, branchRule: { checks: [] } },
        },
      ],
      rows: [
        {
          type: 'github',
          id: 'gh',
          repo: 'acme/gh',
          displayName: 'gh',
          settings: { runsPerRepo: 300, skipPullRequests: true },
        },
        {
          type: 'amplify',
          id: 'site',
          displayName: 'site',
          pinnedApps: [{ region: 'us-east-1', appId: 'a1' }],
          settings: { jobsPerBranch: 50 },
        },
      ],
    });
    expect(parsed.error).toBeUndefined();
  });
});
