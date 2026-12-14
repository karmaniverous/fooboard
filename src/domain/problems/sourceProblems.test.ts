/**
 * Tests for a source rule's own problems in its nested item keys: a
 * nested path that doesn't parse, and a nested key's own copy path and
 * rule, named after the nested key (`item key steps.phase`).
 *
 * @module
 */
import { describe, expect, it } from 'vitest';

import { builtinSourceFor } from '@/domain/model/builtinSources';
import { all, check } from '@/domain/model/ruleBuilders';
import type { SourceRule } from '@/domain/model/sourceRule';

import { sourceRuleProblems } from './sourceProblems';

const github = builtinSourceFor('github');

describe('sourceRuleProblems over nested keys', () => {
  it('accepts the built-in GitHub rule with its steps', () => {
    expect(sourceRuleProblems(github)).toEqual([]);
  });

  it('names a nested path, copy and rule problem after the nested key', () => {
    const items = github.items;
    if (!items) throw new Error('the built-in GitHub rule has items');
    const rule: SourceRule = {
      ...github,
      items: {
        ...items,
        keys: [
          {
            name: 'steps',
            items: {
              path: '$.steps[',
              keys: [
                {
                  name: 'phase',
                  translations: [
                    {
                      rule: all(
                        check({
                          path: '$.name',
                          operator: 'regex',
                          value: '(',
                        }),
                      ),
                      copy: '$.x[',
                    },
                  ],
                },
              ],
            },
          },
        ],
      },
    };
    expect(sourceRuleProblems(rule).map((p) => p.message)).toEqual([
      expect.stringMatching(
        /^GitHub source rule: item key steps path \$\.steps\[: /,
      ),
      expect.stringMatching(
        /^GitHub source rule: item key steps\.phase: regex \(: /,
      ),
      expect.stringMatching(
        /^GitHub source rule: item key steps\.phase copies \$\.x\[: /,
      ),
    ]);
  });
});
