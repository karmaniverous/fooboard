/**
 * Tests for the v8 → v9 migration (0.4.0 Design *The v8 → v9
 * migration*; Decisions 115, 120, 126.2 and 128.2): the stored v8 fixture
 * of custom source rules becomes the v9 fixture, field by field: a
 * VeteranCrowd-shaped dashboard (the 0.3.1 built-in plus 200 runs, a
 * synthetic copy) lands on the built-in with dashboard `runsPerRepo` 200;
 * a rule written without its defaulted fields still matches; a rule
 * customised otherwise keeps its keys and loses only `reader`; a
 * customised Amplify rule's *Jobs per branch* and branch rule move too;
 * an equal custom rule that isn't chosen is dropped without changing the
 * choice; reader options equal to the defaults aren't stored; a value
 * already in its v9 place wins; the step is idempotent, leaves a v8
 * board without custom rules as it is and a malformed one for validation
 * to refuse.
 *
 * @module
 */
import { omit } from 'radash';
import { describe, expect, it } from 'vitest';

import { READER_MOVED } from '@/domain/model/sourceRule';

import v8Board from './fixtures/v8-board.json';
import v8Rules from './fixtures/v8-source-rules.json';
import v9Board from './fixtures/v9-board.json';
import { migrate } from './migrate';
import { toV9 } from './migrateV9';
import { CURRENT_SCHEMA_VERSION } from './root';

/** The migrated dashboard `id` of the v9 fixture. */
const after = (id: string) => {
  const d = v9Board.dashboards.find((b) => b.id === id);
  if (!d) throw new Error(`no dashboard ${id}`);
  return d;
};
/** The stored v8 dashboard `id`. */
const before = (id: string) => {
  const d = v8Rules.dashboards.find((b) => b.id === id);
  if (!d) throw new Error(`no dashboard ${id}`);
  return d;
};
/** The settings fields a dashboard gained, beside its v8 ones. */
const readerSettings = (id: string) => {
  const settings: Record<string, unknown> = after(id).settings;
  return omit(settings, ['hiddenPolling', 'requestsInFlight']);
};
/** The rule with no checks, as v8 stored it. */
const ALWAYS = { combine: 'and', checks: [] };

describe('toV9', () => {
  it('turns the stored v8 source rules into the v9 fixture', () => {
    expect({ ...toV9(v8Rules), schemaVersion: 9 }).toEqual(v9Board);
  });

  it('moves a VeteranCrowd-shaped board to the built-in with Runs per repo 200', () => {
    expect(before('platform').sourceRules.github).toBe('custom-github');
    expect(after('platform').sourceRules).toEqual({
      github: 'github',
      amplify: 'amplify',
    });
    expect(after('platform').customSourceRules).toEqual([]);
    expect(readerSettings('platform')).toEqual({ runsPerRepo: 200 });
  });

  it('matches a chosen rule written without its defaulted fields, and drops an equal one not chosen', () => {
    // docs chose `hand` (the built-in, defaults left out) and also owns
    // `copy` (the built-in in full, 400 runs), which it doesn't choose.
    expect(before('docs').customSourceRules.map((r) => r.id)).toEqual([
      'copy',
      'hand',
    ]);
    expect(after('docs').customSourceRules).toEqual([]);
    expect(after('docs').sourceRules.github).toBe('github');
    // Only the chosen rule's reader options move.
    expect(readerSettings('docs')).toEqual({ runsPerRepo: 50 });
  });

  it('keeps a rule customised otherwise, losing only reader, and moves its reader options', () => {
    const [stored] = before('tooling').customSourceRules;
    const [kept] = after('tooling').customSourceRules;
    expect(kept).toEqual(omit(stored, ['reader']));
    expect(after('tooling').sourceRules.github).toBe('custom-github');
    expect(readerSettings('tooling')).toEqual({
      runsPerRepo: 300,
      skipPullRequests: false,
    });
  });

  it("moves a customised Amplify rule's Jobs per branch and branch rule", () => {
    const [stored] = before('web').customSourceRules;
    if (!('jobsPerBranch' in stored.reader)) throw new Error('not Amplify');
    expect(readerSettings('web')).toEqual({
      jobsPerBranch: 50,
      branchRule: stored.reader.branches,
    });
    expect(after('web').customSourceRules[0]).not.toHaveProperty('reader');
  });

  it("stores no reader option equal to v8's defaults", () => {
    // ops chose `mine` (customised otherwise, reader at the defaults) and
    // an Amplify copy equal to the built-in: the built-in is chosen.
    expect(readerSettings('ops')).toEqual({});
    expect(after('ops').sourceRules).toEqual({
      github: 'mine',
      amplify: 'amplify',
    });
  });

  it('lets a value already in its v9 place win', () => {
    expect(readerSettings('data')).toEqual({
      runsPerRepo: 150,
      skipPullRequests: false,
    });
  });

  it('drops an equal rule that is not chosen without touching the choice', () => {
    const [platform] = v8Rules.dashboards;
    const rule = { ...platform.customSourceRules[0], id: 'spare' };
    const out = toV9({
      dashboards: [
        {
          id: 'a',
          name: 'A',
          sourceRules: { github: 'github', amplify: 'amplify' },
          customSourceRules: [rule],
        },
      ],
    });
    expect(out).toEqual({
      dashboards: [
        {
          id: 'a',
          name: 'A',
          sourceRules: { github: 'github', amplify: 'amplify' },
          customSourceRules: [],
        },
      ],
    });
  });

  it('keeps the choice on a kept custom rule while dropping an equal copy it does not choose', () => {
    const [mine] = before('tooling').customSourceRules;
    const [copy] = before('platform').customSourceRules;
    const out = toV9({
      dashboards: [
        {
          id: 'a',
          name: 'A',
          sourceRules: { github: mine.id, amplify: 'amplify' },
          customSourceRules: [mine, { ...copy, id: 'copy' }],
        },
      ],
    });
    expect(out).toMatchObject({
      dashboards: [
        {
          sourceRules: { github: mine.id, amplify: 'amplify' },
          customSourceRules: [omit(mine, ['reader'])],
        },
      ],
    });
  });

  it('is idempotent', () => {
    expect(toV9(toV9(v8Rules))).toEqual(toV9(v8Rules));
  });

  it('gives data with no dashboard list an empty one', () => {
    expect(toV9({ schemaVersion: 8 })).toEqual({
      schemaVersion: 8,
      dashboards: [],
    });
  });

  it('leaves a v8 board without custom rules as it was', () => {
    expect(toV9(v8Board)).toEqual(v8Board);
  });

  it('leaves a malformed dashboard for validation to refuse', () => {
    const bad = {
      schemaVersion: 8,
      dashboards: [
        {
          id: 'a',
          name: 'A',
          customSourceRules: [{ id: 'x', provider: 'github', reader: ALWAYS }],
        },
      ],
    };
    expect(toV9(bad)).toEqual(bad);
    expect(() => migrate(bad)).toThrow();
    const list = { schemaVersion: 8, dashboards: 'none' };
    expect(toV9(list)).toBe(list);
  });

  it("refuses a v8 rule whose reader v8 couldn't read, saying why", () => {
    const [platform] = v8Rules.dashboards;
    const [rule] = platform.customSourceRules;
    const bad = {
      schemaVersion: 8,
      dashboards: [
        {
          ...platform,
          customSourceRules: [
            { ...rule, reader: { ...rule.reader, runs: 600 } },
          ],
        },
      ],
    };
    expect(toV9(bad)).toEqual(bad);
    expect(() => migrate(bad)).toThrow(READER_MOVED);
  });

  it('migrates the stored v8 rules to a valid current configuration', () => {
    const root = migrate(v8Rules);
    expect(root.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
    expect(root.dashboards.map((d) => d.settings.runsPerRepo)).toEqual([
      200,
      300,
      50,
      undefined,
      undefined,
      150,
    ]);
    for (const d of root.dashboards)
      for (const rule of d.customSourceRules)
        expect(rule).not.toHaveProperty('reader');
  });
});
