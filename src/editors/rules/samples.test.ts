/**
 * Tests for rule samples: the field picker's paths (record keys, item
 * keys, a nested key's own keys, `_raw` leaves; item scope) and the
 * board's records per source.
 *
 * @module
 */
import { describe, expect, it } from 'vitest';

import { compilePath, valuesAt } from '@/domain/rules/path';

import { ruleSamples, SAMPLE_LIMIT, samplePaths } from './samples';

const record = {
  workflow: 'CI',
  'odd key': 1,
  items: [{ name: 'deploy', state: 'success' }],
  _raw: { run: { event: 'push' }, branch: 'main' },
};

describe('samplePaths', () => {
  it('offers record keys, item keys and raw leaves', () => {
    expect(samplePaths([record])).toEqual(
      [
        "$['odd key']",
        '$._raw.branch',
        '$._raw.run.event',
        '$.items[*].name',
        '$.items[*].state',
        '$.workflow',
      ].sort(),
    );
  });

  it('offers keys with quotes or backslashes as paths that find them', () => {
    const odd = { "it's": 1, 'a\\b': 2 };
    const found = samplePaths([odd]).map((p) => {
      const path = compilePath(p);
      return path.ok ? valuesAt(path.query, odd) : path.message;
    });
    expect(found).toHaveLength(2);
    expect(found).toEqual(expect.arrayContaining([[1], [2]]));
  });

  it('offers item keys at item scope', () => {
    expect(samplePaths([record], 'item')).toEqual(['$.name', '$.state']);
  });
});

describe('samplePaths over steps', () => {
  const withSteps = {
    items: [
      {
        name: 'ci / Deploy',
        steps: [
          { name: 'Test', state: 'failed' },
          { name: 'Deploy', link: 'x' },
        ],
      },
    ],
  };

  it('offers each step key under the job and the step list itself', () => {
    expect(samplePaths([withSteps])).toEqual([
      '$.items[*].name',
      '$.items[*].steps',
      '$.items[*].steps[*].link',
      '$.items[*].steps[*].name',
      '$.items[*].steps[*].state',
    ]);
  });

  it('offers step keys at item scope from the job', () => {
    expect(samplePaths([withSteps], 'item')).toEqual([
      '$.name',
      '$.steps',
      '$.steps[*].link',
      '$.steps[*].name',
      '$.steps[*].state',
    ]);
  });
});

describe('ruleSamples', () => {
  it('gives the full records (every item) for badge rules', () => {
    const cells = {
      a: {
        rowId: 'web',
        derivation: {
          kind: 'ok',
          document: { n: 'counted' },
          full: { n: 'full' },
        },
      },
    };
    const rows = [{ id: 'web', type: 'github' as const }];
    expect(ruleSamples(rows, cells).github).toEqual([{ n: 'counted' }]);
    expect(ruleSamples(rows, cells, true).github).toEqual([{ n: 'full' }]);
  });

  it('keeps at most SAMPLE_LIMIT records per source', () => {
    const cells = Object.fromEntries(
      Array.from({ length: SAMPLE_LIMIT + 1 }, (_, i) => [
        String(i),
        {
          rowId: 'web',
          derivation: { kind: 'ok', document: { n: i } },
        },
      ]),
    );
    expect(
      ruleSamples([{ id: 'web', type: 'github' }], cells).github,
    ).toHaveLength(SAMPLE_LIMIT);
  });

  it("groups ok cells' records by their row's source", () => {
    const doc = { workflow: 'CI' };
    expect(
      ruleSamples(
        [
          { id: 'web', type: 'github' },
          { id: 'site', type: 'amplify' },
        ],
        {
          a: { rowId: 'web', derivation: { kind: 'ok', document: doc } },
          b: { rowId: 'site', derivation: { kind: 'empty' } },
          c: undefined,
        },
      ),
    ).toEqual({ github: [doc], amplify: [] });
  });
});
