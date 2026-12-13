/**
 * A list of a source rule's keys (spec.md A§4.3.7): each collapses to its
 * header (name, a summary, delete), one open at a time; its body shows
 * when it is open, under its name (A§4.3.7 *Editing rules*). The body is
 * the caller's: translations, or (an item key) a nested list.
 *
 * @module
 */
import { CollapsibleItem } from '@/components/CollapsibleItem';
import { Button } from '@/components/ui/button';
import { patchAt } from '@/lib/lists';

import { CommitInput } from '../fields';
import { useAccordion } from '../useAccordion';
import { useItemIds } from '../useItemIds';

export function KeyList<K extends { name: string }>({
  title,
  keys,
  onChange,
  target,
  summary,
  body,
  newKey,
}: {
  title: string;
  keys: readonly K[];
  onChange: (keys: K[]) => void;
  /** The source rule's editor-item key; each key is `<target>:key:<name>`. */
  target: string | undefined;
  /** A key's header summary. */
  summary: (key: K) => string;
  /** A key's body, changing it with `set`. */
  body: (key: K, set: (key: K) => void) => React.ReactNode;
  /** A new key named `name`. */
  newKey: (name: string) => K;
}): React.JSX.Element {
  const keyTarget = (name: string) =>
    target === undefined ? undefined : `${target}:key:${name}`;
  // Names may repeat while being edited: each key has its own id, kept
  // through renames and through deleting or adding others.
  const { ids, added, removed } = useItemIds(keys.length);
  const accordion = useAccordion(
    keys.map((k, i) => {
      const own = keyTarget(k.name);
      return { key: ids[i] ?? '', targets: own ? [own] : [] };
    }),
  );
  return (
    <section aria-label={title} className="flex flex-col gap-1">
      <h5 className="text-xs font-semibold">
        {title} ({keys.length})
      </h5>
      {keys.map((key, i) => (
        <CollapsibleItem
          key={ids[i]}
          {...accordion.itemProps(ids[i] ?? '')}
          name={key.name}
          summary={summary(key)}
          label={`${title}: ${key.name}`}
          target={keyTarget(key.name)}
          className="gap-1 p-1"
          actions={
            <Button
              size="sm"
              variant="ghost"
              aria-label={`Delete key ${key.name}`}
              onClick={() => {
                removed(i);
                onChange(keys.filter((_, j) => j !== i));
              }}
            >
              ×
            </Button>
          }
        >
          <div className="flex flex-col gap-1">
            <CommitInput
              label={`${title} key ${String(i + 1)} name`}
              className="h-9 w-40 font-mono"
              value={key.name}
              onCommit={(name) => {
                if (name) onChange(patchAt<K>(keys, i, { ...key, name }));
              }}
            />
            {body(key, (next) => {
              onChange(keys.map((k, j) => (j === i ? next : k)));
            })}
          </div>
        </CollapsibleItem>
      ))}
      <Button
        size="sm"
        variant="outline"
        className="self-start"
        onClick={() => {
          added();
          onChange([...keys, newKey(`key${String(keys.length + 1)}`)]);
        }}
      >
        Add key
      </Button>
    </section>
  );
}
