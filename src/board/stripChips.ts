/**
 * A cell's badge strip (0.4.0, Decisions 121, 122, 124, 126.4 and 129.3):
 * the built-in badge (*behind* or *diverged*) first, then the status-set
 * badges, up to `MAX_CELL_BADGES` chips, the last slot becoming `+n` for
 * every badge it stands for when more remain. At rung 0 the strip is one
 * chip: the built-in badge if there is one, else the first status-set
 * badge with the others' count inside it. What each chip measures is
 * here too, so the layout reserves the strip as drawn. Pure.
 *
 * @module
 */
import type { StalenessBadge } from '@/domain/derivation';
import type { CellBadge } from '@/domain/statuses/badges';

import type { ChipSize } from './boardText';
import { badgeText } from './cellView';

/** The most chips a cell's strip shows past rung 0, counting the
 * built-in badge (Decision 122): enough for the built-in badge and one
 * status-set badge, or two status-set badges, at a cell's width. */
export const MAX_CELL_BADGES = 2;

/** One chip in a strip. */
export type StripChip =
  | { kind: 'builtin'; badge: NonNullable<StalenessBadge> }
  /** A status-set badge; at rung 0, `others` counts the badges after it. */
  | { kind: 'badge'; badge: CellBadge; others?: number }
  /** The badges past the last slot. */
  | { kind: 'more'; count: number };

/** The `+n` chip's text. */
export const moreText = (count: number): string => `+${String(count)}`;

/** The chips a cell shows: `builtin` and `badges` at rung 0 (`one`) or
 * past it. */
export function stripChips(
  builtin: StalenessBadge,
  badges: readonly CellBadge[],
  one: boolean,
): StripChip[] {
  const all: StripChip[] = [
    ...(builtin ? [{ kind: 'builtin' as const, badge: builtin }] : []),
    ...badges.map((badge) => ({ kind: 'badge' as const, badge })),
  ];
  const first = all.at(0);
  if (one) {
    if (!first) return [];
    return first.kind === 'badge' && badges.length > 1
      ? [{ ...first, others: badges.length - 1 }]
      : [first];
  }
  if (all.length <= MAX_CELL_BADGES) return all;
  const shown = all.slice(0, MAX_CELL_BADGES - 1);
  return [...shown, { kind: 'more', count: all.length - shown.length }];
}

/** What a chip measures as. */
export const chipSize = (chip: StripChip): ChipSize => {
  switch (chip.kind) {
    case 'builtin':
      return { text: badgeText(chip.badge) };
    case 'more':
      return { text: moreText(chip.count) };
    case 'badge':
      return chip.others
        ? { icon: true, count: String(chip.others) }
        : { icon: true };
  }
};
