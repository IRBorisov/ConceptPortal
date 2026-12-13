import { CstType } from '@rsconcept/domain/library';

import { authAdmin, authAnonymous } from './mocks/auth';
import {
  createCstMock,
  createRSFormMock,
  createRSModelMock,
  dataRSForms,
  dataRSModels,
  resetConceptMocks
} from './mocks/concepts';
import { expect, test } from './setup';

const scrollRange = (element: Element) => element.scrollHeight - element.clientHeight;

test.afterEach(() => {
  authAnonymous();
  resetConceptMocks();
});

test('short editor windows keep the lists and panels inside the main area', async ({ page }) => {
  authAdmin();
  const schema = createRSFormMock(701);
  schema.items = Array.from({ length: 32 }, (_, index) => createCstMock(index + 1, `X${index + 1}`, CstType.BASE));
  dataRSForms.set(schema.id, schema);
  dataRSModels.set(702, createRSModelMock(702, schema.id));
  await page.setViewportSize({ width: 1100, height: 320 });

  const main = page.getByRole('main');
  const list = page.locator('[data-tour="list-table"] .table-auto');
  for (const path of ['/rsforms/701?tab=1', '/models/702?tab=1', '/sandbox?tab=1']) {
    await page.goto(path);
    await expect(list.locator('tbody tr').first()).toBeVisible();
    await expect.poll(() => main.evaluate(scrollRange)).toBe(0);
    expect(await list.evaluate(scrollRange)).toBeGreaterThan(0);
  }

  await page.setViewportSize({ width: 1100, height: 260 });
  const sidebar = page.locator('.react-tabs__tab-panel--selected .table-auto');
  for (const path of ['/rsforms/701?tab=2', '/models/702?tab=4', '/models/702?tab=5', '/sandbox?tab=2']) {
    await page.goto(path);
    await expect(sidebar.locator('tbody tr').first()).toBeVisible();
    await expect.poll(() => main.evaluate(scrollRange)).toBe(0);
    expect(await sidebar.evaluate(scrollRange)).toBeGreaterThan(0);
    expect(
      await sidebar.evaluate(element => {
        return element.getBoundingClientRect().bottom - element.closest('main')!.getBoundingClientRect().bottom;
      })
    ).toBeLessThanOrEqual(0);
  }
});

test('portal and sandbox fit the header, content and one-line footer into the viewport', async ({ page }) => {
  authAnonymous();
  for (const path of ['/library', '/sandbox?tab=0']) {
    await page.goto(path);
    const footer = page.getByRole('contentinfo');
    await expect(footer.getByRole('link')).toHaveCount(3);
    await expect(footer.getByRole('link', { name: 'Библиотека' })).toBeVisible();
    for (const width of [1275, 640, 475, 390, 320]) {
      await page.setViewportSize({ width, height: 700 });
      await expect
        .poll(() =>
          page.evaluate(() => {
            const header = document.querySelector('nav')!;
            const main = document.querySelector('main')!.getBoundingClientRect();
            const footer = document.querySelector('footer')!;
            const links = footer.querySelector('nav')!.getBoundingClientRect();
            const copyright = footer.querySelector('p')!.getBoundingClientRect();
            return (
              document.documentElement.scrollWidth === innerWidth &&
              header.scrollWidth === header.clientWidth &&
              header.getBoundingClientRect().bottom === main.top &&
              main.bottom === footer.getBoundingClientRect().top &&
              footer.getBoundingClientRect().bottom === innerHeight &&
              links.right < copyright.left &&
              copyright.right <= innerWidth &&
              links.top <= copyright.top &&
              links.bottom >= copyright.bottom
            );
          })
        )
        .toBe(true);
    }
  }
});

test('the active section and available height follow navigation visibility', async ({ page }) => {
  await page.goto('/library');
  const nav = page.getByRole('navigation').first();
  await expect(nav.getByRole('button', { name: 'Библиотека' })).toHaveAttribute('aria-current', 'page');
  await nav.getByRole('button', { name: 'Скрыть навигацию' }).click();
  await expect(page.getByRole('contentinfo')).toBeHidden();
  await expect.poll(() => page.getByRole('main').evaluate(main => main.clientHeight)).toBe(page.viewportSize()!.height);
  await nav.getByRole('button', { name: 'Показать навигацию' }).click();
  await expect(page.getByRole('contentinfo')).toBeVisible();
  await nav.getByRole('button', { name: 'Справка' }).click();
  await expect(nav.getByRole('button', { name: 'Справка' })).toHaveAttribute('aria-current', 'page');
});

test('navigation and content move together and a second click reverses the transition', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/library');
  const toggle = page.getByRole('button', { name: 'Скрыть навигацию' });
  await expect(toggle).toBeVisible();
  const halfway = await toggle.evaluate(async button => {
    if (!(button instanceof HTMLButtonElement)) throw new Error('Missing navigation button');
    const main = document.querySelector('main')!;
    const footer = document.querySelector('footer')!;
    const bar = button.closest('nav')!.firstElementChild!;
    const initial = main.getBoundingClientRect();
    button.click();
    await new Promise(requestAnimationFrame);
    const transition = document
      .getAnimations()
      .find(
        animation => animation instanceof CSSTransition && animation.transitionProperty === '--navigation-progress'
      );
    if (!transition) throw new Error('Missing navigation transition');
    transition.pause();
    transition.currentTime = Number(transition.effect!.getTiming().duration) / 2;
    const rect = main.getBoundingClientRect();
    const gaps = [bar.getBoundingClientRect().bottom - rect.top, footer.getBoundingClientRect().top - rect.bottom];
    button.click();
    return { top: rect.top, initialTop: initial.top, gaps };
  });
  expect(halfway.top).toBeGreaterThan(0);
  expect(halfway.top).toBeLessThan(halfway.initialTop);
  for (const gap of halfway.gaps) expect(Math.abs(gap)).toBeLessThan(1);
  await expect(toggle).toBeVisible();
  await expect
    .poll(() => page.getByRole('main').evaluate(main => main.getBoundingClientRect().top))
    .toBe(halfway.initialTop);
});

test('the narrow editor picker uses the remaining space below its search field', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 700 });
  await page.goto('/sandbox?tab=2');
  await page.locator('#constituents_search_narrow').focus();
  await expect(page.getByRole('contentinfo')).toBeHidden();
  const picker = page.getByRole('dialog');
  await expect(picker).toBeVisible();
  await expect.poll(() => picker.evaluate(panel => panel.getBoundingClientRect().bottom)).toBe(700);
});

test('a long schema title shares the mobile header with the menu without covering the editor', async ({ page }) => {
  authAdmin();
  const title = 'Планирование производственных мощностей и распределение ресурсов предприятия';
  const schema = createRSFormMock(703, title);
  delete schema.version;
  schema.items = Array.from({ length: 32 }, (_, index) => createCstMock(index + 1, `X${index + 1}`, CstType.BASE));
  dataRSForms.set(schema.id, schema);
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/rsforms/703?tab=1');
  const nav = page.getByRole('navigation', { name: 'Навигация', exact: true });
  await expect(nav.getByText(title)).toBeVisible();
  await nav.getByRole('button', { name: 'Меню', exact: true }).click();
  await expect(nav.getByRole('button', { name: 'Библиотека' })).toBeVisible();
  await nav.getByRole('button', { name: 'Закрыть', exact: true }).click();
  await expect(nav.getByText(title)).toBeVisible();
  await expect(page.getByRole('main')).toBeVisible();
  for (const width of [320, 390, 768, 1280]) {
    await page.setViewportSize({ width, height: 640 });
    const search = await page.locator('[data-tour="list-search"]').boundingBox();
    const tools = await page.locator('[data-tour="list-toolbar"]').boundingBox();
    expect(search!.x + search!.width <= tools!.x || search!.y + search!.height <= tools!.y).toBe(true);
    expect(await page.getByRole('main').evaluate(scrollRange)).toBe(0);
    expect(await page.locator('[data-tour="list-table"] .table-auto').evaluate(scrollRange)).toBeGreaterThan(0);
  }
});
