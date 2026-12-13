/**
 * Tests for a dashboard's own source rule: its name and items path, and
 * no reader options (they are settings since data model v9, Decision
 * 115).
 *
 * @module
 */
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { builtinSourceFor } from '@/domain/model/builtinSources';
import type { SourceRule } from '@/domain/model/sourceRule';
import { OPEN_ITEM } from '@/test/openItem';

import { CustomSourceEditor } from './CustomSourceEditor';

const github = builtinSourceFor('github');

const setup = (rule: SourceRule = github) => {
  const onChange = vi.fn();
  render(
    <CustomSourceEditor
      item={OPEN_ITEM}
      rule={rule}
      chosen
      onChange={onChange}
      onRemove={undefined}
    />,
  );
  return onChange;
};

const commit = (label: string, value: string) => {
  const input = screen.getByLabelText(label);
  fireEvent.change(input, { target: { value } });
  fireEvent.blur(input);
};

describe('CustomSourceEditor', () => {
  it.each([builtinSourceFor('github'), builtinSourceFor('amplify')])(
    'offers no reader options for a $provider rule',
    (rule) => {
      setup(rule);
      for (const label of [
        'Runs per repo',
        'Skip pull-request runs',
        'Jobs per branch',
      ])
        expect(screen.queryByLabelText(label)).toBeNull();
      expect(screen.queryByText('What to read')).toBeNull();
      expect(screen.queryByText(/request per repo per poll/)).toBeNull();
    },
  );

  it('renames, and ignores an empty items path', () => {
    const onChange = setup();
    commit('Source rule name', 'Mine');
    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ name: 'Mine' }),
    );
    onChange.mockClear();
    commit('Items path', '');
    expect(onChange).not.toHaveBeenCalled();
    commit('Items path', '$.steps');
    const { items } = github;
    if (!items) throw new Error('the built-in GitHub rule has items');
    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ items: { ...items, path: '$.steps' } }),
    );
  });
});
