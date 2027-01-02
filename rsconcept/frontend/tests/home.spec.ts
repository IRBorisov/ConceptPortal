import { expect, test } from './setup';

test(
  'Home keeps the last theme selected before a view transition updates the page',
  { tag: '@cross-browser' },
  async ({ page }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    const theme = page.getByRole('button', { name: 'Переключение темы оформления' });
    await expect(page.locator('html')).toHaveAttribute('data-color-scheme', 'light');

    await theme.evaluate(button => {
      const updates: (() => void)[] = [];
      Object.defineProperty(document, 'startViewTransition', {
        value: (update: () => void) => updates.push(update)
      });
      const toggle = button as HTMLButtonElement;
      toggle.click();
      toggle.click();
      for (const update of updates) update();
    });

    await expect(page.locator('html')).toHaveAttribute('data-color-scheme', 'light');
  }
);
