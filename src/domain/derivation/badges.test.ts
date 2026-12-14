/**
 * Status-set badges on a derived cell (0.4.0, Decisions 118 and 126.1):
 * evaluated on the full record (a job neither item rule counts still
 * shows its badge), while the status rules see only counted jobs; the
 * badges never change the status; an empty cell has none.
 *
 * @module
 */
import { describe, expect, it } from 'vitest';

import { PRESET_IDS } from '@/domain/config/statusSets';
import { builtinSourceFor } from '@/domain/model/builtinSources';
import { placeCell } from '@/domain/model/cell';
import { all, exists, is } from '@/domain/model/ruleBuilders';
import type { RecordDoc } from '@/domain/model/translate';
import { always } from '@/domain/rules/always';
import { presetById } from '@/domain/statuses/presets';

import { deriveCell } from './cell';

const preset = presetById(PRESET_IDS.githubSingleJob);
const set = {
  ...preset,
  // Only `build` counts.
  items: all(is('$.name', 'build')),
  badges: [
    {
      id: 'lint-failed',
      name: 'lint failed',
      color: '#cc3336',
      icon: 'bug' as const,
      rule: all(exists("$.items[?@.name == 'lint' && @.state == 'failed']")),
    },
  ],
};

const record = (lint: string): RecordDoc => ({
  branch: 'main',
  created: '2026-12-13T00:00:00Z',
  items: [
    { name: 'build', state: 'succeeded', time: '2026-12-13T00:01:00Z' },
    { name: 'lint', state: lint, time: '2026-12-13T00:01:00Z' },
  ],
});

const derive = (lint: string) =>
  deriveCell({
    placed: placeCell([record(lint)], {
      record: always,
      items: always,
      stage: always,
      set,
      order: builtinSourceFor('github').order,
    }),
    set,
    credentialStatus: 'ok',
  });

describe('status-set badges on a cell', () => {
  it('tests every job, not only the counted ones', () => {
    const failed = derive('failed');
    expect(failed).toMatchObject({
      badges: [{ id: 'lint-failed', name: 'lint failed', icon: 'bug' }],
    });
    // The status rules saw only `build`.
    expect(failed.kind === 'ok' && failed.document.items).toEqual([
      expect.objectContaining({ name: 'build' }),
    ]);
  });

  it('leaves the status unchanged', () => {
    const failed = derive('failed');
    const passed = derive('succeeded');
    expect(passed).toMatchObject({ badges: [] });
    expect(failed.kind === 'ok' && failed.status).toEqual(
      passed.kind === 'ok' && passed.status,
    );
  });

  it('gives an empty cell none', () => {
    expect(
      deriveCell({ placed: undefined, set, credentialStatus: 'ok' }),
    ).not.toHaveProperty('badges');
  });
});
