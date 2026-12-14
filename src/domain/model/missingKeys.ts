/**
 * The keys a custom source rule lacks that its provider's current built-in
 * rule gives (0.4.0, Decision 126.3): record keys, item keys and a nested
 * key's own keys (`steps.link`), by name. A rule customised before a
 * release added a key is a frozen copy and never gains it; the Sources
 * tab names what it lacks. Pure.
 *
 * @module
 */
import { builtinSourceFor } from './builtinSources';
import { isNestedKey, type ItemKeyDef, type SourceRule } from './sourceRule';

/** The names in `want` that `have` lacks, a nested key's own keys named
 * after it. */
function lacking(
  want: readonly ItemKeyDef[],
  have: readonly ItemKeyDef[],
): string[] {
  return want.flatMap((key) => {
    const own = have.find((k) => k.name === key.name);
    if (!own) return [key.name];
    if (!isNestedKey(key)) return [];
    if (!isNestedKey(own)) return [key.name];
    return lacking(key.items.keys, own.items.keys).map(
      (name) => `${key.name}.${name}`,
    );
  });
}

/** The keys `rule` lacks that its provider's built-in rule gives, without
 * repeats, record keys first. */
export function missingBuiltinKeys(rule: SourceRule): string[] {
  const builtin = builtinSourceFor(rule.provider);
  return [
    ...new Set([
      ...lacking(builtin.keys, rule.keys),
      ...lacking(builtin.items?.keys ?? [], rule.items?.keys ?? []),
    ]),
  ];
}
