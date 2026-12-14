/**
 * The 0.4.0 `ci` example's status-set badges (Verification [D3]): *scan
 * skipped* shows when Scan's marker step succeeded and not when it was
 * skipped; *docs publish failed* shows when `ci / Publish Docs` failed;
 * neither changes the run's status.
 *
 * @module
 */
import { describe, expect, it } from 'vitest';

import {
  CI_BADGES as B,
  CI_STATUSES as I,
  PUBLISH_DOCS_JOB,
  SCAN_JOB,
} from '@/test/ciExample';
import {
  ALL_OK,
  badgesOf,
  checks,
  deploy,
  FAIL,
  job,
  OK,
  scan,
  SKIP,
  statusOf,
} from '@/test/ciRuns';

/** A tested run whose Scan job's marker step is in `marker`. */
const tested = (marker: typeof OK, ...more: ReturnType<typeof job>[]) => [
  ...checks().filter((j) => j.name !== SCAN_JOB),
  scan(marker),
  deploy(OK, ...ALL_OK),
  ...more,
];

describe("the ci example's badges", () => {
  it('shows scan skipped when the marker step succeeded', () => {
    expect(badgesOf(tested(OK))).toEqual([B.scanSkipped]);
  });

  it('shows no badge when the marker step was skipped', () => {
    expect(badgesOf(tested(SKIP))).toEqual([]);
  });

  it('shows docs publish failed when Publish Docs failed', () => {
    expect(badgesOf(tested(SKIP, job(PUBLISH_DOCS_JOB, FAIL)))).toEqual([
      B.docsPublishFailed,
    ]);
    expect(badgesOf(tested(SKIP, job(PUBLISH_DOCS_JOB, OK)))).toEqual([]);
  });

  it("shows both in the set's order, the status unchanged", () => {
    const run = tested(OK, job(PUBLISH_DOCS_JOB, FAIL));
    expect(badgesOf(run)).toEqual([B.scanSkipped, B.docsPublishFailed]);
    expect(statusOf(run)).toBe(I.tested);
    expect(statusOf(tested(SKIP))).toBe(I.tested);
  });
});
