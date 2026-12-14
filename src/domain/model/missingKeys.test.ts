/**
 * Tests for the keys a custom source rule lacks that the current built-in
 * gives (Decision 126.3): none for a copy of the built-in; a whole nested
 * key, a nested key's own key and a record key, by name; a key of the
 * other kind counts as missing.
 *
 * @module
 */
import { omit } from 'radash';
import { describe, expect, it } from 'vitest';

import { builtinSourceFor } from './builtinSources';
import { missingBuiltinKeys } from './missingKeys';
import { isNestedKey, type ItemKeyDef, type SourceRule } from './sourceRule';

const github = builtinSourceFor('github');

/** The built-in with its item keys changed by `edit`. */
function withItemKeys(edit: (keys: ItemKeyDef[]) => ItemKeyDef[]): SourceRule {
  const items = github.items;
  if (!items) throw new Error('the built-in GitHub rule has items');
  return { ...github, items: { ...items, keys: edit(items.keys) } };
}

describe('missingBuiltinKeys', () => {
  it('finds none in a copy of the built-in', () => {
    expect(missingBuiltinKeys({ ...github, id: 'mine' })).toEqual([]);
    expect(missingBuiltinKeys(builtinSourceFor('amplify'))).toEqual([]);
  });

  it('names a 0.3.1 copy lacking steps', () => {
    const old = withItemKeys((keys) => keys.filter((k) => k.name !== 'steps'));
    expect(missingBuiltinKeys(old)).toEqual(['steps']);
  });

  it("names a nested key's own missing key after it", () => {
    const rule = withItemKeys((keys) =>
      keys.map((k) =>
        isNestedKey(k)
          ? {
              ...k,
              items: {
                ...k.items,
                keys: k.items.keys.filter((n) => n.name !== 'link'),
              },
            }
          : k,
      ),
    );
    expect(missingBuiltinKeys(rule)).toEqual(['steps.link']);
  });

  it('counts a translated key where the built-in nests as missing', () => {
    const rule = withItemKeys((keys) =>
      keys.map((k) =>
        isNestedKey(k) ? { name: k.name, translations: [] } : k,
      ),
    );
    expect(missingBuiltinKeys(rule)).toEqual(['steps']);
  });

  it('names missing record keys first, and every item key of a rule without items', () => {
    const rule: SourceRule = {
      ...omit(github, ['items']),
      keys: github.keys.filter((k) => k.name !== 'event'),
    };
    expect(missingBuiltinKeys(rule)).toEqual([
      'event',
      'name',
      'state',
      'time',
      'link',
      'steps',
    ]);
  });
});
