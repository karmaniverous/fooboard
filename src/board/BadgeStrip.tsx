/**
 * A cell's badge strip (0.4.0, Decisions 122 and 124): the built-in
 * badge's link first, then status-set badge chips and `+n`, as
 * `stripChips` lays them out for the rung. Only the built-in badge is
 * focusable; the rest is hidden from assistive tech, whose cell name
 * carries every badge's name.
 *
 * @module
 */
import { Fragment } from 'react';

import type { StalenessBadge } from '@/domain/derivation';
import type { CellBadge } from '@/domain/statuses/badges';

import { BadgeChip } from './BadgeChip';
import { CHIP_CLASS, chipStyle, MORE_CHIP_FILL } from './badgeChipStyle';
import { moreText, stripChips } from './badgeStrip';
import { BADGE_STRIP_GAP_EM } from './boardText';

/** The gap between a strip's chips. */
const STRIP_GAP = { gap: `${String(BADGE_STRIP_GAP_EM)}em` };

export function BadgeStrip({
  builtin,
  builtinLink,
  badges,
  one,
}: {
  builtin: StalenessBadge;
  /** The built-in badge, drawn as its link. */
  builtinLink: React.ReactNode;
  badges: readonly CellBadge[];
  /** Rung 0: one chip. */
  one: boolean;
}): React.JSX.Element | null {
  const chips = stripChips(builtin, badges, one);
  if (chips.length === 0) return null;
  return (
    <span className="flex flex-none items-center" style={STRIP_GAP}>
      {chips.map((chip) => {
        switch (chip.kind) {
          case 'builtin':
            return <Fragment key="builtin">{builtinLink}</Fragment>;
          case 'badge':
            return (
              <BadgeChip
                key={chip.badge.id}
                badge={chip.badge}
                count={chip.others}
              />
            );
          case 'more':
            return (
              <span
                key="more"
                aria-hidden
                className={CHIP_CLASS}
                style={chipStyle(MORE_CHIP_FILL)}
              >
                {moreText(chip.count)}
              </span>
            );
        }
      })}
    </span>
  );
}
