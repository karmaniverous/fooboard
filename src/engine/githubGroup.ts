/**
 * What one GitHub token's read of a repo yields beyond its rows' cells
 * (spec.md §2.5, §3.1, §3.11; 0.4.0 Design *Reader options as
 * settings*): the read group reads the runs pages its widest row needs
 * (the largest *Runs per repo*), each row taking its own window from
 * them. The Unmapped runs (judged with their jobs when those are cached,
 * else from the run alone) are judged once each, against only the cells
 * of the rows whose window (and pull-request filter) includes the run, so
 * a run past a row's window isn't unmapped for it (Decision 128.1); the
 * runs those cells place (so a run another token's cells place isn't
 * listed), translation problems, and window hints for each row whose own
 * window came back full, naming its own value. Recomputed with the rows
 * the repo's queries feed. Pure.
 *
 * @module
 */
import type { GithubRow } from '@/domain/config/row';
import { rowReasons } from '@/domain/derivation';
import {
  compareOrder,
  type KeyProblem,
  orderOf,
} from '@/domain/model/translate';
import type { Problem } from '@/domain/problems/problem';
import { translationProblems } from '@/domain/problems/runtime';
import type { GithubReading } from '@/domain/settings/reader';
import { mapWorkflowRun } from '@/lib/github';

import {
  type Candidate,
  type Candidates,
  githubCandidates,
} from './githubCandidates';
import { jobsOf } from './githubJobs';
import { type GithubContext, runsPages } from './githubRow';
import type { CellView, UnmappedRun } from './types';
import { fullReadHints } from './windowHints';

export interface GroupResult {
  unmapped: UnmappedRun[];
  /** The ids of the runs the token's cells place (`UnmappedRun.id`). */
  mapped: string[];
  problems: Problem[];
}

/** A row reading the repo with the group's token, and its columns that
 * do. */
export interface GithubReader {
  row: GithubRow;
  stageIds: readonly string[];
}

/** A reader with its reading and the candidates its window holds. */
interface Windowed extends GithubReader {
  reading: GithubReading;
  window: Candidates;
  ids: ReadonlySet<number>;
}

/** Every run some reader's window holds, each once, newest first, with
 * the readers whose window holds it. */
function runsInWindows(
  ctx: GithubContext,
  readers: readonly Windowed[],
): { candidate: Candidate; readers: Windowed[] }[] {
  const byId = new Map<number, Candidate>();
  for (const reader of readers)
    for (const candidate of reader.window.candidates)
      if (!byId.has(candidate.run.id)) byId.set(candidate.run.id, candidate);
  const order = (c: Candidate) => orderOf(c.shallow, ctx.source.order);
  return [...byId.values()]
    .sort((a, b) => compareOrder(order(b), order(a)))
    .map((candidate) => ({
      candidate,
      readers: readers.filter((r) => r.ids.has(candidate.run.id)),
    }));
}

/** The group's Unmapped runs and problems. `readers` are the rows
 * reading the repo with the token, each with its columns that do (a run
 * is unmapped only if none of those cells, among the rows whose window
 * holds it, places it); `cells` are the rows' derived cells. */
export function githubGroup(
  ctx: GithubContext,
  readers: readonly GithubReader[],
  cells: (rowId: string) => Readonly<Partial<Record<string, CellView>>>,
): GroupResult {
  const read = readers.map((reader) => ({
    ...reader,
    reading: ctx.readingOf(reader.row),
  }));
  const widest = Math.max(0, ...read.map((r) => r.reading.runsPerRepo));
  if (runsPages(ctx, widest).pages.length === 0)
    return { unmapped: [], mapped: [], problems: [] };
  const windowed: Windowed[] = read.map((reader) => {
    // The row's own pages, as its derivation reads them, so the two
    // share one cached window.
    const { pages } = runsPages(ctx, reader.reading.runsPerRepo);
    const window = githubCandidates(ctx.source, reader.reading, pages);
    const ids = new Set(window.candidates.map((c) => c.run.id));
    return { ...reader, window, ids };
  });
  const keyProblems: KeyProblem[] = [];
  const unmapped: UnmappedRun[] = [];
  const placed: string[] = [];
  for (const { candidate, readers: holding } of runsInWindows(ctx, windowed)) {
    const { run, shallow } = candidate;
    keyProblems.push(...candidate.problems);
    const known = jobsOf(ctx, run).full;
    if (known) keyProblems.push(...known.problems);
    const record = known?.record ?? shallow;
    const rulesByRow = holding.map(({ row, stageIds }) => ({
      rowId: row.id,
      cells: stageIds.map((s) => ctx.rulesFor(row, s)),
    }));
    const reasons = rowReasons(record, rulesByRow, known !== undefined);
    const id = `github:${ctx.repo}#${String(run.id)}`;
    const first = reasons?.at(0);
    if (!reasons || !first) {
      placed.push(id);
      continue;
    }
    const mapped = mapWorkflowRun(run);
    unmapped.push({
      provider: 'github',
      id,
      where: ctx.repo,
      title: mapped.workflowName,
      branch: mapped.headBranch,
      htmlUrl: mapped.htmlUrl,
      record,
      reason: first.reason,
      rows: reasons,
    });
  }
  const hints = fullReadHints(
    windowed.map(({ row, stageIds, reading, window }) => ({
      rowId: row.id,
      stageIds,
      limit: { provider: 'github', runsPerRepo: reading.runsPerRepo },
      full: () => window.full,
    })),
    cells,
  );
  return {
    unmapped,
    mapped: placed,
    problems: [...translationProblems(ctx.source, keyProblems), ...hints],
  };
}
