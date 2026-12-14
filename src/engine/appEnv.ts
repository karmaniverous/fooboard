/**
 * The app's query environment (spec.md §3.1, §3.4, Decision 2): one per
 * app, created with the stores on first use and outliving every board, so
 * the cache survives navigation, edits and credential changes. Its client
 * listens for focus and reconnects while a `QueryProvider` shows it. Its
 * providers read the credential store.
 *
 * The cache is persisted (Decisions 8, 27, 28): restored from IndexedDB
 * when the environment is created (boards wait for `restored`), and
 * written by the one tab holding the persisting lock, keeping only a
 * board's reads made with a credential's remembered secret. When a
 * credential's data must go (a replaced or forgotten secret, unticked
 * *Remember*, a removed credential or dashboard), its queries and budget
 * are removed here and in every other open tab (Decision 38), and the
 * persisting tab writes the cache at once, outside its throttle, so the
 * removed answers are gone from IndexedDB before a quick close (spec
 * 0.2.0 §3.C, #33). A removal heard while the
 * cache is being restored is applied again once it is, before any board
 * shows it, so the restore can't bring the removed data back. Battery
 * readings are saved in local storage for remembered secrets and
 * restored with the environment (Decision 109); removing a credential's
 * data removes its saved reading.
 *
 * @module
 */
import { CURRENT_SCHEMA_VERSION } from '@/domain/config/root';
import { getOrCreate } from '@/lib/memo';
import { keepsQuery } from '@/persist/keeps';
import { CACHE_GC_TIME_MS, persistQueryCache } from '@/persist/persistence';
import { createQueryEnv, type QueryEnv } from '@/query/client';
import type { AppStores } from '@/storage';
import { savedFor } from '@/storage/savedBudgets';

import { credentialProviders } from './credentialProviders';

/** The shape of what the cache holds, apart from the data model: bumped
 * when the readers keep more of a response, so a copy read without it
 * is dropped at once rather than at the next release (2: jobs carry
 * their steps, 0.4.0, Decision 132.4). */
const CACHE_SHAPE = 2;

/** A new app version, data model or cache shape discards the persisted
 * cache. */
const CACHE_BUSTER = `${__APP_VERSION__}+${String(CURRENT_SCHEMA_VERSION)}.${String(CACHE_SHAPE)}`;

/** The app's environment, and when its persisted cache is restored. */
export interface AppQueryEnv extends QueryEnv {
  restored: Promise<void>;
  /** Has `restored` settled? (A page renders at once if so.) */
  isRestored(): boolean;
}

const envs = new WeakMap<AppStores, AppQueryEnv>();

function createAppQueryEnv(stores: AppStores): AppQueryEnv {
  const { credentials, tabs } = stores;
  const env = createQueryEnv({
    providers: (hooks) => credentialProviders(credentials, hooks),
    gcTime: CACHE_GC_TIME_MS,
    // Battery readings outlive a reload for remembered secrets only, as
    // their reads do (Decision 109).
    savedBudgets: savedFor(stores.budgets, (id) =>
      credentials.isRemembered(id),
    ),
  });
  const persistence = persistQueryCache({
    client: env.client,
    storage: stores.cache,
    buster: CACHE_BUSTER,
    keeps: keepsQuery((id) => credentials.rememberedFingerprint(id)),
    readWith: env.readWith,
    locks: stores.locks,
  });
  let done = false;
  /** Credentials removed while the restore was under way. */
  const removedEarly = new Set<string>();
  const remove = (ids: readonly string[]): void => {
    env.removeCredentials(ids);
    persistence.saveNow();
    if (!done) for (const id of ids) removedEarly.add(id);
  };
  credentials.subscribe((id, dropsData) => {
    if (!dropsData) return;
    remove([id]);
    tabs.post({ type: 'remove', credentialIds: [id] });
  });
  tabs.subscribe((message) => {
    if (message.type === 'remove') remove(message.credentialIds);
  });
  const restored = persistence.restored.then(() => {
    env.removeCredentials([...removedEarly]);
    removedEarly.clear();
    done = true;
  });
  return { ...env, restored, isRestored: () => done };
}

/** The query environment of the app owning `stores`. */
export function appQueryEnv(stores: AppStores): AppQueryEnv {
  return getOrCreate(envs, stores, () => createAppQueryEnv(stores));
}
