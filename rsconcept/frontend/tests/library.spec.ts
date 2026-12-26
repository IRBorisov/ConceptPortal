import { AccessPolicy, LibraryItemType } from '@rsconcept/domain/library';

import { createRSFormMock, createRSModelMock } from './mocks/concepts';
import { BACKEND_URL } from './mocks/constants';
import { clickAndWaitForApi, waitForApiResponse } from './navigation';
import { expect, test } from './setup';

function createLibraryItem(id: number, title: string) {
  return {
    id,
    item_type: LibraryItemType.RSFORM,
    alias: `KS_${id}`,
    title,
    description: `Описание ${title}`,
    visible: true,
    read_only: false,
    location: '/U',
    access_policy: AccessPolicy.PUBLIC,
    time_create: '2026-01-01T00:00:00+00:00',
    time_update: '2026-01-02T00:00:00+00:00',
    owner: 1
  };
}

test.beforeEach(({ api }) => {
  api.authAdmin();
});

test('library page shows empty state and create link', async ({ page }) => {
  await page.goto('/library');

  await expect(page.getByText('Список пуст')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Создать схему' })).toBeVisible();
});

test(
  'hover highlights the material row without recoloring or bolding the title',
  { tag: '@cross-browser' },
  async ({ page, api }) => {
    const item = createLibraryItem(701, 'Планирование производства');
    api.dataLibraryItems.push(item);
    await page.goto('/library');
    const title = page.getByRole('button', { name: item.title, exact: true });
    const row = page.getByRole('row').filter({ has: title });
    await expect(title).toHaveCSS('font-weight', '400');
    const color = await title.evaluate(element => getComputedStyle(element).color);
    const background = await row.evaluate(element => getComputedStyle(element).backgroundColor);
    await title.hover();
    await expect(row).not.toHaveCSS('background-color', background);
    await expect(title).toHaveCSS('color', color);
  }
);

test(
  'subfolders can be enabled before choosing a folder and toggled on a phone',
  { tag: '@cross-browser' },
  async ({ page, api }) => {
    api.authUser();
    api.dataLibraryItems.push(createLibraryItem(701, 'Корневая схема'), {
      ...createLibraryItem(702, 'Вложенная схема'),
      location: '/U/team'
    });
    await page.goto('/library');
    const toggle = page.getByRole('button', { name: 'Отображение вложенных папок' });
    await expect(toggle).toHaveAttribute('aria-pressed', 'false');
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-pressed', 'true');
    await page.reload();
    await expect(toggle).toHaveAttribute('aria-pressed', 'true');
    await page.setViewportSize({ width: 320, height: 700 });
    await page.getByRole('button', { name: 'Проводник', exact: true }).click();
    const folders = page.locator('div[data-tour="library-folders"]');
    await folders
      .locator(':scope > div > div')
      .filter({ hasText: 'Личные' })
      .getByRole('button', { name: 'Развернуть папку' })
      .click();
    await expect(folders.getByText('team')).toBeVisible();
    await folders.getByText('Личные', { exact: true }).click();
    await expect(page.getByText('Вложенная схема')).toBeVisible();
    await toggle.click();
    await expect(page.getByText('Вложенная схема')).toHaveCount(0);
    await expect(page.getByText('Корневая схема')).toBeVisible();
  }
);

test(
  'deep library folders expand independently and reveal the restored selection on a phone',
  { tag: '@cross-browser' },
  async ({ page, api }) => {
    api.authUser();
    const parent = '/L/06 Дипломы/2026/Шляпочник';
    api.dataLibraryItems.push(
      ...Array.from({ length: 20 }, (_, index) => ({
        ...createLibraryItem(720 + index, `Диплом ${index}`),
        location: `/L/06 Дипломы/${2006 + index}`
      })),
      { ...createLibraryItem(713, 'Технологии'), location: '/L/07 Технологии' },
      { ...createLibraryItem(714, 'Игры'), location: '/L/08 Игры' },
      { ...createLibraryItem(710, 'Схема проекта'), location: parent },
      { ...createLibraryItem(711, 'Теория процессов'), location: parent + '/ДВОСВ' },
      { ...createLibraryItem(712, 'Конечная последовательность'), location: '/S/Библиотека конструктов/K006' }
    );
    await page.goto('/library');
    const tree = page.locator('div[data-tour="library-folders"]');
    const heading = page.getByRole('heading', { level: 1 });
    const folder = (name: string) => tree.getByRole('button', { name, exact: true });
    const toggle = (name: string) =>
      tree
        .locator(':scope > div > div')
        .filter({ has: page.getByRole('button', { name, exact: true }) })
        .getByRole('button', { name: /папку$/ });

    for (const name of ['Общие', 'Библиотека конструктов', 'Примеры', '06 Дипломы', '2026', 'Шляпочник']) {
      await toggle(name).click();
      await expect(toggle(name)).toHaveAttribute('aria-expanded', 'true');
    }
    await expect(heading).toHaveText('Все материалы');
    await folder('ДВОСВ').click();
    await expect(page.getByText('Теория процессов')).toBeVisible();
    await expect(page.getByText('Схема проекта')).toHaveCount(0);
    await toggle('Примеры').click();
    await expect(folder('ДВОСВ')).toHaveCount(0);
    await expect(folder('2026')).toHaveCount(0);
    await expect(folder('K006')).toBeVisible();
    await expect(heading).toContainText('ДВОСВ');
    await heading.getByRole('button', { name: 'Шляпочник' }).click();
    await expect(folder('ДВОСВ')).toBeVisible();
    await expect(page.getByText('Теория процессов')).toHaveCount(0);
    await page.getByRole('button', { name: 'Отображение вложенных папок' }).click();
    await expect(page.getByText('Теория процессов')).toBeVisible();
    await expect(page.getByText('Схема проекта')).toBeVisible();
    await folder('ДВОСВ').click();

    await page.setViewportSize({ width: 320, height: 550 });
    await page.reload();
    await expect(heading.getByText('ДВОСВ')).toBeInViewport({ ratio: 1 });
    await page.getByRole('button', { name: 'Проводник', exact: true }).click();
    await expect(folder('ДВОСВ')).toBeInViewport({ ratio: 1 });
    await expect(folder('ДВОСВ')).toHaveAttribute('aria-current', 'location');
    await toggle('2026').click();
    await expect(folder('ДВОСВ')).toHaveCount(0);
    await toggle('2026').click();
    await expect(folder('ДВОСВ')).toBeInViewport({ ratio: 1 });
    await expect(folder('Шляпочник')).toBeInViewport({ ratio: 1 });
  }
);

test(
  'library page scrolls folders and results within the available height',
  { tag: '@cross-browser' },
  async ({ page, api }) => {
    await page.setViewportSize({ width: 1100, height: 520 });
    for (let index = 0; index < 30; index += 1) {
      api.dataLibraryItems.push({
        ...createLibraryItem(300 + index, `Schema ${index}`),
        location: `/U/team/folder-${index}`
      });
    }
    api.dataLibraryItems.push({ ...createLibraryItem(330, 'Nested schema'), location: '/U/team/empty/sub' });

    await page.addInitScript(() => {
      localStorage.setItem(
        'portal.library.search',
        JSON.stringify({ state: { subfolders: false, location: '/U/team/empty' }, version: 4 })
      );
    });
    await page.goto('/library');
    await expect(page.getByText('Список пуст')).toBeVisible();

    const folders = page.locator('[data-tour="library-folders"] > div');
    const results = page.locator('#library_data');
    const main = page.getByRole('main');
    const scrollRange = (element: Element) => element.scrollHeight - element.clientHeight;

    expect(await folders.evaluate(scrollRange)).toBeGreaterThan(0);
    expect(await results.evaluate(scrollRange)).toBe(0);
    expect(await main.evaluate(scrollRange)).toBe(0);

    await page.getByRole('heading', { level: 1 }).getByRole('button', { name: 'team', exact: true }).click();
    await page.getByRole('button', { name: 'Отображение вложенных папок' }).click();
    await expect(results.getByRole('row', { name: /Schema 0/ })).toBeVisible();

    expect(await results.evaluate(scrollRange)).toBeGreaterThan(0);
    expect(await main.evaluate(scrollRange)).toBe(0);
  }
);

test('library page loads for anonymous user when active-users is forbidden', async ({ page, api }) => {
  api.authAnonymous();
  api.dataLibraryItems.push(createLibraryItem(210, 'Публичная схема'));

  await page.route(`${BACKEND_URL}/users/api/active-users`, async route => {
    await route.fulfill({
      status: 403,
      json: { detail: 'Учетные данные не были предоставлены.' }
    });
  });

  await page.goto('/library');

  await expect(page.getByText('Публичная схема')).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('regular users can search the active library', async ({ page, api }) => {
  api.authUser();
  api.dataLibraryItems.push(createLibraryItem(101, 'Схема тестового учета'));
  api.dataLibraryItems.push(createLibraryItem(102, 'Схема для фильтра'));

  await Promise.all([
    waitForApiResponse(page, { url: `${BACKEND_URL}/api/library/active`, method: 'GET' }),
    page.goto('/library')
  ]);

  await expect(page.getByText('Схема тестового учета')).toBeVisible();
  await expect(page.getByText('Схема для фильтра')).toBeVisible();

  await page.locator('#library_search').fill('фильтра');

  await expect(page.getByText('Схема для фильтра')).toBeVisible();
  await expect(page.getByText('Схема тестового учета')).toHaveCount(0);
});

test('library controls apply folder and visibility filters and reset together', async ({ page, api }) => {
  api.dataLibraryItems.push({ ...createLibraryItem(201, 'Корневая КС'), location: '/U/team' });
  api.dataLibraryItems.push({ ...createLibraryItem(202, 'Вложенная КС'), location: '/U/team/sub' });
  api.dataLibraryItems.push({ ...createLibraryItem(203, 'Другая папка'), location: '/U/other' });
  api.dataLibraryItems.push({ ...createLibraryItem(205, 'Скрытая КС'), location: '/U/team/sub', visible: false });

  await page.addInitScript(() => {
    localStorage.setItem(
      'portal.library.search',
      JSON.stringify({
        state: { subfolders: false, location: '/U/team', selectorFilter: 'all', filterUser: null },
        version: 2
      })
    );
  });
  await page.goto('/library');

  await expect(page.getByText('Корневая КС')).toBeVisible();
  await expect(page.getByText('Вложенная КС')).toHaveCount(0);

  await page.getByRole('button', { name: 'Отображение вложенных папок' }).click();
  await expect(page.getByText('Вложенная КС')).toBeVisible();

  await page.getByText('Фильтр', { exact: true }).first().click();
  await page.getByRole('option', { name: 'Скрытые' }).click();
  await expect(page.getByText('Скрытая КС')).toBeVisible();
  await expect(page.getByText('Корневая КС')).toHaveCount(0);

  await expect(page.getByRole('button', { name: 'Сбросить фильтр папки', exact: true })).toHaveCount(0);
  const resetFilter = page.getByRole('button', { name: 'Сбросить фильтр', exact: true });
  await resetFilter.click();
  await expect(page.getByText('Другая папка', { exact: true })).toBeVisible();
  await expect(page.getByText('Скрытая КС')).toHaveCount(0);
  await expect(resetFilter).toBeDisabled();
});

test(
  'long titles and owner names wrap without moving rows on hover',
  { tag: '@cross-browser' },
  async ({ page, api }) => {
    api.authUser();
    const title = 'Мобилизация технологической памяти при проектировании новой техники';
    const lastName = 'Константинопольская-Воронцова';
    await page.route(`${BACKEND_URL}/users/api/active-users`, async route => {
      await route.fulfill({ json: [{ id: 1, first_name: 'Александра', last_name: lastName }] });
    });
    api.dataLibraryItems.push(
      { ...createLibraryItem(610, title), alias: 'D08M06' },
      { ...createLibraryItem(611, 'Схема без пробелов'), alias: 'Д'.repeat(80) }
    );
    await page.goto('/library');
    const table = page.locator('#library_data');
    const name = table.getByRole('button', { name: title });
    await expect(name).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    for (const width of [1280, 1024, 768, 390, 320]) {
      await page.setViewportSize({ width, height: 800 });
      await page.mouse.move(0, 0);
      await expect(table.getByRole('columnheader', { name: 'Владелец' })).toHaveCount(width >= 1024 ? 1 : 0);
      await expect(table.getByRole('row', { name: new RegExp(title) })).toContainText(lastName);
      const heights = () => table.locator('tbody tr').evaluateAll(rows => rows.map(row => row.clientHeight));
      const before = await heights();
      expect(await table.evaluate(el => el.scrollWidth - el.clientWidth)).toBe(0);
      expect(await name.evaluate(el => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(1);
      await name.hover();
      expect(await heights()).toEqual(before);
    }
    await page.getByRole('combobox', { name: 'Поиск по владельцу' }).click();
    const option = page.getByRole('button', { name: lastName + ' Александра' });
    await expect(option).toBeVisible();
    expect(await option.evaluate(el => el.scrollWidth - el.clientWidth)).toBe(0);
    await option.click();
    await expect(name).toBeVisible();
  }
);

test('favorites survive reload and do not open the item', async ({ page, api }) => {
  api.authUser();
  api.dataLibraryItems.push(createLibraryItem(401, 'Первая схема'), createLibraryItem(402, 'Вторая схема'));
  await page.goto('/library');
  const row = page.getByRole('row', { name: /Первая схема/ });
  await row.getByRole('button', { name: 'Добавить в избранное' }).click();
  await expect(row.getByRole('button', { name: 'Убрать из избранного' })).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: 'Избранное', exact: true }).click();
  await expect(row).toBeVisible();
  await expect(page.getByText('Вторая схема')).toHaveCount(0);
  await row.getByRole('button', { name: 'Убрать из избранного' }).click();
  await expect(page.getByText('Список пуст')).toBeVisible();
});

test('an acknowledged favorite survives a failed collection refresh', async ({ page, api }) => {
  api.authUser();
  api.dataLibraryItems.push(createLibraryItem(403, 'Сохранённая схема'));
  await page.goto('/library');
  const row = page.getByRole('row', { name: /Сохранённая схема/ });
  const add = row.getByRole('button', { name: 'Добавить в избранное' });
  await expect(add).toBeVisible();
  const url = `${BACKEND_URL}/api/library/personal`;
  await page.route(`${url}*`, route => route.fulfill({ status: 500, json: {} }));
  await clickAndWaitForApi(page, add, { url, method: 'GET', ok: false });
  const remove = row.getByRole('button', { name: 'Убрать из избранного' });
  await expect(remove).toHaveAttribute('aria-busy', 'false');
  await clickAndWaitForApi(page, remove, { url, method: 'GET', ok: false });
  await expect(add).toBeVisible();
});

test('recent order follows the personal list, ignoring inaccessible ids', async ({ page, api }) => {
  api.authUser();
  api.dataLibraryItems.push(createLibraryItem(501, 'Первая схема'), createLibraryItem(502, 'Вторая схема'));
  await page.route(`${BACKEND_URL}/api/library/personal*`, async route => {
    await route.fulfill({ json: { recent: [502, 599, 501], favorites: [] } });
  });
  await page.goto('/library');
  await page.getByRole('button', { name: 'Недавние' }).click();
  await expect(page.locator('#library_data tbody tr')).toHaveCount(2);
  await expect(page.locator('#library_data tbody tr').first()).toContainText('Вторая схема');
});

test(
  'context results preview matching text and clear stale selections on mobile',
  { tag: '@cross-browser' },
  async ({ page, api }) => {
    api.authUser();
    api.dataLibraryItems.push(createLibraryItem(301, 'Структура'), {
      ...createLibraryItem(302, 'Процессы'),
      visible: false
    });
    await page.route(`${BACKEND_URL}/api/library/context-search*`, async route => {
      const q = new URL(route.request().url()).searchParams.get('q');
      await route.fulfill({
        json:
          q === 'роль'
            ? {
                ids: [301, 302],
                hidden_oss_schema_ids: [302],
                snippets: { 301: 'Роль сотрудника', 302: 'Роль руководителя' }
              }
            : { ids: [], snippets: {} }
      });
    });
    await page.goto('/library');
    await page.getByRole('button', { name: 'Контекстный поиск' }).click();
    await expect(page.locator('#library_data').getByText('Процессы')).toHaveCount(0);
    const tableToggle = page.getByRole('button', { name: 'Полная таблица' });
    await expect(tableToggle).toBeHidden();
    await page.locator('#library_search').fill('роль');
    const preview = page.locator('[data-tour="library-table"] section');
    await expect(preview.locator('mark')).toHaveText('Роль');
    await expect(tableToggle).toHaveAccessibleDescription('Показать результаты в таблице без фрагментов');
    await tableToggle.click();
    await expect(tableToggle).toHaveAccessibleDescription('Вернуться к результатам с фрагментами');
    await expect(page.locator('#library_data tbody tr')).toHaveCount(2);
    await page.getByRole('columnheader', { name: 'Название' }).click();
    await expect(page.locator('#library_data tbody tr').first()).toContainText('Процессы');
    await tableToggle.click();
    await page.locator('#library_data').getByText('Процессы').click();
    await expect(preview).toContainText('Роль руководителя');
    await page.setViewportSize({ width: 390, height: 800 });
    await page.getByRole('button', { name: 'Назад', exact: true }).click();
    await expect(preview).toBeHidden();
    await tableToggle.click();
    await expect(page.getByRole('columnheader', { name: 'Сокращение' })).toBeVisible();
    await tableToggle.click();
    await page.locator('#library_data').getByText('Структура').click();
    await expect(preview).toBeVisible();
    await page.locator('#library_search').fill('другой запрос');
    await expect(page.getByText('Список пуст')).toBeVisible();
    await expect(preview).toHaveCount(0);
    await expect(tableToggle).toHaveAccessibleDescription('Показать все столбцы');
    await page.setViewportSize({ width: 1280, height: 800 });
    await expect(tableToggle).toBeHidden();
  }
);

test('cached context excerpts remain highlighted if refreshing the same query fails', async ({ page, api }) => {
  api.authUser();
  api.dataLibraryItems.push(createLibraryItem(303, 'Структура'));
  const url = `${BACKEND_URL}/api/library/context-search`;
  await page.route(`${url}*`, route => route.fulfill({ json: { ids: [303], snippets: { 303: 'İ Straße!' } } }));
  await page.goto('/library');
  const context = page.getByRole('button', { name: 'Контекстный поиск' });
  await context.click();
  await page.locator('#library_search').fill('strasse');
  const match = page.locator('[data-tour="library-table"] section mark');
  await expect(match).toHaveText('Straße');
  await page.getByRole('button', { name: 'Метаданные' }).click();
  await page.route(`${url}*`, route => route.fulfill({ status: 500, json: {} }));
  await clickAndWaitForApi(page, context, { url, method: 'GET', ok: false });
  await expect(match).toHaveText('Straße');
});

test('staff can record a visit after enabling admin access on the open page', async ({ page, api }) => {
  api.dataRSForms.set(703, createRSFormMock(703));
  const url = `${BACKEND_URL}/api/library/703/personal`;
  await page.route(url, route => route.fulfill({ status: 404, json: {} }));
  const denied = waitForApiResponse(page, { url, method: 'PATCH', ok: false });
  await page.goto('/rsforms/703');
  expect((await denied).status()).toBe(404);
  await page.getByRole('button', { name: 'Пользователь', exact: true }).click();
  await clickAndWaitForApi(page, page.getByRole('button', { name: 'Работа в режиме администратора' }), {
    url: `${url}?admin=1`,
    method: 'PATCH'
  });
});

test('opening a model records the model only, not its embedded schema', async ({ page, api }) => {
  api.authUser();
  api.dataRSForms.set(701, createRSFormMock(701));
  api.dataRSModels.set(702, createRSModelMock(702, 701));
  api.dataLibraryItems.push(createLibraryItem(701, 'Связанная схема'), {
    ...createLibraryItem(702, 'Рабочая модель'),
    item_type: LibraryItemType.RSMODEL
  });
  const visit = waitForApiResponse(page, { url: `${BACKEND_URL}/api/library/702/personal`, method: 'PATCH' });
  await page.goto('/models/702');
  await visit;
  await page.goto('/library');
  await page.getByRole('button', { name: 'Недавние' }).click();
  await expect(page.locator('#library_data tbody tr')).toHaveCount(1);
  await expect(page.locator('#library_data')).toContainText('Рабочая модель');
});

test('library page renames current location and refreshes filtered items', async ({ page, api }) => {
  api.dataLibraryItems.push({ ...createLibraryItem(208, 'Схема в папке team'), location: '/U/team' });
  api.dataLibraryItems.push({ ...createLibraryItem(209, 'Схема в подпапке team'), location: '/U/team/sub' });

  await page.route(`${BACKEND_URL}/api/library/rename-location`, async route => {
    const body = route.request().postDataJSON() as { target: string; new_location: string };
    for (const item of api.dataLibraryItems) {
      if (item.location === body.target || item.location.startsWith(`${body.target}/`)) {
        item.location = item.location.replace(body.target, body.new_location);
      }
    }
    await route.fulfill({ status: 200, json: {} });
  });
  await page.addInitScript(() => {
    localStorage.setItem(
      'portal.library.search',
      JSON.stringify({
        state: { subfolders: true, location: '/U/team', selectorFilter: 'all', filterUser: null },
        version: 2
      })
    );
  });

  await page.goto('/library');
  await page.getByRole('button', { name: 'Редактирование расположения' }).click();
  await page.locator('#dlg_location').fill('team-renamed');
  const moveButton = page.getByRole('button', { name: 'Переместить' });
  await expect(moveButton).toBeEnabled();
  await clickAndWaitForApi(page, moveButton, {
    url: `${BACKEND_URL}/api/library/rename-location`,
    method: 'PATCH'
  });

  await expect(page.getByText('Изменения сохранены')).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('team-renamed');
  await expect(page.getByText('Схема в папке team')).toBeVisible();
  await expect(page.getByText('Схема в подпапке team')).toBeVisible();
});
