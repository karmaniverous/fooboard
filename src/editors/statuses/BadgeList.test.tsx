/**
 * Tests for a status set's badges in the Statuses editor (0.4.0,
 * Verification [D3]): *Add badge* adds one at the end, open, with the
 * `flag` icon and `#64748b`; a badge's name, colour, icon and rule edit
 * in place; badges move and delete, down to none; and the rule's preview
 * reads the board's full records, not the counted copies.
 *
 * @module
 */
import { fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';

import { PRESET_IDS, type StatusSet } from '@/domain/config/statusSets';
import { all, exists } from '@/domain/model/ruleBuilders';
import { presetById } from '@/domain/statuses/presets';
import { choose } from '@/test/choose';
import { expand } from '@/test/openItem';

import { FullRuleSamplesContext, RuleSamplesContext } from '../rules/samples';
import { BadgeList } from './BadgeList';

const counted = { items: [{ name: 'build', state: 'succeeded' }] };
const full = {
  items: [...counted.items, { name: 'lint', state: 'failed' }],
};

function setup(initial: StatusSet) {
  const latest = { current: initial };
  function Harness() {
    const [set, setSet] = useState(initial);
    latest.current = set;
    return (
      <RuleSamplesContext value={{ github: [counted] }}>
        <FullRuleSamplesContext value={{ github: [full] }}>
          <BadgeList set={set} onChange={setSet} />
        </FullRuleSamplesContext>
      </RuleSamplesContext>
    );
  }
  render(<Harness />);
  return latest;
}

const base = presetById(PRESET_IDS.githubSingleJob);

describe('BadgeList', () => {
  it('adds a badge with the flag icon and the new-status colour, open', () => {
    const latest = setup(base);
    fireEvent.click(screen.getByRole('button', { name: 'Add badge' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add badge' }));
    expect(latest.current.badges).toMatchObject([
      { name: 'New badge', icon: 'flag', color: '#64748b' },
      { name: 'New badge', icon: 'flag', color: '#64748b' },
    ]);
    const [a, b] = latest.current.badges;
    expect(a.id).not.toBe(b.id);
    expect(screen.getByLabelText('Badge 2 name')).toBeVisible();
  });

  it('edits, moves and deletes badges', () => {
    const latest = setup(base);
    fireEvent.click(screen.getByRole('button', { name: 'Add badge' }));
    const name = screen.getByLabelText('Badge 1 name');
    fireEvent.change(name, { target: { value: 'scan skipped' } });
    fireEvent.blur(name);
    fireEvent.change(screen.getByLabelText('scan skipped colour'), {
      target: { value: '#b45309' },
    });
    choose(screen.getByLabelText('scan skipped icon'), 'shield-off');
    expect(latest.current.badges[0]).toMatchObject({
      name: 'scan skipped',
      color: '#b45309',
      icon: 'shield-off',
    });
    const checks = latest.current.badges[0]?.rule.checks.length ?? 0;
    const rule = screen.getByRole('group', { name: 'scan skipped rule' });
    fireEvent.click(within(rule).getByRole('button', { name: 'Add check' }));
    expect(latest.current.badges[0]?.rule.checks).toHaveLength(checks + 1);
    fireEvent.click(screen.getByRole('button', { name: 'Add badge' }));
    fireEvent.click(
      screen.getByRole('button', { name: 'Move scan skipped down' }),
    );
    expect(latest.current.badges.map((b) => b.name)).toEqual([
      'New badge',
      'scan skipped',
    ]);
    fireEvent.click(screen.getByRole('button', { name: 'Delete New badge' }));
    fireEvent.click(
      screen.getByRole('button', { name: 'Delete scan skipped' }),
    );
    expect(latest.current.badges).toEqual([]);
  });

  it("previews its rule on the board's full records", () => {
    setup({
      ...base,
      badges: [
        {
          id: 'lint',
          name: 'lint failed',
          color: '#cc3336',
          icon: 'bug',
          rule: all(exists("$.items[?@.name == 'lint']")),
        },
      ],
    });
    expand('lint failed');
    const rule = screen.getByRole('group', { name: 'lint failed rule' });
    expect(within(rule).getAllByText('1 of 1 records')[0]).toBeVisible();
  });
});
