/**
 * How badge chips look (0.4.0, Decisions 121 and 124): the shape and text
 * every chip shares with the built-in badge, and a chip's fill, with its
 * text and border in whichever of white or near-black reads on the fill,
 * so it reads on any status fill; sized like the built-in badge
 * (`BADGE_STYLE`).
 *
 * @module
 */
import { textOn } from '@/lib/contrast';
import { cn } from '@/lib/utils';

import { BADGE_ICON_GAP_EM } from './boardText';
import { BADGE_STYLE } from './gridStyles';

/** The fill of the `+n` chip: white, so it reads on any status fill. */
export const MORE_CHIP_FILL = '#ffffff';

/** A chip's shape and text, shared with the built-in badge: semibold,
 * the weight the layout measures. */
export const CHIP_CLASS = 'flex-none rounded-full font-semibold leading-[1.45]';

/** A status-set chip: its icon and count centred in a row. */
export const ICON_CHIP_CLASS = cn(CHIP_CLASS, 'flex items-center');

/** A chip's fill, text and border for `fill`. */
export const chipStyle = (fill: string): React.CSSProperties => {
  const text = textOn(fill);
  return {
    ...BADGE_STYLE,
    backgroundColor: fill,
    color: text,
    borderColor: text,
    gap: `${String(BADGE_ICON_GAP_EM)}em`,
  };
};

/** The built-in badges' fill, border and text, by kind (spec.md §3). */
export const BUILTIN_BADGE_CLASS = {
  behind: 'border-badge-behind bg-badge-behind text-badge-behind-text',
  diverged: 'border-badge-diverged bg-badge-diverged text-badge-diverged-text',
} as const;
