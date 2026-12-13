/**
 * The v8 → v9 migration step (0.4.0 Design *The v8 → v9 migration*;
 * Decisions 115, 120, 126.2 and 128.2): reader options leave the source
 * rule for the settings object. Per dashboard, for each custom source
 * rule: when `sourceRules` chooses it, its reader options that differ
 * from v8's defaults move to the dashboard's settings (`runsPerRepo`,
 * `skipPullRequests`, `jobsPerBranch`, `branchRule`), a value already in
 * its v9 place winning; `reader` is removed from every custom rule; and a
 * rule that then equals fooboard 0.3.1's built-in (both parsed with the
 * frozen v8 schema, so defaults left out still match; id and name
 * ignored) is dropped, the choice moving to the built-in only where it
 * named that rule. Reader options equal to the defaults aren't stored.
 * Everything compared is frozen in `v8SourceRules.ts`. Idempotent; a
 * malformed dashboard is left as it is for validation to refuse.
 *
 * @module
 */
import { isEqual, omit } from 'radash';
import { z } from 'zod';

import {
  BUILTINS_0_3_1,
  SourceRuleV8,
  V8_AMPLIFY_READER,
  V8_BUILTIN_IDS,
  V8_GITHUB_READER,
} from './v8SourceRules';

/** A dashboard list as stored: absent means none. */
const DashboardListSchema = z
  .array(z.record(z.string(), z.unknown()))
  .optional();

/** An object as stored: absent means empty. */
const StoredObject = z.record(z.string(), z.unknown()).optional();

/** A list of source rules as stored: absent means none. */
const StoredRules = z.array(z.record(z.string(), z.unknown())).optional();

/** A rule's form for comparing with a built-in: no id, name or reader. */
const comparable = (rule: SourceRuleV8) => omit(rule, ['id', 'name', 'reader']);

/** Does `rule` equal its provider's 0.3.1 built-in? */
const isBuiltin = (rule: SourceRuleV8): boolean =>
  isEqual(comparable(rule), comparable(BUILTINS_0_3_1[rule.provider]));

/** The settings fields `rule`'s reader options give, where they differ
 * from v8's defaults. */
function readerSettings(rule: SourceRuleV8): Record<string, unknown> {
  if (rule.provider === 'github') {
    const { runs, excludePullRequests } = rule.reader;
    return {
      ...(runs === V8_GITHUB_READER.runs ? {} : { runsPerRepo: runs }),
      ...(excludePullRequests === V8_GITHUB_READER.excludePullRequests
        ? {}
        : { skipPullRequests: excludePullRequests }),
    };
  }
  const { jobsPerBranch, branches } = rule.reader;
  return {
    ...(jobsPerBranch === V8_AMPLIFY_READER.jobsPerBranch
      ? {}
      : { jobsPerBranch }),
    ...(isEqual(branches, V8_AMPLIFY_READER.branches)
      ? {}
      : { branchRule: branches }),
  };
}

/** One dashboard in v9's shape, or as it was when it is malformed. */
function dashboardToV9(
  dashboard: Record<string, unknown>,
): Record<string, unknown> {
  const stored = StoredRules.safeParse(dashboard.customSourceRules);
  const settings = StoredObject.safeParse(dashboard.settings);
  const choice = StoredObject.safeParse(dashboard.sourceRules);
  if (!stored.success || !settings.success || !choice.success) return dashboard;
  const raws = stored.data ?? [];
  const rules = raws.flatMap((raw) => {
    const parsed = SourceRuleV8.safeParse(raw);
    return parsed.success ? [{ raw, rule: parsed.data }] : [];
  });
  if (rules.length < raws.length) return dashboard;
  const chosen = { ...V8_BUILTIN_IDS, ...choice.data };
  let moved: Record<string, unknown> = {};
  let sourceRules = choice.data;
  const kept: Record<string, unknown>[] = [];
  for (const { raw, rule } of rules) {
    const isChosen = chosen[rule.provider] === rule.id;
    if (isChosen) moved = { ...moved, ...readerSettings(rule) };
    if (isBuiltin(rule)) {
      if (isChosen)
        sourceRules = {
          ...sourceRules,
          [rule.provider]: V8_BUILTIN_IDS[rule.provider],
        };
      continue;
    }
    kept.push(omit(raw, ['reader']));
  }
  return {
    ...dashboard,
    ...(dashboard.customSourceRules === undefined
      ? {}
      : { customSourceRules: kept }),
    ...(sourceRules === undefined ? {} : { sourceRules }),
    ...(dashboard.settings === undefined && Object.keys(moved).length === 0
      ? {}
      : { settings: { ...moved, ...settings.data } }),
  };
}

/** v8 → v9: reader options move from each dashboard's chosen custom
 * source rules to its settings, and custom rules equal to the 0.3.1
 * built-ins give way to them. */
export const toV9 = (
  input: Record<string, unknown>,
): Record<string, unknown> => {
  const list = DashboardListSchema.safeParse(input.dashboards);
  if (!list.success) return input;
  return { ...input, dashboards: (list.data ?? []).map(dashboardToV9) };
};
