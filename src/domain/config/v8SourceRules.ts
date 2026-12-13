/**
 * Source rules as data model v8 wrote them, frozen for the v8 → v9 step
 * (0.4.0 Design *The v8 → v9 migration*, Decision 120): the v8
 * source-rule schema, with its reader options and every default as v8
 * filled it, and the built-in source rules as fooboard 0.3.1 shipped
 * them. Literals only: a later change to the live schema, its defaults
 * or the built-ins (0.4.0's gain `steps`) never changes what a v8 board
 * becomes. Pure.
 *
 * @module
 */
import { z } from 'zod';

/** A v8 check, its defaults as v8 filled them. */
const CheckV8 = z.object({
  path: z.string().min(1),
  operator: z.enum(['glob', 'regex', 'exists']).default('glob'),
  value: z.string().default(''),
  ignoreCase: z.boolean().default(true),
  quantifier: z.enum(['any', 'every']).default('any'),
  not: z.boolean().default(false),
});

/** A v8 rule. */
const RuleV8 = z.object({
  combine: z.enum(['and', 'or']).default('and'),
  checks: z.array(CheckV8).default([]),
});

/** The rule with no checks, as v8 filled an absent rule. */
const alwaysV8 = () => ({ combine: 'and' as const, checks: [] });

const TranslationV8 = z.union([
  z.object({ rule: RuleV8, value: z.string() }),
  z.object({ rule: RuleV8, copy: z.string().min(1) }),
]);

const KeyV8 = z.object({
  name: z.string().min(1),
  translations: z.array(TranslationV8),
});

/** What v8's GitHub reader asked for unless set. */
export const V8_GITHUB_READER = { excludePullRequests: true, runs: 100 };
/** What v8's Amplify reader asked for unless set: every branch. */
export const V8_AMPLIFY_READER = { jobsPerBranch: 20, branches: alwaysV8() };

const base = {
  id: z.string().min(1),
  name: z.string().min(1),
  keys: z.array(KeyV8),
  items: z.object({ path: z.string().min(1), keys: z.array(KeyV8) }).optional(),
  keep: RuleV8.default(alwaysV8),
  order: z.string().min(1),
};

/** A v8 source rule, reader options included. */
export const SourceRuleV8 = z.discriminatedUnion('provider', [
  z.object({
    ...base,
    provider: z.literal('github'),
    reader: z
      .object({
        excludePullRequests: z
          .boolean()
          .default(V8_GITHUB_READER.excludePullRequests),
        runs: z.number().int().min(1).max(500).default(V8_GITHUB_READER.runs),
      })
      .default(() => ({ ...V8_GITHUB_READER })),
  }),
  z.object({
    ...base,
    provider: z.literal('amplify'),
    reader: z
      .object({
        jobsPerBranch: z
          .number()
          .int()
          .min(1)
          .max(100)
          .default(V8_AMPLIFY_READER.jobsPerBranch),
        branches: RuleV8.default(alwaysV8),
      })
      .default(() => ({ ...V8_AMPLIFY_READER, branches: alwaysV8() })),
  }),
]);
export type SourceRuleV8 = z.infer<typeof SourceRuleV8>;

/** A check that the value at `path` exists. */
const exists = (path: string) => ({ path, operator: 'exists' as const });
/** Copy the value at `path` when it exists. */
const copy = (path: string) => ({
  rule: { checks: [exists(path)] },
  copy: path,
});
/** Give `value` when every check passes (no checks: always). */
const give = (value: string, ...checks: object[]) => ({
  rule: { checks },
  value,
});

/** fooboard 0.3.1's built-in GitHub source rule (id and name aside). */
const GITHUB_0_3_1 = {
  provider: 'github',
  keys: [
    { name: 'workflow', translations: [copy('$.run.workflowName')] },
    { name: 'event', translations: [copy('$.run.event')] },
    { name: 'branch', translations: [copy('$.run.headBranch'), give('')] },
    { name: 'commit', translations: [copy('$.run.headSha')] },
    {
      name: 'message',
      translations: [copy('$.run.headCommitMessage'), give('')],
    },
    { name: 'time', translations: [copy('$.run.createdAt')] },
    { name: 'link', translations: [copy('$.run.htmlUrl')] },
    { name: 'created', translations: [copy('$.run.createdAt')] },
  ],
  items: {
    path: '$.jobs[*]',
    keys: [
      { name: 'name', translations: [copy('$.name')] },
      {
        name: 'state',
        translations: [
          give('failed', {
            path: '$.conclusion',
            value: '{failure,timed_out,startup_failure}',
          }),
          give('cancelled', { path: '$.conclusion', value: 'cancelled' }),
          give(
            'running',
            { path: '$.status', value: 'in_progress' },
            { ...exists('$.conclusion'), not: true },
          ),
          {
            rule: {
              combine: 'or',
              checks: [
                {
                  path: '$.status',
                  value: '{queued,waiting,pending,requested}',
                },
                { path: '$.conclusion', value: 'action_required' },
              ],
            },
            value: 'queued',
          },
          give('succeeded', { path: '$.conclusion', value: 'success' }),
          give('skipped', {
            path: '$.conclusion',
            value: '{skipped,neutral,stale}',
          }),
          give(''),
        ],
      },
      {
        name: 'time',
        translations: [copy('$.completedAt'), copy('$.startedAt'), give('')],
      },
      { name: 'link', translations: [copy('$.htmlUrl')] },
    ],
  },
  order: 'created',
};

/** fooboard 0.3.1's built-in Amplify source rule (id and name aside). */
const AMPLIFY_0_3_1 = {
  provider: 'amplify',
  keys: [
    { name: 'branch', translations: [copy('$.branch')] },
    { name: 'commit', translations: [copy('$.job.commitId'), give('')] },
    {
      name: 'message',
      translations: [copy('$.job.commitMessage'), give('')],
    },
    {
      name: 'time',
      translations: [copy('$.job.endTime'), copy('$.job.startTime'), give('')],
    },
    { name: 'link', translations: [copy('$.consoleUrl')] },
    { name: 'started', translations: [copy('$.job.startTime')] },
    {
      name: 'state',
      translations: [
        give('failed', { path: '$.job.status', value: 'FAILED' }),
        give('cancelled', {
          path: '$.job.status',
          value: '{CANCELLED,CANCELLING}',
        }),
        give('running', { path: '$.job.status', value: 'RUNNING' }),
        give('queued', {
          path: '$.job.status',
          value: '{PENDING,PROVISIONING,CREATED}',
        }),
        give('succeeded', { path: '$.job.status', value: 'SUCCEED' }),
      ],
    },
  ],
  order: 'started',
};

/** The 0.3.1 built-in source rule ids, by provider. */
export const V8_BUILTIN_IDS = { github: 'github', amplify: 'amplify' };

/** fooboard 0.3.1's built-in source rules, parsed with the v8 schema
 * (defaults filled), by provider. */
export const BUILTINS_0_3_1 = {
  github: SourceRuleV8.parse({
    ...GITHUB_0_3_1,
    id: V8_BUILTIN_IDS.github,
    name: 'GitHub',
  }),
  amplify: SourceRuleV8.parse({
    ...AMPLIFY_0_3_1,
    id: V8_BUILTIN_IDS.amplify,
    name: 'Amplify',
  }),
};
