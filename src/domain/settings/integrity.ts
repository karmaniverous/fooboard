/**
 * Settings a place may not hold (spec.md §3.11 *Fallbacks*; 0.4.0 Design
 * *Reader options as settings*): on a row or cell, a setting for another
 * source (a status set, an item rule or a reader field), an AWS key on a
 * GitHub row (it reads no account), or a GitHub token on an Amplify row
 * without a repo (nothing reads it); and a reader setting at a cell, a
 * column or a column group, since a row's reads serve all its cells
 * (Decisions 119, 129 and 130). These are schema errors, not problems.
 * Pure.
 *
 * @module
 */
import { PROVIDER_LABELS } from '@/domain/config/providers';
import type { Row } from '@/domain/config/row';

import {
  isReaderField,
  READER_FIELD_NAMES,
  READER_FIELDS,
  type ReaderField,
} from './reader';
import type { Settings } from './schema';

type Issue = { message: string; path: (string | number)[] };

const READER_FIELD_LIST = Object.keys(READER_FIELDS).filter(isReaderField);

/** The reader fields `settings` sets that `refused` picks, each an issue
 * saying `why`. */
const readerIssues = (
  settings: Settings,
  path: (string | number)[],
  refused: (field: ReaderField) => boolean,
  why: (field: ReaderField) => string,
): Issue[] =>
  READER_FIELD_LIST.filter(
    (field) => settings[field] !== undefined && refused(field),
  ).map((field) => ({ message: why(field), path: [...path, field] }));

/** The reader settings a level whose reads serve no row of its own (a
 * cell, a column, a column group) holds at `path`. */
const notARowsReads = (
  settings: Settings,
  path: (string | number)[],
  noun: string,
): Issue[] =>
  readerIssues(
    settings,
    path,
    () => true,
    (field) =>
      `a ${noun} cannot set ${READER_FIELD_NAMES[field]}: a row's reads serve all its cells`,
  );

/** What `settings`, held by `row` or (`cell`) one of its cells at
 * `path`, may not set. */
function heldIssues(
  row: Row,
  settings: Settings,
  path: (string | number)[],
  cell: boolean,
): Issue[] {
  const other = row.type === 'github' ? 'amplify' : 'github';
  return [
    ...(['statusSets', 'itemRules'] as const).flatMap((field) =>
      settings[field]?.[other] === undefined
        ? []
        : [
            {
              message: `a ${row.type} row cannot set the ${other} ${field === 'statusSets' ? 'status set' : 'item rule'}`,
              path: [...path, field, other],
            },
          ],
    ),
    ...(cell
      ? notARowsReads(settings, path, 'cell')
      : readerIssues(
          settings,
          path,
          (field) => READER_FIELDS[field] === other,
          (field) =>
            `${row.type === 'github' ? 'a GitHub' : 'an Amplify'} row cannot set ${READER_FIELD_NAMES[field]}, which ${PROVIDER_LABELS[other]} rows read`,
        )),
    ...(row.type === 'github' && settings.awsKey !== undefined
      ? [
          {
            message: 'a GitHub row reads no AWS key',
            path: [...path, 'awsKey'],
          },
        ]
      : []),
    ...(row.type === 'amplify' &&
    row.repo === undefined &&
    settings.githubToken !== undefined
      ? [
          {
            message: 'an Amplify row without a repo reads no GitHub token',
            path: [...path, 'githubToken'],
          },
        ]
      : []),
  ];
}

/** Every setting `row` (at `index` in `rows`) or its cells may not hold. */
export const rowSettingsIssues = (row: Row, index: number): Issue[] => [
  ...heldIssues(row, row.settings, ['rows', index, 'settings'], false),
  ...Object.entries(row.cellSettings).flatMap(([stageId, settings]) =>
    heldIssues(row, settings, ['rows', index, 'cellSettings', stageId], true),
  ),
];

/** Every reader setting the columns and column groups hold. */
export const columnSettingsIssues = (dashboard: {
  stages: readonly { settings: Settings }[];
  columnGroups: readonly { settings: Settings }[];
}): Issue[] => [
  ...dashboard.stages.flatMap((stage, index) =>
    notARowsReads(stage.settings, ['stages', index, 'settings'], 'column'),
  ),
  ...dashboard.columnGroups.flatMap((group, index) =>
    notARowsReads(
      group.settings,
      ['columnGroups', index, 'settings'],
      'column group',
    ),
  ),
];
