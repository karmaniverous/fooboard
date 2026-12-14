/**
 * A status set's badges (0.4.0, Decisions 117, 122 and 128.3), listed
 * below its cell statuses: each collapses to its header (its chip, name,
 * move and delete), one open at a time; a new badge opens. Open, it
 * shows its name, colour, icon and rule, whose preview and field picker
 * read the board's full records (every job, as the badge's rule sees
 * them).
 *
 * @module
 */
import { BadgeChip } from '@/board/BadgeChip';
import { Choice } from '@/components/Choice';
import { CollapsibleItem } from '@/components/CollapsibleItem';
import { Button } from '@/components/ui/button';
import { BADGE_ICONS, type StatusSet } from '@/domain/config/statusSets';
import { patchAt } from '@/lib/lists';

import { CommitInput } from '../fields';
import { RuleEditor } from '../rules/RuleEditor';
import { useAccordion } from '../useAccordion';
import { addBadge } from './customSet';
import { OrderActions } from './OrderActions';

const iconOptions = BADGE_ICONS.map((icon) => ({ value: icon, label: icon }));

export function BadgeList({
  set,
  onChange,
}: {
  set: StatusSet;
  onChange: (set: StatusSet) => void;
}): React.JSX.Element {
  const accordion = useAccordion(
    set.badges.map((b) => ({ key: b.id, targets: [] })),
  );
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <h4 className="text-xs font-semibold">Badges (all that match show)</h4>
        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            onChange(addBadge(set));
          }}
        >
          Add badge
        </Button>
      </div>
      {set.badges.map((b, i) => {
        const update = (change: Partial<typeof b>) => {
          onChange({ ...set, badges: patchAt(set.badges, i, change) });
        };
        return (
          <CollapsibleItem
            key={b.id}
            {...accordion.itemProps(b.id)}
            name={b.name}
            label={`Badge ${b.name}`}
            className="gap-1 p-1"
            lead={<BadgeChip badge={b} />}
            actions={
              <OrderActions
                list={set.badges}
                index={i}
                name={b.name}
                onChange={(badges) => {
                  onChange({ ...set, badges });
                }}
              />
            }
          >
            <div className="flex flex-col gap-1">
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="color"
                  aria-label={`${b.name} colour`}
                  value={b.color}
                  onChange={(e) => {
                    update({ color: e.target.value });
                  }}
                />
                <CommitInput
                  label={`Badge ${String(i + 1)} name`}
                  className="h-9 w-40"
                  value={b.name}
                  onCommit={(name) => {
                    update({ name });
                  }}
                />
                <Choice
                  label={`${b.name} icon`}
                  value={b.icon}
                  options={iconOptions}
                  onValueChange={(icon) => {
                    update({ icon });
                  }}
                />
              </div>
              <RuleEditor
                provider={set.provider}
                label={`${b.name} rule`}
                rule={b.rule}
                full
                onChange={(rule) => {
                  update({ rule });
                }}
              />
            </div>
          </CollapsibleItem>
        );
      })}
    </div>
  );
}
