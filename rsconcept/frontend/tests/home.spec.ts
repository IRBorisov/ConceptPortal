import { expect, test } from './setup';

test(
  'Home keeps the last theme selected before a view transition updates the page',
  { tag: '@cross-browser' },
  async ({ page }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    const themes = page.getByRole('group', { name: 'Тема оформления' });
    const light = themes.getByRole('button', { name: 'Тема: Светлая' });
    const dark = themes.getByRole('button', { name: 'Тема: Темная' });
    await expect(light).toHaveAttribute('aria-pressed', 'true');

    await themes.evaluate(group => {
      const updates: (() => void)[] = [];
      Object.defineProperty(document, 'startViewTransition', {
        value: (update: () => void) => updates.push(update)
      });
      const [lightButton, darkButton] = group.querySelectorAll('button');
      darkButton.click();
      lightButton.click();
      for (const update of updates) update();
    });

    await expect(light).toHaveAttribute('aria-pressed', 'true');
    await expect(dark).toHaveAttribute('aria-pressed', 'false');
    await expect(page.locator('html')).toHaveAttribute('data-color-scheme', 'light');
  }
);
