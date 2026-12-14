/**
 * Runs of the 0.4.0 `ci` example's workflow for its tests: jobs and
 * `ci / Deploy`'s steps in given states, and the status the example's
 * set gives such a run over the built-in GitHub source rule, with its
 * badges (failing the test on any translation problem). Synthetic: names are the fixture's.
 *
 * @module
 */
import { expect } from 'vitest';

import type {
  GithubJobConclusion,
  GithubJobStatus,
  GithubWorkflowJob,
} from '@/domain/derivation/types';
import { builtinSourceFor } from '@/domain/model/builtinSources';
import {
  type CellRules,
  placeCell,
  type PlacedRecord,
} from '@/domain/model/cell';
import { asJson } from '@/domain/model/json';
import { translate } from '@/domain/model/translate';
import { always } from '@/domain/rules/always';
import { matchedBadges } from '@/domain/statuses/badges';

import {
  CHECK_JOBS,
  ciItemRule,
  ciStatusSet,
  DEPLOY_JOB,
  DEPLOY_STEPS,
  SCAN_JOB,
  SCAN_MARKER_STEP,
} from './ciExample';

/** A job's or step's state, as GitHub reports it. */
export type State = readonly [GithubJobStatus, GithubJobConclusion];
export const Q: State = ['queued', null];
export const R: State = ['in_progress', null];
export const OK: State = ['completed', 'success'];
export const FAIL: State = ['completed', 'failure'];
export const CANCEL: State = ['completed', 'cancelled'];
export const SKIP: State = ['completed', 'skipped'];

/** `ci / Deploy`'s steps in order. */
const ORDER = Object.values(DEPLOY_STEPS);

/** Step `number`, `name`, in `state`. */
const step = (
  name: string,
  number: number,
  [status, conclusion]: State,
): GithubWorkflowJob['steps'][number] => ({
  name,
  number,
  status,
  conclusion,
  startedAt: status === 'queued' ? null : '2026-12-13T00:01:00Z',
  completedAt: status === 'completed' ? '2026-12-13T00:02:00Z' : null,
  htmlUrl: `https://github.com/acme/api/actions/runs/1/job/9#step:${String(number)}:1`,
});

/** Steps for `states`, in `ORDER`; the rest queued (a running job lists
 * them before they run). */
const steps = (...states: State[]): GithubWorkflowJob['steps'] =>
  ORDER.map((name, i) => step(name, i + 1, states[i] ?? Q));

let nextId = 1;
export const job = (
  name: string,
  [status, conclusion]: State,
  jobSteps: GithubWorkflowJob['steps'] = [],
): GithubWorkflowJob => ({
  id: nextId++,
  runId: 1,
  runAttempt: 1,
  name,
  status,
  conclusion,
  startedAt: status === 'queued' ? null : '2026-12-13T00:01:00Z',
  completedAt: status === 'completed' ? '2026-12-13T00:02:00Z' : null,
  htmlUrl: 'https://github.com/acme/api/actions/runs/1/job/9',
  steps: jobSteps,
});

/** Every check job in `state`. */
export const checks = (state: State = OK): GithubWorkflowJob[] =>
  CHECK_JOBS.map((n) => job(n, state));

/** `ci / Deploy` in `state` with its steps in `stepStates`. */
export const deploy = (
  state: State,
  ...stepStates: State[]
): GithubWorkflowJob =>
  job(DEPLOY_JOB, state, state === Q ? [] : steps(...stepStates));

const rules: CellRules = {
  record: always,
  items: ciItemRule,
  stage: always,
  set: ciStatusSet,
  order: builtinSourceFor('github').order,
};

/** `ci / Scan` succeeded, its marker step (`Secret scan warning`) in
 * `marker`: succeeded when the scan didn't finish, skipped when it did. */
export const scan = (marker: State): GithubWorkflowJob =>
  job(SCAN_JOB, OK, [
    step('Secret scan', 1, OK),
    step(SCAN_MARKER_STEP, 2, marker),
  ]);

/** The example's status for a run of `jobs`; fails on any key problem. */
export const statusOf = (jobs: GithubWorkflowJob[]): string | undefined =>
  placedOf(jobs)?.status?.id;

/** The example's badges on a run of `jobs`, by id, in the set's order. */
export const badgesOf = (jobs: GithubWorkflowJob[]): string[] => {
  const placed = placedOf(jobs);
  return placed ? matchedBadges(ciStatusSet, placed.full).map((b) => b.id) : [];
};

/** The example's cell for a run of `jobs`; fails on any key problem. */
function placedOf(jobs: GithubWorkflowJob[]): PlacedRecord | undefined {
  const raw = {
    run: {
      id: 1,
      workflowName: 'API',
      headBranch: 'dev',
      headSha: 'abc',
      createdAt: '2026-12-13T00:00:00Z',
      event: 'push',
      htmlUrl: 'https://github.com/acme/api/actions/runs/1',
    },
    jobs,
  };
  const { record, problems } = translate(
    builtinSourceFor('github'),
    asJson(raw),
  );
  expect(problems).toEqual([]);
  return placeCell([record], rules);
}

/** Up to `Post-deploy`, every step succeeded. */
export const DEPLOYED = [OK, OK, OK, OK, OK] as const;
/** Every step succeeded. */
export const ALL_OK = ORDER.map(() => OK);
