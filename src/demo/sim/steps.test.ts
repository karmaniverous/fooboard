/**
 * Tests for simulated steps: none before a job starts or when it never
 * does; while it runs, earlier steps completed, the current one in
 * progress and later ones queued; a failing or cancelled job's work step
 * (the last but one) ends it and the final step succeeds; a marker step
 * follows set-up, succeeded when it ran and skipped when it didn't.
 *
 * @module
 */
import { describe, expect, it } from 'vitest';

import type { SimJob } from './runs';
import { stepBodies, stepNames } from './steps';

const time = (ms: number) => String(ms);
const job = (
  conclusion: SimJob['conclusion'],
  startAt: number | null = 0,
): SimJob => ({
  id: 1,
  name: 'deploy',
  startAt,
  endAt: 400,
  conclusion,
});
const NAMES = ['Set up job', 'Deploy', 'Test', 'Complete job'];
const states = (j: SimJob, t: number, names = NAMES) =>
  stepBodies(j, t, time, names).map((s) => [s.name, s.status, s.conclusion]);

describe('stepBodies', () => {
  it('lists none before a job starts, or for one that never does', () => {
    expect(stepBodies(job('success', 100), 50, time, NAMES)).toEqual([]);
    expect(stepBodies(job('skipped', null), 500, time, NAMES)).toEqual([]);
  });

  it('runs the steps in order through the job', () => {
    expect(states(job('success'), 150)).toEqual([
      ['Set up job', 'completed', 'success'],
      ['Deploy', 'in_progress', null],
      ['Test', 'queued', null],
      ['Complete job', 'queued', null],
    ]);
    expect(stepBodies(job('success'), 150, time, NAMES)[0]).toMatchObject({
      number: 1,
      started_at: '0',
      completed_at: '100',
    });
    expect(stepBodies(job('success'), 150, time, NAMES)[2]).toMatchObject({
      started_at: null,
      completed_at: null,
    });
    expect(states(job('success'), 400).map((s) => s[2])).toEqual([
      'success',
      'success',
      'success',
      'success',
    ]);
  });

  it.each(['failure', 'cancelled'] as const)(
    'ends a %s job at its work step, the last still succeeding',
    (conclusion) => {
      expect(states(job(conclusion), 400)).toEqual([
        ['Set up job', 'completed', 'success'],
        ['Deploy', 'completed', 'success'],
        ['Test', 'completed', conclusion],
        ['Complete job', 'completed', 'success'],
      ]);
      expect(states(job(conclusion), 400, ['a', 'b', 'c', 'd', 'e'])).toEqual([
        ['a', 'completed', 'success'],
        ['b', 'completed', 'success'],
        ['c', 'completed', 'success'],
        ['d', 'completed', conclusion],
        ['e', 'completed', 'success'],
      ]);
    },
  );

  it('ends a failing one-step job at that step', () => {
    expect(states(job('failure'), 400, ['only'])).toEqual([
      ['only', 'completed', 'failure'],
    ]);
  });

  it('gives a job set-up, work and completion steps by default', () => {
    expect(stepNames({ name: 'deploy' })).toEqual([
      'Set up job',
      'Run deploy',
      'Complete job',
    ]);
  });

  it('lists a marker step after set-up: succeeded when it ran, else skipped', () => {
    const marked = (ran: boolean): SimJob => ({
      ...job('success'),
      marker: { step: 'Cache restore warning', ran },
    });
    expect(stepNames(marked(true))).toEqual([
      'Set up job',
      'Cache restore warning',
      'Run deploy',
      'Complete job',
    ]);
    const ended = (ran: boolean) =>
      stepBodies(marked(ran), 500, time).map((s) => [s.name, s.conclusion]);
    expect(ended(true)).toEqual([
      ['Set up job', 'success'],
      ['Cache restore warning', 'success'],
      ['Run deploy', 'success'],
      ['Complete job', 'success'],
    ]);
    expect(ended(false)[1]).toEqual(['Cache restore warning', 'skipped']);
    // Skipped by its `if:`, it never runs: completed at once, at the end
    // of set-up, taking no time (the other steps share the job's).
    const skipped = stepBodies(marked(false), 150, time);
    expect(skipped.map((s) => [s.name, s.status, s.conclusion])).toEqual([
      ['Set up job', 'completed', 'success'],
      ['Cache restore warning', 'completed', 'skipped'],
      ['Run deploy', 'in_progress', null],
      ['Complete job', 'queued', null],
    ]);
    expect(skipped[1]).toMatchObject({
      started_at: '133',
      completed_at: '133',
    });
    // A failing job with a skipped marker still fails at its work step.
    expect(
      stepBodies({ ...marked(false), conclusion: 'failure' }, 500, time).map(
        (s) => s.conclusion,
      ),
    ).toEqual(['success', 'skipped', 'failure', 'success']);
    // Custom names without the marker: nothing is skipped.
    expect(
      stepBodies(marked(false), 500, time, ['a', 'b', 'c']).map(
        (s) => s.conclusion,
      ),
    ).toEqual(['success', 'success', 'success']);
    // A failing job still fails at its work step, after the marker.
    expect(
      stepBodies({ ...marked(true), conclusion: 'failure' }, 500, time).map(
        (s) => s.conclusion,
      ),
    ).toEqual(['success', 'success', 'failure', 'success']);
  });
});
