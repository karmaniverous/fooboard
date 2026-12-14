/**
 * Tests for a cell's badge strip (0.4.0, Decisions 122, 124, 126.4 and
 * 129.3): the built-in badge first, then status-set badges up to
 * `MAX_CELL_BADGES`, the last slot `+n` counting every badge it stands
 * for; at rung 0 one chip, the built-in badge if any, else the first
 * status-set badge with the others' count; and each chip's measure.
 *
 * @module
 */
import { describe, expect, it } from 'vitest';

import type { CellBadge } from '@/domain/statuses/badges';

import { chipSize, MAX_CELL_BADGES, stripChips } from './stripChips';

const b = (id: string): CellBadge => ({
  id,
  name: id,
  color: '#64748b',
  icon: 'flag',
});
const behind = { kind: 'behind', count: 3 } as const;
const kinds = (chips: ReturnType<typeof stripChips>) =>
  chips.map((c) =>
    c.kind === 'badge'
      ? `${c.badge.id}${c.others ? `+${String(c.others)}` : ''}`
      : c.kind === 'more'
        ? `+${String(c.count)}`
        : c.kind,
  );

describe('stripChips past rung 0', () => {
  it('shows up to MAX_CELL_BADGES chips, the built-in badge first', () => {
    expect(MAX_CELL_BADGES).toBe(2);
    expect(kinds(stripChips(undefined, [], false))).toEqual([]);
    expect(kinds(stripChips(behind, [b('a')], false))).toEqual([
      'builtin',
      'a',
    ]);
    expect(kinds(stripChips(undefined, [b('a'), b('b')], false))).toEqual([
      'a',
      'b',
    ]);
  });

  it('makes the last slot +n, counting every badge it stands for', () => {
    expect(kinds(stripChips(behind, [b('a'), b('b')], false))).toEqual([
      'builtin',
      '+2',
    ]);
    expect(
      kinds(stripChips(undefined, [b('a'), b('b'), b('c')], false)),
    ).toEqual(['a', '+2']);
  });
});

describe('stripChips at rung 0', () => {
  it('shows only the built-in badge when there is one', () => {
    expect(kinds(stripChips(behind, [b('a'), b('b')], true))).toEqual([
      'builtin',
    ]);
  });

  it("else the first status-set badge with the others' count", () => {
    expect(kinds(stripChips(undefined, [b('a')], true))).toEqual(['a']);
    expect(
      kinds(stripChips(undefined, [b('a'), b('b'), b('c')], true)),
    ).toEqual(['a+2']);
    expect(kinds(stripChips(undefined, [], true))).toEqual([]);
  });
});

describe('chipSize', () => {
  it('measures the built-in badge and +n as text, a status-set badge as its icon and count', () => {
    expect(stripChips(behind, [b('a'), b('b')], false).map(chipSize)).toEqual([
      { text: '3' },
      { text: '+2' },
    ]);
    expect(stripChips(undefined, [b('a'), b('b')], true).map(chipSize)).toEqual(
      [{ icon: true, count: '1' }],
    );
    expect(stripChips(undefined, [b('a')], true).map(chipSize)).toEqual([
      { icon: true },
    ]);
  });
});
