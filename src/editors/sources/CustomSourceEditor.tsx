/**
 * A source rule the dashboard owns (spec.md A§4.3.7): its name, record
 * and item keys (translation rules previewed over the raw data of the
 * board's records), the order key and which records to keep. What a row
 * reads (*Runs per repo*, *Skip pull-request runs*, *Jobs per branch*,
 * the branch rule) is a setting since data model v9 (Decision 115): the
 * Sources tab's note points there.
 *
 * @module
 */
import { Choice } from '@/components/Choice';
import {
  CollapsibleItem,
  type ItemOpenState,
} from '@/components/CollapsibleItem';
import { Button } from '@/components/ui/button';
import { type Provider, PROVIDER_LABELS } from '@/domain/config/providers';
import type { SourceRule } from '@/domain/model/sourceRule';

import { CommitInput } from '../fields';
import { RuleEditor } from '../rules/RuleEditor';
import { rawSamples, useRuleSamples } from '../rules/samples';
import { ItemKeysEditor, KeysEditor } from './KeysEditor';

/** What each source's raw data is, for the translation previews. */
const RAW_NOUNS = {
  github: 'raw runs',
  amplify: 'raw jobs',
} as const satisfies Record<Provider, string>;

export function CustomSourceEditor({
  rule,
  onChange,
  onRemove,
  chosen,
  item,
}: {
  rule: SourceRule;
  /** Open or collapsed to its header (one at a time: the owner's). */
  item: ItemOpenState;
  /** Is it the rule its source uses (the one the editor opens on)? */
  chosen: boolean;
  onChange: (rule: SourceRule) => void;
  onRemove: (() => void) | undefined;
}): React.JSX.Element {
  const records = useRuleSamples(rule.provider);
  const raw = rawSamples(records, rule.items?.path);
  const target = chosen ? `source:${rule.provider}` : undefined;
  return (
    <CollapsibleItem
      {...item}
      name={rule.name}
      summary={PROVIDER_LABELS[rule.provider]}
      target={target}
      label={`Source rule ${rule.name}`}
      actions={
        <Button
          size="sm"
          variant="outline"
          disabled={!onRemove}
          onClick={onRemove}
        >
          Remove
        </Button>
      }
    >
      <div className="flex flex-col gap-2">
        <CommitInput
          label="Source rule name"
          className="h-9 w-64"
          value={rule.name}
          onCommit={(name) => {
            onChange({ ...rule, name });
          }}
        />
        <h4 className="text-xs font-semibold">Records</h4>
        <KeysEditor
          title="Record keys"
          keys={rule.keys}
          samples={raw.records}
          noun={RAW_NOUNS[rule.provider]}
          target={target}
          onChange={(keys) => {
            onChange({ ...rule, keys });
          }}
        />
        {rule.items && (
          <>
            <label className="flex items-center gap-2 text-xs">
              Items from
              <CommitInput
                label="Items path"
                className="h-9 w-56 font-mono"
                value={rule.items.path}
                onCommit={(path) => {
                  if (path && rule.items)
                    onChange({ ...rule, items: { ...rule.items, path } });
                }}
              />
            </label>
            <ItemKeysEditor
              title="Item keys"
              keys={rule.items.keys}
              samples={raw.items}
              noun="raw items"
              target={target}
              onChange={(keys) => {
                if (rule.items)
                  onChange({ ...rule, items: { ...rule.items, keys } });
              }}
            />
          </>
        )}
        <label className="flex items-center gap-2 text-xs">
          Newest by
          <Choice
            label="Order key"
            value={rule.order}
            options={rule.keys.map((k) => ({ value: k.name, label: k.name }))}
            onValueChange={(order) => {
              onChange({ ...rule, order });
            }}
          />
        </label>
        <h4 className="text-xs font-semibold">Records to keep</h4>
        <RuleEditor
          label={`${rule.name} keep rule`}
          rule={rule.keep}
          provider={rule.provider}
          onChange={(keep) => {
            onChange({ ...rule, keep });
          }}
        />
      </div>
    </CollapsibleItem>
  );
}
