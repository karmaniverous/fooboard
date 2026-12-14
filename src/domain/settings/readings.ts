/**
 * What a row reads (0.4.0 Design *Reader options as settings*, Decision
 * 119): its reader settings resolved at the row, its row group, the
 * dashboard or the built-in default. Columns and cells never hold them
 * (a row's reads serve all its cells), so the row's own lattice is the
 * whole answer. Pure.
 *
 * @module
 */
import type { Dashboard } from '@/domain/config/dashboard';
import type { Row } from '@/domain/config/row';

import type { AmplifyReading, GithubReading } from './reader';
import { rowSetting } from './resolve';

/** What GitHub row `row` reads. */
export const githubReadingOf = (
  d: Dashboard,
  row: Pick<Row, 'id' | 'type'>,
): GithubReading => ({
  runsPerRepo: rowSetting(d, row, 'runsPerRepo').value,
  skipPullRequests: rowSetting(d, row, 'skipPullRequests').value,
});

/** What Amplify row `row` reads. */
export const amplifyReadingOf = (
  d: Dashboard,
  row: Pick<Row, 'id' | 'type'>,
): AmplifyReading => ({
  jobsPerBranch: rowSetting(d, row, 'jobsPerBranch').value,
  branchRule: rowSetting(d, row, 'branchRule').value,
});
