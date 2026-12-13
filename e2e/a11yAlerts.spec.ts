/**
 * Alerts in dark mode (#62): axe finds no WCAG A or AA violation, text
 * contrast included, in the dialogs that show an alert in the theme's
 * destructive colour, over the demo board: the dashboard editor with a
 * rule check that can't run. The import refusal's dialog and the error
 * screen are checked in both modes in `a11y.spec.ts`. The alerts shown
 * only when the device's storage fails (*Not saved*, *Not reset*, a
 * credential action's error) use the same token, which `theme.test.ts`
 * holds at 4.5:1 in both modes. One view per test (CONTRIBUTING).
 *
 * @module
 */
import { violations } from './axe';
import { openDemo } from './board';
import { expect, test } from './guard';

test.use({ colorScheme: 'dark' });

test("axe finds no violation in the editor showing a rule check's alert, in dark", async ({
  page,
}) => {
  await openDemo(page);
  await page.getByRole('button', { name: 'Edit dashboard' }).click();
  const editor = page.getByRole('dialog', { name: 'Edit dashboard' });
  await editor.getByRole('tab', { name: 'Sources' }).click();
  await editor.getByRole('button', { name: 'Customise' }).first().click();
  const keep = editor.getByRole('group', {
    name: 'GitHub (custom) keep rule',
    exact: true,
  });
  await keep.getByRole('button', { name: 'Add check' }).click();
  const path = keep.getByLabel('GitHub (custom) keep rule check 1 path');
  await path.fill('$.items[');
  await path.blur();
  await expect(editor.getByRole('alert')).toBeVisible();
  expect(await violations(page)).toEqual([]);
});
