/**
 * A GitHub repo's candidate runs (spec.md §3.1, §2.3): the runs pages a
 * token's rows read, de-duplicated by run id across pages, cut to a row's
 * window (its *Runs per repo*, without pull-request runs when it skips
 * them; 0.4.0 Design *Reader options as settings*), translated to shallow
 * records (run fields only), kept by a shallow `keep` rule and ordered
 * newest first by the source's order key. Memoized per source rule and
 * reading on the pages' data, so rows sharing a repo and reading and
 * re-deriving after a jobs landing don't translate again, and rows with
 * different readings don't evict each other. Pure.
 *
 * @module
 */
import { isExcludedEvent } from '@/domain/derivation';
import { ruleNeedsItems } from '@/domain/model/cell';
import { asJson } from '@/domain/model/json';
import type { SourceRuleOf } from '@/domain/model/sourceRule';
import {
  compareOrder,
  type KeyProblem,
  orderOf,
  type RecordDoc,
  translate,
} from '@/domain/model/translate';
import { evaluateRule } from '@/domain/rules/check';
import { type GithubReading, githubReadingKey } from '@/domain/settings/reader';
import {
  type Fetched,
  type Job,
  mapRunWithJobs,
  mapWorkflowRun,
  type WorkflowRun,
} from '@/lib/github';

/** A run that may feed a cell, with its shallow record and its
 * record-scope translation problems. */
export interface Candidate {
  run: WorkflowRun;
  shallow: RecordDoc;
  problems: KeyProblem[];
}

/** A repo's candidates and what reading them found. */
export interface Candidates {
  candidates: Candidate[];
  /** Record-scope translation problems. */
  keyProblems: KeyProblem[];
  /** The window filled: older runs may have been cut (window hints). */
  full: boolean;
  /** The source's `keep` rule tests items: judged once jobs land. */
  keepDeep: boolean;
}

type GithubSource = SourceRuleOf<'github'>;

/** The runs of `pages`, each once, in page order (newest first).
 * Written here because radash's `unique` returns an object's values, and
 * an object lists integer-like keys (run ids below 2^32) in ascending
 * order, oldest first. */
function newestFirst(pages: readonly Fetched<WorkflowRun[]>[]): WorkflowRun[] {
  const seen = new Set<number>();
  const runs: WorkflowRun[] = [];
  for (const run of pages.flatMap((page) => page.data)) {
    if (seen.has(run.id)) continue;
    seen.add(run.id);
    runs.push(run);
  }
  return runs;
}

/** Per source rule, the latest candidates per reading. */
const memo = new WeakMap<
  GithubSource,
  Map<string, { pages: unknown[]; out: Candidates }>
>();

const samePages = (a: readonly unknown[], b: readonly unknown[]) =>
  a.length === b.length && a.every((p, i) => p === b[i]);

/** The candidates in `pages` (in page order) under `source`, for a row
 * reading `reading`. */
export function githubCandidates(
  source: GithubSource,
  reading: GithubReading,
  pages: readonly Fetched<WorkflowRun[]>[],
): Candidates {
  const byReading =
    memo.get(source) ??
    new Map<string, { pages: unknown[]; out: Candidates }>();
  memo.set(source, byReading);
  const key = githubReadingKey(reading);
  const hit = byReading.get(key);
  if (hit && samePages(hit.pages, pages)) return hit.out;
  const { runsPerRepo: runs, skipPullRequests } = reading;
  const raw = newestFirst(pages).slice(0, runs);
  const keyProblems: KeyProblem[] = [];
  const keepDeep = ruleNeedsItems(source.keep);
  const order = (r: RecordDoc) => orderOf(r, source.order);
  const candidates = raw
    .filter((run) => !(skipPullRequests && isExcludedEvent(run.event)))
    .map((run) => {
      const { record, problems } = translate(
        source,
        asJson({ run: mapWorkflowRun(run), jobs: [] }),
      );
      const own = problems.filter((p) => p.scope === 'record');
      keyProblems.push(...own);
      return { run, shallow: record, problems: own };
    })
    .filter((c) => keepDeep || evaluateRule(source.keep, c.shallow))
    .sort((a, b) => compareOrder(order(b.shallow), order(a.shallow)));
  const out = { candidates, keyProblems, full: raw.length >= runs, keepDeep };
  byReading.set(key, { pages: [...pages], out });
  return out;
}

/** A full record and its item-scope translation problems. */
interface Full {
  record: RecordDoc;
  problems: KeyProblem[];
}

const fullMemo = new WeakMap<
  readonly Job[],
  { source: GithubSource; run: WorkflowRun; out: Full }
>();

/** A run's full record once all its jobs pages landed (`jobs` must be a
 * stable array per landing, which `jobsOf` gives), with item-scope
 * translation problems. */
export function fullRecord(
  source: GithubSource,
  run: WorkflowRun,
  jobs: readonly Job[],
): Full {
  const hit = fullMemo.get(jobs);
  if (hit?.source === source && hit.run === run) return hit.out;
  const { record, problems } = translate(
    source,
    asJson(mapRunWithJobs(run, [...jobs])),
  );
  const out = {
    record,
    problems: problems.filter((p) => p.scope === 'item'),
  };
  fullMemo.set(jobs, { source, run, out });
  return out;
}
