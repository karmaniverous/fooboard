/**
 * The Sources tab's note on a kept custom source rule (0.4.0, Decision
 * 126.3): while the rule a source uses is the dashboard's own and lacks
 * keys the current built-in gives (such as a job's `steps`), the note
 * names them, offers *Customise* from the built-in again, and can be
 * dismissed on this device (as the Problems panel dismisses it). It
 * shows only while the board lists it, so a dismissed note stays away.
 *
 * @module
 */
import { Button } from '@/components/ui/button';
import type { Dashboard } from '@/domain/config/dashboard';
import { builtinSourceFor } from '@/domain/model/builtinSources';

import { customiseSource } from './customSource';
import type { KeptNote } from './keptNotes';

export function KeptRuleNotes({
  dashboard,
  notes,
  onChange,
  onDismiss,
}: {
  dashboard: Dashboard;
  /** The notes to show (`keptRuleNotes`). */
  notes: readonly KeptNote[];
  onChange: (dashboard: Dashboard) => void;
  /** Dismiss a note on this device; absent outside the board. */
  onDismiss?: (id: string) => void;
}): React.JSX.Element | null {
  if (notes.length === 0) return null;
  return (
    <ul aria-label="Source rule notes" className="flex flex-col gap-1 text-xs">
      {notes.map(({ provider, note: n }) => {
        return (
          <li
            key={n.id}
            className="flex flex-wrap items-baseline gap-2 rounded-md border p-2"
          >
            <span>{n.message}</span>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                onChange(
                  customiseSource(dashboard, builtinSourceFor(provider).id),
                );
              }}
            >
              Customise the built-in again
            </Button>
            {onDismiss && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  onDismiss(n.id);
                }}
              >
                Dismiss
              </Button>
            )}
          </li>
        );
      })}
    </ul>
  );
}
