/**
 * Tests for nested items (0.4.0, Decision 114): the built-in GitHub
 * source rule gives each job its steps, translated as jobs are (the
 * job's state translations, both times, the step's link, empty when the
 * job has none); a queued job has none; a running job's later steps
 * translate without problems; an untranslated nested key is reported as
 * `steps.<key>`, scoped to items; a nested path that doesn't parse gives
 * no elements.
 *
 * @module
 */
import { describe, expect, it } from 'vitest';

import { makeJob, makeRunWithJobs } from '@/domain/derivation/testFixtures';
import { mapWorkflowJob } from '@/lib/github/mapToDerivation';

import { builtinSourceFor } from './builtinSources';
import { asJson } from './json';
import { copy } from './ruleBuilders';
import type { SourceRule } from './sourceRule';
import { itemsOf, translate } from './translate';

const github = builtinSourceFor('github');

/** A job read from GitHub with `steps`, at `url`. */
const jobWith = (url: string | null) =>
  mapWorkflowJob({
    id: 9,
    run_id: 1,
    name: 'ci / Deploy',
    status: 'in_progress',
    conclusion: null,
    html_url: url,
    steps: [
      {
        name: 'Deploy',
        number: 1,
        status: 'completed',
        conclusion: 'success',
        started_at: '2026-12-13T00:01:00Z',
        completed_at: '2026-12-13T00:02:00Z',
      },
      { name: 'Test', number: 2, status: 'in_progress', conclusion: null },
      { name: 'Post Checkout', number: 3, status: 'queued', conclusion: null },
    ],
  });

const translated = (rule: SourceRule, jobs = [jobWith('https://x/job/9')]) =>
  translate(rule, asJson(makeRunWithJobs({}, jobs)));

describe('translating steps', () => {
  it('gives each job its steps, translated as jobs are', () => {
    const { record, problems } = translated(github);
    expect(problems).toEqual([]);
    expect(itemsOf(record)[0]?.steps).toEqual([
      {
        name: 'Deploy',
        state: 'succeeded',
        number: 1,
        time: '2026-12-13T00:02:00Z',
        startedAt: '2026-12-13T00:01:00Z',
        completedAt: '2026-12-13T00:02:00Z',
        link: 'https://x/job/9#step:1:1',
      },
      {
        name: 'Test',
        state: 'running',
        number: 2,
        time: '',
        startedAt: '',
        completedAt: '',
        link: 'https://x/job/9#step:2:1',
      },
      {
        name: 'Post Checkout',
        state: 'queued',
        number: 3,
        time: '',
        startedAt: '',
        completedAt: '',
        link: 'https://x/job/9#step:3:1',
      },
    ]);
  });

  it('gives a step an empty link when its job has none', () => {
    const { record } = translated(github, [jobWith(null)]);
    expect(itemsOf(record)[0]?.steps).toMatchObject([
      { link: '' },
      { link: '' },
      { link: '' },
    ]);
  });

  it('gives a queued job no steps, and no problems', () => {
    const queued = makeJob({ status: 'queued', conclusion: null });
    const { record, problems } = translated(github, [queued]);
    expect(problems).toEqual([]);
    expect(itemsOf(record)[0]?.steps).toEqual([]);
  });

  it('reports an untranslated nested key as steps.<key>, scoped to items', () => {
    const items = github.items;
    if (!items) throw new Error('the built-in GitHub rule has items');
    const rule: SourceRule = {
      ...github,
      items: {
        ...items,
        keys: [
          {
            name: 'steps',
            items: {
              path: '$.steps[*]',
              keys: [{ name: 'phase', translations: [copy('$.nowhere')] }],
            },
          },
        ],
      },
    };
    const { problems } = translated(rule);
    expect(problems.map((p) => [p.key, p.scope, p.kind])).toEqual([
      ['steps.phase', 'item', 'untranslated'],
      ['steps.phase', 'item', 'untranslated'],
      ['steps.phase', 'item', 'untranslated'],
    ]);
  });

  it('finds no elements on a nested path that does not parse', () => {
    const items = github.items;
    if (!items) throw new Error('the built-in GitHub rule has items');
    const rule: SourceRule = {
      ...github,
      items: {
        ...items,
        keys: [{ name: 'steps', items: { path: '$.steps[', keys: [] } }],
      },
    };
    expect(itemsOf(translated(rule).record)[0]?.steps).toEqual([]);
  });
});
