/**
 * Simulated job steps (0.4.0, Decision 114): a started job's steps share
 * its time in equal parts, in order. A successful job's steps all
 * succeed; a failing or cancelled job's work step (the last before its
 * final step) fails or is cancelled, and the final step (GitHub's
 * *Complete job*) still succeeds. A job with a marker step (0.4.0) lists
 * it after set-up: succeeded on a run where it ran, skipped on the rest,
 * as a CI's step does that runs only when an earlier soft failure
 * happened (`if: steps.<id>.outcome == 'failure'`). A queued job, or one
 * that never started, has no steps; a running job lists its later steps
 * queued. Pure in the job and time.
 *
 * @module
 */
import type { SimJob } from './runs';

/** One step's planned span and ending. */
interface Span {
  name: string;
  startAt: number;
  endAt: number;
  conclusion: 'success' | 'failure' | 'cancelled' | 'skipped';
}

/** The steps a simulated job runs: GitHub's set-up and completion steps
 * around one work step, with its marker step, if any, after set-up. */
export const stepNames = (job: Pick<SimJob, 'name' | 'marker'>): string[] => [
  'Set up job',
  ...(job.marker ? [job.marker.step] : []),
  `Run ${job.name}`,
  'Complete job',
];

/** The planned spans of `job`'s steps `names` (it has started). */
function spans(
  job: SimJob & { startAt: number },
  names: readonly string[],
): Span[] {
  const slice = (job.endAt - job.startAt) / names.length;
  const work = Math.max(0, names.length - 2);
  const ending =
    job.conclusion === 'failure' || job.conclusion === 'cancelled'
      ? job.conclusion
      : 'success';
  return names.map((name, i) => ({
    name,
    startAt: Math.round(job.startAt + slice * i),
    endAt: Math.round(job.startAt + slice * (i + 1)),
    conclusion:
      i === work
        ? ending
        : name === job.marker?.step && !job.marker.ran
          ? 'skipped'
          : 'success',
  }));
}

/** `job`'s steps as the jobs response lists them at `t`; `time` writes a
 * simulated time as GitHub does. */
export function stepBodies(
  job: SimJob,
  t: number,
  time: (ms: number) => string,
  names: readonly string[] = stepNames(job),
): Record<string, unknown>[] {
  const { startAt } = job;
  if (startAt === null || t < startAt) return [];
  return spans({ ...job, startAt }, names).map((s, i) => {
    const done = t >= s.endAt;
    const running = !done && t >= s.startAt;
    return {
      name: s.name,
      status: done ? 'completed' : running ? 'in_progress' : 'queued',
      conclusion: done ? s.conclusion : null,
      number: i + 1,
      started_at: done || running ? time(s.startAt) : null,
      completed_at: done ? time(s.endAt) : null,
    };
  });
}
