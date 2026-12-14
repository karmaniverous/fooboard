/**
 * How a simulated run is planned (spec.md §3.14 *Engine*): its queue
 * wait, the gaps between its jobs and their durations, drawn from the
 * workflow's ranges; its outcome and the job it falls on, drawn from the
 * workflow's pattern; and whether its jobs' marker steps run (0.4.0). A
 * pinned run's own values win over the drawn ones. Pure in the random
 * source.
 *
 * @module
 */
import { between, type Random } from './random';
import type { PinnedEvent, RunOutcome, Workflow } from './scenario';

/** How a run is planned: its waits, durations and outcome. */
export interface Plan {
  queueMs: number;
  gapsMs: number[];
  durationsMs: number[];
  outcome: RunOutcome;
  /** The job the outcome falls on. */
  job: number;
  /** In [0, 1): a job's marker step runs when this is under its
   * chance, unless `marker` says. */
  markerRoll: number;
  /** A pinned run's own choice: its jobs' marker steps run or don't. */
  marker?: boolean;
}

/** A plan drawn from the workflow's ranges and pattern. */
export function drawPlan(w: Workflow, random: Random): Plan {
  const roll = random();
  const outcome: RunOutcome =
    roll < w.outcomes.failure
      ? 'failure'
      : roll < w.outcomes.failure + w.outcomes.cancelled
        ? 'cancelled'
        : 'success';
  return {
    queueMs: between(random, w.queueMs),
    gapsMs: w.jobs.map(() => between(random, w.gapMs)),
    durationsMs: w.jobs.map((j) => between(random, j.durationMs)),
    outcome,
    job: Math.floor(random() * w.jobs.length),
    // Drawn last, so the draws before it are what they were without it.
    markerRoll: random(),
  };
}

/** A pinned run's plan: its own values, else the drawn ones. */
export function pinnedPlan(
  w: Workflow,
  e: Extract<PinnedEvent, { kind: 'run' }>,
  drawn: Plan,
): Plan {
  const gap = e.gapMs;
  return {
    queueMs: e.queueMs ?? drawn.queueMs,
    gapsMs: gap === undefined ? drawn.gapsMs : w.jobs.map(() => gap),
    durationsMs: w.jobs.map(
      (_, i) => e.durationsMs?.[i] ?? drawn.durationsMs[i],
    ),
    outcome: e.outcome,
    job: Math.min(e.job ?? w.jobs.length - 1, w.jobs.length - 1),
    markerRoll: drawn.markerRoll,
    ...(e.marker === undefined ? {} : { marker: e.marker }),
  };
}
