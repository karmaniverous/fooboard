/**
 * Tests for `mapToDerivation`: REST shapes map to the small derivation
 * input types (spec.md §4.3) with the right defensive fallbacks for
 * unrecognized job statuses/conclusions, and `mapRunWithJobs` wires a run's
 * `id` onto each of its jobs.
 *
 * @module
 */
import { describe, expect, it } from 'vitest';

import {
  mapRunWithJobs,
  mapWorkflowJob,
  mapWorkflowRun,
} from './mapToDerivation';
import type { Job, WorkflowRun } from './schemas';

const baseRun: WorkflowRun = {
  id: 1,
  name: 'CI',
  head_branch: 'main',
  head_sha: 'abc123',
  status: 'completed',
  conclusion: 'success',
  created_at: '2026-10-16T00:00:00Z',
  updated_at: '2026-10-16T00:01:00Z',
  run_attempt: 1,
  html_url: 'https://github.com/acme/api-core/actions/runs/1',
  workflow_id: 10,
  event: 'push',
};

const baseJob: Job = {
  id: 5,
  run_id: 1,
  name: 'deploy',
  status: 'completed',
  conclusion: 'success',
  started_at: '2026-10-16T00:00:00Z',
  completed_at: '2026-10-16T00:01:00Z',
  html_url: 'https://github.com/acme/api-core/actions/runs/1/job/5',
  run_attempt: 1,
  // Recorded from a jobs response, trimmed and anonymised.
  steps: [
    {
      name: 'Set up job',
      status: 'completed',
      conclusion: 'success',
      number: 1,
      started_at: '2026-10-16T00:00:01Z',
      completed_at: '2026-10-16T00:00:02Z',
    },
    {
      name: 'Deploy',
      status: 'in_progress',
      conclusion: null,
      number: 2,
      started_at: '2026-10-16T00:00:02Z',
      completed_at: null,
    },
    { name: 'Post Deploy', status: 'pending', conclusion: null, number: 9 },
  ],
};

describe('mapWorkflowRun', () => {
  it('maps the fields derivation needs, including the triggering event', () => {
    expect(mapWorkflowRun(baseRun)).toEqual({
      id: 1,
      workflowName: 'CI',
      headBranch: 'main',
      headSha: 'abc123',
      createdAt: '2026-10-16T00:00:00Z',
      event: 'push',
      htmlUrl: 'https://github.com/acme/api-core/actions/runs/1',
    });
  });

  it('falls back to an empty workflow name when GitHub omits it', () => {
    expect(mapWorkflowRun({ ...baseRun, name: null }).workflowName).toBe('');
  });
});

describe('mapWorkflowJob', () => {
  it('maps a known status and conclusion verbatim', () => {
    const mapped = mapWorkflowJob(baseJob);
    expect(mapped.status).toBe('completed');
    expect(mapped.conclusion).toBe('success');
    expect(mapped.htmlUrl).toBe(baseJob.html_url);
  });

  it('defaults an unrecognized status to queued rather than throwing', () => {
    expect(mapWorkflowJob({ ...baseJob, status: 'future_status' }).status).toBe(
      'queued',
    );
  });

  it('maps an unrecognized conclusion to null', () => {
    expect(
      mapWorkflowJob({ ...baseJob, conclusion: 'future_conclusion' })
        .conclusion,
    ).toBeNull();
  });

  it('keeps a null conclusion as null', () => {
    expect(
      mapWorkflowJob({ ...baseJob, conclusion: null }).conclusion,
    ).toBeNull();
  });

  it('falls back to an empty link when GitHub omits html_url', () => {
    expect(mapWorkflowJob({ ...baseJob, html_url: null }).htmlUrl).toBe('');
  });

  it('maps each step as a job, linked to the job anchored at the step', () => {
    expect(mapWorkflowJob(baseJob).steps).toEqual([
      {
        name: 'Set up job',
        number: 1,
        status: 'completed',
        conclusion: 'success',
        startedAt: '2026-10-16T00:00:01Z',
        completedAt: '2026-10-16T00:00:02Z',
        htmlUrl: `${baseJob.html_url ?? ''}#step:1:1`,
      },
      {
        name: 'Deploy',
        number: 2,
        status: 'in_progress',
        conclusion: null,
        startedAt: '2026-10-16T00:00:02Z',
        completedAt: null,
        htmlUrl: `${baseJob.html_url ?? ''}#step:2:1`,
      },
      {
        name: 'Post Deploy',
        number: 9,
        status: 'pending',
        conclusion: null,
        startedAt: null,
        completedAt: null,
        htmlUrl: `${baseJob.html_url ?? ''}#step:9:1`,
      },
    ]);
  });

  it('gives steps an empty link when the job has none (Decision 129.4)', () => {
    const steps = mapWorkflowJob({ ...baseJob, html_url: null }).steps;
    expect(steps.map((s) => s.htmlUrl)).toEqual(['', '', '']);
  });

  it('maps an unknown step status and conclusion as a job', () => {
    const [step] = mapWorkflowJob({
      ...baseJob,
      steps: [{ name: 'x', number: 1, status: 'new', conclusion: 'odd' }],
    }).steps;
    expect(step).toMatchObject({ status: 'queued', conclusion: null });
  });
});

describe('mapRunWithJobs', () => {
  it('combines a run and its jobs, keeping each job run id', () => {
    const result = mapRunWithJobs(baseRun, [baseJob, { ...baseJob, id: 6 }]);
    expect(result.run.id).toBe(1);
    expect(result.jobs.map((j) => j.runId)).toEqual([1, 1]);
    expect(result.jobs.map((j) => j.id)).toEqual([5, 6]);
  });
});
