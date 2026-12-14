/**
 * The legend's *Badges* section (0.4.0, Decision 122): the built-in
 * badges (*behind*, *diverged*), drawn as cells draw them, then each
 * status set's badges with their chips, under the set's name.
 *
 * @module
 */
import type { StatusSet } from '@/domain/config/statusSets';
import { cn } from '@/lib/utils';

import { BadgeChip } from './BadgeChip';
import { CHIP_CLASS } from './badgeChipStyle';
import { BADGE_STYLE } from './gridStyles';

/** The built-in badges, with a sample count and what they say. */
const BUILTIN = [
  {
    name: 'behind',
    sample: '2',
    className: 'border-badge-behind bg-badge-behind text-badge-behind-text',
    says: 'commits its source has that it lacks',
  },
  {
    name: 'diverged',
    sample: '2/1',
    className:
      'border-badge-diverged bg-badge-diverged text-badge-diverged-text',
    says: 'commits behind / ahead of its source',
  },
] as const;

const ENTRY = 'flex items-center gap-1.5 px-1.5 py-0.5';

export function LegendBadges({
  sets,
}: {
  sets: readonly StatusSet[];
}): React.JSX.Element {
  const badged = sets.filter((s) => s.badges.length > 0);
  return (
    <section aria-label="Badges" className="flex flex-col gap-1">
      <h3 className="font-semibold">Badges</h3>
      <ul aria-label="Built-in badges" className="flex flex-col gap-0.5">
        {BUILTIN.map((b) => (
          <li key={b.name} className={ENTRY}>
            <span
              aria-hidden
              className={cn(CHIP_CLASS, b.className)}
              style={BADGE_STYLE}
            >
              {b.sample}
            </span>
            {b.name}
            <span className="ml-auto text-right text-muted-foreground">
              {b.says}
            </span>
          </li>
        ))}
      </ul>
      {badged.map((set) => (
        <ul
          key={set.id}
          aria-label={`${set.name} badges`}
          className="flex flex-col gap-0.5"
        >
          {set.badges.map((b) => (
            <li key={b.id} className={ENTRY}>
              <BadgeChip badge={b} />
              {b.name}
              <span className="ml-auto text-right text-muted-foreground">
                {set.name}
              </span>
            </li>
          ))}
        </ul>
      ))}
    </section>
  );
}
