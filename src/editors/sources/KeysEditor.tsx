/**
 * A source rule's keys (spec.md A§4.3.7): each key is the first of its
 * translations whose rule matches the raw data, giving a fixed value or
 * copying one from a path. Translation rules test the raw entry (`$` is
 * the raw run or job, or the raw item), so they preview over the raw data
 * of the board's records. An item key may instead be *Nested items*
 * (0.4.0, Decision 114): a path into the raw item (a job's steps) and
 * its own keys, edited the same way, one level deep, previewed over the
 * raw elements the path finds.
 *
 * @module
 */
import type { JSONValue } from 'json-p3';

import { Choice } from '@/components/Choice';
import {
  isNestedKey,
  type ItemKeyDef,
  type KeyDef,
  type NestedKeyDef,
} from '@/domain/model/sourceRule';
import { valuesOfPath } from '@/domain/model/translate';
import { pathStep, ROOT_PATH } from '@/domain/rules/path';

import { CommitInput } from '../fields';
import { KeyList } from './KeyList';
import { translationCount } from './keyText';
import { TranslationsBody } from './TranslationRow';

/** A new translated key. */
const newKeyDef = (name: string): KeyDef => ({ name, translations: [] });

export function KeysEditor({
  title,
  keys,
  onChange,
  samples = [],
  noun = 'raw entries',
  target,
}: {
  title: string;
  keys: readonly KeyDef[];
  onChange: (keys: KeyDef[]) => void;
  /** Raw data to preview translation rules over. */
  samples?: readonly JSONValue[];
  noun?: string;
  /** The source rule's editor-item key; each key is `<target>:key:<name>`. */
  target?: string;
}): React.JSX.Element {
  return (
    <KeyList
      title={title}
      keys={keys}
      onChange={onChange}
      target={target}
      summary={(key) => translationCount(key.translations.length)}
      newKey={newKeyDef}
      body={(key, set) => (
        <TranslationsBody
          keyDef={key}
          samples={samples}
          noun={noun}
          onChange={(translations) => {
            set({ ...key, translations });
          }}
        />
      )}
    />
  );
}

/** How an item key is made. */
const KINDS = [
  { value: 'translated', label: 'Translated' },
  { value: 'nested', label: 'Nested items' },
];

/** A nested key's header summary. */
const nestedSummary = (key: NestedKeyDef): string =>
  `nested items, ${String(key.items.keys.length)} ${key.items.keys.length === 1 ? 'key' : 'keys'}`;

/** Key `key` as the other kind: a nested key starts from the list at its
 * own name (`$.steps[*]`); a translated one with no translations. */
const switched = (key: ItemKeyDef): ItemKeyDef =>
  isNestedKey(key)
    ? newKeyDef(key.name)
    : {
        name: key.name,
        items: { path: `${ROOT_PATH}${pathStep(key.name)}[*]`, keys: [] },
      };

/** A nested key's body: its path and its own (translated) keys. */
function NestedBody({
  keyDef,
  onChange,
  samples,
  target,
}: {
  keyDef: NestedKeyDef;
  onChange: (key: NestedKeyDef) => void;
  samples: readonly JSONValue[];
  target: string | undefined;
}): React.JSX.Element {
  const { items } = keyDef;
  const elements = samples.flatMap((raw) => valuesOfPath(items.path, raw));
  return (
    <>
      <label className="flex items-center gap-2 text-xs">
        Items from
        <CommitInput
          label={`${keyDef.name} items path`}
          className="h-9 w-56 font-mono"
          value={items.path}
          onCommit={(path) => {
            if (path) onChange({ ...keyDef, items: { ...items, path } });
          }}
        />
      </label>
      <KeysEditor
        title={`${keyDef.name} keys`}
        keys={items.keys}
        samples={elements}
        noun={`raw ${keyDef.name}`}
        target={
          target === undefined ? undefined : `${target}:key:${keyDef.name}`
        }
        onChange={(keys) => {
          onChange({ ...keyDef, items: { ...items, keys } });
        }}
      />
    </>
  );
}

/** A source rule's item keys: each *Translated* or *Nested items*. */
export function ItemKeysEditor({
  title,
  keys,
  onChange,
  samples = [],
  noun = 'raw items',
  target,
}: {
  title: string;
  keys: readonly ItemKeyDef[];
  onChange: (keys: ItemKeyDef[]) => void;
  /** Raw items to preview translation rules (and nested keys') over. */
  samples?: readonly JSONValue[];
  noun?: string;
  target?: string;
}): React.JSX.Element {
  return (
    <KeyList<ItemKeyDef>
      title={title}
      keys={keys}
      onChange={onChange}
      target={target}
      summary={(key) =>
        isNestedKey(key)
          ? nestedSummary(key)
          : translationCount(key.translations.length)
      }
      newKey={newKeyDef}
      body={(key, set) => (
        <>
          <Choice
            label={`${key.name} kind`}
            value={isNestedKey(key) ? 'nested' : 'translated'}
            options={KINDS}
            // A Choice reports only a change of kind.
            onValueChange={() => {
              set(switched(key));
            }}
          />
          {isNestedKey(key) ? (
            <NestedBody
              keyDef={key}
              samples={samples}
              target={target}
              onChange={set}
            />
          ) : (
            <TranslationsBody
              keyDef={key}
              samples={samples}
              noun={noun}
              onChange={(translations) => {
                set({ ...key, translations });
              }}
            />
          )}
        </>
      )}
    />
  );
}
