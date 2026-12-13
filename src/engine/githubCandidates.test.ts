/**
 * Tests for a GitHub row's candidate runs (spec.md §3.1): runs read across
 * pages are de-duplicated by run id, so a run pushed onto the next page by
 * a newer one is neither doubled nor allowed to push another run out of
 * the window; the window reports whether it filled; a row's reading
 * (its *Runs per repo* and *Skip pull-request runs*) cuts its own window,
 * and rows reading differently don't evict each other's cached
 * candidates.
 *
 * @module
 */
import { QueryClient } from '@tanstack/query-core';
import { describe, expect, it } from 'vitest';

import { fetched } from '@/test/fakeReaders';
import { demoContext, demoRuns } from '@/test/githubCache';

import { githubCandidates } from './githubCandidates';

const REPO = 'acme/api-core';
const source = () => demoContext(new QueryClient(), REPO).source;
/** A row reading only the newest run, pull requests included. */
const reading1 = () => ({ runsPerRepo: 1, skipPullRequests: false });
/** What a row reads with no reader setting. */
const DEFAULT_READING = { runsPerRepo: 100, skipPullRequests: true };
const ids = (out: ReturnType<typeof githubCandidates>) =>
  out.candidates.map((c) => c.run.id).sort((a, b) => a - b);

describe('githubCandidates', () => {
  it('keeps each run once when pages overlap at their boundary', async () => {
    const runs = await demoRuns(REPO);
    const cut = Math.floor(runs.length / 2);
    // A new run shifted the list: page 2 starts with page 1's last run.
    const pages = [
      fetched(runs.slice(0, cut), { hasNext: true }),
      fetched(runs.slice(cut - 1)),
    ];
    const out = githubCandidates(source(), DEFAULT_READING, pages);
    expect(ids(out)).toEqual([...new Set(ids(out))]);
    expect(ids(out)).toEqual(
      ids(githubCandidates(source(), DEFAULT_READING, [fetched(runs)])),
    );
  });

  it('fills the window with distinct runs, never losing one to a duplicate', async () => {
    const runs = await demoRuns(REPO);
    const keepAll = {
      ...source(),
      keep: { combine: 'and' as const, checks: [] },
    };
    const narrow = { runsPerRepo: 3, skipPullRequests: false };
    const [first, second, third] = runs;
    const out = githubCandidates(keepAll, narrow, [
      fetched([first, second], { hasNext: true }),
      fetched([second, third]),
    ]);
    expect(ids(out)).toEqual(
      [first.id, second.id, third.id].sort((a, b) => a - b),
    );
    expect(out.full).toBe(true);
    expect(githubCandidates(keepAll, narrow, [fetched([first])]).full).toBe(
      false,
    );
  });

  it('leaves out pull-request runs only for a row that skips them', async () => {
    const [run, other] = await demoRuns(REPO);
    const pr = { ...run, event: 'pull_request' };
    const pages = [fetched([pr, other])];
    const keepAll = {
      ...source(),
      keep: { combine: 'and' as const, checks: [] },
    };
    const skip = { runsPerRepo: 100, skipPullRequests: true };
    const read = { runsPerRepo: 100, skipPullRequests: false };
    expect(ids(githubCandidates(keepAll, skip, pages))).toEqual([other.id]);
    expect(ids(githubCandidates(keepAll, read, pages))).toEqual(
      [pr.id, other.id].sort((a, b) => a - b),
    );
  });

  it("doesn't evict one reading's cached candidates for another's", async () => {
    const runs = await demoRuns(REPO);
    const rule = source();
    const pages = [fetched(runs)];
    const a = { runsPerRepo: 2, skipPullRequests: true };
    const b = { runsPerRepo: 3, skipPullRequests: true };
    const first = githubCandidates(rule, a, pages);
    const other = githubCandidates(rule, b, pages);
    expect(other).not.toBe(first);
    // Still cached: the same object, translated once.
    expect(githubCandidates(rule, a, pages)).toBe(first);
    expect(githubCandidates(rule, b, pages)).toBe(other);
    // A newly landed page is never served stale.
    expect(githubCandidates(rule, a, [fetched(runs)])).not.toBe(first);
  });

  it("holds a row's newest runs, in page order, whatever their ids", async () => {
    // Demo-size ids sort as array indices: a keyed collection would hand
    // them back oldest first.
    const runs = (await demoRuns(REPO)).slice(0, 3);
    const keepAll = {
      ...source(),
      keep: { combine: 'and' as const, checks: [] },
    };
    const newest = githubCandidates(keepAll, reading1(), [fetched(runs)]);
    expect(newest.candidates.map((c) => c.run.id)).toEqual([runs[0]?.id]);
  });
});
