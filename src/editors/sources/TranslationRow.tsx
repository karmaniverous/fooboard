/**
 * One key's translations (spec.md A§4.3.7): each is a rule over the raw
 * entry and the value it gives, or the path it copies, tried in order.
 * Each rule previews over the raw data it tests.
 *
 * @module
 */
import type { JSONValue } from 'json-p3';

import { Choice } from '@/components/Choice';
import { Button } from '@/components/ui/button';
import { NEW_FIELD_PATH } from '@/domain/model/keys';
import { give } from '@/domain/model/ruleBuilders';
import type { KeyDef, Translation } from '@/domain/model/sourceRule';

import { CommitInput } from '../fields';
import { RuleEditor } from '../rules/RuleEditor';

const MODES = [
  { value: 'value', label: 'gives' },
  { value: 'copy', label: 'copies' },
];

function TranslationRow({
  label,
  translation,
  onChange,
  onRemove,
  samples,
  noun,
}: {
  label: string;
  samples: readonly JSONValue[];
  noun: string;
  translation: Translation;
  onChange: (t: Translation) => void;
  onRemove: () => void;
}): React.JSX.Element {
  const mode = 'copy' in translation ? 'copy' : 'value';
  const text = 'copy' in translation ? translation.copy : translation.value;
  return (
    <div className="flex flex-col gap-1 rounded-md border p-2">
      <div className="flex flex-wrap items-center gap-2">
        <span>When</span>
        <Button
          size="sm"
          variant="ghost"
          className="ml-auto"
          aria-label={`Delete ${label}`}
          onClick={onRemove}
        >
          ×
        </Button>
      </div>
      <RuleEditor
        label={`${label} rule`}
        rule={translation.rule}
        newPath={NEW_FIELD_PATH}
        documents={samples}
        noun={noun}
        onChange={(rule) => {
          onChange({ ...translation, rule });
        }}
      />
      <div className="flex flex-wrap items-center gap-2">
        <Choice
          label={`${label} mode`}
          value={mode}
          options={MODES}
          onValueChange={(next) => {
            onChange(
              next === 'copy'
                ? { rule: translation.rule, copy: text || NEW_FIELD_PATH }
                : { rule: translation.rule, value: text },
            );
          }}
        />
        <CommitInput
          label={`${label} ${mode === 'copy' ? 'path' : 'value'}`}
          className="h-9 w-56 font-mono"
          value={text}
          optional={mode === 'value'}
          onCommit={(next) => {
            onChange(
              mode === 'copy'
                ? { rule: translation.rule, copy: next }
                : { rule: translation.rule, value: next },
            );
          }}
        />
      </div>
    </div>
  );
}

/** A translated key's translations, with *Add translation*. */
export function TranslationsBody({
  keyDef,
  onChange,
  samples,
  noun,
}: {
  keyDef: KeyDef;
  onChange: (translations: Translation[]) => void;
  samples: readonly JSONValue[];
  noun: string;
}): React.JSX.Element {
  const { translations } = keyDef;
  return (
    <>
      {translations.map((t, j) => (
        <TranslationRow
          key={j}
          label={`${keyDef.name} translation ${String(j + 1)}`}
          translation={t}
          samples={samples}
          noun={noun}
          onChange={(next) => {
            onChange(translations.map((x, k) => (k === j ? next : x)));
          }}
          onRemove={() => {
            onChange(translations.filter((_, k) => k !== j));
          }}
        />
      ))}
      <Button
        size="sm"
        variant="outline"
        className="self-start"
        onClick={() => {
          onChange([...translations, give('')]);
        }}
      >
        Add translation
      </Button>
    </>
  );
}
