/**
 * Tests for status-set badges on a rendered cell (0.4.0, Decisions 121,
 * 122, 124 and 129.3): chips follow the built-in badge in its place (the
 * lead before rung 3, after the commit from it), `+n` past the limit, one
 * chip at rung 0; chips aren't focusable, and every badge's name (the
 * `+n` ones too) is in the cell's accessible name, the tooltip's and the
 * sheet's detail; the status is unchanged.
 *
 * @module
 */
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { githubSet } from '@/domain/derivation/testFixtures';
import type { CellBadge } from '@/domain/statuses/badges';
import { resolveStatus } from '@/domain/statuses/resolved';
import type { BoardCell } from '@/engine';

import { Cell } from './Cell';
import { CellDetail } from './CellDetail';
import type { Rung } from './layout';

const SHA = '0123456789abcdef';
const badge = (id: string, color = '#b45309'): CellBadge => ({
  id,
  name: `${id} badge`,
  color,
  icon: 'shield-off',
});

const cell = (
  badges: CellBadge[],
  builtin?: BoardCell['badge'],
): BoardCell => ({
  rowId: 'api',
  stageId: 'dev',
  settled: true,
  active: false,
  badge: builtin,
  compare: builtin && {
    sourceBranch: 'main',
    htmlUrl: 'https://example.com/compare',
    behindSubjects: [],
    aheadSubjects: [],
  },
  derivation: {
    kind: 'ok',
    status: resolveStatus(githubSet, githubSet.cell[0]),
    branch: 'dev',
    commit: SHA,
    linkUrl: 'https://example.com/run',
    document: { branch: 'dev' },
    full: { branch: 'dev' },
    badges,
  },
});

const renderCell = (c: BoardCell, rung: Rung) =>
  render(<Cell cell={c} rung={rung} lineOf={{}} now={0} />);

/** A cell's drawn lines (`Lines`), in order. */
const lines = (container: HTMLElement) => [
  ...container.querySelectorAll(':scope span.flex-col > span'),
];

/** The chips drawn, by their text ('' for an icon alone). */
const chips = (container: HTMLElement) =>
  [...container.querySelectorAll('.rounded-full')].map((el) => el.textContent);

describe('status-set badges on a cell', () => {
  it('follow the built-in badge, with +n for the rest', () => {
    const behind = { kind: 'behind', count: 3 } as const;
    const { container } = renderCell(cell([badge('a'), badge('b')], behind), 1);
    expect(chips(container)).toEqual(['3', '+2']);
    // Only the built-in badge is focusable.
    expect(screen.getAllByRole('link')).toHaveLength(2);
    expect(
      screen.getByRole('link', { name: /^Tests failed/ }),
    ).toHaveAccessibleName(
      'Tests failed, dev, 3 commits behind its source, a badge, b badge',
    );
  });

  it('draw each chip in its colour, with readable text and border', () => {
    const { container } = renderCell(cell([badge('a', '#ffffff')]), 1);
    const chip = container.querySelector<HTMLElement>('.rounded-full');
    expect(chip?.style.backgroundColor).toBe('rgb(255, 255, 255)');
    expect(chip?.style.borderColor).toBe(chip?.style.color);
    expect(chip?.querySelector('svg')).not.toBeNull();
  });

  it('show one chip at rung 0, with the others counted', () => {
    const { container } = renderCell(
      cell([badge('a'), badge('b'), badge('c')]),
      0,
    );
    expect(chips(container)).toEqual(['2']);
  });

  it('give way to the built-in badge at rung 0', () => {
    const { container } = renderCell(
      cell([badge('a')], { kind: 'behind', count: 1 }),
      0,
    );
    expect(chips(container)).toEqual(['1']);
    expect(
      screen.getByRole('link', { name: /^Tests failed/ }),
    ).toHaveAccessibleName(/a badge/);
  });

  it('move after the commit from rung 3', () => {
    const { container } = renderCell(cell([badge('a')]), 3);
    const sha = screen.getByText(SHA.slice(0, 7));
    const chip = container.querySelector('.rounded-full');
    expect(sha.parentElement?.contains(chip)).toBe(true);
  });

  it('take the commit’s place from rung 3 on a cell with no commit', () => {
    // The layout reserves the strip after the commit from rung 3, never in
    // the lead there, so it must not be drawn in the lead (review of #92).
    const noCommit = cell([badge('a')]);
    if (noCommit.derivation.kind !== 'ok') throw new Error('not ok');
    const { container } = render(
      <Cell
        cell={{
          ...noCommit,
          derivation: { ...noCommit.derivation, commit: undefined },
        }}
        rung={3}
        lineOf={{ commit: 1 }}
        now={0}
      />,
    );
    // The line map puts the commit item on line 1: the chip is drawn there.
    const chip = container.querySelector('.rounded-full');
    expect(chip).not.toBeNull();
    expect(lines(container)[1]?.contains(chip)).toBe(true);
  });

  it('draws no commit item on a cell with no commit and no badges', () => {
    const plain = cell([]);
    if (plain.derivation.kind !== 'ok') throw new Error('not ok');
    const { container } = render(
      <Cell
        cell={{
          ...plain,
          derivation: { ...plain.derivation, commit: undefined },
        }}
        rung={3}
        lineOf={{ commit: 1 }}
        now={0}
      />,
    );
    // Only the lead's line: an empty commit item would draw a blank one.
    expect(lines(container)).toHaveLength(1);
  });

  it('are named in the detail', () => {
    render(
      <CellDetail
        cell={cell([badge('a'), badge('b')])}
        rowName="api"
        stageName="Dev"
        interactive={false}
      />,
    );
    expect(screen.getByText('Badges').nextSibling).toHaveTextContent(
      'a badge, b badge',
    );
  });
});
