/**
 * Status sets (spec.md A§4.3.6): for one provider, the summary statuses
 * (the board's chips) and the ordered cell statuses, each with a JSON
 * Schema test over the cell's normalised document; the first match wins.
 * `unknown` is reserved for the built-in status a run matching none takes.
 * A set may also hold status-set badges (0.4.0, Decisions 117, 122 and
 * 131.1): short facts about a cell's record, each with a rule over the
 * full record, shown beside its status without changing it.
 *
 * @module
 */
import { z } from 'zod';

import { always } from '@/domain/rules/always';
import { RuleSchema } from '@/domain/rules/schema';

import { HexColorSchema } from './colors';
import { type Provider, ProviderSchema } from './providers';

/** The ids of the bundled preset status sets. */
export const PRESET_IDS = {
  githubDeployTest: 'github-deploy-test',
  githubSingleJob: 'github-single-job',
  amplify: 'amplify',
} as const;

/** The set each provider uses unless a level sets one (the built-in of
 * the `statusSets` setting, spec.md §3.11): bundled presets. */
export const DEFAULT_STATUS_SET_IDS = {
  github: PRESET_IDS.githubDeployTest,
  amplify: PRESET_IDS.amplify,
} as const satisfies Record<Provider, string>;

/** The glyphs a status can show (the board's status icons). */
const StatusIconSchema = z.enum([
  'success',
  'failure',
  'running',
  'queued',
  'partial',
  'cancelled',
  'unknown',
]);

export type StatusIcon = z.infer<typeof StatusIconSchema>;

/** Every status icon. */
export const STATUS_ICONS = StatusIconSchema.options;

/** The id of the built-in Unknown status and summary status. */
export const UNKNOWN_STATUS_ID = 'unknown';

const StatusIdSchema = z
  .string()
  .min(1)
  .refine((id) => id !== UNKNOWN_STATUS_ID, {
    message: `"${UNKNOWN_STATUS_ID}" is reserved for the built-in status`,
  });

/** A summary status: a board chip and filter. A cell counting toward one
 * marked `inProgress` is polled at the active interval (C-16). */
const SummaryStatusSchema = z.object({
  id: StatusIdSchema,
  name: z.string().min(1),
  color: HexColorSchema,
  icon: StatusIconSchema,
  inProgress: z.boolean().default(false),
});
export type SummaryStatus = z.infer<typeof SummaryStatusSchema>;

/** A cell status: shown when its `test` is the first in the set to match. */
const CellStatusSchema = z.object({
  id: StatusIdSchema,
  name: z.string().min(1),
  color: HexColorSchema,
  /** The summary status it counts toward. */
  summary: z.string().min(1),
  /** Defaults to its summary status's icon. */
  icon: StatusIconSchema.optional(),
  /** Drawn with a dashed outline (today's Queued look). */
  outlined: z.boolean().default(false),
  rule: RuleSchema,
});
export type CellStatus = z.infer<typeof CellStatusSchema>;

/** The icons a status-set badge can show (0.4.0, Decision 130.4): a
 * fixed set of lucide icons, distinct from the status glyphs and never
 * `triangle-alert`, the Problems icon. */
const BadgeIconSchema = z.enum([
  'flag',
  'octagon-alert',
  'circle-alert',
  'info',
  'shield-off',
  'clock',
  'circle-slash',
  'bug',
]);

export type BadgeIcon = z.infer<typeof BadgeIconSchema>;

/** Every status-set badge icon, in the editor's order. */
export const BADGE_ICONS = BadgeIconSchema.options;

/** A status-set badge (0.4.0, Decisions 117, 118 and 122): shown on a
 * cell whose full record (every item, each with its nested items) its
 * `rule` matches. Its id is unique within its set's badges and never
 * `unknown` (Decision 126.4). */
const StatusSetBadgeSchema = z.object({
  id: StatusIdSchema,
  name: z.string().min(1),
  color: HexColorSchema,
  icon: BadgeIconSchema,
  rule: RuleSchema,
});
export type StatusSetBadge = z.infer<typeof StatusSetBadgeSchema>;

const duplicates = (ids: readonly string[]): string[] =>
  ids.filter((id, i) => ids.indexOf(id) !== i);

export const StatusSetSchema = z
  .object({
    id: z.string().min(1),
    name: z.string().min(1),
    provider: ProviderSchema,
    /** GitHub: which of a run's jobs the set cares about, a JSON Schema over
     * one job's document. A run with none of them is not the cell's and is
     * skipped (A§4.3.6, option A). Empty: every job. Amplify ignores it. */
    items: RuleSchema.default(always),
    summary: z.array(SummaryStatusSchema).min(1),
    cell: z.array(CellStatusSchema).min(1),
    /** Status-set badges, in the order a cell shows them. */
    badges: z.array(StatusSetBadgeSchema).default([]),
  })
  .superRefine((set, ctx) => {
    const summaryIds = set.summary.map((s) => s.id);
    for (const id of duplicates(summaryIds))
      ctx.addIssue({
        code: 'custom',
        message: `duplicate summary status id: ${id}`,
        path: ['summary'],
      });
    for (const id of duplicates(set.cell.map((c) => c.id)))
      ctx.addIssue({
        code: 'custom',
        message: `duplicate cell status id: ${id}`,
        path: ['cell'],
      });
    for (const id of duplicates(set.badges.map((b) => b.id)))
      ctx.addIssue({
        code: 'custom',
        message: `duplicate badge id: ${id}`,
        path: ['badges'],
      });
    set.cell.forEach((c, i) => {
      if (!summaryIds.includes(c.summary))
        ctx.addIssue({
          code: 'custom',
          message: `cell status ${c.id} counts toward unknown summary status ${c.summary}`,
          path: ['cell', i, 'summary'],
        });
    });
  });
export type StatusSet = z.infer<typeof StatusSetSchema>;
