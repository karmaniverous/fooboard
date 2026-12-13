/**
 * Real records for the rule editors (spec.md A§4.3.7): the board's current
 * cell records, per source, so a rule can preview what it matches and the
 * field picker can offer the paths those records have. Pure, except the
 * context.
 *
 * @module
 */
import type { JSONValue } from 'json-p3';
import { createContext, useContext } from 'react';

import type { Provider } from '@/domain/config/providers';
import { UNKNOWN_STATUS_ID } from '@/domain/config/statusSets';
import { isJsonObject as isObject } from '@/domain/model/json';
import type { RecordDoc } from '@/domain/model/translate';
import { compilePath, pathStep, valuesAt } from '@/domain/rules/path';

export type RuleSamples = Partial<Record<Provider, readonly RecordDoc[]>>;

export const RuleSamplesContext = createContext<RuleSamples>({});

/** The sources whose source rule reads items (spec.md A§4.3.7: item
 * rules and *Only items where* are offered only for those). */
export const SourcesWithItemsContext = createContext<readonly Provider[]>([
  'github',
]);

/** One Amplify app's branch list entries, and the rows reading the
 * app. */
export interface BranchSample {
  rowIds: readonly string[];
  branches: readonly JSONValue[];
}

/** The Amplify branch lists read, for the branch rule. */
export const BranchSamplesContext = createContext<readonly BranchSample[]>([]);

/** The branch list entries of the apps any of `rowIds` reads (the branch
 * rule's sample at a place: its rows' apps; 0.4.0, Decision 130.3). */
export const branchesOf = (
  samples: readonly BranchSample[],
  rowIds: readonly string[],
): JSONValue[] =>
  samples
    .filter((s) => s.rowIds.some((id) => rowIds.includes(id)))
    .flatMap((s) => s.branches);

/** The board's records for `provider` (none outside a board). */
export const useRuleSamples = (
  provider: Provider | undefined,
): readonly RecordDoc[] => {
  const samples = useContext(RuleSamplesContext);
  return provider ? (samples[provider] ?? []) : [];
};

/** Paths a field picker offers for `records`: each record key, each item
 * key under `$.items[*]`, and `_raw` leaves (two levels deep). For
 * `scope` item, the item keys as `$.key`. */
export function samplePaths(
  records: readonly RecordDoc[],
  scope: 'record' | 'item' = 'record',
): string[] {
  const paths = new Set<string>();
  const name = pathStep;
  for (const record of records) {
    const items = Array.isArray(record.items) ? record.items : [];
    for (const item of items)
      if (isObject(item))
        for (const k of Object.keys(item))
          paths.add(scope === 'item' ? `$${name(k)}` : `$.items[*]${name(k)}`);
    if (scope === 'item') continue;
    for (const [k, v] of Object.entries(record)) {
      if (k === 'items') continue;
      if (k === '_raw' && isObject(v)) {
        for (const [k2, v2] of Object.entries(v)) {
          if (isObject(v2))
            for (const k3 of Object.keys(v2))
              paths.add(`$._raw${name(k2)}${name(k3)}`);
          else paths.add(`$._raw${name(k2)}`);
        }
      } else paths.add(`$${name(k)}`);
    }
  }
  return [...paths].sort();
}

/** The raw data behind `records` (each record's `_raw`), and the raw
 * items `itemsPath` finds in it: what a source rule's translation rules
 * test. */
export function rawSamples(
  records: readonly RecordDoc[],
  itemsPath?: string,
): { records: JSONValue[]; items: JSONValue[] } {
  const raws = records.flatMap((r) => (r._raw === undefined ? [] : [r._raw]));
  const path = itemsPath === undefined ? undefined : compilePath(itemsPath);
  return {
    records: raws,
    items: path?.ok ? raws.flatMap((raw) => valuesAt(path.query, raw)) : [],
  };
}

/** The most records per source the rule editors preview over. */
export const SAMPLE_LIMIT = 50;

/** The board's cell records per source, up to `SAMPLE_LIMIT` each,
 * Unknown cells' records first (the field picker shows the first). */
export function ruleSamples(
  rows: readonly { id: string; type: Provider }[],
  cells: Readonly<
    Partial<
      Record<
        string,
        {
          rowId: string;
          derivation: {
            kind: string;
            document?: RecordDoc;
            status?: { id: string };
          };
        }
      >
    >
  >,
): RuleSamples {
  const typeOf = new Map(rows.map((r) => [r.id, r.type]));
  const out: Record<Provider, RecordDoc[]> = { github: [], amplify: [] };
  const known = Object.values(cells).filter(
    (c) => c?.derivation.kind === 'ok' && c.derivation.document,
  );
  const unknownFirst = [
    ...known.filter((c) => c?.derivation.status?.id === UNKNOWN_STATUS_ID),
    ...known.filter((c) => c?.derivation.status?.id !== UNKNOWN_STATUS_ID),
  ];
  for (const cell of unknownFirst) {
    const type = cell ? typeOf.get(cell.rowId) : undefined;
    const doc = cell?.derivation.document;
    if (type && doc && out[type].length < SAMPLE_LIMIT) out[type].push(doc);
  }
  return out;
}
