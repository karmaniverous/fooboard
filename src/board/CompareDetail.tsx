/**
 * The built-in badge in a cell's detail (spec.md C-13): its description
 * and source branch, the commit subjects in both directions and, in the
 * sheet, the link to the compare.
 *
 * @module
 */
import { ExternalLink } from '@/components/ExternalLink';
import type { StalenessBadge } from '@/domain/derivation';
import type { CompareDetail as Compare } from '@/engine/types';

import { SHEET_MUTED } from './cellStyles';
import { badgeDescription } from './cellView';

function SubjectList({
  title,
  subjects,
}: {
  title: string;
  subjects: readonly string[];
}): React.JSX.Element | null {
  if (subjects.length === 0) return null;
  return (
    <div className="mt-1">
      <div className={SHEET_MUTED}>{title}</div>
      <ul className="list-disc pl-4">
        {subjects.map((s, i) => (
          <li key={`${String(i)}-${s}`} className="truncate">
            {s}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function CompareDetail({
  badge,
  compare,
  interactive,
}: {
  badge: NonNullable<StalenessBadge>;
  compare: Compare;
  /** Include the link (the sheet). */
  interactive: boolean;
}): React.JSX.Element {
  return (
    <div className="mt-1">
      <div className="font-semibold text-badge-behind">
        {badgeDescription(badge)} ({compare.sourceBranch})
      </div>
      <SubjectList
        title="Missing from this branch"
        subjects={compare.behindSubjects}
      />
      <SubjectList
        title="Only on this branch"
        subjects={compare.aheadSubjects}
      />
      {interactive && (
        <ExternalLink unstyled href={compare.htmlUrl} className="text-sky-400">
          Compare on GitHub
        </ExternalLink>
      )}
    </div>
  );
}
