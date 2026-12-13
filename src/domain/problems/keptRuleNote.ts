/**
 * The note on a kept custom source rule (0.4.0, Decision 126.3): while the
 * rule a dashboard chooses for a source is its own and lacks keys the
 * current built-in gives (such as a job's `steps`), a dismissable note
 * names them; *Customise* from the built-in again gains them. It clears
 * when the rule has them or the built-in is chosen. Pure.
 *
 * @module
 */
import type { Dashboard } from '@/domain/config/dashboard';
import { type Provider, PROVIDER_LABELS } from '@/domain/config/providers';
import { isBuiltinSourceId } from '@/domain/model/builtinSources';
import { missingBuiltinKeys } from '@/domain/model/missingKeys';
import { sourceRuleFor } from '@/domain/model/sources';

import { note, type Problem } from './problem';

/** The note on `provider`'s chosen source rule, if it is a custom one
 * lacking built-in keys. */
export function keptRuleNote(
  d: Dashboard,
  provider: Provider,
): Problem | undefined {
  const rule = sourceRuleFor(d, provider);
  if (isBuiltinSourceId(rule.id)) return undefined;
  const missing = missingBuiltinKeys(rule);
  if (missing.length === 0) return undefined;
  const label = PROVIDER_LABELS[provider];
  return note(
    { kind: 'dashboard' },
    `${rule.name} source rule lacks keys the built-in ${label} rule gives (${missing.join(', ')}): customise the built-in again to gain them`,
    { kind: 'source', provider },
  );
}
