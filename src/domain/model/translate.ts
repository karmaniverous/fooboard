/**
 * Translating raw data into a record (spec.md A§4.3.7). A record is the
 * JSON document later rules see: its keys, `items` (when the source rule
 * has an items path; a nested item key gives each item a list of its own,
 * such as a job's steps) and the raw data under `_raw`. A key no translation
 * matches is `null` (missing) and reported; a copy finding several values
 * uses the first and is reported. Pure.
 *
 * @module
 */
import type { JSONValue } from 'json-p3';

import { evaluateRule } from '@/domain/rules/check';
import { compilePath, valuesAt } from '@/domain/rules/path';

import { isJsonObject } from './json';
import { RECORD_KEYS } from './keys';
import {
  isNestedKey,
  type ItemKeyDef,
  type KeyDef,
  type NestedKeyDef,
  type SourceRule,
} from './sourceRule';

/** A translated record or item: its keys (and, for records, `items` and
 * `_raw`). */
export type RecordDoc = Record<string, JSONValue>;

/** A key that couldn't be translated cleanly. */
export interface KeyProblem {
  /** The key's name; a nested key's own key is named after both
   * (`steps.state`), scoped `item`. */
  key: string;
  scope: 'record' | 'item';
  kind: 'untranslated' | 'multiple-values';
  /** The raw record or item it happened on. */
  sample: JSONValue;
}

/** Where translation is: the scope its problems are reported at, and the
 * nested key it is inside, if any. */
interface At {
  scope: KeyProblem['scope'];
  nested?: string;
}

/** The values at `path` in `raw`; none when the path doesn't parse. */
export function valuesOfPath(path: string, raw: JSONValue): JSONValue[] {
  const compiled = compilePath(path);
  return compiled.ok ? valuesAt(compiled.query, raw) : [];
}

/** Each element of nested key `key` in the raw item, translated. */
const translateNested = (
  key: NestedKeyDef,
  raw: JSONValue,
  problems: KeyProblem[],
): RecordDoc[] =>
  valuesOfPath(key.items.path, raw).map((element) =>
    translateKeys(key.items.keys, element, problems, {
      scope: 'item',
      nested: key.name,
    }),
  );

function translateKeys(
  keys: readonly (KeyDef | ItemKeyDef)[],
  raw: JSONValue,
  problems: KeyProblem[],
  at: At,
): RecordDoc {
  const out: RecordDoc = {};
  const { scope } = at;
  const named = (name: string) =>
    at.nested === undefined ? name : `${at.nested}.${name}`;
  for (const key of keys) {
    if (isNestedKey(key)) {
      out[key.name] = translateNested(key, raw, problems);
      continue;
    }
    const hit = key.translations.find((t) => evaluateRule(t.rule, raw));
    if (!hit) {
      out[key.name] = null;
      problems.push({
        key: named(key.name),
        scope,
        kind: 'untranslated',
        sample: raw,
      });
      continue;
    }
    if ('value' in hit) {
      out[key.name] = hit.value;
      continue;
    }
    const values = valuesOfPath(hit.copy, raw);
    if (values.length > 1)
      problems.push({
        key: named(key.name),
        scope,
        kind: 'multiple-values',
        sample: raw,
      });
    out[key.name] = values[0] ?? null;
  }
  return out;
}

/** `raw` translated by `rule`, with any key problems. */
export function translate(
  rule: SourceRule,
  raw: JSONValue,
): { record: RecordDoc; problems: KeyProblem[] } {
  const problems: KeyProblem[] = [];
  const record = translateKeys(rule.keys, raw, problems, { scope: 'record' });
  if (rule.items) {
    const { keys } = rule.items;
    record[RECORD_KEYS.items] = valuesOfPath(rule.items.path, raw).map((item) =>
      translateKeys(keys, item, problems, { scope: 'item' }),
    );
  }
  record[RECORD_KEYS.raw] = raw;
  return { record, problems };
}

/** The items of a translated record (none when its source has none). */
export const itemsOf = (record: RecordDoc): RecordDoc[] => {
  const items = record[RECORD_KEYS.items];
  return Array.isArray(items) ? items.filter(isJsonObject) : [];
};

/** Does `record`'s source have items? */
export const hasItems = (record: RecordDoc): boolean =>
  Array.isArray(record[RECORD_KEYS.items]);

/** A record's order key, `null` when missing: absent, `null` or an empty
 * string (Decision 21), so such a record is never placed and is
 * reported as having no order key. */
export function orderOf(record: RecordDoc, key: string): JSONValue {
  const value = record[key] ?? null;
  return value === '' ? null : value;
}

/** Compare two order-key (or item time) values: numbers as numbers,
 * anything else as text; `null` sorts first. */
export function compareOrder(a: JSONValue, b: JSONValue): number {
  if (a === null || b === null) return a === b ? 0 : a === null ? -1 : 1;
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  const x = typeof a === 'string' ? a : JSON.stringify(a);
  const y = typeof b === 'string' ? b : JSON.stringify(b);
  return x < y ? -1 : x > y ? 1 : 0;
}
