/**
 * Badges on the demo board under the served CSP (0.4.0, Verification
 * [D3]; Decision 131.5): *notifications* / *Staging* shows its
 * status-set badge (*cache miss*, from a marker step) beside its
 * built-in *behind* badge, the chip not focusable and its name in the
 * cell's; the legend's *Badges* section lists the built-in badges and
 * the set's; the Statuses editor adds, edits, orders and deletes a
 * set's badges.
 *
 * @module
 */
import type { Page } from '@playwright/test';

import { openDemo } from './board';
import { expect, test } from './guard';

/** Choose `option` in the Choice labelled `label`. */
async function choose(page: Page, label: string, option: string) {
  await page.getByRole('combobox', { name: label }).click();
  await page.getByRole('option', { name: option }).click();
  await expect(page.getByRole('listbox')).toHaveCount(0);
}

test('a status-set badge shows beside a built-in badge on the demo board', async ({
  page,
}) => {
  await openDemo(page);
  const cell = page.getByRole('gridcell').filter({
    has: page.getByRole('link', { name: /behind its source, cache miss/ }),
  });
  await expect(cell).toHaveCount(1);
  // The built-in badge is a link of its own; the status-set chip isn't.
  await expect(
    cell.getByRole('link', { name: /^\d+ commits? behind its source$/ }),
  ).toBeVisible();
  await expect(cell.locator('svg')).toHaveCount(1);
  await expect(cell.locator('svg')).toBeVisible();
});

test("the legend's Badges section lists the built-in badges, then each set's", async ({
  page,
}) => {
  await openDemo(page);
  await page.getByRole('button', { name: 'Legend' }).click();
  const badges = page.getByRole('region', { name: 'Badges' });
  const builtIn = badges.getByRole('list', { name: 'Built-in badges' });
  await expect(builtIn.getByRole('listitem')).toHaveText([
    /behind/,
    /diverged/,
  ]);
  await expect(
    badges.getByRole('list', { name: 'Notifications badges' }),
  ).toContainText('cache miss');
});

test("the Statuses editor adds, edits, orders and deletes a set's badges", async ({
  page,
}) => {
  await openDemo(page);
  await page.getByRole('button', { name: 'Edit dashboard' }).click();
  const editor = page.getByRole('dialog', { name: 'Edit dashboard' });
  await editor.getByRole('tab', { name: 'Statuses' }).click();
  const set = editor.getByRole('region', { name: 'Status set Notifications' });
  if ((await set.getByLabel('Status set name').count()) === 0)
    await set.getByRole('button', { name: /^Notifications/ }).click();

  await set.getByRole('button', { name: 'Add badge' }).click();
  const name = set.getByLabel('Badge 2 name');
  await name.fill('slow deploy');
  await name.blur();
  await choose(page, 'slow deploy icon', 'clock');
  await expect(
    set.getByRole('region', { name: 'Badge slow deploy' }),
  ).toBeVisible();

  await set
    .getByRole('button', { name: 'Move slow deploy up', exact: true })
    .click();
  await expect(set.getByRole('region', { name: /^Badge / })).toHaveText([
    /slow deploy/,
    /cache miss/,
  ]);
  await set
    .getByRole('button', { name: 'Delete slow deploy', exact: true })
    .click();
  await expect(set.getByRole('region', { name: /^Badge / })).toHaveText([
    /cache miss/,
  ]);
});
