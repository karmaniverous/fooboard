/**
 * Which kept-rule notes (0.4.0, Decision 126.3) the Sources tab shows:
 * those its dashboard has that the board still lists, so a note
 * dismissed on this device stays away. Pure.
 *
 * @module
 */
import type { Dashboard } from '@/domain/config/dashboard';
import { type Provider, PROVIDERS } from '@/domain/config/providers';
import { keptRuleNote } from '@/domain/problems/keptRuleNote';
import type { Problem } from '@/domain/problems/problem';

/** A kept-rule note and the source it is about. */
export interface KeptNote {
  provider: Provider;
  note: Problem;
}

/** The kept-rule notes `dashboard` has, of those `shown`. */
export const keptRuleNotes = (
  dashboard: Dashboard,
  shown: readonly Problem[],
): KeptNote[] =>
  PROVIDERS.flatMap((provider) => {
    const note = keptRuleNote(dashboard, provider);
    return note && shown.some((h) => h.id === note.id)
      ? [{ provider, note }]
      : [];
  });
