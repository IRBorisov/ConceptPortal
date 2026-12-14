import { AccessPolicy, CstType, LibraryItemType } from '@rsconcept/domain/library';

import { type UpdateConstituentaDTO } from '../src/features/rsform/backend/types';
import { createCstMock, createRSFormMock } from './mocks/concepts';
import { BACKEND_URL } from './mocks/constants';
import { clickAndWaitForApi, clickAndWaitForURL, submitAndWaitForURL } from './navigation';
import { expect, test } from './setup';

test.beforeEach(({ api }) => {
  api.authAdmin();
});

test('RSForm page loads, switches tabs, and shows 404 for missing schema', async ({ page, api }) => {
  const rsformID = 301;
  api.dataRSForms.set(rsformID, createRSFormMock(rsformID, 'Тестовая КС'));

  await page.goto(`/rsforms/${rsformID}`, { waitUntil: 'domcontentloaded' });

  await expect(page.getByRole('tab', { name: 'Паспорт' })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Список' })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Понятие' })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Граф' })).toBeVisible();

  const graphTab = page.getByRole('tab', { name: 'Граф' });
  await graphTab.click();
  await expect(graphTab).toHaveAttribute('aria-selected', 'true');

  await page.goto('/rsforms/999999', { waitUntil: 'domcontentloaded' });
  await expect(page.getByText(/отсутствует/i).first()).toBeVisible();
  await expect(page.getByRole('link', { name: 'Библиотека' }).first()).toBeVisible();
});

test('RSForm flow creates model from schema and redirects to new model', async ({ page, api }) => {
  const rsformID = 307;
  const newModelID = 607;
  const schema = createRSFormMock(rsformID, 'Схема для мутации');
  api.dataRSForms.set(rsformID, schema);
  api.dataLibraryItems.push({
    id: schema.id,
    item_type: LibraryItemType.RSFORM,
    alias: schema.alias,
    title: schema.title,
    description: schema.description,
    visible: schema.visible,
    read_only: schema.read_only,
    location: schema.location,
    access_policy: AccessPolicy.PUBLIC,
    time_create: schema.time_create,
    time_update: schema.time_update,
    owner: schema.owner
  });
  await page.route(`${BACKEND_URL}/api/library`, async route => {
    if (route.request().method() !== 'POST') {
      await route.fallback();
      return;
    }
    await route.fulfill({
      status: 200,
      json: {
        id: newModelID,
        item_type: LibraryItemType.RSMODEL,
        alias: `M${schema.alias}`,
        title: `Модель ${schema.title}`,
        description: '',
        visible: true,
        read_only: false,
        location: schema.location,
        access_policy: AccessPolicy.PUBLIC,
        time_create: schema.time_create,
        time_update: schema.time_update,
        owner: 1
      }
    });
  });
  await page.route(`${BACKEND_URL}/api/models/${newModelID}/details`, async route => {
    await route.fulfill({
      status: 200,
      json: {
        id: newModelID,
        item_type: LibraryItemType.RSMODEL,
        alias: `M${schema.alias}`,
        title: `Модель ${schema.title}`,
        description: '',
        visible: true,
        read_only: false,
        location: schema.location,
        access_policy: AccessPolicy.PUBLIC,
        time_create: schema.time_create,
        time_update: schema.time_update,
        owner: 1,
        editors: [],
        schema: rsformID,
        items: []
      }
    });
  });

  await page.goto(`/rsforms/${rsformID}`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: 'Меню' }).click();
  const createModel = page.getByRole('button', { name: 'Создать модель' });
  await expect(createModel).toBeVisible();
  await clickAndWaitForURL(page, createModel, /\/library\/create/);
  await expect(page.getByRole('heading', { name: 'Концептуальная модель' })).toBeVisible();
  await expect(page.locator('#schema_title')).toHaveValue(`Модель ${schema.title}`);
  await expect(page.locator('#schema_alias')).toHaveValue(`M${schema.alias}`);
  await submitAndWaitForURL(page, page.getByRole('main').getByRole('button', { name: 'Создать', exact: true }), {
    url: new RegExp(`/models/${newModelID}$`),
    api: { url: `${BACKEND_URL}/api/library`, method: 'POST' },
    pageApi: { url: new RegExp(`${BACKEND_URL}/api/models/${newModelID}/details`), method: 'GET' }
  });
  await expect(page.getByRole('tab', { name: 'Паспорт' })).toBeVisible();
});

test('RSForm create-model flow shows error when API rejects creation', async ({ page, api }) => {
  const rsformID = 308;
  const schema = createRSFormMock(rsformID, 'Схема с ошибкой создания модели');
  api.dataRSForms.set(rsformID, schema);
  api.dataLibraryItems.push({
    id: schema.id,
    item_type: LibraryItemType.RSFORM,
    alias: schema.alias,
    title: schema.title,
    description: schema.description,
    visible: schema.visible,
    read_only: schema.read_only,
    location: schema.location,
    access_policy: AccessPolicy.PUBLIC,
    time_create: schema.time_create,
    time_update: schema.time_update,
    owner: schema.owner
  });

  await page.route(`${BACKEND_URL}/api/library`, async route => {
    if (route.request().method() !== 'POST') {
      await route.fallback();
      return;
    }
    await route.fulfill({
      status: 400,
      json: { detail: 'Создание модели запрещено для этой схемы' }
    });
  });

  await page.goto(`/rsforms/${rsformID}`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: 'Меню' }).click();
  const createModel = page.getByRole('button', { name: 'Создать модель' });
  await expect(createModel).toBeVisible();
  await clickAndWaitForURL(page, createModel, /\/library\/create/);
  await clickAndWaitForApi(page, page.getByRole('main').getByRole('button', { name: 'Создать', exact: true }), {
    url: `${BACKEND_URL}/api/library`,
    method: 'POST',
    ok: false
  });

  await expect(page.getByText('Создание модели запрещено для этой схемы', { exact: true })).toBeVisible();
  await expect(page).toHaveURL(/\/library\/create/);
});

test('RSForm passport save shows error when update is rejected', async ({ page, api }) => {
  const rsformID = 309;
  const schema = createRSFormMock(rsformID, 'Схема с ошибкой сохранения');
  api.dataRSForms.set(rsformID, schema);

  await page.route(`${BACKEND_URL}/api/library/${rsformID}`, async route => {
    if (route.request().method() !== 'PATCH') {
      await route.fallback();
      return;
    }
    await route.fulfill({
      status: 400,
      json: { alias: 'Сокращение уже занято' }
    });
  });

  await page.goto(`/rsforms/${rsformID}`, { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('tab', { name: 'Паспорт' })).toBeVisible();
  await page.locator('#schema_alias').fill('KS_CONFLICT');
  await clickAndWaitForApi(page, page.getByRole('button', { name: 'Сохранить изменения' }), {
    url: new RegExp(`${BACKEND_URL}/api/library/${rsformID}$`),
    method: 'PATCH',
    ok: false
  });

  await expect(page.getByText('alias: Сокращение уже занято')).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`/rsforms/${rsformID}$`));
  await expect(page.locator('#schema_alias')).toHaveValue('KS_CONFLICT');
  expect(await page.pageErrors()).toEqual([]);
});

test('RSForm reorder shows a network error and can be retried', async ({ page, api }) => {
  const rsformID = 311;
  const schema = createRSFormMock(rsformID, 'Схема для упорядочивания');
  api.dataRSForms.set(rsformID, schema);

  const reorderUrl = `${BACKEND_URL}/api/rsforms/${rsformID}/restore-order`;
  await page.route(reorderUrl, route => route.fulfill({ json: schema }));
  await page.route(reorderUrl, route => route.abort(), { times: 1 });

  await page.goto(`/rsforms/${rsformID}`, { waitUntil: 'domcontentloaded' });
  const editMenu = page.getByRole('button', { name: 'Редактирование', exact: true });
  const reorder = page.getByRole('button', { name: 'Упорядочить список конституент по типу и связям' });
  await editMenu.click();
  await reorder.click();

  const errorDialog = page.getByRole('alertdialog');
  await expect(errorDialog.getByText('Нет ответа от сервера')).toBeVisible();
  await errorDialog.getByRole('button', { name: 'Закрыть' }).click();

  await editMenu.click();
  await reorder.click();
  await expect(page.getByText('Список упорядочен')).toBeVisible();
  expect(await page.pageErrors()).toEqual([]);
});

test(
  'RSForm keeps unsaved expression when another user saved the schema first',
  { tag: '@cross-browser' },
  async ({ page, api }) => {
    const rsformID = 310;
    const schema = createRSFormMock(rsformID, 'Схема с параллельным редактированием');
    schema.items = [
      createCstMock(3101, 'X1', CstType.BASE),
      createCstMock(3102, 'S1', CstType.STRUCTURED, 'ℬ(X1)'),
      createCstMock(3103, 'D1', CstType.TERM, 'X1')
    ];
    api.dataRSForms.set(rsformID, schema);

    const patchBodies: UpdateConstituentaDTO[] = [];
    await page.route(`${BACKEND_URL}/api/rsforms/${rsformID}/update-cst`, async route => {
      const current = api.dataRSForms.get(rsformID)!;
      if ((await route.request().headerValue('X-Expected-Time-Update')) !== current.time_update) {
        await route.fulfill({ status: 409, json: { detail: 'Схема была изменена другим пользователем' } });
        return;
      }
      const body = route.request().postDataJSON() as UpdateConstituentaDTO;
      patchBodies.push(body);
      const updated = {
        ...current,
        time_update: '2026-01-04T00:00:00+00:00',
        items: current.items.map(cst => (cst.id === body.target ? { ...cst, ...body.item_data } : cst))
      };
      api.dataRSForms.set(rsformID, updated);
      await route.fulfill({ json: updated });
    });

    await page.goto(`/rsforms/${rsformID}?tab=2&active=3103`, { waitUntil: 'domcontentloaded' });
    const expression = page.locator('#cst_expression .cm-content');
    await expect(expression).toHaveText('X1');

    // Another user edits a different constituenta in the same schema.
    api.dataRSForms.set(rsformID, {
      ...schema,
      time_update: '2026-01-03T00:00:00+00:00',
      items: schema.items.map(cst => (cst.id === 3102 ? { ...cst, convention: 'Комментарий коллеги' } : cst))
    });

    await expression.click();
    await page.keyboard.press('End');
    await page.keyboard.insertText('∪X1');
    await expect(expression).toHaveText('X1∪X1');

    await Promise.all([
      page.waitForResponse(
        response => response.url().endsWith(`/api/rsforms/${rsformID}/update-cst`) && response.status() === 409
      ),
      page.keyboard.press('Control+s')
    ]);
    const conflictDialog = page.getByRole('alertdialog');
    await expect(conflictDialog.getByText('Элемент был изменён в другом месте')).toBeVisible();
    await conflictDialog.getByRole('button', { name: 'Закрыть' }).click();
    // The conflict refetches the newer server state; the colleague's edit shows up in the list...
    await expect(page.getByRole('cell', { name: 'Комментарий коллеги' })).toBeVisible();
    // ...while the local draft survives.
    await expect(expression).toHaveText('X1∪X1');

    const saveButton = page.getByRole('button', { name: 'Сохранить изменения' });
    await expect(saveButton).toBeEnabled();
    await clickAndWaitForApi(page, saveButton, {
      url: `${BACKEND_URL}/api/rsforms/${rsformID}/update-cst`,
      method: 'PATCH'
    });
    expect(patchBodies).toHaveLength(1);
    expect(patchBodies[0].item_data.definition_formal).toBe('X1∪X1');
    expect(api.dataRSForms.get(rsformID)!.items.find(cst => cst.id === 3102)!.convention).toBe('Комментарий коллеги');
    await expect(expression).toHaveText('X1∪X1');
    expect(await page.pageErrors()).toEqual([]);
  }
);

test('owner picker stays away from the viewport origin while closing', async ({ page, api }) => {
  api.dataRSForms.set(315, createRSFormMock(315));
  await page.goto('/rsforms/315', { waitUntil: 'domcontentloaded' });
  await page.getByRole('tab', { name: 'Паспорт' }).click();
  const owner = page.locator('[aria-label="Владелец"]');
  await owner.getByRole('button').click();
  await page.getByRole('combobox').filter({ hasText: 'Admin' }).click();
  const option = page.getByRole('button', { name: 'User User' });
  await expect(option).toBeVisible();
  await page.route(`${BACKEND_URL}/api/library/315/set-owner`, route => route.fulfill({ status: 204 }));
  page.once('dialog', dialog => dialog.accept());
  const popup = page.locator('[data-slot="popover-content"]').filter({ has: option });
  const frames = popup.evaluate(async element => {
    const positions = [];
    while (element.isConnected) {
      const { x, y } = element.getBoundingClientRect();
      positions.push([x, y]);
      await new Promise(requestAnimationFrame);
    }
    return positions;
  });
  await option.click();
  expect((await frames).filter(([x, y]) => x < 20 && y < 20)).toEqual([]);
  await expect(owner).toContainText('User User');
});
