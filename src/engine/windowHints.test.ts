/**
 * Tests for window hints (spec.md A§4.3.7, §3.12 *Reads deduped*; spec
 * 0.2.0 §3.B): a full read hints only the *No records* cells it serves (an
 * app's or a token's columns), and nothing when it wasn't full; each
 * names its row's own read limit; whether a cell's read was full is asked
 * per cell; and an Amplify cell whose stage
 * rule is a branch pattern counts as full only through a matching branch
 * whose own read was full.
 *
 * @module
 */
import { describe, expect, it } from 'vitest';

import { EMPTY_STATES } from '@/domain/derivation';
import type { ReadLimit } from '@/domain/problems/runtime';
import { branchRule } from '@/domain/rules/branch';

import { amplifyCellFull, fullReadHints } from './windowHints';

const empty = {
  derivation: {
    kind: 'empty',
    state: EMPTY_STATES.noRecords,
  },
} as const;
const cells = () => ({ dev: empty, prod: empty });
const AMPLIFY: ReadLimit = { provider: 'amplify', jobsPerBranch: 20 };

/** Row `rowId`'s `stageIds`, read with `limit`, full where `full` says. */
const served = (
  rowId: string,
  stageIds: string[],
  full: (stageId: string) => boolean = () => true,
  limit: ReadLimit = AMPLIFY,
) => ({ rowId, stageIds, limit, full });

describe('fullReadHints', () => {
  it('hints only the empty cells the full read serves', () => {
    const hints = fullReadHints([served('site', ['prod'])], cells);
    expect(hints).toHaveLength(1);
    expect(hints[0]?.level).toMatchObject({ stageId: 'prod' });
    expect(
      fullReadHints([served('site', ['dev', 'prod'])], cells),
    ).toHaveLength(2);
  });

  it('hints nothing when the read was not full', () => {
    expect(
      fullReadHints([served('site', ['prod'], () => false)], cells),
    ).toEqual([]);
  });

  it("names each row's own read limit", () => {
    const github = (runsPerRepo: number): ReadLimit => ({
      provider: 'github',
      runsPerRepo,
    });
    const hints = fullReadHints(
      [
        served('a', ['prod'], () => true, github(100)),
        served('b', ['prod'], () => true, github(200)),
      ],
      cells,
    );
    expect(hints.map((h) => h.message.slice(0, 14))).toEqual([
      'read 100 runs,',
      'read 200 runs,',
    ]);
  });

  it('asks per cell whether its read was full', () => {
    const hints = fullReadHints(
      [served('site', ['dev', 'prod'], (stageId) => stageId === 'dev')],
      cells,
    );
    expect(hints.map((h) => h.level)).toEqual([
      expect.objectContaining({ stageId: 'dev' }),
    ]);
  });
});

describe('amplifyCellFull', () => {
  const read = {
    full: true,
    readBranches: [
      { name: 'main', full: true },
      { name: 'release/1', full: false },
      { name: 'release/2', full: true },
    ],
  };

  it('is full through a matching branch read full', () => {
    expect(amplifyCellFull(read, branchRule('main'), false)).toBe(true);
    expect(amplifyCellFull(read, branchRule('release/*'), false)).toBe(true);
  });

  it('is not full when every matching branch was read short', () => {
    expect(amplifyCellFull(read, branchRule('release/1'), false)).toBe(false);
  });

  it('is not full when its pattern matches no branch read', () => {
    expect(amplifyCellFull(read, branchRule('dev'), false)).toBe(false);
  });

  it('follows the app-wide read without a branch pattern or when judged app-wide', () => {
    const negated = branchRule('release/1');
    const notPattern = {
      ...negated,
      checks: negated.checks.map((c) => ({ ...c, not: true })),
    };
    for (const [rule, appWide] of [
      [notPattern, false],
      [undefined, false],
      [branchRule('release/1'), true],
    ] as const) {
      expect(amplifyCellFull(read, rule, appWide)).toBe(true);
      expect(amplifyCellFull({ ...read, full: false }, rule, appWide)).toBe(
        false,
      );
    }
  });
});
