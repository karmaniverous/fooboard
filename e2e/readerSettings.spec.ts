/**
 * The reader settings in the settings editor (0.4.0 Design *Reader
 * options as settings*, Decisions 119 and 131.5), on the demo board under
 * the served CSP: the dashboard's settings offer *Runs per repo* with its
 * request cost, *Skip pull-request runs*, *Jobs per branch* and the
 * branch rule, and a typed *Runs per repo* sets it, its cost following;
 * a row group's popup offers them; a stage's and a cell's offer none; the
 * Sources tab has no reader options and its note opens the dashboard's.
 *
 * @module
 */
import type { Page } from '@playwright/test';

import { MIN_TEST_TIMEOUT_MS } from '../src/test/timeouts';
import { firstCell, openDemo } from './board';
import { expect, test } from './guard';

/** The four reader settings' names, as their entries show them. */
const READER_FIELDS = [
  'Runs per repo',
  'Skip pull-request runs',
  'Jobs per branch',
  'Branch rule',
];

/** The editor's panel, opened on its General tab. */
async function openEditor(page: Page) {
  await page.getByRole('button', { name: 'Edit dashboard' }).click();
  return page.getByRole('dialog', { name: 'Edit dashboard' });
}

test('the dashboard settings set the reader settings, with the request cost', async ({
  page,
}) => {
  test.setTimeout(2 * MIN_TEST_TIMEOUT_MS);
  await openDemo(page);
  const editor = await openEditor(page);
  await editor.getByRole('button', { name: /^Settings/ }).click();
  for (const field of READER_FIELDS)
    await expect(editor.getByText(field, { exact: true })).toBeVisible();
  const runs = editor.getByRole('textbox', {
    name: /^Runs per repo for Dashboard /,
  });
  await expect(editor.getByText('1 request per repo per poll')).toBeVisible();
  await runs.fill('250');
  await runs.press('Enter');
  await runs.blur();
  await expect(editor.getByText('3 requests per repo per poll')).toBeVisible();
  await expect(runs).toHaveValue('250');
});

test("a row group's popup offers the reader settings; a stage's and a cell's don't", async ({
  page,
}) => {
  await openDemo(page);
  await page
    .getByRole('button', { name: 'Settings for row group Services' })
    .click();
  const group = page.getByRole('dialog', {
    name: 'Row group settings: Services',
  });
  await expect(group.getByText('Runs per repo', { exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await page
    .getByRole('button', { name: /^Settings for stage / })
    .first()
    .click();
  const stage = page.getByRole('dialog', { name: /^Stage settings:/ });
  await expect(stage.getByText('AWS key', { exact: true })).toBeVisible();
  for (const field of READER_FIELDS)
    await expect(stage.getByText(field, { exact: true })).toHaveCount(0);
  await page.keyboard.press('Escape');
  // The popup closes before the cell's comma can open another.
  await expect(page.getByRole('dialog')).toHaveCount(0);

  const cell = firstCell(page);
  await cell.focus();
  await page.keyboard.press(',');
  const popup = page.getByRole('dialog', { name: /^Cell settings:/ });
  await expect(popup).toBeVisible();
  for (const field of READER_FIELDS)
    await expect(popup.getByText(field, { exact: true })).toHaveCount(0);
});

test("the Sources tab has no reader options, and its note opens the dashboard's", async ({
  page,
}) => {
  await openDemo(page);
  const editor = await openEditor(page);
  await editor.getByRole('tab', { name: 'Sources' }).click();
  await editor.getByRole('button', { name: 'Customise' }).first().click();
  await expect(editor.getByText('What to read')).toHaveCount(0);
  await expect(editor.getByLabel('Runs per repo')).toHaveCount(0);
  await editor
    .getByRole('button', { name: "Open the dashboard's reader settings" })
    .click();
  await expect(editor.getByRole('tab', { name: 'General' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(
    editor.getByRole('textbox', { name: /^Runs per repo for Dashboard / }),
  ).toBeVisible();
});
