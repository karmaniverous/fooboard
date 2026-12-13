/**
 * Tests for the reader settings in the settings editor (0.4.0 Design
 * *Reader options as settings*, Decisions 119 and 130.3): *Runs per
 * repo* shows what it inherits and its request cost, sets a typed value
 * here held to its bounds and ignores a non-number; *Skip pull-request
 * runs* is a choice; an Amplify row's *Jobs per branch*, and its branch
 * rule set here from what it inherits and previewed on the branch lists
 * of the apps the place's rows read, not other apps'; a column offers
 * none of them.
 *
 * @module
 */
import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';

import { type Dashboard, DashboardSchema } from '@/domain/config/dashboard';
import { all, is } from '@/domain/model/ruleBuilders';
import type { SettingsPlace } from '@/domain/settings/places';
import { MAX_GITHUB_RUNS } from '@/domain/settings/reader';
import { GITHUB_PER_PAGE } from '@/lib/github';
import { choose } from '@/test/choose';

import { type BranchSample, BranchSamplesContext } from '../rules/samples';
import { SettingsEntries } from './SettingsEditor';

const start = DashboardSchema.parse({
  id: 'd',
  name: 'Board',
  stages: [{ id: 'dev', name: 'dev' }],
  rows: [
    { type: 'github', id: 'api', repo: 'acme/api', displayName: 'api' },
    {
      type: 'amplify',
      id: 'site',
      displayName: 'site',
      pinnedApps: [{ region: 'us-east-1', appId: 'a1' }],
    },
  ],
});

/** The site's app has two branches; another row's app has a third. */
const SAMPLES: BranchSample[] = [
  {
    rowIds: ['site'],
    branches: [{ branchName: 'main' }, { branchName: 'feature/x' }],
  },
  { rowIds: ['other'], branches: [{ branchName: 'main' }] },
];

function setup(place: SettingsPlace, first: Dashboard = start) {
  const latest = { current: first };
  function Harness(): React.JSX.Element {
    const [d, setD] = useState<Dashboard>(first);
    return (
      <BranchSamplesContext value={SAMPLES}>
        <SettingsEntries
          dashboard={d}
          place={place}
          onChange={(next) => {
            latest.current = next;
            setD(next);
          }}
        />
      </BranchSamplesContext>
    );
  }
  render(<Harness />);
  return latest;
}

const type = (name: string, value: string) => {
  const input = screen.getByRole('textbox', { name });
  fireEvent.change(input, { target: { value } });
  fireEvent.blur(input);
};

describe('the reader settings in the settings editor', () => {
  it('sets Runs per repo here, held to its bounds, with its request cost', () => {
    const latest = setup({ level: 'row', rowId: 'api' });
    const name = 'Runs per repo for Row api';
    expect(screen.getByRole('textbox', { name })).toHaveAttribute(
      'placeholder',
      '100',
    );
    expect(screen.getByText('Built-in (100)')).toBeVisible();
    expect(screen.getByText('1 request per repo per poll')).toBeVisible();
    const runs = GITHUB_PER_PAGE * 2 + 1;
    type(name, String(runs));
    expect(latest.current.rows[0]?.settings.runsPerRepo).toBe(runs);
    expect(screen.getByText('3 requests per repo per poll')).toBeVisible();
    type(name, String(MAX_GITHUB_RUNS + 100));
    expect(latest.current.rows[0]?.settings.runsPerRepo).toBe(MAX_GITHUB_RUNS);
    type(name, 'lots');
    expect(latest.current.rows[0]?.settings.runsPerRepo).toBe(MAX_GITHUB_RUNS);
  });

  it('chooses whether to skip pull-request runs', () => {
    const latest = setup({ level: 'row', rowId: 'api' });
    choose(
      screen.getByRole('combobox', {
        name: 'Skip pull-request runs for Row api',
      }),
      'No: read them',
    );
    expect(latest.current.rows[0]?.settings.skipPullRequests).toBe(false);
    choose(
      screen.getByRole('combobox', {
        name: 'Skip pull-request runs for Row api',
      }),
      'Yes: skip them',
    );
    expect(latest.current.rows[0]?.settings.skipPullRequests).toBe(true);
  });

  it("sets an Amplify row's Jobs per branch, and its branch rule previewed on its own apps' branches", () => {
    const latest = setup({ level: 'row', rowId: 'site' });
    expect(screen.queryByRole('textbox', { name: /Runs per repo/ })).toBeNull();
    type('Jobs per branch for Row site', '50');
    expect(latest.current.rows[1]?.settings.jobsPerBranch).toBe(50);
    expect(screen.getByText('Every branch')).toBeVisible();
    fireEvent.click(
      screen.getByRole('button', {
        name: 'Set here: Branch rule for Row site',
      }),
    );
    expect(latest.current.rows[1]?.settings.branchRule).toEqual({
      combine: 'and',
      checks: [],
    });
  });

  it("previews a branch rule on the branches of the place's rows' apps only", () => {
    const [api, site] = start.rows;
    if (site.type !== 'amplify') throw new Error('no Amplify row');
    setup(
      { level: 'row', rowId: 'site' },
      {
        ...start,
        rows: [
          api,
          {
            ...site,
            settings: { branchRule: all(is('$.branchName', 'main')) },
          },
        ],
      },
    );
    // 1 of the site's app's 2 branches; the other row's app isn't counted.
    expect(screen.getByText('Rule matches 1 of 2 branches')).toBeVisible();
  });

  it('offers none of them at a column', () => {
    setup({ level: 'column', stageId: 'dev' });
    expect(screen.queryByText(/Runs per repo/)).toBeNull();
    expect(screen.queryByText(/Jobs per branch/)).toBeNull();
    expect(screen.queryByText(/Branch rule/)).toBeNull();
  });
});
