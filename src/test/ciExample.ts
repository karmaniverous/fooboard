/**
 * The 0.4.0 version file's `ci` example (Design, *Example: `ci` phases as
 * a status set*; Decisions 127, 129.6 and 130.1) as a synthetic status
 * set: a reusable `ci` workflow's phases read from its jobs and the steps
 * of `ci / Deploy`, thirteen rules in order (first match wins), with
 * their summaries and colours, and its two status-set badges (*scan
 * skipped*, *docs publish failed*). Board configuration, not shipped: fooboard
 * assumes nothing about job or step names, so this lives only with the
 * tests and the README example. Names are made up for the fixture.
 *
 * @module
 */
import { type StatusSet, StatusSetSchema } from '@/domain/config/statusSets';
import { BUILTIN_KEYS, keyPath, STATES } from '@/domain/model/keys';
import { all, any, check, exists, is, not } from '@/domain/model/ruleBuilders';
import type { Rule } from '@/domain/rules/schema';
import {
  PRESET_SUMMARY,
  PRESET_SUMMARY_IDS,
} from '@/domain/statuses/presetRules';

/** The check job that always runs, so a run reads *Checked* only once
 * its check jobs are listed. */
export const PACKAGE_CHECKS = 'ci / Package Checks';

/** The `ci` workflow's check jobs. */
export const CHECK_JOBS = [
  'ci / Detect',
  'ci / Scan',
  PACKAGE_CHECKS,
  'ci / Service Checks',
  'ci / Docs',
] as const;

/** The job that deploys, then tests. */
export const DEPLOY_JOB = 'ci / Deploy';

/** A job outside the phases: its state changes no status. */
export const PUBLISH_DOCS_JOB = 'ci / Publish Docs';

/** The check job whose marker step says its secret scan didn't finish. */
export const SCAN_JOB = 'ci / Scan';

/** Scan's marker step: it runs (and succeeds) only when the scan didn't
 * finish (`if: steps.secret-scan.outcome == 'failure'`; Decision 116). */
export const SCAN_MARKER_STEP = 'Secret scan warning';

/** `ci / Deploy`'s steps, in order: setup, the deploy steps
 * (`Superseded check` to `Post-deploy`), the test steps, then cleanup
 * (a `Post …` step) and GitHub's last step. */
export const DEPLOY_STEPS = {
  setup: 'Set up job',
  superseded: 'Superseded check',
  install: 'Install',
  deploy: 'Deploy',
  postDeploy: 'Post-deploy',
  awsEnv: 'AWS environment (deploy role)',
  awaitService: 'Await service',
  test: 'Test',
  postCheckout: 'Post Checkout',
  complete: 'Complete job',
} as const;

/** The test steps. */
const TEST_STEPS = [
  DEPLOY_STEPS.awsEnv,
  DEPLOY_STEPS.awaitService,
  DEPLOY_STEPS.test,
] as const;

/** `@.name` is one of `names` (a filter expression). */
const named = (names: readonly string[]): string =>
  `(${names.map((n) => `@.name == '${n}'`).join(' || ')})`;

/** `@.state` is one of `states` (a filter expression). */
const inState = (...states: string[]): string =>
  `(${states.map((s) => `@.state == '${s}'`).join(' || ')})`;

const S = STATES;
const CHECK = named(CHECK_JOBS);
const DEPLOY = named([DEPLOY_JOB]);
/** A step (or job) that started: running or ended after running. */
const STARTED = inState(S.running, S.succeeded, S.failed, S.cancelled);

/** The record has a job matching filter `job`. */
const job = (filter: string) => exists(`$.items[?${filter}]`);
/** `ci / Deploy` has a step matching filter `step`. */
const step = (filter: string) =>
  exists(`$.items[?${DEPLOY}].steps[?${filter}]`);
/** `ci / Deploy`'s step `name` is in one of `states`. */
const stepIs = (name: string, ...states: string[]) =>
  step(`@.name == '${name}' && ${inState(...states)}`);

const testStarted = step(`${named(TEST_STEPS)} && ${STARTED}`);
/** `ci / Deploy` failed, or any of its steps did (a `Post …` one too). */
const deployFailed = job(
  `${DEPLOY} && (@.state == '${S.failed}' || @.steps[?@.state == '${S.failed}'])`,
);
const deployRunning = job(`${DEPLOY} && @.state == '${S.running}'`);

/** The summary ids (the presets' shared summary statuses). */
const SUMMARY = PRESET_SUMMARY_IDS;

/** A cell status, in the example's order. */
const status = (
  id: string,
  name: string,
  color: string,
  of: (typeof SUMMARY)[keyof typeof SUMMARY],
  rule: Rule,
  outlined = false,
) => ({ id, name, color, summary: of, rule, outlined });

/** The example's statuses, by id, in order. */
export const CI_STATUSES = {
  checksFailed: 'checks-failed',
  cancelled: 'cancelled',
  deployFailed: 'deploy-failed',
  testsFailed: 'tests-failed',
  testing: 'testing',
  deploying: 'deploying',
  checking: 'checking',
  tested: 'tested',
  testsSkipped: 'tests-skipped',
  deployed: 'deployed',
  deploySkipped: 'deploy-skipped',
  checked: 'checked',
  queued: 'queued',
} as const;

/** The example's status-set badges, by id. */
export const CI_BADGES = {
  scanSkipped: 'scan-skipped',
  docsPublishFailed: 'docs-publish-failed',
} as const;

const I = CI_STATUSES;

/** The example's status set. */
export const ciStatusSet: StatusSet = StatusSetSchema.parse({
  id: 'ci-phases',
  name: 'ci phases',
  provider: 'github',
  // Every job that isn't skipped, plus `ci / Deploy` always.
  items: any(
    not(is(keyPath(BUILTIN_KEYS.state), S.skipped)),
    is(keyPath(BUILTIN_KEYS.name), DEPLOY_JOB),
  ),
  summary: PRESET_SUMMARY,
  cell: [
    status(
      I.checksFailed,
      'Checks Failed',
      '#892122',
      SUMMARY.failing,
      all(job(`${CHECK} && @.state == '${S.failed}'`)),
    ),
    status(
      I.cancelled,
      'Cancelled',
      '#475569',
      SUMMARY.cancelled,
      any(
        job(`(${CHECK} || ${DEPLOY}) && @.state == '${S.cancelled}'`),
        step(`@.state == '${S.cancelled}'`),
        stepIs(DEPLOY_STEPS.superseded, S.failed),
      ),
    ),
    status(
      I.deployFailed,
      'Deploy Failed',
      '#cc3336',
      SUMMARY.failing,
      all(deployFailed, not(testStarted)),
    ),
    status(
      I.testsFailed,
      'Tests Failed',
      '#e97871',
      SUMMARY.failing,
      all(deployFailed, testStarted),
    ),
    status(
      I.testing,
      'Testing',
      '#18692e',
      SUMMARY.running,
      // `Test` absent, queued or running; or skipped while the job still
      // runs (a cancel between test steps skips the rest, Jason's
      // decision on PR #91).
      all(
        testStarted,
        not(stepIs(DEPLOY_STEPS.test, S.succeeded, S.failed, S.cancelled)),
        not(
          job(
            `${DEPLOY} && @.state != '${S.running}' && @.steps[?@.name == '${DEPLOY_STEPS.test}' && @.state == '${S.skipped}']`,
          ),
        ),
      ),
    ),
    status(
      I.deploying,
      'Deploying',
      '#026565',
      SUMMARY.running,
      all(deployRunning, not(stepIs(DEPLOY_STEPS.postDeploy, S.succeeded))),
    ),
    status(
      I.checking,
      'Checking',
      '#29579a',
      SUMMARY.running,
      all(job(`${CHECK} && ${inState(S.queued, S.running)}`)),
    ),
    status(
      I.tested,
      'Tested',
      '#479b57',
      SUMMARY.ok,
      all(stepIs(DEPLOY_STEPS.test, S.succeeded)),
    ),
    status(
      I.testsSkipped,
      'Tests Skipped',
      '#479b57',
      SUMMARY.ok,
      all(
        stepIs(DEPLOY_STEPS.test, S.skipped),
        stepIs(DEPLOY_STEPS.deploy, S.succeeded),
        not(deployRunning),
      ),
    ),
    status(
      I.deployed,
      'Deployed',
      '#009a9a',
      SUMMARY.running,
      all(stepIs(DEPLOY_STEPS.postDeploy, S.succeeded)),
    ),
    status(
      I.deploySkipped,
      'Deploy Skipped',
      '#009a9a',
      SUMMARY.ok,
      any(
        job(`${DEPLOY} && @.state == '${S.skipped}'`),
        stepIs(DEPLOY_STEPS.deploy, S.skipped),
      ),
    ),
    status(
      I.checked,
      'Checked',
      '#5286d3',
      SUMMARY.running,
      all(
        not(
          job(
            `${CHECK} && @.state != '${S.succeeded}' && @.state != '${S.skipped}'`,
          ),
        ),
        job(`@.name == '${PACKAGE_CHECKS}' && @.state == '${S.succeeded}'`),
      ),
    ),
    status(
      I.queued,
      'Queued',
      '#e2e8f0',
      SUMMARY.running,
      all(exists('$.items[*]')),
      true,
    ),
  ],
  badges: [
    {
      id: CI_BADGES.scanSkipped,
      name: 'scan skipped',
      color: '#b45309',
      icon: 'shield-off',
      rule: all(
        job(
          `@.name == '${SCAN_JOB}' && @.steps[?@.name == '${SCAN_MARKER_STEP}' && @.state == '${S.succeeded}']`,
        ),
      ),
    },
    {
      id: CI_BADGES.docsPublishFailed,
      name: 'docs publish failed',
      color: '#cc3336',
      icon: 'octagon-alert',
      rule: all(
        job(`@.name == '${PUBLISH_DOCS_JOB}' && @.state == '${S.failed}'`),
      ),
    },
  ],
});

/** The row group's item rule: only `ci` jobs count. */
export const ciItemRule: Rule = all(
  check({ path: keyPath(BUILTIN_KEYS.name), value: 'ci / *' }),
);
