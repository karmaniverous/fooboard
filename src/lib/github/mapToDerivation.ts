/**
 * Map `GitHubReader` output (spec.md §5) into the small derivation input
 * types `src/domain/derivation/types.ts` defines (spec.md §4.3). Kept as
 * its own module, per spec.md §8 step 4, so the adapter's full payload
 * shapes never leak into the pure derivation layer: only these mappers
 * know both shapes.
 *
 * @module
 */
import type {
  GithubJobConclusion,
  GithubJobStatus,
  GithubRunWithJobs,
  GithubWorkflowJob,
  GithubWorkflowRun,
  GithubWorkflowStep,
} from '@/domain/derivation/types';

import { attemptOf, type Job, type Step, type WorkflowRun } from './schemas';

/** GitHub's job `status` values (spec.md §4.3.3) as the REST API sends them;
 * anything else is defensively treated as `queued` since GitHub has added
 * new transitional statuses before (e.g. `requested`, `waiting`). */
const KNOWN_JOB_STATUSES: readonly GithubJobStatus[] = [
  'queued',
  'in_progress',
  'completed',
  'waiting',
  'pending',
  'requested',
];

/** Whether `value` is one of `known` (narrowing it, unchecked by no cast). */
const isOneOf = <T extends string>(
  known: readonly T[],
  value: string,
): value is T => known.some((k) => k === value);

function mapJobStatus(status: string): GithubJobStatus {
  return isOneOf(KNOWN_JOB_STATUSES, status) ? status : 'queued';
}

const KNOWN_JOB_CONCLUSIONS: readonly Exclude<GithubJobConclusion, null>[] = [
  'success',
  'failure',
  'neutral',
  'cancelled',
  'skipped',
  'timed_out',
  'action_required',
  'stale',
  'startup_failure',
];

function mapJobConclusion(conclusion: string | null): GithubJobConclusion {
  if (conclusion === null) return null;
  return isOneOf(KNOWN_JOB_CONCLUSIONS, conclusion) ? conclusion : null;
}

/** Map one REST workflow run into the run fields derivation needs. The
 * run's `name` is GitHub's workflow display name (spec.md §4.3.1 workflow
 * filter); a run without one (rare, e.g. a deleted workflow) maps to an
 * empty string, which matches no workflow filter test. */
export function mapWorkflowRun(run: WorkflowRun): GithubWorkflowRun {
  return {
    id: run.id,
    workflowName: run.name ?? '',
    headBranch: run.head_branch,
    headSha: run.head_sha,
    headCommitMessage: run.head_commit?.message,
    createdAt: run.created_at,
    event: run.event,
    htmlUrl: run.html_url,
  };
}

/** The anchor GitHub's job page gives step `number` (its first line). */
export const stepAnchor = (number: number): string =>
  `#step:${String(number)}:1`;

/** Map one REST step of the job at `jobUrl` (Decision 123): its status
 * and conclusion as a job's, and its URL the job's anchored to it, or
 * empty when the job has none (Decision 129.4). */
export function mapWorkflowStep(
  step: Step,
  jobUrl: string,
): GithubWorkflowStep {
  return {
    name: step.name,
    number: step.number,
    status: mapJobStatus(step.status),
    conclusion: mapJobConclusion(step.conclusion),
    startedAt: step.started_at ?? null,
    completedAt: step.completed_at ?? null,
    htmlUrl: jobUrl === '' ? '' : `${jobUrl}${stepAnchor(step.number)}`,
  };
}

/** Map one REST job into the job fields derivation needs. */
export function mapWorkflowJob(job: Job): GithubWorkflowJob {
  const htmlUrl = jobUrl(job);
  return {
    id: job.id,
    runId: job.run_id,
    runAttempt: attemptOf(job),
    name: job.name,
    status: mapJobStatus(job.status),
    conclusion: mapJobConclusion(job.conclusion),
    startedAt: job.started_at ?? null,
    completedAt: job.completed_at ?? null,
    htmlUrl,
    steps: job.steps.map((step) => mapWorkflowStep(step, htmlUrl)),
  };
}

/** A job's page. Jobs always have an `html_url` in practice; the schema
 * types it nullable defensively (per the REST docs), so a missing link is
 * tolerated here as an empty string, which the UI treats as "no link"
 * rather than throwing. */
const jobUrl = (job: Job): string => job.html_url ?? '';

/** Combine a run (spec.md §4.3.1: `pull_request` and `pull_request_target`
 * runs are excluded, by the caller, before reaching here) with its jobs
 * into one `GithubRunWithJobs`, as derivation consumes it. */
export function mapRunWithJobs(
  run: WorkflowRun,
  jobs: readonly Job[],
): GithubRunWithJobs {
  return {
    run: mapWorkflowRun(run),
    jobs: jobs.map(mapWorkflowJob),
  };
}
