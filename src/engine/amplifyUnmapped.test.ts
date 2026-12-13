/**
 * Tests for unmapped Amplify jobs: a kept job no cell reading its app
 * places, with each reading row's reason, judged against only the cells
 * that read the app (spec.md §3.12) and, across rows reading different
 * windows, judged once against only the rows whose window holds it
 * (Decision 128.1); and what the panel shows when its raw data is
 * incomplete.
 *
 * @module
 */
import { describe, expect, it } from 'vitest';

import { PROVIDER_LABELS } from '@/domain/config/providers';
import type { AmplifyRow } from '@/domain/config/row';
import { PRESET_IDS } from '@/domain/config/statusSets';
import { UNMAPPED } from '@/domain/derivation';
import { BUILTIN_ORDER_KEYS } from '@/domain/model/builtinSources';
import type { CellRules } from '@/domain/model/cell';
import type { RecordDoc } from '@/domain/model/translate';
import { always } from '@/domain/rules/always';
import { branchRule } from '@/domain/rules/branch';
import { presetById } from '@/domain/statuses/presets';
import { appKey, type ResolvedAmplifySource } from '@/lib/amplify/rowJobs';

import { amplifyUnmapped } from './amplifyUnmapped';

const source: ResolvedAmplifySource = {
  credentialId: 'aws',
  region: 'us-east-1',
  appId: 'app1',
};
const key = appKey(source);
const row = (id: string): AmplifyRow => ({
  type: 'amplify',
  id,
  displayName: id,
  repo: '',
  pinnedApps: [{ region: source.region, appId: source.appId }],
  settings: {},
  cellSettings: {},
  stageRules: {},
});
const rules: CellRules = {
  record: always,
  items: always,
  stage: branchRule('main'),
  set: presetById(PRESET_IDS.amplify),
  order: BUILTIN_ORDER_KEYS.amplify,
};
const readers = (rows: AmplifyRow[]) =>
  rows.map((r) => ({ row: r, stageIds: ['prod'] }));
const unmapped = (records: RecordDoc[], rows = [row('site')]) =>
  amplifyUnmapped([{ readers: readers(rows), records }], () => rules, key);

describe('amplifyUnmapped', () => {
  it('lists a job no row places, with each row reading its app', () => {
    const [run] = unmapped(
      [
        {
          branch: 'feature/x',
          [BUILTIN_ORDER_KEYS.amplify]: '2026-10-01T00:00:00Z',
          link: 'https://console/job/7',
          _raw: { job: { jobId: '7' }, source: { appId: 'app1' } },
        },
      ],
      [row('site'), row('docs')],
    );
    const reason = { kind: UNMAPPED.noStageMatches, branch: 'feature/x' };
    expect(run).toMatchObject({
      provider: 'amplify',
      id: `amplify:${key}:feature/x#7`,
      where: 'app1',
      title: 'Amplify job 7',
      branch: 'feature/x',
      htmlUrl: 'https://console/job/7',
      reason,
      rows: [
        { rowId: 'site', reason },
        { rowId: 'docs', reason },
      ],
    });
  });

  it('skips a job a row places', () => {
    expect(
      unmapped([
        {
          branch: 'main',
          [BUILTIN_ORDER_KEYS.amplify]: '2026-10-01T00:00:00Z',
        },
      ]),
    ).toEqual([]);
  });

  it('falls back on the raw branch, then says what it lacks', () => {
    const [fromRaw, bare] = unmapped([
      { _raw: { branch: 'feature/y', job: 'odd', source: null } },
      { branch: '' },
    ]);
    expect(fromRaw).toMatchObject({
      branch: 'feature/y',
      where: PROVIDER_LABELS.amplify,
      title: 'Amplify job ?',
      htmlUrl: '',
    });
    expect(bare).toMatchObject({ branch: null, id: `amplify:${key}:#` });
  });

  it('keeps jobs apart when a source rule translates their branches to one value', () => {
    const job = (branch: string) => ({
      branch: 'preview',
      [BUILTIN_ORDER_KEYS.amplify]: '2026-10-01T00:00:00Z',
      _raw: { branch, job: { jobId: '1' }, source: { appId: 'app1' } },
    });
    const runs = unmapped([job('preview/a'), job('preview/b')]);
    expect(runs.map((r) => r.branch)).toEqual(['preview', 'preview']);
    expect(runs.map((r) => r.id)).toEqual([
      `amplify:${key}:preview/a#1`,
      `amplify:${key}:preview/b#1`,
    ]);
  });

  it('lists nothing for an app no row reads', () => {
    expect(
      amplifyUnmapped(
        [{ readers: [], records: [{ branch: 'x' }] }],
        () => rules,
        key,
      ),
    ).toEqual([]);
  });

  it('judges a job against only the cells that read its app', () => {
    // prod reads this app; dev places develop but reads another app.
    const byStage = (_: AmplifyRow, stageId: string): CellRules => ({
      ...rules,
      stage: branchRule(stageId === 'prod' ? 'main' : 'develop'),
    });
    const develop = {
      branch: 'develop',
      [BUILTIN_ORDER_KEYS.amplify]: '2026-10-01T00:00:00Z',
    };
    const judged = (stageIds: string[]) =>
      amplifyUnmapped(
        [{ readers: [{ row: row('site'), stageIds }], records: [develop] }],
        byStage,
        key,
      );
    expect(judged(['prod'])).toHaveLength(1);
    expect(judged(['prod', 'dev'])).toEqual([]);
  });

  it('judges a job once, against only the rows whose window holds it', () => {
    const job = (jobId: string) => ({
      branch: 'feature/x',
      [BUILTIN_ORDER_KEYS.amplify]: '2026-10-01T00:00:00Z',
      _raw: { branch: 'feature/x', job: { jobId }, source: { appId: 'app1' } },
    });
    // Row a reads 2 jobs per branch, row b 1: job 1 is in both windows,
    // job 2 only in a's.
    const runs = amplifyUnmapped(
      [
        { readers: readers([row('a')]), records: [job('1'), job('2')] },
        { readers: readers([row('b')]), records: [job('1')] },
      ],
      () => rules,
      key,
    );
    expect(runs.map((r) => [r.id, r.rows.map((x) => x.rowId)])).toEqual([
      [`amplify:${key}:feature/x#1`, ['a', 'b']],
      [`amplify:${key}:feature/x#2`, ['a']],
    ]);
  });

  it('places a job for the row whose window holds it, unmapped for no other', () => {
    const main = {
      branch: 'main',
      [BUILTIN_ORDER_KEYS.amplify]: '2026-10-01T00:00:00Z',
      _raw: { branch: 'main', job: { jobId: '9' }, source: { appId: 'app1' } },
    };
    // Only row a's window holds it, and row a places it: not unmapped,
    // although row b (which doesn't read it) would not place it either.
    const byRow = (r: AmplifyRow): CellRules => ({
      ...rules,
      stage: branchRule(r.id === 'a' ? 'main' : 'develop'),
    });
    expect(
      amplifyUnmapped(
        [
          { readers: readers([row('a')]), records: [main] },
          { readers: readers([row('b')]), records: [] },
        ],
        byRow,
        key,
      ),
    ).toEqual([]);
  });
});
