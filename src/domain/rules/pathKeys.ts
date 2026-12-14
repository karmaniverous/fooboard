/**
 * What a path names (spec.md A§4.3.7 *Consistency*), read from its parsed
 * form segment by segment, filters included: `$.state` names record key
 * `state`; `$.items[?search(@.name, 'x')].state` names item keys `name`
 * and `state` (relative paths in a filter are item paths; absolute ones
 * start at `$`, the record, or the item in an item rule). An item key
 * the caller names as nested (a job's `steps`) holds a list whose
 * elements have keys of their own:
 * `$.items[*].steps[?@.state == 'failed']` names nested key `steps.state`.
 * A path that goes on inside a key (`$.state.x`) says so,
 * for the caller to judge against how the key is made. What can't be
 * decided is listed as unchecked, not guessed: anything under `_raw`,
 * wildcards and descendant segments past the known keys. Pure.
 *
 * @module
 */
import { RECORD_KEYS } from '@/domain/model/keys';

import { AST, astChildren, isAstNode as isRecord } from './jsonPathAst';
import { compilePath } from './path';

const {
  CHILD_SEGMENT: CHILD,
  FILTER_SELECTOR: FILTER,
  INDEX_SELECTOR: INDEX,
  NAME_SELECTOR: NAME,
  SLICE_SELECTOR: SLICE,
  WILDCARD_SELECTOR: WILDCARD,
  ABSOLUTE_QUERY,
  RELATIVE_QUERY,
} = AST;
/** Selectors that step into an array's elements. */
const ELEMENTS: readonly number[] = [FILTER, INDEX, SLICE, WILDCARD];

/** Where `$` is when a rule runs: a record, or (item rules) an item. */
export type PathScope = 'record' | 'item';

export interface NamedKey {
  /** `nested`: a nested item key's own key, named after both
   * (`steps.state`). */
  scope: PathScope | 'nested';
  name: string;
}

/** Where a walk is: its scope, and the nested key it is inside. */
interface At {
  scope: NamedKey['scope'];
  parent?: string;
}

export interface PathRefs {
  /** Keys the path names. */
  keys: NamedKey[];
  /** Keys the path goes on inside (`$.state.x` inside `state`). */
  inside: NamedKey[];
  /** Why parts of the path can't be checked. */
  unchecked: string[];
}

/** The single selector of a child segment, if it is one. */
function only(segment: unknown): Record<string, unknown> | undefined {
  if (!isRecord(segment) || segment.kind !== CHILD) return undefined;
  const selectors = segment.selectors;
  if (!Array.isArray(selectors) || selectors.length !== 1) return undefined;
  const selector: unknown = selectors[0];
  return isRecord(selector) ? selector : undefined;
}

const nameOf = (segment: unknown): string | undefined => {
  const s = only(segment);
  return s?.kind === NAME && typeof s.value === 'string' ? s.value : undefined;
};

/** Why a segment that isn't a plain name can't be checked. */
const why = (segment: unknown): string =>
  isRecord(segment) && segment.kind !== CHILD
    ? 'a descendant segment'
    : only(segment)?.kind === WILDCARD
      ? 'a wildcard'
      : 'a selector past the known keys';

/** Queries inside a filter expression: relative (`@`) and absolute (`$`). */
function queries(node: unknown): { relative: boolean; segments: unknown[] }[] {
  if (Array.isArray(node)) return node.flatMap(queries);
  if (!isRecord(node)) return [];
  if (
    (node.kind === RELATIVE_QUERY || node.kind === ABSOLUTE_QUERY) &&
    Array.isArray(node.segments)
  )
    return [
      { relative: node.kind === RELATIVE_QUERY, segments: node.segments },
    ];
  return astChildren(node).flatMap(queries);
}

/** The scope inside list key `head` at `at`: a record's items, or an
 * item's nested key; `undefined` for a key that holds no list. */
function inner(head: string, at: At, { nested }: Walk): At | undefined {
  if (at.scope === 'record')
    return head === RECORD_KEYS.items ? { scope: 'item' } : undefined;
  if (at.scope === 'item' && nested.has(head))
    return { scope: 'nested', parent: head };
  return undefined;
}

/** What a walk collects into, and what holds throughout it. */
interface Walk {
  refs: PathRefs;
  /** The item keys that hold nested items. */
  nested: ReadonlySet<string>;
  /** Where `$` is: an absolute query in a filter starts here too. */
  root: PathScope;
}

function walk(segments: readonly unknown[], at: At, w: Walk): void {
  const { refs } = w;
  const [first, second, ...rest] = segments;
  if (first === undefined) return;
  const head = nameOf(first);
  if (head === undefined) {
    refs.unchecked.push(why(first));
    return;
  }
  if (at.scope === 'record' && head === RECORD_KEYS.raw) {
    if (second !== undefined)
      refs.unchecked.push(`a path under ${RECORD_KEYS.raw}`);
    return;
  }
  const key: NamedKey = {
    scope: at.scope,
    name: at.parent === undefined ? head : `${at.parent}.${head}`,
  };
  refs.keys.push(key);
  if (second === undefined) return;
  const within = inner(head, at, w);
  if (!within) {
    refs.inside.push(key);
    return;
  }
  const step = only(second);
  if (!step || !ELEMENTS.includes(Number(step.kind))) {
    refs.unchecked.push(why(second));
    return;
  }
  if (step.kind === FILTER)
    for (const q of queries(step.expression))
      walk(q.segments, q.relative ? within : { scope: w.root }, w);
  walk(rest, within, w);
}

/** What `path` names when `$` is a record (or, for `scope` item, an
 * item), where the item keys in `nested` hold nested items;
 * `undefined` for a path that doesn't parse. */
export function pathRefs(
  path: string,
  scope: PathScope,
  nested: ReadonlySet<string> = new Set(),
): PathRefs | undefined {
  const compiled = compilePath(path);
  if (!compiled.ok) return undefined;
  const refs: PathRefs = { keys: [], inside: [], unchecked: [] };
  walk(compiled.query.segments, { scope }, { refs, nested, root: scope });
  return refs;
}
