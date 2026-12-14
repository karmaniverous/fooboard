/**
 * The dashboard editor (spec.md C-21): general settings (rename,
 * duplicate, delete), rows, stages, source rules and status sets. Every
 * change is validated against the dashboard schema before it is saved, so
 * an edit can never leave a dashboard that won't load. Opened on a fix
 * (spec.md A§4.3.7), it opens and scrolls to the item, and offers a check
 * drafted from the record on the rule. In a side panel its tabs sit in the
 * panel's pinned header (`PanelTabs`, spec.md §3.6) and the item scrolls
 * in the panel's body.
 *
 * @module
 */
import { useEffect, useMemo, useRef, useState } from 'react';

import { PanelTabs } from '@/components/SidePanel';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { Dashboard } from '@/domain/config/dashboard';
import { sourcesWithItems } from '@/domain/model/sources';
import type { EditTarget, Problem } from '@/domain/problems/problem';
import { isWindowHint } from '@/domain/problems/runtime';

import type { EditorDraft } from './draft';
import {
  EditFocusContext,
  EDITOR_TABS,
  type EditorTab,
  focusKeys,
  tabFor,
} from './editTarget';
import { GeneralEditor } from './GeneralEditor';
import { NotSaved } from './NotSaved';
import { RowsEditor } from './RowsEditor';
import {
  type BranchSample,
  BranchSamplesContext,
  FullRuleSamplesContext,
  type RuleSamples,
  RuleSamplesContext,
  SourcesWithItemsContext,
} from './rules/samples';
import { SourcesEditor } from './sources/SourcesEditor';
import { StagesEditor } from './StagesEditor';
import { StatusSetsEditor } from './statuses/StatusSetsEditor';
import type { UnknownCell } from './statuses/unknownRuns';
import { useValidatedChange } from './useValidatedChange';

const FOCUS_RING = ['ring-2', 'ring-amber-500'];

/** Mark and scroll to the first of `keys` found under `root` (the
 * sections holding it opened themselves: `useFocused`). */
function focusItem(root: HTMLElement, keys: readonly string[]): void {
  for (const key of keys) {
    const el = root.querySelector<HTMLElement>(
      `[data-edit-target="${CSS.escape(key)}"]`,
    );
    if (!el) continue;
    el.classList.add(...FOCUS_RING);
    // Not every environment lays out (scrolling is a nicety there).
    if (typeof el.scrollIntoView === 'function')
      el.scrollIntoView({ block: 'center' });
    return;
  }
}

export function DashboardEditor({
  dashboard,
  onChange,
  draft,
  unknown,
  samples = {},
  fullSamples = {},
  branchSamples = [],
  problems = [],
  onDismiss,
}: {
  dashboard: Dashboard;
  onChange: (dashboard: Dashboard) => void;
  /** Open on a fix (*Add rule*, *Add override*, *Fix*). */
  draft?: EditorDraft;
  /** The board's cells whose run matched no status (A§4.3.6). */
  unknown?: readonly UnknownCell[];
  /** The board's records per source, for rule previews. */
  samples?: RuleSamples;
  /** The same with every item, for badge rules' previews. */
  fullSamples?: RuleSamples;
  /** The Amplify branch lists read, for the branch rule. */
  branchSamples?: readonly BranchSample[];
  /** The board's problems shown (the Sources tab lists its own). */
  problems?: readonly Problem[];
  /** Dismiss a problem on this device (the Sources tab's kept-rule note). */
  onDismiss?: (id: string) => void;
}): React.JSX.Element {
  const [tab, setTab] = useState<EditorTab>(draft?.tab ?? 'General');
  // What the editor is opened on: the draft, then any item a tab opens
  // (a window hint's row settings).
  const [opened, setOpened] = useState(draft);
  const [seenDraft, setSeenDraft] = useState(draft);
  if (seenDraft !== draft) {
    setSeenDraft(draft);
    setOpened(draft);
  }
  const root = useRef<HTMLDivElement>(null);
  const focus = useMemo(
    () => ({ focus: opened?.focus ?? [], check: opened?.check }),
    [opened],
  );
  useEffect(() => {
    if (root.current && opened?.focus) focusItem(root.current, opened.focus);
  }, [opened]);
  const open = (target: EditTarget) => {
    setTab(tabFor(target));
    setOpened({ tab: tabFor(target), focus: focusKeys(target) });
  };
  const withItems = sourcesWithItems(dashboard);
  const { update, error } = useValidatedChange(onChange);
  const props = { dashboard, onChange: update };
  return (
    <EditFocusContext value={focus}>
      <RuleSamplesContext value={samples}>
        <FullRuleSamplesContext value={fullSamples}>
          <SourcesWithItemsContext value={withItems}>
            <BranchSamplesContext value={branchSamples}>
              <div ref={root}>
                <Tabs
                  className="flex flex-col gap-3"
                  value={tab}
                  onValueChange={(v) => {
                    const next = EDITOR_TABS.find((t) => t === v);
                    if (next) setTab(next);
                  }}
                >
                  <PanelTabs>
                    <TabsList aria-label="Editor section">
                      {EDITOR_TABS.map((t) => (
                        <TabsTrigger key={t} value={t}>
                          {t}
                        </TabsTrigger>
                      ))}
                    </TabsList>
                  </PanelTabs>
                  <NotSaved error={error} />
                  {/* Only the open tab's panel is mounted (Radix's default). */}
                  <TabsContent value="General">
                    <GeneralEditor {...props} />
                  </TabsContent>
                  <TabsContent value="Rows">
                    <RowsEditor {...props} override={draft?.override} />
                  </TabsContent>
                  <TabsContent value="Stages">
                    <StagesEditor
                      {...props}
                      draftPattern={
                        draft?.tab === 'Stages' ? draft.pattern : undefined
                      }
                    />
                  </TabsContent>
                  <TabsContent value="Sources">
                    <SourcesEditor
                      {...props}
                      hints={problems.filter(
                        (p) => p.target?.kind === 'source' || isWindowHint(p),
                      )}
                      onOpen={open}
                      onDismiss={onDismiss}
                    />
                  </TabsContent>
                  <TabsContent value="Statuses">
                    <StatusSetsEditor {...props} unknown={unknown} />
                  </TabsContent>
                </Tabs>
              </div>
            </BranchSamplesContext>
          </SourcesWithItemsContext>
        </FullRuleSamplesContext>
      </RuleSamplesContext>
    </EditFocusContext>
  );
}
