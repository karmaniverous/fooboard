/**
 * The reader settings (0.4.0 Design *Reader options as settings*,
 * Decisions 115, 119 and 128–130; data model v9): four row-axis fields of
 * the settings object, each read by one source's rows. *Runs per repo*
 * and *Skip pull-request runs* say how much of a repo's run history a
 * GitHub row reads; *Jobs per branch* and the branch rule say which of an
 * Amplify app's branches a row reads, and how many jobs of each. They
 * replace the source rule's reader options, so changing one no longer
 * forks the source rule. Each is stored only where set; unset at every
 * level, the default here applies. Pure.
 *
 * @module
 */
import type { Provider } from '@/domain/config/providers';
import type { Rule } from '@/domain/rules/schema';

/** The fewest runs or jobs a reader may ask for. */
export const MIN_READ = 1;
/** The most runs a GitHub row may read per repo: five pages of
 * `GITHUB_PER_PAGE`, five requests per repo per poll. */
export const MAX_GITHUB_RUNS = 500;
/** The runs a GitHub row reads per repo unless set: one page, one
 * request per repo per poll. */
export const DEFAULT_GITHUB_RUNS = 100;
/** The most jobs an Amplify row may read per branch: one
 * `ListJobs` page at its largest. */
export const MAX_AMPLIFY_JOBS_PER_BRANCH = 100;
/** The jobs an Amplify row reads per branch unless set. */
export const DEFAULT_AMPLIFY_JOBS_PER_BRANCH = 20;
/** Whether a GitHub row skips pull-request runs unless set: a PR run
 * builds a merge commit no stage deploys. */
export const DEFAULT_SKIP_PULL_REQUESTS = true;

/** Each reader field and the source whose rows read it (Decision 129). */
export const READER_FIELDS = {
  runsPerRepo: 'github',
  skipPullRequests: 'github',
  jobsPerBranch: 'amplify',
  branchRule: 'amplify',
} as const satisfies Record<string, Provider>;

/** A reader field. */
export type ReaderField = keyof typeof READER_FIELDS;

/** Is `field` a reader field? */
export const isReaderField = (field: string): field is ReaderField =>
  Object.hasOwn(READER_FIELDS, field);

/** Each reader field's name, as the settings editor and problems say
 * it. */
export const READER_FIELD_NAMES: Record<ReaderField, string> = {
  runsPerRepo: 'Runs per repo',
  skipPullRequests: 'Skip pull-request runs',
  jobsPerBranch: 'Jobs per branch',
  branchRule: 'Branch rule',
};

/** What a GitHub row reads: how many runs, and whether it skips
 * pull-request runs. */
export interface GithubReading {
  runsPerRepo: number;
  skipPullRequests: boolean;
}

/** What an Amplify row reads: how many jobs per branch, and which
 * branches (a rule over one entry of Amplify's branch list). */
export interface AmplifyReading {
  jobsPerBranch: number;
  branchRule: Rule;
}

/** A GitHub reading as a key: rows with equal readings share candidates
 * (Decision 129). */
export const githubReadingKey = (r: GithubReading): string =>
  JSON.stringify([r.runsPerRepo, r.skipPullRequests]);

/** An Amplify reading as a key, structural in its branch rule (a rule is
 * an object, so equal rules must give equal keys whatever their
 * identity): rows with equal readings share one app read (Decision
 * 130.2). */
export const amplifyReadingKey = (r: AmplifyReading): string =>
  JSON.stringify([
    r.jobsPerBranch,
    r.branchRule.combine,
    r.branchRule.checks.map((c) => [
      c.path,
      c.operator,
      c.value,
      c.ignoreCase,
      c.quantifier,
      c.not,
    ]),
  ]);
