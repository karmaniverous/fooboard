/**
 * Tests for the reader settings in the engine (0.4.0 Design *Reader
 * options as settings*, Decisions 119, 128.1 and 129): two GitHub rows on
 * one repo and token with *Runs per repo* 100 and 200 share page 1 (one
 * query), only the wider reading page 2; a read group judges each run
 * once, against only the rows whose window holds it, so a run past a
 * row's window isn't unmapped for that row, a run one row places isn't
 * unmapped because another doesn't read it, and a run is listed once;
 * each row's window hint names its own value; and a VeteranCrowd-shaped
 * v8 dashboard (a synthetic copy), migrated, reads its repos 200 runs
 * deep.
 *
 * @module
 */
import { QueryClient } from '@tanstack/query-core';
import { describe, expect, it } from 'vitest';

import v8Rules from '@/domain/config/fixtures/v8-source-rules.json';
import { migrate } from '@/domain/config/migrate';
import type { GithubRow } from '@/domain/config/row';
import { EMPTY_STATES } from '@/domain/derivation';
import type { CellRules } from '@/domain/model/cell';
import { never } from '@/domain/model/ruleBuilders';
import { always } from '@/domain/rules/always';
import type { GithubReading } from '@/domain/settings/reader';
import { githubReadingOf } from '@/domain/settings/readings';
import {
  demoContext,
  demoGithubRow,
  demoRuns,
  keyOf,
  runsKey,
  seedRuns,
} from '@/test/githubCache';

import { githubCandidates } from './githubCandidates';
import { githubGroup } from './githubGroup';
import { deriveGithubRow, runsPages } from './githubRow';

const REPO = 'acme/api-core';
const base = demoGithubRow('api-core');
const rowA: GithubRow = { ...base, id: 'a' };
const rowB: GithubRow = { ...base, id: 'b' };

/** A context where row a reads `a` and row b reads `b`. */
const contextFor = (
  client: QueryClient,
  a: GithubReading,
  b: GithubReading,
  rulesFor?: (row: GithubRow) => CellRules,
) => {
  const ctx = demoContext(client, REPO, {
    readingOf: (row) => (row.id === 'a' ? a : b),
  });
  return rulesFor
    ? { ...ctx, rulesFor: (row: GithubRow) => rulesFor(row) }
    : ctx;
};

const reading = (runsPerRepo: number): GithubReading => ({
  runsPerRepo,
  skipPullRequests: false,
});

/** Rules that place nothing, or (`places`) every run kept. */
const rules = (row: GithubRow, places = false): CellRules => ({
  ...demoContext(new QueryClient(), REPO).rulesFor(row, 'dev'),
  stage: places ? always : never,
});

/** Every cell empty, so a full read hints each. */
const emptyCells = () => ({
  dev: {
    derivation: { kind: 'empty', state: EMPTY_STATES.noRecords },
    active: false,
    pending: false,
  } as const,
});

const readers = [
  { row: rowA, stageIds: ['dev'] },
  { row: rowB, stageIds: ['dev'] },
];

describe('GitHub reader settings', () => {
  it('shares page 1 between rows reading 100 and 200 runs; only the wider reads page 2', async () => {
    const client = new QueryClient();
    seedRuns(client, REPO, await demoRuns(REPO), { hasNext: true });
    const ctx = contextFor(client, reading(200), reading(100));
    const needsA = deriveGithubRow(ctx, rowA).needs.map(keyOf);
    const needsB = deriveGithubRow(ctx, rowB).needs.map(keyOf);
    expect(needsA).toContain(runsKey(REPO, 1));
    expect(needsB).toContain(runsKey(REPO, 1));
    expect(needsA).toContain(runsKey(REPO, 2));
    expect(needsB).not.toContain(runsKey(REPO, 2));
  });

  it('judges a run only for the rows whose window holds it, listing it once', async () => {
    const client = new QueryClient();
    const runs = (await demoRuns(REPO)).slice(0, 3);
    seedRuns(client, REPO, runs);
    // Row a reads 3 runs, row b only the newest; neither places any.
    const ctx = contextFor(client, reading(3), reading(1), (r) => rules(r));
    const { unmapped } = githubGroup(ctx, readers, emptyCells);
    expect(unmapped).toHaveLength(3);
    const rowsOf = unmapped.map((u) => u.rows.map((r) => r.rowId));
    expect(rowsOf.filter((ids) => ids.join() === 'a,b')).toHaveLength(1);
    // Row b's one-run window holds the newest run.
    const both = unmapped.find((u) => u.rows.length === 2);
    expect(both?.id).toBe(`github:${REPO}#${String(runs[0]?.id)}`);
    expect(rowsOf.filter((ids) => ids.join() === 'a')).toHaveLength(2);
  });

  it("doesn't list a run one row places because the other doesn't read it", async () => {
    const client = new QueryClient();
    seedRuns(client, REPO, (await demoRuns(REPO)).slice(0, 3));
    const ctx = contextFor(client, reading(3), reading(1), (r) =>
      rules(r, r.id === 'a'),
    );
    const { unmapped, mapped } = githubGroup(ctx, readers, emptyCells);
    expect(unmapped).toEqual([]);
    expect(mapped).toHaveLength(3);
  });

  it("names each row's own Runs per repo in its window hint", async () => {
    const client = new QueryClient();
    seedRuns(client, REPO, (await demoRuns(REPO)).slice(0, 3));
    const ctx = contextFor(client, reading(3), reading(2), (r) => rules(r));
    const hints = githubGroup(ctx, readers, emptyCells).problems.filter(
      (p) => p.level.kind === 'cell',
    );
    expect(hints.map((h) => [h.level, h.message.slice(0, 12)])).toEqual([
      [{ kind: 'cell', rowId: 'a', stageId: 'dev' }, 'read 3 runs,'],
      [{ kind: 'cell', rowId: 'b', stageId: 'dev' }, 'read 2 runs,'],
    ]);
    expect(hints.map((h) => h.target)).toEqual([
      {
        kind: 'settings',
        place: { level: 'row', rowId: 'a' },
        field: 'runsPerRepo',
      },
      {
        kind: 'settings',
        place: { level: 'row', rowId: 'b' },
        field: 'runsPerRepo',
      },
    ]);
  });

  it('reads a migrated VeteranCrowd-shaped board 200 runs deep', async () => {
    const [platform] = migrate(v8Rules).dashboards;
    const [row] = platform.rows;
    if (row.type !== 'github') throw new Error('no GitHub row');
    const read = githubReadingOf(platform, row);
    expect(read).toEqual({ runsPerRepo: 200, skipPullRequests: true });
    const client = new QueryClient();
    seedRuns(client, REPO, await demoRuns(REPO), { hasNext: true });
    const ctx = demoContext(client, REPO, { readingOf: () => read });
    expect(deriveGithubRow(ctx, rowA).needs.map(keyOf)).toContain(
      runsKey(REPO, 2),
    );
  });

  it("shares a row's cached window with its read group", async () => {
    const client = new QueryClient();
    const runs = await demoRuns(REPO);
    seedRuns(client, REPO, runs, { hasNext: true });
    seedRuns(client, REPO, [], {}, 2);
    const ctx = contextFor(client, reading(100), reading(200));
    const own = () =>
      githubCandidates(ctx.source, reading(100), runsPages(ctx, 100).pages);
    const before = own();
    githubGroup(ctx, readers, emptyCells);
    expect(own()).toBe(before);
  });
});
