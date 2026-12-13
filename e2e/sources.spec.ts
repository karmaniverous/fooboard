/**
 * The Sources tab's nested item keys (0.4.0 Design *Translation, the
 * consistency check and the Sources tab*; Decision 131.5), on the demo
 * board under the served CSP: *Customise* copies the built-in GitHub
 * rule with its `steps`, a nested key whose own keys preview over the
 * demo's raw steps; an item key switches to *Nested items* and back; a
 * nested key gains a key of its own.
 *
 * @module
 */
import type { Locator, Page } from '@playwright/test';

import { openDemo } from './board';
import { expect, test } from './guard';

/** The custom GitHub rule's editor, customised from the built-in. */
async function customGithub(page: Page): Promise<Locator> {
  await page.getByRole('button', { name: 'Edit dashboard' }).click();
  const editor = page.getByRole('dialog', { name: 'Edit dashboard' });
  await editor.getByRole('tab', { name: 'Sources' }).click();
  await editor.getByRole('button', { name: 'Customise' }).first().click();
  const rule = editor.getByRole('region', {
    name: 'Source rule GitHub (custom)',
  });
  if ((await rule.getByText(/^Item keys/).count()) === 0)
    await rule.getByRole('button', { name: /^GitHub \(custom\)/ }).click();
  return rule;
}

/** Choose `option` in the Choice labelled `label`. */
async function choose(
  page: Page,
  scope: Locator,
  label: string,
  option: string,
): Promise<void> {
  await scope.getByRole('combobox', { name: label }).click();
  await page.getByRole('option', { name: option }).click();
  await expect(page.getByRole('listbox')).toHaveCount(0);
}

test("the Sources tab edits a nested item key, copied with the built-in's steps", async ({
  page,
}) => {
  await openDemo(page);
  const rule = await customGithub(page);
  const items = rule.getByRole('region', { name: 'Item keys', exact: true });
  const steps = items.getByRole('region', { name: 'Item keys: steps' });
  await steps.getByRole('button', { name: /^steps/ }).click();
  await expect(steps.getByRole('combobox', { name: 'steps kind' })).toHaveText(
    /^Nested items/,
  );
  await expect(steps.getByLabel('steps items path')).toHaveValue('$.steps[*]');
  const own = steps.getByRole('region', { name: 'steps keys', exact: true });
  await expect(own.getByText('steps keys (7)')).toBeVisible();

  // A step key's translation previews over the demo's raw steps.
  await own.getByRole('button', { name: /^state/ }).click();
  await expect(own.getByText(/ of \d+ raw steps/).first()).toBeVisible();

  await own.getByRole('button', { name: 'Add key' }).click();
  await expect(own.getByText('steps keys (8)')).toBeVisible();

  // Another item key becomes nested items, then translated again.
  const name = items.getByRole('region', { name: 'Item keys: name' });
  await name.getByRole('button', { name: /^name/ }).click();
  await choose(page, name, 'name kind', 'Nested items');
  await expect(name.getByLabel('name items path')).toHaveValue('$.name[*]');
  await choose(page, name, 'name kind', 'Translated');
  await expect(
    name.getByRole('button', { name: 'Add translation' }),
  ).toBeVisible();
});
