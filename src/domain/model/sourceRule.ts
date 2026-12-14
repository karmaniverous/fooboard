/**
 * Source rules (spec.md A§4.3.7): one per source, turning a source's raw
 * data into records. Each key is an ordered list of translations (the
 * first whose rule matches gives the value, or copies one from a path; a
 * translation with no checks is a catch-all); an item key may instead be
 * a nested list, translated per element (0.4.0, Decision 114). A source rule may say where
 * the raw data's items are and how to translate each, which records to
 * keep and which key orders records. What a row reads (runs per repo,
 * jobs per branch, which branches) is a setting, not part of the rule
 * (data model v9, Decision 115: `domain/settings/reader.ts`).
 *
 * @module
 */
import { z } from 'zod';

import type { Provider } from '@/domain/config/providers';
import { always } from '@/domain/rules/always';
import { RuleSchema } from '@/domain/rules/schema';

/** One translation: a rule and the value it gives, or a path to copy. */
const TranslationSchema = z.union([
  z.object({ rule: RuleSchema, value: z.string() }),
  z.object({ rule: RuleSchema, copy: z.string().min(1) }),
]);
export type Translation = z.infer<typeof TranslationSchema>;

/** One record or item key and its translations, tried in order. */
const KeySchema = z.object({
  name: z.string().min(1),
  translations: z.array(TranslationSchema),
});
export type KeyDef = z.infer<typeof KeySchema>;

/** A nested item key (0.4.0, Decision 114): a list inside each item (a
 * GitHub job's steps), translated per element by its own plain keys.
 * Nesting is one level. */
const NestedKeySchema = z.object({
  name: z.string().min(1),
  items: z.object({ path: z.string().min(1), keys: z.array(KeySchema) }),
});
export type NestedKeyDef = z.infer<typeof NestedKeySchema>;

/** An item key: translated, or nested items (data model v9, D2). */
const ItemKeySchema = z.union([KeySchema, NestedKeySchema]);
export type ItemKeyDef = z.infer<typeof ItemKeySchema>;

/** Is `key` a nested item key? */
export const isNestedKey = (key: ItemKeyDef): key is NestedKeyDef =>
  'items' in key;

/** Why a source rule may not say what to read since data model v9. */
export const READER_MOVED =
  'reader options are settings since data model v9 (runsPerRepo, skipPullRequests, jobsPerBranch, branchRule)';

const base = {
  id: z.string().min(1),
  name: z.string().min(1),
  keys: z.array(KeySchema),
  /** Where the raw data's items are, and their keys. */
  items: z
    .object({ path: z.string().min(1), keys: z.array(ItemKeySchema) })
    .optional(),
  /** Records failing this are dropped before placement. */
  keep: RuleSchema.default(always),
  /** The key that orders records, newest last. */
  order: z.string().min(1),
  /** Gone in data model v9: refused, not dropped, so a share or store
   * still carrying one (an assistant's, or a v8 rule the migration
   * couldn't read) says why instead of losing it unnoticed. */
  reader: z.never({ error: READER_MOVED }).optional(),
};

export const SourceRuleSchema = z.discriminatedUnion('provider', [
  z.object({ ...base, provider: z.literal('github') }),
  z.object({ ...base, provider: z.literal('amplify') }),
]);
export type SourceRule = z.infer<typeof SourceRuleSchema>;

/** The source rule for `provider`. */
export type SourceRuleOf<P extends Provider> = Extract<
  SourceRule,
  { provider: P }
>;

/** Is `rule` for `provider`? */
export const isSourceRuleFor = <P extends Provider>(
  rule: SourceRule | undefined,
  provider: P,
): rule is SourceRuleOf<P> => rule?.provider === provider;
