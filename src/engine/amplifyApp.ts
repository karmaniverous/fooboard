/**
 * One Amplify app read from the cache (spec.md §3.1, §2.3): its branch
 * list (a root query), then a jobs query for each branch a row's branch
 * rule chooses, reading its *Jobs per branch*, the jobs translated into
 * records once per landing and kept by the source's `keep` rule. A
 * failed read of the app affects only the rows reading it. Each state is
 * cached by credential, app, source rule and reading (0.4.0 Design
 * *Reader options as settings*, Decision 130.2), and reused only while
 * the queries it was built from hold the same landed data, so rows with
 * equal reader settings share one read and an edited source rule or a
 * newly landed page never serves a stale state. Pure.
 *
 * @module
 */
import type { JobSummary } from '@aws-sdk/client-amplify';
import type { QueryClient } from '@tanstack/query-core';
import type { JSONValue } from 'json-p3';

import { asJson } from '@/domain/model/json';
import type { SourceRuleOf } from '@/domain/model/sourceRule';
import type { KeyProblem, RecordDoc } from '@/domain/model/translate';
import { evaluateRule } from '@/domain/rules/check';
import {
  type AmplifyReading,
  amplifyReadingKey,
} from '@/domain/settings/reader';
import { amplifyTranslate } from '@/domain/statuses/documents';
import {
  appKey,
  chosenBranches,
  type ResolvedAmplifySource,
} from '@/lib/amplify/rowJobs';
import {
  type AmplifyData,
  amplifySnapshot,
  type Snapshot,
} from '@/query/cache';
import type { AmplifyRequest } from '@/query/keys';

import { type FailureOutcome, failureOutcome } from './providerOutcome';
import type { ReadBranch } from './windowHints';

type AmplifySource = SourceRuleOf<'amplify'>;

/** What the cache holds for one app. */
export interface AppState {
  /** The credential the app is read with. */
  credentialId: string;
  requests: AmplifyRequest[];
  failure?: FailureOutcome;
  /** The kept records of every branch whose jobs landed. */
  records: RecordDoc[];
  /** Each read job's translation problems, by `jobKey`, so a group
   * reading the app in several windows counts a job once. */
  jobProblems: JobProblems[];
  /** The branch list's entries, for the branch rule's sample. */
  branches: JSONValue[];
  /** Some branch's read came back full (window hints for cells whose
   * stage rule isn't a branch pattern): the OR of `readBranches`. */
  full: boolean;
  /** Each branch whose jobs landed, and whether its own read came back
   * full (window hints for branch-pattern cells, Decision 94). */
  readBranches: ReadBranch[];
  /** The branch list and every chosen branch's jobs have landed. */
  complete: boolean;
  /** When the branch list last landed (ms; 0 when never). */
  updatedAt: number;
}

/** One job's translation problems. */
interface JobProblems {
  /** The job's identity in its app: `jobKey`. */
  job: string;
  problems: KeyProblem[];
}

/** A job's identity in its app: the branch Amplify read (job ids count
 * per branch) and its id. */
const jobKey = (branch: string, job: JobSummary): string =>
  JSON.stringify([branch, job.jobId ?? '']);

interface Translated {
  records: RecordDoc[];
  jobProblems: JobProblems[];
}

const memo = new WeakMap<
  readonly JobSummary[],
  { source: AmplifySource; out: Translated }
>();

/** One branch's jobs as kept records, memoized per landing. */
function translated(
  app: ResolvedAmplifySource,
  branch: string,
  jobs: readonly JobSummary[],
  source: AmplifySource,
): Translated {
  const hit = memo.get(jobs);
  if (hit?.source === source) return hit.out;
  const tag = { region: app.region, appId: app.appId };
  const all = jobs.map((job) => ({
    job,
    translation: amplifyTranslate({ source: tag, branch, job }, source),
  }));
  const out = {
    records: all
      .map(({ translation }) => translation.record)
      .filter((r) => evaluateRule(source.keep, r)),
    jobProblems: all.flatMap(({ job, translation: { problems } }) =>
      problems.length > 0 ? [{ job: jobKey(branch, job), problems }] : [],
    ),
  };
  memo.set(jobs, { source, out });
  return out;
}

/** What a state was built from: each query's landed data, failure and
 * landing time, in order. */
type Inputs = unknown[];

const inputsOf = (snapshots: readonly Snapshot<unknown>[]): Inputs =>
  snapshots.flatMap((s) => [s.data, s.failed, s.error, s.updatedAt]);

const sameInputs = (a: Inputs, b: Inputs) =>
  a.length === b.length && a.every((x, i) => x === b[i]);

/** The most app states kept per source rule, least recently used
 * dropped first: room for every app of a large board read several ways,
 * while each branch rule or *Jobs per branch* tried in the editor doesn't
 * keep its records for the life of the tab. */
export const MAX_CACHED_APP_STATES = 100;

/** Per source rule, the latest state per app and reading. */
const states = new WeakMap<
  AmplifySource,
  Map<string, { inputs: Inputs; out: AppState }>
>();

/** The state of app `app` in the cache, read by a row reading
 * `reading`. */
export function appState(
  client: QueryClient,
  app: ResolvedAmplifySource,
  source: AmplifySource,
  reading: AmplifyReading,
): AppState {
  const { credentialId, region, appId } = app;
  const list = amplifySnapshot(client, credentialId, {
    call: 'branches',
    region,
    appId,
  });
  const names = list.data
    ? chosenBranches(list.data.data, reading.branchRule)
    : [];
  const max = reading.jobsPerBranch;
  const reads = names.map((branch) => ({
    branch,
    read: amplifySnapshot(client, credentialId, {
      call: 'jobs',
      region,
      appId,
      branch,
      max,
    }),
  }));
  const inputs = inputsOf([list, ...reads.map((r) => r.read)]);
  const cache =
    states.get(source) ?? new Map<string, { inputs: Inputs; out: AppState }>();
  states.set(source, cache);
  const key = JSON.stringify([appKey(app), amplifyReadingKey(reading)]);
  const hit = cache.get(key);
  // Most recently used last: a hit or a rebuild moves to the end.
  cache.delete(key);
  const out =
    hit && sameInputs(hit.inputs, inputs)
      ? hit.out
      : buildState(app, source, max, list, reads);
  cache.set(key, hit?.out === out ? hit : { inputs, out });
  for (const old of cache.keys()) {
    if (cache.size <= MAX_CACHED_APP_STATES) break;
    cache.delete(old);
  }
  return out;
}

/** An app's state from its branch list `list` and the jobs `reads` of
 * the branches its reading chose. */
function buildState(
  app: ResolvedAmplifySource,
  source: AmplifySource,
  max: number,
  list: Snapshot<AmplifyData['branches']>,
  reads: readonly { branch: string; read: Snapshot<AmplifyData['jobs']> }[],
): AppState {
  const { credentialId, region, appId } = app;
  const branchesRequest = { call: 'branches', region, appId } as const;
  const state: AppState = {
    credentialId,
    requests: [branchesRequest],
    records: [],
    jobProblems: [],
    branches: [],
    full: false,
    readBranches: [],
    complete: false,
    updatedAt: list.updatedAt,
  };
  const listFailure = failureOutcome(list.failed, list.error);
  if (listFailure) return { ...state, failure: listFailure };
  if (!list.data) return state;
  state.branches = list.data.data.map((b) => asJson(b));
  let complete = true;
  for (const { branch, read } of reads) {
    state.requests.push({ call: 'jobs', region, appId, branch, max });
    const failure = failureOutcome(read.failed, read.error);
    if (failure) return { ...state, failure };
    if (!read.data) {
      complete = false;
      continue;
    }
    const found = translated(app, branch, read.data.data, source);
    state.records.push(...found.records);
    state.jobProblems.push(...found.jobProblems);
    const full = read.data.data.length >= max;
    state.readBranches.push({ name: branch, full });
    state.full ||= full;
  }
  return { ...state, complete };
}
