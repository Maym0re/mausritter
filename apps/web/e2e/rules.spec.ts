import { expect, test } from '@playwright/test';

test('rules reference: public, searchable, and conditions cite the SRD', async ({ page }) => {
  await page.goto('/rules');
  await expect(page.getByRole('heading', { name: 'Rules reference' })).toBeVisible();

  await page.getByLabel('Search the rules').fill('encumbered');
  await page
    .getByRole('link', { name: /Encumbrance/ })
    .first()
    .click();
  await expect(page).toHaveURL(/\/rules\/inventory#encumbrance$/);
  await expect(page.locator('#encumbrance')).toContainText('Disadvantage');

  await page.goto('/rules/conditions');
  await expect(page.getByRole('heading', { name: 'Injured' })).toBeVisible();
  await expect(page.getByText('not part of the free SRD')).toBeVisible();
});
