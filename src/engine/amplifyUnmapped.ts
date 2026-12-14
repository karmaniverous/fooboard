/**
 * Unmapped Amplify jobs (spec.md A§4.3.7, C-15, §3.12): a job kept by
 * *keep* that lands in no cell reading its app, with the reason of each
 * row reading it: a job is unmapped for a row when no cell of the row
 * that reads that app places it. Rows with different reader settings
 * read different windows of the app (0.4.0, Decision 128.1): each job is
 * judged once, against only the rows whose window holds it, and listed
 * once. Amplify records have no items, so every reason can be judged.
 * Pure.
 *
 * @module
 */
import { PROVIDER_LABELS } from '@/domain/config/providers';
import type { AmplifyRow } from '@/domain/config/row';
import { rowReasons } from '@/domain/derivation';
import type { CellRules } from '@/domain/model/cell';
import { isJsonObject, textOf } from '@/domain/model/json';
import type { RecordDoc } from '@/domain/model/translate';

import type { UnmappedRun } from './types';

/** Job id, app and branch of an Amplify record, from its raw data. */
function rawJob(record: RecordDoc): {
  jobId?: string;
  appId?: string;
  branch?: string;
} {
  const raw = record._raw;
  if (!isJsonObject(raw)) return {};
  const { job, source: app } = raw;
  return {
    jobId: isJsonObject(job) ? textOf(job.jobId) : undefined,
    appId: isJsonObject(app) ? textOf(app.appId) : undefined,
    branch: textOf(raw.branch),
  };
}

/** Rows reading an app with one reading, each with the columns that
 * read it, and the kept records their window holds. */
export interface AppWindow {
  readers: readonly { row: AmplifyRow; stageIds: readonly string[] }[];
  records: readonly RecordDoc[];
}

/** A record's identity: the app (`appKey`), the branch Amplify read (job
 * ids count per branch, and a source rule may translate two branches to
 * one value) and the job id. */
const recordId = (key: string, record: RecordDoc): string => {
  const job = rawJob(record);
  const branch = job.branch ?? textOf(record.branch) ?? '';
  return `amplify:${key}:${branch}#${job.jobId ?? ''}`;
};

/** The jobs of app `key` (`appKey`) that no row whose window holds them
 * places, from its `windows`. */
export function amplifyUnmapped(
  windows: readonly AppWindow[],
  rulesFor: (row: AmplifyRow, stageId: string) => CellRules,
  key: string,
): UnmappedRun[] {
  const byId = new Map<
    string,
    { record: RecordDoc; readers: AppWindow['readers'][number][] }
  >();
  for (const { readers, records } of windows)
    for (const record of records) {
      const id = recordId(key, record);
      const seen = byId.get(id);
      if (seen) seen.readers.push(...readers);
      else byId.set(id, { record, readers: [...readers] });
    }
  return [...byId].flatMap(([id, { record, readers }]) => {
    const rows = readers.map(({ row, stageIds }) => ({
      rowId: row.id,
      cells: stageIds.map((s) => rulesFor(row, s)),
    }));
    const reasons = rowReasons(record, rows, true);
    if (!reasons) return [];
    const [first] = reasons;
    const job = rawJob(record);
    // Shown: the branch as translated.
    const branch = textOf(record.branch) ?? job.branch ?? null;
    const run: UnmappedRun = {
      provider: 'amplify',
      id,
      where: job.appId ?? PROVIDER_LABELS.amplify,
      title: `Amplify job ${job.jobId ?? '?'}`,
      branch,
      htmlUrl: textOf(record.link) ?? '',
      record,
      reason: first.reason,
      rows: reasons,
    };
    return [run];
  });
}
