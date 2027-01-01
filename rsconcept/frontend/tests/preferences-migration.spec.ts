import { expect, test } from './setup';

test('legacy preferences migrate once and keep language and theme on startup', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', msg => {
    if (msg.text().includes("couldn't be migrated")) errors.push(msg.text());
  });
  await page.addInitScript(() => {
    localStorage.setItem(
      'portal.preferences',
      JSON.stringify({ version: 5, state: { locale: 'fr', darkMode: true, libraryPagination: 25 } })
    );
  });
  await page.goto('/library');
  await expect
    .poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('portal.preferences') ?? '{}') as unknown))
    .toMatchObject({
      version: 7,
      state: { locale: 'fr', darkMode: true, libraryPagination: 25, disableCache: false }
    });
  await expect(page.locator('html')).toHaveClass(/dark/);
  expect(errors).toEqual([]);
});
