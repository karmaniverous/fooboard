/**
 * Tests for an Amplify read group's translation problems (0.4.0 Design
 * *Reader options as settings*): rows reading one app with different
 * *Jobs per branch* read different windows of it, so a job in both is
 * translated in each; its problem counts once, by its branch and job id,
 * not once per window, while the same job id on two branches (ids count
 * per branch) counts twice.
 *
 * @module
 */
import { QueryClient } from '@tanstack/query-core';
import { describe, expect, it } from 'vitest';

import { measureBoard, measureScenario } from '@/demo/scenarios/measure';
import { MEASURE_AMPLIFY_APPS } from '@/demo/scenarios/measureBoard';
import type { Dashboard } from '@/domain/config/dashboard';
import type { AmplifyRow } from '@/domain/config/row';
import { all, give, is } from '@/domain/model/ruleBuilders';
import { sourceRuleFor } from '@/domain/model/sources';
import { rowSetting } from '@/domain/settings/resolve';
import { customiseSource, updateSource } from '@/editors/sources/customSource';
import { amplifyBranch, amplifyJobSummary } from '@/lib/amplify/sdkShapes';
import { createQueryEnv } from '@/query/client';
import { amplifyKey } from '@/query/keys';
import { AWS, rowOf } from '@/test/amplifyRows';
import { fetched } from '@/test/fakeReaders';
import { simProviders, simTransport } from '@/test/simDemo';

import { computeGroup, planGroups } from './groups';
import type { DeriveEnv } from './rowDerive';

const [APP] = MEASURE_AMPLIFY_APPS['marketing-site'];
const ROW = 'marketing-site';
/** The jobs on the app's one branch, newest first. */
const JOBS = 3;

/** A cache holding the app's `branches`, each read 3 and 1 jobs at a
 * time (job ids 3, 2, 1 on each: ids count per branch): the narrow
 * window's job is the wide window's newest. */
function seededEnv(branches: readonly string[] = ['main']): DeriveEnv {
  const client = new QueryClient();
  const { region, appId } = APP;
  client.setQueryData(
    amplifyKey(AWS, { call: 'branches', region, appId }),
    fetched(branches.map((branchName) => amplifyBranch({ branchName }))),
  );
  const jobs = Array.from({ length: JOBS }, (_, i) =>
    amplifyJobSummary({ jobId: String(JOBS - i), status: 'SUCCEED' }),
  );
  for (const branch of branches)
    for (const max of [JOBS, 1])
      client.setQueryData(
        amplifyKey(AWS, { call: 'jobs', region, appId, branch, max }),
        fetched(jobs.slice(0, max)),
      );
  const query = createQueryEnv({
    providers: (hooks) =>
      simProviders(
        hooks,
        simTransport(() => 0),
        measureScenario,
      ),
  });
  return {
    ...query,
    client,
    now: () => 0,
    fetchStartedAt: () => undefined,
    boostOf: () => undefined,
  };
}

/** The demo with the marketing site read 3 jobs per branch and a twin
 * row read 1, under an Amplify source rule whose `odd` key no job's
 * translation matches. */
function twoWindows(): Dashboard {
  const custom = customiseSource(
    measureBoard,
    sourceRuleFor(measureBoard, 'amplify').id,
  );
  const rule = sourceRuleFor(custom, 'amplify');
  const board = updateSource(custom, {
    ...rule,
    keys: [
      ...rule.keys,
      { name: 'odd', translations: [give('x', all(is('$.job.status', 'NO')))] },
    ],
  });
  const site = rowOf(ROW);
  const twin: AmplifyRow = {
    ...site,
    id: `${ROW}-twin`,
    // Outside the site's row group: it sets the AWS key the site inherits.
    settings: {
      ...site.settings,
      awsKey: rowSetting(board, site, 'awsKey').value,
      jobsPerBranch: 1,
    },
  };
  return {
    ...board,
    rows: board.rows.flatMap((r) =>
      r.id === ROW
        ? [
            { ...site, settings: { ...site.settings, jobsPerBranch: JOBS } },
            twin,
          ]
        : [r],
    ),
  };
}

/** The `odd` key's problems the marketing site's group reports. */
function oddProblems(env: DeriveEnv, dashboard: Dashboard) {
  const plans = [...planGroups(env, dashboard).values()].filter(
    (plan) => plan.kind === 'amplify' && plan.app.appId === APP.appId,
  );
  return plans
    .flatMap((plan) => computeGroup(env, dashboard, plan, new Map()).problems)
    .filter((p) => p.message.includes('key odd'));
}

describe("an Amplify group's translation problems", () => {
  it('count the same job id on two branches twice', () => {
    expect(
      oddProblems(seededEnv(['main', 'dev']), twoWindows()).map(
        (p) => p.message,
      ),
    ).toEqual([expect.stringContaining(`(${String(2 * JOBS)}×`)]);
  });

  it('count each job once, whatever windows read it', () => {
    const env = seededEnv();
    const dashboard = twoWindows();
    const plans = [...planGroups(env, dashboard).values()].filter(
      (plan) => plan.kind === 'amplify' && plan.app.appId === APP.appId,
    );
    expect(
      plans.flatMap((plan) => plan.readers.map((r) => r.row.id)).sort(),
    ).toEqual([ROW, `${ROW}-twin`]);
    expect(oddProblems(env, dashboard).map((p) => p.message)).toEqual([
      expect.stringContaining(`(${String(JOBS)}×`),
    ]);
  });
});
