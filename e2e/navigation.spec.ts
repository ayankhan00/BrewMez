import { expect, test } from '@playwright/test';
import { openTable, staffLogin } from './helpers';

test('staff and admin see the same product photo when choosing and editing a drink', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await staffLogin(page);
  await page.goto('/staff/new-order');
  await page.getByRole('combobox', { name: 'Choose a table' }).selectOption({ label: 'Table T4' });
  await expect(page.getByRole('heading', { name: /This order.*Table T4/ })).toBeVisible();
  await page.getByRole('searchbox', { name: 'Search menu items' }).fill('Cafe Latte');
  const latte = page.getByRole('button', { name: /^Cafe Latte/ });
  const photo = await latte.locator('img').getAttribute('src');
  expect(photo).toContain('cafe-latte');
  await latte.click();
  await expect(page.getByRole('dialog').locator('img')).toHaveAttribute('src', photo!);
  await page.getByRole('button', { name: /Add to cart/ }).click();
  await expect(page.locator('#review img')).toHaveAttribute('src', photo!);
  await page.goto('/admin/menu');
  await page.getByRole('searchbox', { name: 'Search all items' }).fill('Cafe Latte');
  const link = page.getByRole('link', { name: 'Cafe Latte', exact: true });
  await expect(link.locator('img')).toHaveAttribute('src', photo!);
  await link.click();
  await expect(page.locator('main img').first()).toHaveAttribute('src', photo!);
});

test('Pulse has a distinct working photo for every product in both menu layouts', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await openTable(page, 'T6');
  const photos = page.locator('.product-photo');
  await expect(photos).toHaveCount(76);
  const urls = await photos.evaluateAll(async nodes => Promise.all(nodes.map(async node => {
    if (!(node instanceof HTMLImageElement)) throw new Error('Unexpected illustration fallback');
    node.loading = 'eager';
    await node.decode();
    return node.currentSrc;
  })));
  expect(new Set(urls).size).toBe(76);
  await page.getByRole('button', { name: 'Show compact list' }).click();
  await expect(page.locator('.product-list img')).toHaveCount(76);
  await page.getByRole('button', { name: 'Show photo grid' }).click();
  await expect(page.locator('.product-grid img')).toHaveCount(76);
});

test('customer can find a drink, adjust quantity and see it on the menu', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await openTable(page, 'T5');
  await page.getByLabel('Jump to category').selectOption({ index: 2 });
  await expect(page.getByRole('navigation', { name: 'Categories' }).getByRole('button').nth(1))
    .toHaveAttribute('aria-current', 'true');
  await page.getByRole('searchbox').fill('Cafe Latte');
  const latte = page.getByRole('button', { name: /^Cafe Latte/ });
  await latte.click();
  await page.getByRole('button', { name: 'More', exact: true }).click();
  await page.getByRole('button', { name: /Add to cart/ }).click();
  await expect(latte).toContainText('2 in cart');
  await expect(page.getByRole('link', { name: 'View cart' })).toContainText('2 items');
});

test('narrow screens expose staff shortcuts and admin menu search', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await staffLogin(page);
  await page.getByLabel('Hide empty').check();
  await page.getByRole('link', { name: /\d+ Ready$/ }).click();
  await expect(page).toHaveURL(/#ready$/);
  await page.goto('/admin/today');
  await page.getByRole('combobox', { name: 'Admin screens' }).selectOption('/admin/menu');
  await page.getByRole('searchbox', { name: 'Search all items' }).fill('Cafe Latte');
  await expect(page.getByRole('link', { name: 'Cafe Latte', exact: true })).toBeVisible();
  await expect(page.getByLabel('Browse category')).toBeVisible();
});
