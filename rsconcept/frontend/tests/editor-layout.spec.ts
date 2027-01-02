import { CstType } from '@rsconcept/domain/library';

import { createCstMock, createOssMock, createRSFormMock, createRSModelMock } from './mocks/concepts';
import { expect, test } from './setup';

const scrollRange = (element: Element) => element.scrollHeight - element.clientHeight;

test('selecting rows keeps the counter and search field in place', async ({ page, api }) => {
  api.authAdmin();
  const schema = createRSFormMock(724);
  schema.items = Array.from({ length: 23 }, (_, i) => createCstMock(i + 1, `X${i + 1}`, CstType.BASE));
  api.dataRSForms.set(schema.id, schema);
  api.dataRSModels.set(725, createRSModelMock(725, schema.id));

  for (const path of ['/rsforms/724?tab=1', '/models/725?tab=1']) {
    await page.goto(path);
    const counter = page.locator('[data-tour="list-selection"]');
    const search = page.locator('#constituents_search');
    await expect(counter).toHaveText('Выбраны 0 из 23');
    await page.evaluate(() => document.fonts.ready);
    const width = await counter.evaluate(el => el.getBoundingClientRect().width);
    const left = await search.evaluate(el => el.getBoundingClientRect().left);
    const table = page.locator('[data-tour="list-table"]');
    await table.locator('tbody tr').first().locator('td button').first().click();
    await expect(counter).toHaveText('Выбраны 1 из 23');
    expect(await counter.evaluate(el => el.getBoundingClientRect().width)).toBe(width);
    await table.getByRole('columnheader').first().getByRole('button').click();
    await expect(counter).toHaveText('Выбраны 23 из 23');
    expect(await counter.evaluate(el => el.getBoundingClientRect().width)).toBe(width);
    expect(await search.evaluate(el => el.getBoundingClientRect().left)).toBe(left);
  }
});

test('Tab moves directly between the term and formal definition across editors', async ({ page, api }) => {
  api.authAdmin();
  const schema = createRSFormMock(705);
  schema.items = [createCstMock(1, 'D1', CstType.TERM, '40+')];
  api.dataRSForms.set(schema.id, schema);
  api.dataRSModels.set(706, createRSModelMock(706, schema.id));

  const term = page.locator('#cst_term .cm-content');
  const expression = page.locator('#cst_expression .cm-content');
  const definition = page.locator('#cst_definition .cm-content');
  for (const path of [
    '/rsforms/705?tab=2&active=1',
    '/models/706?tab=4&active=1',
    '/sandbox?tab=2&active=27852',
    '/sandbox?tab=4&active=27852'
  ]) {
    await page.goto(path);
    await term.press('Tab');
    await expect(expression).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(term).toBeFocused();
    await expression.press('Tab');
    await expect(definition).toBeFocused();
  }
});

test('the evaluator skips typification and calculation status in the tab order', async ({ page }) => {
  await page.goto('/sandbox?tab=5');
  const evaluator = page.locator('[data-tour="model-evaluator-form"]');
  await evaluator.focus();
  await page.keyboard.press('Tab');
  await expect(evaluator.locator('.cm-content')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(evaluator.locator(':focus')).toHaveCount(0);
});

test(
  'short editor windows keep the lists and panels inside the main area',
  { tag: '@cross-browser' },
  async ({ page, api }) => {
    api.authAdmin();
    const schema = createRSFormMock(701);
    schema.items = Array.from({ length: 32 }, (_, index) => createCstMock(index + 1, `X${index + 1}`, CstType.BASE));
    api.dataRSForms.set(schema.id, schema);
    api.dataRSModels.set(702, createRSModelMock(702, schema.id));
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
  }
);

test(
  'portal and sandbox fit the header, content and one-line footer into the viewport',
  { tag: '@cross-browser' },
  async ({ page, api }) => {
    api.authAnonymous();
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
              const copyright = footer.querySelector('p')!;
              const copyrightBox = copyright.getBoundingClientRect();
              return (
                document.documentElement.scrollWidth === innerWidth &&
                header.scrollWidth === header.clientWidth &&
                header.getBoundingClientRect().bottom === main.top &&
                main.bottom === footer.getBoundingClientRect().top &&
                footer.getBoundingClientRect().bottom === innerHeight &&
                (copyright.offsetParent === null ||
                  (links.right < copyrightBox.left &&
                    copyrightBox.right <= innerWidth &&
                    links.top <= copyrightBox.top &&
                    links.bottom >= copyrightBox.bottom))
              );
            })
          )
          .toBe(true);
      }
    }
  }
);

test(
  'the active section and available height follow navigation visibility',
  { tag: '@cross-browser' },
  async ({ page }) => {
    await page.goto('/library');
    const nav = page.getByRole('navigation').first();
    await expect(nav.getByRole('button', { name: 'Библиотека' })).toHaveAttribute('aria-current', 'page');
    await nav.getByRole('button', { name: 'Скрыть навигацию' }).click();
    await expect(page.getByRole('contentinfo')).toBeHidden();
    await expect
      .poll(() => page.getByRole('main').evaluate(main => main.clientHeight))
      .toBe(page.viewportSize()!.height);
    await nav.getByRole('button', { name: 'Показать навигацию' }).click();
    await expect(page.getByRole('contentinfo')).toBeVisible();
    await nav.getByRole('button', { name: 'Руководства' }).click();
    await expect(nav.getByRole('button', { name: 'Руководства' })).toHaveAttribute('aria-current', 'page');
  }
);

test(
  'navigation and content move together and a second click reverses the transition',
  { tag: '@cross-browser' },
  async ({ page }) => {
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
  }
);

test(
  'the narrow editor picker uses the remaining space below its search field',
  { tag: '@cross-browser' },
  async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 700 });
    await page.goto('/sandbox?tab=2');
    await page.locator('#constituents_search_narrow').focus();
    await expect(page.getByRole('contentinfo')).toBeHidden();
    const picker = page.getByRole('dialog');
    await expect(picker).toBeVisible();
    for (const size of [
      { width: 390, height: 700 },
      { width: 720, height: 240 }
    ]) {
      await page.setViewportSize(size);
      await expect.poll(() => picker.evaluate(panel => panel.getBoundingClientRect().bottom)).toBe(size.height);
      await expect(picker).toBeVisible();
    }
  }
);

test(
  'the picker follows its search field when opened during navigation collapse',
  { tag: '@cross-browser' },
  async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.setViewportSize({ width: 720, height: 480 });
    await page.goto('/sandbox?tab=2');
    const search = page.locator('#constituents_search_narrow');
    await expect(search).toBeVisible();
    const resetIcon = page.getByRole('button', { name: 'Сбросить фильтр', exact: true }).locator('svg');
    const heading = page.locator('[data-tour="concept-form"] h2');
    await expect(heading).toBeVisible();
    expect((await resetIcon.boundingBox())!.x).toBe((await heading.boundingBox())!.x);
    await page.getByRole('button', { name: 'Скрыть навигацию' }).click();
    await search.focus();
    const picker = page.getByRole('dialog');
    await expect(picker).toBeVisible();
    await expect.poll(() => page.getByRole('main').evaluate(el => el.getBoundingClientRect().top)).toBe(0);
    await expect
      .poll(async () => {
        const field = await search.boundingBox();
        const panel = await picker.boundingBox();
        return panel!.y - field!.y - field!.height;
      })
      .toBeLessThan(15);
    await expect.poll(() => picker.evaluate(panel => panel.getBoundingClientRect().bottom)).toBe(480);
  }
);

test(
  'a long schema title shares the mobile header with the menu without covering the editor',
  { tag: '@cross-browser' },
  async ({ page, api }) => {
    api.authAdmin();
    const title = 'Планирование производственных мощностей и распределение ресурсов предприятия';
    const schema = createRSFormMock(703, title);
    delete schema.version;
    schema.items = Array.from({ length: 32 }, (_, index) => createCstMock(index + 1, `X${index + 1}`, CstType.BASE));
    api.dataRSForms.set(schema.id, schema);
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto('/rsforms/703?tab=1');
    const nav = page.getByRole('navigation', { name: 'Навигация', exact: true });
    await expect(nav.getByText(title)).toBeVisible();
    await nav.getByRole('button', { name: 'Меню', exact: true }).click();
    await expect(nav.getByRole('button', { name: 'Библиотека' })).toBeVisible();
    await nav.getByRole('button', { name: 'Закрыть', exact: true }).click();
    await expect(nav.getByText(title)).toBeVisible();
    const menu = nav.getByRole('button', { name: 'Меню', exact: true });
    const create = nav.getByRole('button', { name: 'Создать', exact: true });
    await menu.click();
    await create.click();
    await nav.getByRole('button', { name: 'Закрыть', exact: true }).click();
    await menu.click();
    await expect(create).toHaveAttribute('aria-expanded', 'false');
    await create.click();
    await nav.getByRole('button', { name: 'Пользователь', exact: true }).click();
    await expect(create).toHaveAttribute('aria-expanded', 'false');
    await page.mouse.click(10, 400);
    await expect(menu).toBeVisible();
    await menu.press('Enter');
    await create.press('Enter');
    await expect(create).toHaveAttribute('aria-expanded', 'true');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Escape');
    await expect(create).toBeFocused();
    await expect(create).toHaveAttribute('aria-expanded', 'false');
    await page.keyboard.press('Escape');
    await expect(menu).toBeFocused();
    await expect(page.getByRole('main')).toBeVisible();
    const repair = page.getByRole('button', { name: 'Связать понятия' });
    await expect(repair).toBeVisible();
    for (const width of [320, 390, 768, 1024, 1280]) {
      await page.setViewportSize({ width, height: 640 });
      const search = await page.locator('[data-tour="list-search"]').boundingBox();
      const tools = await page.locator('[data-tour="list-toolbar"]').boundingBox();
      expect(search!.x + search!.width <= tools!.x || search!.y + search!.height <= tools!.y).toBe(true);
      await expect(repair).toBeInViewport();
      await expect(
        page.locator('[data-tour="list-toolbar"]').getByRole('button', { name: 'Связать понятия' })
      ).toHaveCount(1);
      expect(await page.getByRole('main').evaluate(scrollRange)).toBe(0);
      expect(await page.locator('[data-tour="list-table"] .table-auto').evaluate(scrollRange)).toBeGreaterThan(0);
    }
  }
);

test(
  'footer navigation protects unsaved changes to the schema passport',
  { tag: '@cross-browser' },
  async ({ page, api }) => {
    api.authAdmin();
    api.dataRSForms.set(704, createRSFormMock(704));
    await page.goto('/rsforms/704');
    const alias = page.locator('#schema_alias');
    await alias.fill('KS_EDIT');
    const footer = page.getByRole('contentinfo');
    const dialog = page.getByRole('dialog');
    await footer.getByRole('link', { name: 'Библиотека' }).click();
    await dialog.getByRole('button', { name: 'Назад', exact: true }).click();
    await expect(alias).toHaveValue('KS_EDIT');
    await footer.getByRole('link', { name: 'Руководства' }).focus();
    await page.keyboard.press('Enter');
    await dialog.getByRole('button', { name: 'Сбросить', exact: true }).click();
    await expect(page).toHaveURL(/\/manuals$/);
  }
);

test(
  'the floating navigation toggle leaves library actions accessible',
  { tag: '@cross-browser' },
  async ({ page }) => {
    await page.setViewportSize({ width: 700, height: 640 });
    await page.goto('/library');
    await page.getByRole('button', { name: 'Скрыть навигацию' }).click();
    const main = page.getByRole('main');
    await expect.poll(() => main.evaluate(el => el.getBoundingClientRect().top)).toBe(0);
    async function checkLibraryActions() {
      await main.getByRole('button', { name: 'Экспорт', exact: true }).click();
      await expect(main.locator('.cc-dropdown.open').getByText('CSV', { exact: true })).toBeVisible();
      await main.getByRole('button', { name: 'Проводник', exact: true }).click();
      await main.getByRole('button', { name: 'Закрыть', exact: true }).click();
    }

    await checkLibraryActions();
    const toggle = page.getByRole('button', { name: 'Показать навигацию' });
    await expect(toggle).toBeVisible();
    await page.setViewportSize({ width: 320, height: 640 });
    await expect(toggle).toBeHidden();
    await expect(page.getByRole('contentinfo')).toBeVisible();
    await checkLibraryActions();
  }
);

test('OSS panel slides without moving the graph toolbar or tabs', { tag: '@cross-browser' }, async ({ page, api }) => {
  api.authAdmin();
  api.dataOss.set(745, createOssMock(745));
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/oss/745?tab=1');
  const toggle = page.locator('[data-tour="oss-sidebar-toggle"]');
  await expect(toggle).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  for (const width of [1448, 800, 390]) {
    await page.setViewportSize({ width, height: 760 });
    const motion = await toggle.evaluate(async button => {
      if (!(button instanceof HTMLButtonElement)) throw new Error('Missing panel toggle');
      const panel = document.querySelector('aside')!;
      const canvas = document.querySelector('[data-tour="oss-graph-canvas"]')!;
      const tabs = document.querySelector('[role="tablist"]')!;
      const mobile = window.innerWidth < 768;
      function measure() {
        const bounds = panel.getBoundingClientRect();
        const graph = canvas.getBoundingClientRect();
        return {
          edge: mobile ? bounds.top : bounds.left,
          gap: mobile ? bounds.top - graph.bottom : bounds.left - graph.right,
          toggle: button.getBoundingClientRect().left,
          tabs: tabs.getBoundingClientRect().left
        };
      }
      const before = measure();
      const frames = [];
      for (let i = 0; i < 2; i++) {
        button.click();
        await new Promise(requestAnimationFrame);
        const slide = document
          .getAnimations()
          .find(
            animation => animation instanceof CSSTransition && animation.transitionProperty === '--oss-panel-progress'
          );
        if (!slide) throw new Error('Missing panel transition');
        slide.pause();
        slide.currentTime = Number(slide.effect!.getTiming().duration) / 2;
        frames.push(measure());
        slide.finish();
        frames.push(measure());
      }
      return { before, frames };
    });
    const [closing, closed, opening, opened] = motion.frames;
    for (const step of [closing, opening]) {
      expect(step.edge).toBeGreaterThan(motion.before.edge);
      expect(step.edge).toBeLessThan(closed.edge);
    }
    expect(opened.edge).toBeCloseTo(motion.before.edge);
    for (const frame of motion.frames) {
      expect(Math.abs(frame.gap)).toBeLessThan(1);
      expect(frame.toggle).toBe(motion.before.toggle);
      expect(frame.tabs).toBe(motion.before.tabs);
    }
  }
});

test('the OSS panel can be closed with navigation hidden', { tag: '@cross-browser' }, async ({ page, api }) => {
  api.authAdmin();
  api.dataOss.set(705, createOssMock(705));
  await page.goto('/oss/705?tab=1');
  const close = page.locator('aside').getByRole('button', { name: 'Закрыть', exact: true });
  await expect(close).toBeVisible();
  await page.getByRole('button', { name: 'Скрыть навигацию' }).click();
  await expect.poll(() => page.getByRole('main').evaluate(el => el.getBoundingClientRect().top)).toBe(0);
  await close.click();
  await expect(close).not.toBeInViewport();
  await expect(page.getByRole('button', { name: 'Показать навигацию' })).toBeVisible();
});

test(
  'structure planner keeps the projection, term and close button visible',
  { tag: '@cross-browser' },
  async ({ page, api }) => {
    api.authAdmin();
    const schema = createRSFormMock(703);
    const term = 'Количество экземпляров элементов обычного множества в мультимножестве '.repeat(3);
    schema.items = [
      createCstMock(1, 'X1', CstType.BASE),
      createCstMock(2, 'S1', CstType.STRUCTURED, 'ℬ(X1×X1)'),
      { ...createCstMock(3, 'D1', CstType.TERM, 'Pr1(S1)'), term_raw: term, term_resolved: term }
    ];
    api.dataRSForms.set(schema.id, schema);
    await page.goto('/rsforms/703?tab=2&active=2');
    await page.locator('[data-tour="concept-structure"]').click();
    const dialog = page.getByRole('dialog');
    await dialog.locator('.react-flow__node').getByText('D1').click();
    const panel = dialog.locator('[data-tour="structure-planner-panel"]');
    const projection = panel.getByText('Pr1(S1)', { exact: true });
    await expect(projection).toBeVisible();
    const close = dialog.getByRole('button', { name: 'Закрыть' });
    const content = dialog
      .locator(':scope > div')
      .filter({ has: page.locator('[data-tour="structure-planner-panel"]') });
    for (const width of [1440, 980, 768, 390]) {
      await page.setViewportSize({ width, height: 720 });
      await expect(panel.locator('.cm-content')).toContainText(term.trim());
      expect(await content.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
      await expect(dialog.locator('.react-flow__node').getByText('D1')).toBeInViewport({ ratio: 1 });
      await expect(dialog.getByText('Pr2', { exact: true })).toBeInViewport({ ratio: 1 });
      expect(await projection.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
      await close.click({ trial: true });
    }
    await close.click();
    await expect(dialog).toBeHidden();
  }
);

test('parse tree expressions leave room for the close button in both modes', async ({ page, api }) => {
  api.authAdmin();
  const schema = createRSFormMock(704);
  const expression = 'X1∪'.repeat(19) + 'X1';
  schema.items = [createCstMock(1, 'X1', CstType.BASE), createCstMock(2, 'D1', CstType.TERM, expression)];
  api.dataRSForms.set(schema.id, schema);
  await page.goto('/rsforms/704?tab=2&active=2');
  const dialog = page.getByRole('dialog');
  for (const flat of [false, true]) {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.getByRole('button', { name: /Просмотр дерева разбора/ }).click({ modifiers: flat ? ['Control'] : [] });
    const label = dialog.locator('[data-tour="ast-expression"]');
    await expect(label).toBeVisible();
    await page.setViewportSize({ width: 390, height: 720 });
    const close = dialog.getByRole('button', { name: 'Закрыть' }).first();
    expect(await label.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
    const bounds = (await label.boundingBox())!;
    expect(bounds.x + bounds.width).toBeLessThan((await close.boundingBox())!.x);
    await close.click();
    await expect(dialog).toBeHidden();
  }
});

test('relation dialog restores focus after preview and cancellation', async ({ page, api }) => {
  api.authAdmin();
  const schema = createRSFormMock(734);
  delete schema.version;
  schema.items = [createCstMock(1, 'X1', CstType.BASE), createCstMock(2, 'X2', CstType.BASE)];
  api.dataRSForms.set(schema.id, schema);
  for (const tab of [1, 3]) {
    await page.goto('/rsforms/734?tab=' + tab);
    const launcher = page.getByRole('button', { name: 'Связать понятия' });
    await launcher.press('Enter');
    const first = page.getByRole('textbox', { name: 'Термин', exact: true });
    await expect(first).toBeFocused();
    await page.getByRole('button', { name: /Осталось/ }).click();
    const free = page.getByRole('button', { name: 'Свободно', exact: true });
    for (let i = 0; i < 12; i++) await free.first().click();
    await page.getByRole('button', { name: 'Предпросмотр аксиом' }).click();
    await expect(page.getByRole('list', { name: 'Вспомогательные понятия' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(first).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(launcher).toBeFocused();
  }
});

test('relation command opens from the passport and preserves explicit decisions', async ({ page, api }) => {
  api.authAdmin();
  const schema = createRSFormMock(735);
  delete schema.version;
  schema.items = [createCstMock(1, 'X1', CstType.BASE), createCstMock(2, 'X2', CstType.BASE)];
  api.dataRSForms.set(schema.id, schema);
  await page.goto('/rsforms/735?tab=0');
  const edit = page.getByRole('button', { name: 'Редактирование', exact: true });
  await edit.click();
  await page.getByRole('button', { name: 'Связать понятия' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Требую', exact: true }).first().click();
  const term = dialog.getByRole('textbox', { name: 'Термин', exact: true });
  await term.fill('Назначение');
  await api.setupAuth(page.context());
  const opened = page.context().waitForEvent('page');
  await dialog.locator('#help-ui-link-concepts').getByRole('button').click();
  const manual = await opened;
  await expect(manual).toHaveURL(/\/manuals\?topic=ui-link-concepts$/);
  await expect(manual.getByRole('heading', { level: 1, name: 'Связывание понятий' })).toBeVisible();
  await expect(manual.getByRole('heading', { name: 'Как завершить выбор' })).toBeVisible();
  await manual.close();
  await expect(term).toHaveValue('Назначение');
  await dialog.getByRole('button', { name: 'Автор 1', exact: true }).click();
  await dialog.getByRole('button', { name: 'Остальные «Свободно»' }).click();
  await expect(dialog.getByRole('button', { name: 'Свободно', pressed: true })).toHaveCount(5);
  await expect(dialog.getByRole('button', { name: 'Следует 6', exact: true })).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Предпросмотр аксиом' })).toBeEnabled();
  await expect(dialog.getByRole('button', { name: 'Требую', pressed: true })).toHaveCount(1);
  await dialog.getByRole('button', { name: 'Предпросмотр аксиом' }).click();
  await expect(dialog.getByRole('list', { name: 'Аксиомы' }).getByRole('listitem')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(edit).toBeFocused();
});

test('sandbox menu links two concepts in the connected starter schema', async ({ page }) => {
  await page.goto('/sandbox?tab=3');
  await expect(page.locator('.react-flow__edge').first()).toHaveCSS('opacity', '1');
  await page.getByRole('button', { name: 'Редактирование', exact: true }).click();
  await page.getByText('Связать понятия', { exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('combobox', { name: 'Левый множитель' }).locator('option:checked')).toContainText('X1');
  await expect(dialog.getByRole('combobox', { name: 'Правый множитель' }).locator('option:checked')).toContainText(
    'X2'
  );
  await dialog.getByRole('textbox', { name: 'Термин', exact: true }).fill('Дополнительная компетенция');
  await dialog.getByRole('textbox', { name: 'Конвенция', exact: true }).fill('Сотрудник развивает компетенцию.');
  await dialog.getByRole('button', { name: 'Остальные «Свободно»' }).click();
  // Hold a read transaction open so even a fast browser cannot finish the write
  // before we verify the dialog still guards navigation.
  const release = await page.evaluateHandle(
    () =>
      new Promise<() => void>((resolve, reject) => {
        const request = indexedDB.open('portal_sandbox');
        request.onerror = () => reject(request.error ?? new Error('Could not open the sandbox database'));
        request.onsuccess = () => {
          const db = request.result;
          const store = db.transaction('bundle', 'readonly').objectStore('bundle');
          let hold = true;
          function keepAlive() {
            store.count().onsuccess = () => {
              if (hold) keepAlive();
            };
          }
          keepAlive();
          resolve(() => {
            hold = false;
            db.close();
          });
        };
      })
  );
  const submit = dialog.getByRole('button', { name: 'Создать связь' });
  try {
    await submit.click();
    await expect(submit).toBeDisabled();
    await expect(dialog).toBeVisible();
  } finally {
    await release.evaluate(done => done());
  }
  await expect(dialog).toBeHidden();
  await page.goto('/sandbox?tab=1');
  const created = page.getByText('Дополнительная компетенция', { exact: true });
  await expect(created.first()).toBeVisible();
  await page.reload();
  await expect(created.first()).toBeVisible();
});
