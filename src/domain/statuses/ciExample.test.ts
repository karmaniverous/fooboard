/**
 * The 0.4.0 `ci` example (Design, *Example: `ci` phases as a status
 * set*; Verification [D2]): each case and timeline it lists classifies as
 * the example says, over the built-in GitHub source rule's job steps, and
 * every record translates without problems (a queued job has no steps; a
 * running job lists its later steps queued).
 *
 * @module
 */
import { describe, expect, it } from 'vitest';

import type {
  GithubJobConclusion,
  GithubJobStatus,
  GithubWorkflowJob,
} from '@/domain/derivation/types';
import { builtinSourceFor } from '@/domain/model/builtinSources';
import { type CellRules, placeCell } from '@/domain/model/cell';
import { asJson } from '@/domain/model/json';
import { translate } from '@/domain/model/translate';
import { always } from '@/domain/rules/always';
import {
  CHECK_JOBS,
  CI_STATUSES as I,
  ciItemRule,
  ciStatusSet,
  DEPLOY_JOB,
  DEPLOY_STEPS,
  PUBLISH_DOCS_JOB,
} from '@/test/ciExample';

/** A job's or step's state, as GitHub reports it. */
type State = readonly [GithubJobStatus, GithubJobConclusion];
const Q: State = ['queued', null];
const R: State = ['in_progress', null];
const OK: State = ['completed', 'success'];
const FAIL: State = ['completed', 'failure'];
const CANCEL: State = ['completed', 'cancelled'];
const SKIP: State = ['completed', 'skipped'];

/** `ci / Deploy`'s steps in order. */
const ORDER = Object.values(DEPLOY_STEPS);

/** Steps for `states`, in `ORDER`; the rest queued (a running job lists
 * them before they run). */
const steps = (...states: State[]): GithubWorkflowJob['steps'] =>
  ORDER.map((name, i) => {
    const [status, conclusion] = states[i] ?? Q;
    return {
      name,
      number: i + 1,
      status,
      conclusion,
      startedAt: status === 'queued' ? null : '2026-12-13T00:01:00Z',
      completedAt: status === 'completed' ? '2026-12-13T00:02:00Z' : null,
      htmlUrl: `https://github.com/acme/api/actions/runs/1/job/9#step:${String(i + 1)}:1`,
    };
  });

let nextId = 1;
const job = (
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
const checks = (state: State = OK) => CHECK_JOBS.map((n) => job(n, state));

/** `ci / Deploy` in `state` with its steps in `stepStates`. */
const deploy = (state: State, ...stepStates: State[]) =>
  job(DEPLOY_JOB, state, state === Q ? [] : steps(...stepStates));

const rules: CellRules = {
  record: always,
  items: ciItemRule,
  stage: always,
  set: ciStatusSet,
  order: builtinSourceFor('github').order,
};

/** The example's status for a run of `jobs`; fails on any key problem. */
function statusOf(jobs: GithubWorkflowJob[]): string | undefined {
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
  return placeCell([record], rules)?.status?.id;
}

/** Up to `Post-deploy`, every step succeeded. */
const DEPLOYED = [OK, OK, OK, OK, OK] as const;
/** Every step succeeded. */
const ALL_OK = ORDER.map(() => OK);

describe('the ci example', () => {
  it.each([
    ['Tested', [...checks(), deploy(OK, ...ALL_OK)], I.tested],
    [
      'Tested with Await service skipped (no ready-path)',
      [...checks(), deploy(OK, ...DEPLOYED, OK, SKIP, OK, OK, OK)],
      I.tested,
    ],
    [
      'Deploy Skipped: the job skipped',
      [...checks(), job(DEPLOY_JOB, SKIP)],
      I.deploySkipped,
    ],
    [
      'Deploy Skipped: its Deploy step skipped, the job succeeded',
      [
        ...checks(),
        deploy(OK, OK, OK, OK, SKIP, SKIP, SKIP, SKIP, SKIP, OK, OK),
      ],
      I.deploySkipped,
    ],
    [
      'Checks Failed',
      [
        ...checks().filter((j) => j.name !== 'ci / Scan'),
        job('ci / Scan', FAIL),
        job(DEPLOY_JOB, SKIP),
      ],
      I.checksFailed,
    ],
    [
      'Tests Failed: Test failed',
      [...checks(), deploy(FAIL, ...DEPLOYED, OK, OK, FAIL, OK, OK)],
      I.testsFailed,
    ],
    [
      'Tests Failed: the deploy-role step failed',
      [...checks(), deploy(FAIL, ...DEPLOYED, FAIL, SKIP, SKIP, OK, OK)],
      I.testsFailed,
    ],
    [
      'Tests Failed: a Post step failed after Test succeeded, while it runs',
      [...checks(), deploy(R, ...DEPLOYED, OK, OK, OK, FAIL, R)],
      I.testsFailed,
    ],
    [
      'Tests Failed: a Post step failed after Test succeeded, once it ends',
      [...checks(), deploy(FAIL, ...DEPLOYED, OK, OK, OK, FAIL, OK)],
      I.testsFailed,
    ],
    [
      'Deploy Failed: a deploy step failed',
      [
        ...checks(),
        deploy(FAIL, OK, OK, OK, FAIL, SKIP, SKIP, SKIP, SKIP, OK, OK),
      ],
      I.deployFailed,
    ],
    [
      'Deploy Failed: a deploy step failed while the job runs',
      [...checks(), deploy(R, OK, OK, FAIL)],
      I.deployFailed,
    ],
    [
      'Deploy Failed: a Post step failed with every test step skipped, while the job runs',
      [...checks(), deploy(R, ...DEPLOYED, SKIP, SKIP, SKIP, FAIL, R)],
      I.deployFailed,
    ],
    [
      'Tests Skipped once the job stops',
      [...checks(), deploy(OK, ...DEPLOYED, SKIP, SKIP, SKIP, OK, OK)],
      I.testsSkipped,
    ],
    [
      'Deployed, not Tests Skipped, after a cancel between Post-deploy and the next step',
      [...checks(), deploy(R, ...DEPLOYED, SKIP, SKIP, SKIP, R)],
      I.deployed,
    ],
    [
      'Cancelled once that cancelled job ends',
      [...checks(), deploy(CANCEL, ...DEPLOYED, SKIP, SKIP, SKIP, OK, OK)],
      I.cancelled,
    ],
    [
      'Cancelled: a queued Deploy displaced',
      [...checks(), job(DEPLOY_JOB, CANCEL)],
      I.cancelled,
    ],
    [
      'Cancelled: a superseded run',
      [...checks(CANCEL), job(DEPLOY_JOB, CANCEL)],
      I.cancelled,
    ],
    [
      "Cancelled: a re-run's Superseded check failed",
      [
        ...checks(),
        deploy(FAIL, OK, FAIL, SKIP, SKIP, SKIP, SKIP, SKIP, SKIP, OK, OK),
      ],
      I.cancelled,
    ],
    [
      'Cancelled: the job timed out (hung step cancelled, later ones skipped)',
      [
        ...checks(),
        deploy(CANCEL, OK, OK, OK, CANCEL, SKIP, SKIP, SKIP, SKIP, OK, OK),
      ],
      I.cancelled,
    ],
    [
      'Cancelled while the cancelled job runs its post steps, during deploy',
      [...checks(), deploy(R, OK, OK, OK, OK, CANCEL, SKIP, SKIP, SKIP, R)],
      I.cancelled,
    ],
    [
      'Cancelled while the cancelled job runs its post steps, during testing',
      [...checks(), deploy(R, ...DEPLOYED, OK, OK, CANCEL, R)],
      I.cancelled,
    ],
    [
      'Checked only once Package Checks succeeded: other checks listed first',
      [job('ci / Detect', OK)],
      I.queued,
    ],
    [
      'Checking while Package Checks runs',
      [...checks().slice(0, 2), job('ci / Package Checks', R)],
      I.checking,
    ],
    [
      'A Publish Docs failure changes no status',
      [...checks(), deploy(OK, ...ALL_OK), job(PUBLISH_DOCS_JOB, FAIL)],
      I.tested,
    ],
  ] as const)('%s', (_, jobs, expected) => {
    expect(statusOf([...jobs])).toBe(expected);
  });

  it('with no AWS account, reads Deploying until the job ends, then Deploy Skipped', () => {
    const skipped = [OK, OK, OK, SKIP, SKIP, SKIP, SKIP, SKIP] as const;
    expect(statusOf([...checks(), deploy(R, ...skipped, R)])).toBe(I.deploying);
    expect(statusOf([...checks(), deploy(OK, ...skipped, OK, OK)])).toBe(
      I.deploySkipped,
    );
  });

  it('runs Checking, Checked, Deploying, Deployed, Testing, Tested without flickering back', () => {
    const timeline: GithubWorkflowJob[][] = [
      [...checks(Q), deploy(Q)],
      [...checks(R), deploy(Q)],
      [...checks(), deploy(Q)],
      [...checks(), deploy(R, R)],
      [...checks(), deploy(R, OK, R)],
      [...checks(), deploy(R, OK, OK, OK, R)],
      [...checks(), deploy(R, OK, OK, OK, OK, R)],
      [...checks(), deploy(R, ...DEPLOYED)],
      [...checks(), deploy(R, ...DEPLOYED, R)],
      [...checks(), deploy(R, ...DEPLOYED, OK, R)],
      [...checks(), deploy(R, ...DEPLOYED, OK, OK, R)],
      [...checks(), deploy(R, ...DEPLOYED, OK, OK, OK, R)],
      [...checks(), deploy(R, ...DEPLOYED, OK, OK, OK, OK, R)],
      [...checks(), deploy(OK, ...ALL_OK)],
    ];
    const seen = timeline.map(statusOf);
    const phases = seen.filter((s, i) => s !== seen[i - 1]);
    expect(phases).toEqual([
      I.checking,
      I.checked,
      I.deploying,
      I.deployed,
      I.testing,
      I.tested,
    ]);
  });
});
