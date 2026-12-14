/**
 * Status-set badges on a cell (0.4.0, Decisions 117, 118 and 122): the
 * badges of the cell's status set whose rules match the full record the
 * cell shows (every item, each with its nested items, not only the
 * counted ones), in the set's order. They never change the cell's
 * status. Pure.
 *
 * @module
 */
import type { JSONValue } from 'json-p3';

import type { StatusSet, StatusSetBadge } from '@/domain/config/statusSets';
import { evaluateRule } from '@/domain/rules/check';

/** A status-set badge as a cell shows it: without its rule. */
export type CellBadge = Omit<StatusSetBadge, 'rule'>;

/** The badges of `set` whose rules `full` matches, in the set's order. */
export const matchedBadges = (
  set: Pick<StatusSet, 'badges'>,
  full: JSONValue,
): CellBadge[] =>
  set.badges
    .filter((b) => evaluateRule(b.rule, full))
    .map(({ id, name, color, icon }) => ({ id, name, color, icon }));
