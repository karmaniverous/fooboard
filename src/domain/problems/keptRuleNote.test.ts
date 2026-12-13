/**
 * Tests for the kept-rule note (Decision 126.3): a chosen custom rule
 * lacking built-in keys gets a dismissable note naming them, which clears
 * once the rule has them or the built-in is chosen; a custom rule that
 * isn't chosen gets none.
 *
 * @module
 */
import { describe, expect, it } from 'vitest';

import { type Dashboard, DashboardSchema } from '@/domain/config/dashboard';
import { builtinSourceFor } from '@/domain/model/builtinSources';
import type { SourceRule } from '@/domain/model/sourceRule';

import { keptRuleNote } from './keptRuleNote';
import { configProblems } from './problems';

const github = builtinSourceFor('github');
const items = github.items;
if (!items) throw new Error('the built-in GitHub rule has items');

/** A rule customised at 0.3.1: the built-in without `steps`. */
const old: SourceRule = {
  ...github,
  id: 'custom-github',
  name: 'Old',
  items: { ...items, keys: items.keys.filter((k) => k.name !== 'steps') },
};

const board = (rule: SourceRule, chosen: string): Dashboard =>
  DashboardSchema.parse({
    id: 'd',
    name: 'd',
    stages: [],
    rows: [],
    customSourceRules: [rule],
    sourceRules: { github: chosen, amplify: 'amplify' },
  });

describe('keptRuleNote', () => {
  it('names the keys a chosen custom rule lacks, as a dismissable note', () => {
    const note = keptRuleNote(board(old, old.id), 'github');
    expect(note).toMatchObject({
      severity: 'note',
      dismissable: true,
      target: { kind: 'source', provider: 'github' },
      message:
        'Old source rule lacks keys the built-in GitHub rule gives (steps): customise the built-in again to gain them',
    });
    expect(configProblems(board(old, old.id))).toContainEqual(note);
  });

  it('clears when the rule has them, or the built-in is chosen', () => {
    const full = { ...github, id: old.id, name: old.name };
    expect(keptRuleNote(board(full, full.id), 'github')).toBeUndefined();
    expect(keptRuleNote(board(old, 'github'), 'github')).toBeUndefined();
  });
});
