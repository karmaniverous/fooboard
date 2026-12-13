/**
 * Tests for the Amplify app-state cache (0.4.0 Design *Reader options as
 * settings*, Decision 130.2): rows with equal reader settings share one
 * app state (one read, translated once), equal branch rules matching by
 * structure, not identity; rows with different settings get one state
 * each, read with their own *Jobs per branch* and branch rule; and an
 * edited source rule or a newly landed page never serves a stale state;
 * a failed jobs read fails the state; and the cache forgets the least
 * recently used readings past its limit.
 *
 * @module
 */
import { QueryClient } from '@tanstack/query-core';
import { describe, expect, it } from 'vitest';

import { measureBoard } from '@/demo/scenarios/measure';
import { MEASURE_AMPLIFY_APPS } from '@/demo/scenarios/measureBoard';
import { all, is } from '@/domain/model/ruleBuilders';
import { sourceRuleFor } from '@/domain/model/sources';
import { always } from '@/domain/rules/always';
import type { AmplifyReading } from '@/domain/settings/reader';
import { AmplifyNotFoundError } from '@/lib/amplify/errors';
import { amplifyBranch, amplifyJobSummary } from '@/lib/amplify/sdkShapes';
import { amplifyKey } from '@/query/keys';
import { AWS } from '@/test/amplifyRows';
import { fetched } from '@/test/fakeReaders';

import { appState, MAX_CACHED_APP_STATES } from './amplifyApp';

const [APP] = MEASURE_AMPLIFY_APPS['marketing-site'];
const app = { credentialId: AWS, ...APP };
const source = sourceRuleFor(measureBoard, 'amplify');
const BRANCHES = ['main', 'dev'];

/** A cache holding the app's branches, and `jobs` jobs per branch read
 * `max` at a time. */
function seeded(max: number, jobs = 1): QueryClient {
  const client = new QueryClient();
  const { region, appId } = APP;
  client.setQueryData(
    amplifyKey(AWS, { call: 'branches', region, appId }),
    fetched(BRANCHES.map((branchName) => amplifyBranch({ branchName }))),
  );
  for (const branch of BRANCHES) seedJobs(client, branch, max, jobs);
  return client;
}

/** Land `count` jobs of `branch`, read `max` at a time. */
function seedJobs(
  client: QueryClient,
  branch: string,
  max: number,
  count: number,
): void {
  const { region, appId } = APP;
  client.setQueryData(
    amplifyKey(AWS, { call: 'jobs', region, appId, branch, max }),
    fetched(
      Array.from({ length: count }, (_, i) =>
        amplifyJobSummary({ jobId: String(i + 1), status: 'SUCCEED' }),
      ),
    ),
  );
}

/** Reads `jobsPerBranch` jobs of every branch, or (`main`) of `main`
 * only. */
const reading = (jobsPerBranch: number, main = false): AmplifyReading => ({
  jobsPerBranch,
  branchRule: main ? all(is('$.branchName', 'main')) : always,
});

describe('the Amplify app-state cache', () => {
  it('serves rows with equal reader settings one state, by structure', () => {
    const client = seeded(20);
    const first = appState(client, app, source, reading(20, true));
    // An equal rule built afresh: another object, the same reading.
    expect(appState(client, app, source, reading(20, true))).toBe(first);
    expect(first.records).toHaveLength(1);
  });

  it('gives rows with different settings a state each, read with their own', () => {
    const client = seeded(20);
    seedJobs(client, 'main', 5, 1);
    seedJobs(client, 'dev', 5, 1);
    const wide = appState(client, app, source, reading(20));
    const narrow = appState(client, app, source, reading(5));
    const mainOnly = appState(client, app, source, reading(20, true));
    expect(new Set([wide, narrow, mainOnly]).size).toBe(3);
    const maxes = (s: typeof wide) =>
      s.requests.flatMap((r) => (r.call === 'jobs' ? [r.max] : []));
    expect(maxes(wide)).toEqual([20, 20]);
    expect(maxes(narrow)).toEqual([5, 5]);
    expect(mainOnly.readBranches.map((b) => b.name)).toEqual(['main']);
    // Neither evicts the other.
    expect(appState(client, app, source, reading(20))).toBe(wide);
    expect(appState(client, app, source, reading(5))).toBe(narrow);
  });

  it('never serves a stale state after a page lands or the source rule changes', () => {
    const client = seeded(20);
    const first = appState(client, app, source, reading(20));
    seedJobs(client, 'main', 20, 2);
    const landed = appState(client, app, source, reading(20));
    expect(landed).not.toBe(first);
    expect(landed.records).toHaveLength(3);
    const edited = { ...source, name: 'Edited' };
    expect(appState(client, app, edited, reading(20))).not.toBe(landed);
  });

  it("fails the state when a chosen branch's jobs read failed", async () => {
    const client = seeded(20);
    const { region, appId } = APP;
    await client
      .query({
        queryKey: amplifyKey(AWS, {
          call: 'jobs',
          region,
          appId,
          branch: 'dev',
          max: 20,
        }),
        queryFn: () =>
          Promise.reject(new AmplifyNotFoundError('gone', 'ListJobs')),
        retry: false,
      })
      .catch(() => undefined);
    expect(appState(client, app, source, reading(20)).failure).toBeDefined();
  });

  it('keeps exactly its limit of states, forgetting the least recently used', () => {
    const client = seeded(20);
    const other = (i: number): AmplifyReading => ({
      jobsPerBranch: 20,
      branchRule: all(is('$.branchName', `other-${String(i)}`)),
    });
    const first = appState(client, app, source, reading(20));
    // Fill the cache: first, then the others 0 … limit - 2.
    const others = Array.from({ length: MAX_CACHED_APP_STATES - 1 }, (_, i) =>
      appState(client, app, source, other(i)),
    );
    // Using first makes it the most recent, so two more readings evict
    // others 0 and 1, the least recently used, and nothing else.
    expect(appState(client, app, source, reading(20))).toBe(first);
    appState(client, app, source, reading(5));
    appState(client, app, source, reading(20, true));
    expect(appState(client, app, source, reading(20))).toBe(first);
    expect(appState(client, app, source, other(2))).toBe(others[2]);
    expect(appState(client, app, source, other(0))).not.toBe(others[0]);
  });
});
