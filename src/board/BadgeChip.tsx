/**
 * A status-set badge's chip (0.4.0, Decisions 121 and 124): its icon on
 * its own fill in its colour, with a border and text in whichever of
 * white or near-black reads on the fill, so it reads on any status fill;
 * sized like the built-in badge (`BADGE_STYLE`). At rung 0 it carries
 * the count of the badges it stands for. Hidden from assistive tech: the
 * badge's name is in the cell's accessible name, tooltip and detail
 * sheet. Also the legend's and the Statuses editor's swatch.
 *
 * @module
 */
import type { CellBadge } from '@/domain/statuses/badges';

import { chipStyle, ICON_CHIP_CLASS } from './badgeChipStyle';
import { BADGE_ICON } from './badgeIcons';
import { BADGE_ICON_EM } from './boardText';

export function BadgeChip({
  badge,
  count,
}: {
  badge: Pick<CellBadge, 'color' | 'icon'>;
  /** The badges it stands for past itself (rung 0). */
  count?: number;
}): React.JSX.Element {
  const Icon = BADGE_ICON[badge.icon];
  return (
    <span
      aria-hidden
      className={ICON_CHIP_CLASS}
      style={chipStyle(badge.color)}
    >
      <Icon
        className="flex-none"
        width={`${String(BADGE_ICON_EM)}em`}
        height={`${String(BADGE_ICON_EM)}em`}
      />
      {count ? <span>{count}</span> : null}
    </span>
  );
}
