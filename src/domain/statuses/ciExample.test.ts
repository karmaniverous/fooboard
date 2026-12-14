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

import type { GithubWorkflowJob } from '@/domain/derivation/types';
import {
  CI_STATUSES as I,
  DEPLOY_JOB,
  PACKAGE_CHECKS,
  PUBLISH_DOCS_JOB,
} from '@/test/ciExample';
import {
  ALL_OK,
  CANCEL,
  checks,
  deploy,
  DEPLOYED,
  FAIL,
  job,
  OK,
  Q,
  R,
  SKIP,
  statusOf,
} from '@/test/ciRuns';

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
      'Testing, not Deployed, after a cancel between two test steps, while post steps run',
      [...checks(), deploy(R, ...DEPLOYED, OK, SKIP, SKIP, R)],
      I.testing,
    ],
    [
      'Tests Skipped, not Testing, once a job with a test step started ends with Test skipped',
      [...checks(), deploy(OK, ...DEPLOYED, OK, OK, SKIP, OK, OK)],
      I.testsSkipped,
    ],
    [
      'Cancelled once that job ends',
      [...checks(), deploy(CANCEL, ...DEPLOYED, OK, SKIP, SKIP, OK, OK)],
      I.cancelled,
    ],
    [
      'Checked only once Package Checks succeeded: other checks listed first',
      [job('ci / Detect', OK)],
      I.queued,
    ],
    [
      'Checking while Package Checks runs',
      [...checks().slice(0, 2), job(PACKAGE_CHECKS, R)],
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
