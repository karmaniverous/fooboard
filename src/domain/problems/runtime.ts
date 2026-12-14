/**
 * Problems found while reading (spec.md A§4.3.7): keys a source rule
 * couldn't translate cleanly (with a count and a sample), and the window
 * hint, when a read came back full and a cell on its row has no records,
 * so its last record may be outside what was read: on that cell, naming
 * the row's own *Runs per repo* or *Jobs per branch* and fixed in the
 * row's settings, dismissable. Pure.
 *
 * @module
 */
import type { SourceRule } from '@/domain/model/sourceRule';
import type { KeyProblem } from '@/domain/model/translate';
import { READER_FIELD_NAMES } from '@/domain/settings/reader';

import { type Problem, problem } from './problem';

/** The most characters of raw data a translation problem quotes. */
export const SAMPLE_LENGTH = 120;

/** `found` grouped by key, each with how many records hit it and a
 * sample of the raw data it happened on. */
export function translationProblems(
  source: SourceRule,
  found: readonly KeyProblem[],
): Problem[] {
  const groups = new Map<string, { first: KeyProblem; count: number }>();
  for (const p of found) {
    const key = `${p.scope}:${p.key}:${p.kind}`;
    const group = groups.get(key);
    if (group) group.count += 1;
    else groups.set(key, { first: p, count: 1 });
  }
  return [...groups.values()].map(({ first, count }) => {
    const what = `${first.scope === 'item' ? 'item key' : 'key'} ${first.key}`;
    const sample = JSON.stringify(first.sample).slice(0, SAMPLE_LENGTH);
    const text =
      first.kind === 'untranslated'
        ? `no translation matched ${what}`
        : `copy found several values for ${what}`;
    return problem(
      { kind: 'dashboard' },
      `${source.name} source rule: ${text} (${String(count)}× e.g. ${sample})`,
      false,
      { target: { kind: 'source', provider: source.provider, key: first.key } },
    );
  });
}

/** How much a row reads, as its reader settings say. */
export type ReadLimit =
  | { provider: 'github'; runsPerRepo: number }
  | { provider: 'amplify'; jobsPerBranch: number };

/** How much a row reads, in words (e.g. "100 runs"). */
export const readLimit = (limit: ReadLimit): string =>
  limit.provider === 'github'
    ? `${String(limit.runsPerRepo)} runs`
    : `${String(limit.jobsPerBranch)} jobs per branch`;

/** The hint that the empty cell at `rowId` and `stageId`, whose row
 * reads `limit`, may need more read: fixed in the row's settings (its
 * *Runs per repo* or *Jobs per branch*). */
export const windowHint = (
  cell: { rowId: string; stageId: string },
  limit: ReadLimit,
): Problem =>
  problem(
    { kind: 'cell', ...cell },
    `read ${readLimit(limit)}, the most its row reads; this cell's last record may be older: read more in the row's settings (${limit.provider === 'github' ? READER_FIELD_NAMES.runsPerRepo : READER_FIELD_NAMES.jobsPerBranch})`,
    true,
    {
      target: {
        kind: 'settings',
        place: { level: 'row', rowId: cell.rowId },
        field: limit.provider === 'github' ? 'runsPerRepo' : 'jobsPerBranch',
      },
    },
  );

/** Is `p` a window hint (listed on the Sources tab beside the source
 * rules' own problems)? */
export const isWindowHint = (p: Problem): boolean =>
  p.target?.kind === 'settings' &&
  (p.target.field === 'runsPerRepo' || p.target.field === 'jobsPerBranch') &&
  p.level.kind === 'cell';
