/**
 * Tests for what a path names: record keys, items and their keys (after a
 * wildcard, an index or a filter, and inside the filter, relative and
 * absolute), item scope, paths going on inside a key, what can't be
 * decided (under `_raw`, descendant segments, wildcards past the known
 * keys) listed as unchecked, and bad paths undefined.
 *
 * @module
 */
import { describe, expect, it } from 'vitest';

import { pathRefs } from './pathKeys';

const r = (name: string) => ({ scope: 'record', name });
const i = (name: string) => ({ scope: 'item', name });
const n = (name: string) => ({ scope: 'nested', name });
/** A job's steps hold nested items. */
const STEPS = new Set(['steps']);

describe('pathRefs', () => {
  it.each([
    ['$.workflow', 'record', [r('workflow')]],
    ['$.items[*].state', 'record', [r('items'), i('state')]],
    ['$.items[0]', 'record', [r('items')]],
    [
      "$.items[?search(@.name, 'x') && @.state == 'failed'].link",
      'record',
      [r('items'), i('name'), i('state'), i('link')],
    ],
    [
      '$.items[?@.name == $.workflow]',
      'record',
      [r('items'), i('name'), r('workflow')],
    ],
    ['$.name', 'item', [i('name')]],
    ['$', 'record', []],
  ] as const)('%s (%s) names its keys', (path, scope, expected) => {
    expect(pathRefs(path, scope)).toEqual({
      keys: expected,
      inside: [],
      unchecked: [],
    });
  });

  it('says when a path goes on inside a key', () => {
    expect(pathRefs('$.state.code', 'record')).toEqual({
      keys: [r('state')],
      inside: [r('state')],
      unchecked: [],
    });
    expect(pathRefs('$.name.first', 'item')?.inside).toEqual([i('name')]);
  });

  it.each([
    ['$._raw.run.event', 'a path under _raw'],
    ['$..anything', 'a descendant segment'],
    ['$.*', 'a wildcard'],
    ['$.items..name', 'a descendant segment'],
    ['$.items[*].*', 'a wildcard'],
  ])('lists %s as unchecked', (path, reason) => {
    expect(pathRefs(path, 'record')?.unchecked).toEqual([reason]);
  });

  it('checks _raw itself, which every record has', () => {
    expect(pathRefs('$._raw', 'record')).toEqual({
      keys: [],
      inside: [],
      unchecked: [],
    });
  });

  it.each([
    [
      "$.items[?@.name == 'ci / Deploy'].steps[?@.name == 'Test' && @.state == 'failed']",
      'record',
      [r('items'), i('name'), i('steps'), n('steps.name'), n('steps.state')],
    ],
    [
      '$.items[*].steps[*].link',
      'record',
      [r('items'), i('steps'), n('steps.link')],
    ],
    [
      "$.items[?@.steps[?@.state == 'failed']]",
      'record',
      [r('items'), i('steps'), n('steps.state')],
    ],
    [
      // In an item rule `$` is the item, inside a filter too.
      '$.steps[?@.name == $.name].state',
      'item',
      [i('steps'), n('steps.name'), i('name'), n('steps.state')],
    ],
    ['$.steps[*].state', 'item', [i('steps'), n('steps.state')]],
  ] as const)('%s (%s) names nested keys', (path, scope, expected) => {
    expect(pathRefs(path, scope, STEPS)).toEqual({
      keys: expected,
      inside: [],
      unchecked: [],
    });
  });

  it('goes inside an item key not named nested, and inside a nested key', () => {
    expect(pathRefs('$.items[*].steps[*].state', 'record')?.inside).toEqual([
      i('steps'),
    ]);
    expect(
      pathRefs('$.items[*].steps[*].state.code', 'record', STEPS)?.inside,
    ).toEqual([n('steps.state')]);
    expect(pathRefs('$.items[*].steps.x', 'record', STEPS)?.unchecked).toEqual([
      'a selector past the known keys',
    ]);
  });

  it('is undefined for a path that does not parse', () => {
    expect(pathRefs('$.items[', 'record')).toBeUndefined();
  });
});
