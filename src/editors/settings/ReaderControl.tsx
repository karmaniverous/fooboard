/**
 * The control of a reader setting in the settings editor (0.4.0 Design
 * *Reader options as settings*, Decisions 119 and 130.3): *Runs per
 * repo* and *Jobs per branch* as numbers committed on blur, held to their
 * bounds, *Runs per repo* with what it costs (requests per repo per
 * poll); *Skip pull-request runs* as a choice; the branch rule as a rule
 * editor previewed on the branch lists of the apps the place's rows read.
 * An unset field shows what it inherits; typing or choosing sets it here.
 *
 * @module
 */
import { use } from 'react';

import { Choice } from '@/components/Choice';
import { Button } from '@/components/ui/button';
import type { Dashboard } from '@/domain/config/dashboard';
import type { SettingsPlace } from '@/domain/settings/places';
import {
  MAX_AMPLIFY_JOBS_PER_BRANCH,
  MAX_GITHUB_RUNS,
  MIN_READ,
  type ReaderField,
} from '@/domain/settings/reader';
import { rowsUnder } from '@/domain/settings/reads';
import { inheritedAt } from '@/domain/settings/resolve';
import type { SettingField, SettingValues } from '@/domain/settings/schema';
import { pagesFor } from '@/lib/github';

import { CommitInput } from '../fields';
import { RuleEditor } from '../rules/RuleEditor';
import { branchesOf, BranchSamplesContext } from '../rules/samples';

/** The GitHub requests a read of `runs` makes, in words. */
const requestsText = (runs: number): string => {
  const pages = pagesFor(runs);
  return pages === 1
    ? '1 request per repo per poll'
    : `${String(pages)} requests per repo per poll`;
};

/** The bounds of each numeric reader field. */
const BOUNDS = {
  runsPerRepo: MAX_GITHUB_RUNS,
  jobsPerBranch: MAX_AMPLIFY_JOBS_PER_BRANCH,
} as const;

/** The path a new branch-rule check starts from: the branch's name. */
const BRANCH_NAME_PATH = '$.branchName';

/** Choices for *Skip pull-request runs*. */
const SKIP_OPTIONS = [
  { value: 'yes', label: 'Yes: skip them' },
  { value: 'no', label: 'No: read them' },
];

/** What any entry holds (a reader field's own kind is checked here). */
type Value = SettingValues[SettingField];

export function ReaderControl({
  dashboard: d,
  place,
  field,
  own,
  inherited,
  fallback,
  label,
  target,
  onSet,
}: {
  dashboard: Dashboard;
  place: SettingsPlace;
  field: ReaderField;
  /** The value set here, if any. */
  own: Value | undefined;
  /** What the place inherits. */
  inherited: Value;
  /** The inherited value in words. */
  fallback: string;
  label: string;
  target: string;
  onSet: (value: Value) => void;
}): React.JSX.Element {
  const samples = use(BranchSamplesContext);
  switch (field) {
    case 'runsPerRepo':
    case 'jobsPerBranch': {
      const effective = typeof own === 'number' ? own : inherited;
      return (
        <>
          <CommitInput
            label={label}
            className="h-8 w-20 text-xs"
            optional
            placeholder={typeof inherited === 'number' ? String(inherited) : ''}
            value={typeof own === 'number' ? String(own) : ''}
            onCommit={(text) => {
              const n = Math.round(Number(text));
              if (text !== '' && Number.isFinite(n))
                onSet(Math.min(BOUNDS[field], Math.max(MIN_READ, n)));
            }}
          />
          {typeof own !== 'number' && <span>{fallback}</span>}
          {field === 'runsPerRepo' && typeof effective === 'number' && (
            <span className="text-muted-foreground">
              {requestsText(effective)}
            </span>
          )}
        </>
      );
    }
    case 'skipPullRequests':
      return (
        <Choice
          label={label}
          className="h-8 text-xs"
          value={typeof own === 'boolean' ? (own ? 'yes' : 'no') : ''}
          options={[
            ...(own === undefined ? [{ value: '', label: fallback }] : []),
            ...SKIP_OPTIONS,
          ]}
          onValueChange={(v) => {
            if (v !== '') onSet(v === 'yes');
          }}
        />
      );
    case 'branchRule':
      return own !== undefined && typeof own === 'object' ? (
        <RuleEditor
          label={label}
          rule={own}
          newPath={BRANCH_NAME_PATH}
          documents={branchesOf(
            samples,
            rowsUnder(d, place).map((r) => r.id),
          )}
          noun="branches"
          target={target}
          onChange={onSet}
        />
      ) : (
        <>
          <span>{fallback}</span>
          <Button
            size="sm"
            variant="outline"
            aria-label={`Set here: ${label}`}
            onClick={() => {
              // A copy of the rule it inherits, to edit here.
              onSet(inheritedAt(d, place, 'branchRule', 'amplify').value);
            }}
          >
            Set here
          </Button>
        </>
      );
  }
}
