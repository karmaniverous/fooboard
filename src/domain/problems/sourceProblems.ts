/**
 * Problems a source rule has on its own (spec.md A§4.3.7 *Rule problems*):
 * translation and keep rules whose checks can't run, copy paths
 * and the items path that don't parse, and an order key that names none
 * of its keys. Reported on the dashboard (where source rules live), with
 * the Sources tab as the place to fix them. Pure.
 *
 * @module
 */
import {
  isNestedKey,
  type ItemKeyDef,
  type SourceRule,
} from '@/domain/model/sourceRule';
import { ruleProblems } from '@/domain/rules/check';
import { compilePath } from '@/domain/rules/path';
import type { SettingsPlace } from '@/domain/settings/places';
import type { Settings } from '@/domain/settings/schema';

import { levelOfPlace, type Problem, problem } from './problem';

/** Problems in one list of keys, each named by `label` (a nested key's
 * path and its own keys too, named after it: `item key steps.state`). */
function keyProblems(
  keys: readonly ItemKeyDef[],
  label: (name: string) => string,
): string[] {
  return keys.flatMap((k) => {
    if (isNestedKey(k)) {
      const path = compilePath(k.items.path);
      const own = keyProblems(k.items.keys, (n) => label(`${k.name}.${n}`));
      return path.ok
        ? own
        : [`${label(k.name)} path ${k.items.path}: ${path.message}`, ...own];
    }
    return k.translations.flatMap((t) => {
      const rules = ruleProblems(t.rule).map((m) => `${label(k.name)}: ${m}`);
      if (!('copy' in t)) return rules;
      const path = compilePath(t.copy);
      return path.ok
        ? rules
        : [...rules, `${label(k.name)} copies ${t.copy}: ${path.message}`];
    });
  });
}

/** Labels for record and item keys. */
const recordKey = (name: string) => `key ${name}`;
const itemKey = (name: string) => `item key ${name}`;

/** Every problem `source` has on its own. */
export function sourceRuleProblems(source: SourceRule): Problem[] {
  const messages = [
    ...keyProblems(source.keys, recordKey),
    ...ruleProblems(source.keep).map((m) => `keep rule: ${m}`),
  ];
  if (source.items) {
    const path = compilePath(source.items.path);
    if (!path.ok)
      messages.push(`items path ${source.items.path}: ${path.message}`);
    messages.push(...keyProblems(source.items.keys, itemKey));
  }
  if (!source.keys.some((k) => k.name === source.order))
    messages.push(
      `order key ${source.order} is none of its keys, so no record is placed`,
    );
  return messages.map((m) =>
    problem({ kind: 'dashboard' }, `${source.name} source rule: ${m}`, false, {
      target: { kind: 'source', provider: source.provider },
    }),
  );
}

/** Every branch rule's problems (its checks can't run), at the settings
 * level that holds the rule, as item rules' are (0.4.0 Design *Window
 * hint and problems*). */
export const branchRuleProblems = (
  held: readonly { place: SettingsPlace; settings: Settings }[],
): Problem[] =>
  held.flatMap(({ place, settings }) =>
    settings.branchRule === undefined
      ? []
      : ruleProblems(settings.branchRule).map((m) =>
          problem(levelOfPlace(place), `branch rule: ${m}`, false, {
            target: { kind: 'settings', place, field: 'branchRule' },
          }),
        ),
  );
