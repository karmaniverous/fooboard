/**
 * Status-set badges through the row derivations (0.4.0, Verification
 * [D3]): they show on an Unknown cell and on an Amplify cell whose set
 * has them, not on a provisional cell (its jobs haven't landed), and
 * change no status.
 *
 * @module
 */
import { QueryClient } from '@tanstack/query-core';
import { describe, expect, it } from 'vitest';

import type { StatusSet } from '@/domain/config/statusSets';
import { always } from '@/domain/rules/always';
import { amplifyCtx, rowOf, seedRow } from '@/test/amplifyRows';
import {
  demoContext,
  demoGithubRow,
  demoRuns,
  seedDemoRepo,
  seedRuns,
} from '@/test/githubCache';

import type { AmplifyContext } from './amplifyRow';
import { deriveAmplifyRow } from './amplifyRow';
import { deriveGithubRow } from './githubRow';

const REPO = 'acme/api-core';
const row = demoGithubRow('api-core');

const badge = {
  id: 'seen',
  name: 'seen',
  color: '#64748b',
  icon: 'flag',
} as const;

/** `set` with a badge every record matches, and its cell statuses
 * replaced by `cell` when given. */
const badged = (set: StatusSet, cell?: StatusSet['cell']): StatusSet => ({
  ...set,
  ...(cell ? { cell } : {}),
  badges: [{ ...badge, rule: always }],
});

const githubCtx = (client: QueryClient, cell?: StatusSet['cell']) => {
  const base = demoContext(client, REPO);
  return demoContext(client, REPO, {
    rulesFor: (r, stageId) => {
      const rules = base.rulesFor(r, stageId);
      return { ...rules, set: badged(rules.set, cell) };
    },
  });
};

describe('status-set badges on derived rows', () => {
  it('show on an Unknown cell, its status unchanged', async () => {
    const client = new QueryClient();
    await seedDemoRepo(client, REPO);
    const plain = deriveGithubRow(demoContext(client, REPO), row).cells.dev;
    const out = deriveGithubRow(githubCtx(client, []), row).cells.dev;
    expect(out?.derivation).toMatchObject({
      kind: 'ok',
      status: { id: 'unknown' },
      badges: [badge],
    });
    const kept = deriveGithubRow(githubCtx(client), row).cells.dev;
    expect(kept?.derivation).toMatchObject({ badges: [badge] });
    expect(kept?.derivation.kind === 'ok' && kept.derivation.status).toEqual(
      plain?.derivation.kind === 'ok' && plain.derivation.status,
    );
  });

  it('wait for the jobs on a provisional cell', async () => {
    const client = new QueryClient();
    seedRuns(client, REPO, await demoRuns(REPO));
    const out = deriveGithubRow(githubCtx(client), row).cells.dev;
    expect(out?.provisional).toBeDefined();
    expect(out?.derivation).toMatchObject({ kind: 'ok', badges: [] });
  });

  it('show on an Amplify cell whose set has them', async () => {
    const client = new QueryClient();
    await seedRow(client, 'marketing-site');
    const base = amplifyCtx(client);
    const ctx: AmplifyContext = {
      ...base,
      rulesFor: (r, stageId) => {
        const rules = base.rulesFor(r, stageId);
        return { ...rules, set: badged(rules.set) };
      },
    };
    expect(
      deriveAmplifyRow(ctx, rowOf('marketing-site')).cells.prod?.derivation,
    ).toMatchObject({ kind: 'ok', badges: [badge] });
  });
});
