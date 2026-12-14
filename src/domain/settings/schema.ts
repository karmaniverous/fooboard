/**
 * The settings object (spec.md §3.11, Decision 51): one optional object,
 * the same shape at six levels (dashboard, row group, column group, row,
 * column and cell), holding the values that may differ by row, by column
 * or by cell: the GitHub token, the AWS key, a status set and an item
 * rule per source, and the reader settings (data model v9: *Runs per
 * repo* and *Skip pull-request runs* for GitHub rows, *Jobs per branch*
 * and the branch rule for Amplify rows; `reader.ts`). Every field is
 * optional; an unset field inherits. Reading and writing one field is
 * pure.
 *
 * @module
 */
import { shake } from 'radash';
import { z } from 'zod';

import type { Provider } from '@/domain/config/providers';
import { type Rule, RuleSchema } from '@/domain/rules/schema';

import {
  MAX_AMPLIFY_JOBS_PER_BRANCH,
  MAX_GITHUB_RUNS,
  MIN_READ,
} from './reader';

/** A credential id. */
const IdSchema = z.string().min(1);

/** The per-source fields keep their per-source keys at every level. */
const perSource = <T extends z.ZodType>(value: T) =>
  z.object({ github: value.optional(), amplify: value.optional() });

/** One level's settings. */
export const SettingsSchema = z.object({
  /** A GitHub credential id: reads a GitHub row's repo, or an Amplify
   * row's repo for its git link. */
  githubToken: IdSchema.optional(),
  /** An AWS credential id: the account an Amplify cell reads. */
  awsKey: IdSchema.optional(),
  /** A status-set id per source. */
  statusSets: perSource(z.string().min(1)).optional(),
  /** A row-axis item rule per source: which of a record's items count. */
  itemRules: perSource(RuleSchema).optional(),
  /** GitHub rows: how many of a repo's latest runs to read. */
  runsPerRepo: z.number().int().min(MIN_READ).max(MAX_GITHUB_RUNS).optional(),
  /** GitHub rows: leave out pull-request runs (filtered in the browser:
   * the runs API can't exclude an event). */
  skipPullRequests: z.boolean().optional(),
  /** Amplify rows: how many of each branch's latest jobs to read. */
  jobsPerBranch: z
    .number()
    .int()
    .min(MIN_READ)
    .max(MAX_AMPLIFY_JOBS_PER_BRANCH)
    .optional(),
  /** Amplify rows: which branches to read, over one entry of Amplify's
   * branch list; no checks reads every branch. */
  branchRule: RuleSchema.optional(),
});
export type Settings = z.infer<typeof SettingsSchema>;

/** The fields, in the order the settings editor lists them. */
export type SettingField =
  | 'githubToken'
  | 'awsKey'
  | 'statusSets'
  | 'itemRules'
  | 'runsPerRepo'
  | 'skipPullRequests'
  | 'jobsPerBranch'
  | 'branchRule';

/** What each field holds once read for one source. */
export interface SettingValues {
  githubToken: string;
  awsKey: string;
  statusSets: string;
  itemRules: Rule;
  runsPerRepo: number;
  skipPullRequests: boolean;
  jobsPerBranch: number;
  branchRule: Rule;
}

/** The axis that wins a tie at one tier (Decision 51): the column for
 * the AWS key (an account follows the build environment), the row for
 * the rest (the repo's workflows decide them; a row's reads serve all its
 * cells, so the reader settings never reach a column). */
export const HOME: Record<SettingField, 'row' | 'column'> = {
  githubToken: 'row',
  awsKey: 'column',
  statusSets: 'row',
  itemRules: 'row',
  runsPerRepo: 'row',
  skipPullRequests: 'row',
  jobsPerBranch: 'row',
  branchRule: 'row',
};

type Readers = {
  [F in SettingField]: (
    s: Settings,
    source: Provider,
  ) => SettingValues[F] | undefined;
};

const READ: Readers = {
  githubToken: (s) => s.githubToken,
  awsKey: (s) => s.awsKey,
  statusSets: (s, source) => s.statusSets?.[source],
  itemRules: (s, source) => s.itemRules?.[source],
  runsPerRepo: (s) => s.runsPerRepo,
  skipPullRequests: (s) => s.skipPullRequests,
  jobsPerBranch: (s) => s.jobsPerBranch,
  branchRule: (s) => s.branchRule,
};

/** What one level's object gives for `field` (for `source`'s rows). */
export const readSetting = <F extends SettingField>(
  settings: Settings | undefined,
  field: F,
  source: Provider,
): SettingValues[F] | undefined =>
  settings === undefined ? undefined : READ[field](settings, source);

/** `group` with `source` set to `value`, or removed by `undefined`; an
 * emptied group is dropped. */
function withSource<T>(
  group: Partial<Record<Provider, T>> | undefined,
  source: Provider,
  value: T | undefined,
): Partial<Record<Provider, T>> | undefined {
  const next = shake({ ...group, [source]: value });
  return Object.keys(next).length > 0 ? next : undefined;
}

type Writers = {
  [F in SettingField]: (
    s: Settings,
    source: Provider,
    value: SettingValues[F] | undefined,
  ) => Settings;
};

const WRITE: Writers = {
  githubToken: (s, _source, value) => ({ ...s, githubToken: value }),
  awsKey: (s, _source, value) => ({ ...s, awsKey: value }),
  statusSets: (s, source, value) => ({
    ...s,
    statusSets: withSource(s.statusSets, source, value),
  }),
  itemRules: (s, source, value) => ({
    ...s,
    itemRules: withSource(s.itemRules, source, value),
  }),
  runsPerRepo: (s, _source, value) => ({ ...s, runsPerRepo: value }),
  skipPullRequests: (s, _source, value) => ({ ...s, skipPullRequests: value }),
  jobsPerBranch: (s, _source, value) => ({ ...s, jobsPerBranch: value }),
  branchRule: (s, _source, value) => ({ ...s, branchRule: value }),
};

/** `settings` with `field` (for `source`) set to `value`, or removed by
 * `undefined` (*Reset to inherited*). */
export const writeSetting = <F extends SettingField>(
  settings: Settings,
  field: F,
  source: Provider,
  value: SettingValues[F] | undefined,
): Settings => shake(WRITE[field](settings, source, value));

/** The fields that hold one value, not one per source. */
const SINGLE_FIELDS = [
  'githubToken',
  'awsKey',
  'runsPerRepo',
  'skipPullRequests',
  'jobsPerBranch',
  'branchRule',
] as const satisfies readonly SettingField[];

/** How many fields `settings` sets (each source of a per-source field
 * counting once): the count an enclosing disclosure shows. */
export const countSet = (settings: Settings | undefined): number =>
  settings === undefined
    ? 0
    : SINGLE_FIELDS.filter((f) => settings[f] !== undefined).length +
      Object.keys(settings.statusSets ?? {}).length +
      Object.keys(settings.itemRules ?? {}).length;
