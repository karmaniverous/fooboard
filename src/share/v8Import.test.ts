/**
 * Tests that a share made before data model v9 imports through the
 * v8 → v9 step (0.4.0 Design *The v8 → v9 migration*): a v8 export file
 * and a v8 share link holding a VeteranCrowd-shaped dashboard (its GitHub
 * source rule the 0.3.1 built-in plus 200 runs, a synthetic copy) both
 * read as that dashboard on the built-in source rule with *Runs per repo*
 * 200, its custom rule dropped; and the same share marked v9, its rule
 * still saying what to read, is refused with the reason.
 *
 * @module
 */
import { describe, expect, it } from 'vitest';

import v8Rules from '@/domain/config/fixtures/v8-source-rules.json';
import { READER_MOVED } from '@/domain/model/sourceRule';
import { windowAt } from '@/test/linkWindow';

import { readShare, SHARE_FORMAT, SHARE_FORMAT_VERSION } from './envelope';
import { SHARE_JSON_LINK_PREFIX, takeShareLink } from './link';
import { readLink } from './readLink';
import { toBase64Url } from './secrets';

const [platform] = v8Rules.dashboards;

/** A share made by fooboard 0.3.x: data model v8. */
const v8Envelope = {
  format: SHARE_FORMAT,
  formatVersion: SHARE_FORMAT_VERSION,
  schemaVersion: 8,
  dashboards: [platform],
  credentials: null,
};
const v8Share = JSON.stringify(v8Envelope);

/** What the share's dashboard is read as: its GitHub source rule, its
 * own source rules and its *Runs per repo*. */
const readAs = (read: ReturnType<typeof readShare>) => {
  if (!read.ok) throw new Error(JSON.stringify(read));
  const [dashboard] = read.share.dashboards;
  return {
    source: dashboard.sourceRules.github,
    custom: dashboard.customSourceRules,
    runsPerRepo: dashboard.settings.runsPerRepo,
  };
};

/** The VeteranCrowd-shaped dashboard, migrated. */
const MIGRATED = { source: 'github', custom: [], runsPerRepo: 200 };

describe('a v8 share', () => {
  it('imports from an export file through the v9 step', () => {
    expect(readAs(readShare(v8Share))).toEqual(MIGRATED);
  });

  it('imports from a share link through the v9 step', () => {
    const payload = toBase64Url(new TextEncoder().encode(v8Share));
    const taken = takeShareLink(
      windowAt(`https://www.fooboard.dev/${SHARE_JSON_LINK_PREFIX}${payload}`),
      '/',
    );
    if (!taken) throw new Error('no link taken');
    expect(readAs(readLink(taken))).toEqual(MIGRATED);
  });

  it('is refused at v9 while a source rule still says what to read', () => {
    const read = readShare(JSON.stringify({ ...v8Envelope, schemaVersion: 9 }));
    expect(read.ok).toBe(false);
    expect(JSON.stringify(read)).toContain(READER_MOVED);
  });
});
