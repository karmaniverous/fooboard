/**
 * The Sources tab (spec.md A§4.3.7): the source rule each source uses,
 * from the built-ins and the dashboard's own. *Customise* copies the
 * chosen rule into one the dashboard owns, to edit: its keys and items
 * (edited from the record's raw data) and which records to keep. What a
 * row reads is a setting (data model v9, Decision 115): a note points to
 * the settings that hold it. The problems listed at the top are this
 * tab's (translation problems) and the window hints, each hint linking
 * to its row's settings, where more is read. A chosen custom rule that
 * lacks keys the built-in gives has a note of its own (Decision 126.3).
 *
 * @module
 */
import { Choice } from '@/components/Choice';
import { Button } from '@/components/ui/button';
import type { Dashboard } from '@/domain/config/dashboard';
import {
  type Provider,
  PROVIDER_LABELS,
  PROVIDERS,
} from '@/domain/config/providers';
import { BUILTIN_SOURCES } from '@/domain/model/builtinSources';
import type { EditTarget, Problem } from '@/domain/problems/problem';

import { placeLabel } from '../settings/origins';
import { useAccordion } from '../useAccordion';
import {
  chooseSource,
  customiseSource,
  removeSource,
  sourceInUse,
  updateSource,
} from './customSource';
import { CustomSourceEditor } from './CustomSourceEditor';
import { keptRuleNotes } from './keptNotes';
import { KeptRuleNotes } from './KeptRuleNotes';

const optionsFor = (dashboard: Dashboard, provider: Provider) =>
  [...BUILTIN_SOURCES, ...dashboard.customSourceRules]
    .filter((s) => s.provider === provider)
    .map((s) => ({ value: s.id, label: s.name }));

/** Where the reader settings' note opens: the dashboard's *Runs per
 * repo*, the first of them. */
const READER_SETTINGS: EditTarget = {
  kind: 'settings',
  place: { level: 'dashboard' },
  field: 'runsPerRepo',
};

/** Where a hint's settings are, as its link says it: "row api-core". */
const placeWords = (
  d: Dashboard,
  target: Extract<EditTarget, { kind: 'settings' }>,
): string => {
  const label = placeLabel(d, target.place);
  return `${label.charAt(0).toLowerCase()}${label.slice(1)}`;
};

export function SourcesEditor({
  dashboard,
  onChange,
  hints = [],
  onOpen,
  onDismiss,
}: {
  dashboard: Dashboard;
  onChange: (dashboard: Dashboard) => void;
  /** Problems listed on this tab (translation problems, window hints). */
  hints?: readonly Problem[];
  /** Open the editor at another item (a hint's row settings, the reader
   * settings); absent outside the dashboard editor. */
  onOpen?: (target: EditTarget) => void;
  /** Dismiss a problem on this device (the kept-rule note). */
  onDismiss?: (id: string) => void;
}): React.JSX.Element {
  const kept = keptRuleNotes(dashboard, hints);
  const listed = hints.filter((h) => !kept.some((k) => k.note.id === h.id));
  // A custom rule's editor-item key is its source's, while it is chosen.
  const accordion = useAccordion(
    dashboard.customSourceRules.map((r) => ({
      key: r.id,
      targets:
        dashboard.sourceRules[r.provider] === r.id
          ? [`source:${r.provider}`]
          : [],
    })),
  );
  return (
    <div className="flex flex-col gap-3 text-sm">
      <p className="text-xs text-muted-foreground">
        A source rule turns a source&apos;s data into records the other rules
        test.
      </p>
      <p className="text-xs text-muted-foreground">
        What a row reads (<em>Runs per repo</em>,{' '}
        <em>Skip pull-request runs</em>, <em>Jobs per branch</em> and the branch
        rule) is in the settings of the dashboard, a row group or a row, not in
        the source rule.{' '}
        {onOpen && (
          <Button
            variant="link"
            className="h-auto p-0 text-xs underline"
            onClick={() => {
              onOpen(READER_SETTINGS);
            }}
          >
            Open the dashboard&apos;s reader settings
          </Button>
        )}
      </p>
      <KeptRuleNotes
        dashboard={dashboard}
        notes={kept}
        onChange={onChange}
        onDismiss={onDismiss}
      />
      {listed.length > 0 && (
        <ul
          aria-label="Source problems"
          className="flex flex-col gap-1 rounded-md border border-status-started p-2 text-xs"
        >
          {listed.map((h) => {
            const target = h.target;
            return (
              <li key={h.id} className="flex flex-wrap items-baseline gap-2">
                <span>{h.message}</span>
                {onOpen && target?.kind === 'settings' && (
                  <Button
                    variant="link"
                    className="h-auto p-0 text-xs underline"
                    onClick={() => {
                      onOpen(target);
                    }}
                  >
                    Open {placeWords(dashboard, target)}&apos;s settings
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {PROVIDERS.map((provider) => {
        const label = PROVIDER_LABELS[provider];
        return (
          <label
            key={provider}
            className="flex items-center gap-2"
            data-edit-target={`source-choice:${provider}`}
          >
            <span className="w-20">{label}</span>
            <Choice
              label={`${label} source rule`}
              value={dashboard.sourceRules[provider]}
              options={optionsFor(dashboard, provider)}
              onValueChange={(id) => {
                onChange(chooseSource(dashboard, provider, id));
              }}
            />
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                onChange(
                  customiseSource(dashboard, dashboard.sourceRules[provider]),
                );
              }}
            >
              Customise
            </Button>
          </label>
        );
      })}
      {dashboard.customSourceRules.map((rule) => (
        <CustomSourceEditor
          key={rule.id}
          rule={rule}
          item={accordion.itemProps(rule.id)}
          chosen={dashboard.sourceRules[rule.provider] === rule.id}
          onChange={(next) => {
            onChange(updateSource(dashboard, next));
          }}
          onRemove={
            sourceInUse(dashboard, rule.id)
              ? undefined
              : () => {
                  onChange(removeSource(dashboard, rule.id));
                }
          }
        />
      ))}
    </div>
  );
}
