import { CstType, OperationType } from '@rsconcept/domain/library';

import { type CreateRelativizationDTO } from '../src/features/oss/backend/types';
import { createCstMock, createOssMock, createRSFormMock, createRSModelMock } from './mocks/concepts';
import { waitForApiResponse, waitForAppURL } from './navigation';
import { expect, test } from './setup';

test.beforeEach(({ api }) => {
  api.authAdmin();
});

test('OSS placement checks the full chain and returns from connectivity without writes', async ({ page, api }) => {
  const oss = createOssMock(451);
  const schemas = [452, 453, 454].map(id => createRSFormMock(id));
  const [a, b, result] = schemas;
  a.items.push({ ...createCstMock(11, 'X1', CstType.BASE), value_is_property: true });
  b.items.push(createCstMock(21, 'X1', CstType.BASE));
  result.items.push(
    createCstMock(31, 'X1', CstType.BASE),
    createCstMock(32, 'X2', CstType.BASE),
    createCstMock(33, 'D1', CstType.TERM, 'X1×X1'),
    { ...createCstMock(34, 'D2', CstType.TERM, 'card(D1)'), typification_manual: 'ℬ(X2)' }
  );
  result.inheritance.push(
    { child: 31, child_source: 454, parent: 11, parent_source: 452 },
    { child: 32, child_source: 454, parent: 21, parent_source: 453 }
  );
  for (const s of schemas) {
    const id = s.id - 451;
    s.read_only = true;
    api.dataRSForms.set(s.id, s);
    oss.operations.push({
      id,
      oss: oss.id,
      operation_type: id === 3 ? OperationType.SYNTHESIS : OperationType.INPUT,
      alias: s.alias,
      title: s.title,
      description: '',
      parent: null,
      is_import: false,
      has_additions: true,
      result: s.id
    });
    oss.layout.push({
      nodeID: 'o' + id,
      x: id === 3 ? 100 : 200 * (id - 1),
      y: id === 3 ? 160 : 0,
      width: 150,
      height: 40
    });
  }
  oss.arguments.push({ operation: 3, argument: 1 }, { operation: 3, argument: 2 });
  oss.read_only = true;
  api.dataOss.set(oss.id, oss);
  const writes: string[] = [];
  page.on('request', r => {
    if (r.method() !== 'GET' && /\/api\/(oss|rsforms)\//.test(r.url())) writes.push(r.url());
  });
  await page.goto('/oss/451?analysis=454&constituent=34', { waitUntil: 'domcontentloaded' });
  const panel = page.locator('aside').filter({ hasText: 'Анализ' });
  await expect(panel.getByText('Поздно введённая', { exact: true })).toBeVisible();
  await expect(page.locator('[data-tour="oss-graph-tools"]')).toBeVisible();
  await expect(page.locator('[data-tour="oss-graph-edit"]').getByRole('button')).toHaveCount(0);
  await expect(panel.getByRole('button', { name: /KS_452/ }).first()).toBeVisible();
  await panel.getByText('Опора и цепочка определения').click();
  await expect(panel.getByRole('article').getByText('X1×X1', { exact: true })).toBeVisible();
  await panel.getByRole('button', { name: /Дефект связности/ }).click();
  const dialog = page.getByRole('dialog').filter({ hasText: 'Связность КС' });
  await expect(dialog.locator('aside')).toContainText('KS_452');
  await expect(dialog.locator('.react-flow__node')).toHaveCount(2);
  await dialog.getByRole('checkbox', { name: 'Показать все термы компонент' }).check();
  await expect(dialog.locator('.react-flow__node')).toHaveCount(4);
  await dialog.getByRole('button', { name: /Компонента 2/ }).click();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(panel.getByRole('article').getByText('X1×X1', { exact: true })).toBeVisible();
  await panel.getByRole('button', { name: 'Содержание', exact: true }).click();
  await panel.getByText('D1', { exact: true }).first().click();
  await panel.getByRole('button', { name: 'Анализ', exact: true }).click();
  await expect(panel.getByRole('article')).toContainText('D1');
  const search = panel.getByRole('searchbox');
  await search.pressSequentially('wasd');
  await expect(search).toHaveValue('wasd');
  await search.fill('X1×X1');
  await expect(panel.getByText('D1', { exact: true })).toBeVisible();
  await expect(panel.getByText('D2', { exact: true })).toBeHidden();
  const filter = panel.getByRole('combobox');
  await filter.click();
  await page.getByRole('option', { name: 'Поздно · 1' }).click();
  await search.press('Escape');
  await expect(search).toHaveValue('');
  await expect(filter).toContainText('Поздно · 2');
  await search.fill('X1×X1');
  const reset = panel.getByRole('button', { name: 'Сбросить фильтр' });
  await reset.click();
  await expect(search).toHaveValue('');
  await expect(filter).toContainText('Все · 2');
  await expect(reset).toBeDisabled();
  const operation = (alias: string) =>
    page.locator('[data-tooltip-id="operation_tooltip"]').filter({ hasText: alias }).first();
  await operation('KS_452').click();
  await expect(panel.getByRole('button', { name: 'Анализ', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(panel.getByText('KS_452', { exact: true })).toBeVisible();
  await expect(filter).toContainText('Все · 1');
  await expect(panel.getByTitle('Базисное множество', { exact: true })).toBeVisible();
  await expect(panel.getByText('D1', { exact: true })).toBeHidden();
  const base = panel.getByTitle('Базисное множество', { exact: true });
  const top = await base.evaluate(el => el.getBoundingClientRect().top);
  await panel.getByText('X1', { exact: true }).click();
  await expect(panel.getByRole('article')).toContainText('X1');
  expect(await base.evaluate(el => el.getBoundingClientRect().top)).toBe(top);
  await operation('KS_454').click();
  await expect(panel.getByText('KS_454', { exact: true })).toBeVisible();
  await expect(filter).toContainText('Все · 2');
  const tooltip = page.locator('#cst_tooltip');
  await panel.getByText('D2', { exact: true }).hover();
  await expect(tooltip).toBeVisible();
  await expect(tooltip).toContainText('card(D1)');
  await panel.getByText('D1', { exact: true }).hover();
  await expect(tooltip).toContainText('X1×X1');
  await expect(panel.getByRole('article')).toBeHidden();
  await panel.getByText('D1', { exact: true }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(panel.getByText('Поздно введённая', { exact: true })).toBeInViewport();
  await expect(
    page.locator('[data-tooltip-id="operation_tooltip"]').filter({ hasText: 'KS_452' }).first()
  ).toBeInViewport();
  await page.goto('/oss/451?analysis=454&constituent=31', { waitUntil: 'domcontentloaded' });
  await panel.getByRole('button', { name: /KS_452/ }).click();
  await expect(panel.getByRole('article')).toContainText('X1');
  await panel.getByRole('button', { name: 'Содержание', exact: true }).click();
  await expect(panel.getByText('KS_452', { exact: true })).toBeVisible();
  await expect(panel.getByText('X2', { exact: true })).toBeHidden();
  await panel.getByRole('button', { name: 'Анализ', exact: true }).click();
  await expect(panel.getByRole('article')).toContainText('X1');
  expect(writes).toEqual([]);
});

test('OSS analysis cancels a pending request, restarts and keeps read-only drag local', async ({ page, api }) => {
  const oss = createOssMock(457);
  oss.read_only = true;
  const schema = createRSFormMock(458);
  schema.items.push(createCstMock(41, 'X1', CstType.BASE));
  api.dataRSForms.set(schema.id, schema);
  oss.operations.push({
    id: 1,
    oss: oss.id,
    operation_type: OperationType.INPUT,
    alias: schema.alias,
    title: schema.title,
    description: '',
    parent: null,
    is_import: false,
    has_additions: false,
    result: schema.id
  });
  oss.blocks.push({ id: 2, oss: oss.id, title: 'Блок', parent: null, description: '' });
  oss.layout.push(
    { nodeID: 'o1', x: 0, y: 0, width: 150, height: 40 },
    { nodeID: 'b2', x: 0, y: 140, width: 300, height: 150 }
  );
  api.dataOss.set(oss.id, oss);
  const writes: string[] = [];
  page.on('request', request => {
    if (request.method() !== 'GET' && request.url().includes('/api/oss/')) writes.push(request.url());
  });
  let release!: () => void;
  const delayed = new Promise<void>(resolve => {
    release = resolve;
  });
  await page.route('**/api/rsforms/458/details', async route => {
    await delayed;
    await route.fallback();
  });
  await page.goto('/oss/457?analysis=458&constituent=41', { waitUntil: 'domcontentloaded' });
  const panel = page.locator('aside');
  await panel.getByRole('button', { name: 'Отмена', exact: true }).click();
  release();
  await expect(panel.getByRole('status')).toHaveText('Анализ отменён');
  await panel.getByRole('button', { name: 'Запустить заново' }).click();
  await expect(panel.getByRole('article')).toContainText('X1');
  const node = page.locator('.react-flow__node[data-id="o1"]');
  const block = page.locator('.react-flow__node[data-id="b2"]');
  const from = (await node.boundingBox())!;
  const to = (await block.boundingBox())!;
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 16 });
  await page.mouse.up();
  await expect.poll(async () => (await node.boundingBox())!.y).toBeGreaterThan(to.y);
  expect(writes).toEqual([]);
});

test('OSS analysis keeps the graph tools, layout and sidebar shortcut', async ({ page, api }) => {
  const oss = createOssMock(455);
  const schema = createRSFormMock(456);
  schema.items.push(createCstMock(41, 'X1', CstType.BASE));
  api.dataRSForms.set(schema.id, schema);
  oss.operations.push({
    id: 1,
    oss: oss.id,
    operation_type: OperationType.INPUT,
    alias: schema.alias,
    title: schema.title,
    description: '',
    parent: null,
    is_import: false,
    has_additions: false,
    result: schema.id
  });
  api.dataOss.set(oss.id, oss);
  await page.goto('/oss/455?analysis=456&constituent=41');
  const panel = page.locator('aside');
  const toggle = page.locator('[data-tour="oss-sidebar-toggle"]');
  const edit = page.locator('[data-tour="oss-graph-edit"]');
  const canvas = page.locator('[data-tour="oss-graph-canvas"]');
  await expect(panel.getByRole('article')).toContainText('X1');
  await expect(edit).toBeVisible();
  await expect(edit.getByRole('button').first()).toBeEnabled();
  await expect(canvas.locator('.react-flow__node.draggable')).toBeVisible();
  await panel.getByRole('button', { name: 'Содержание', exact: true }).click();
  await expect(panel.getByText('X1', { exact: true })).toBeVisible();
  const bounds = await canvas.boundingBox();
  await panel.getByRole('button', { name: 'Анализ', exact: true }).click();
  await expect(panel.getByRole('article')).toContainText('X1');
  await expect(edit).toBeVisible();
  expect(await canvas.boundingBox()).toEqual(bounds);
  await toggle.click();
  await expect(panel).not.toBeInViewport();
  await toggle.press('v');
  await expect(panel.getByRole('article')).toBeInViewport();
  await expect(panel.getByRole('article')).toContainText('X1');
  await panel.getByRole('button', { name: 'Закрыть', exact: true }).click();
  await expect(panel).not.toBeInViewport();
  await page.reload();
  await expect(panel.getByRole('article')).toBeInViewport();
});

test('a standalone schema shows definition support and keeps connectivity inside the dialog frame', async ({
  page,
  api
}) => {
  const schema = createRSFormMock(457);
  schema.items.push(
    createCstMock(11, 'X1', CstType.BASE),
    createCstMock(12, 'X2', CstType.BASE),
    createCstMock(13, 'D1', CstType.TERM, 'X1×X1'),
    createCstMock(14, 'D2', CstType.TERM, 'card(D1)+')
  );
  api.dataRSForms.set(schema.id, schema);
  await page.goto('/rsforms/457?tab=2&active=14');
  const chain = page.getByRole('button', { name: 'Опора и цепочка определения', exact: true });
  await expect(page.getByRole('button', { name: 'Анализ размещения в ОСС' })).toHaveCount(0);
  await chain.click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('listitem')).toHaveText([/^D2/, /^D1/, /^X1/]);
  await expect(dialog).toContainText('Опора конституенты');
  await expect(dialog).toContainText('D2 ← D1');
  await expect(dialog).toContainText('D1 ← X1');
  await expect(dialog).not.toContainText('X2');
  await page.keyboard.press('Escape');
  await page.getByRole('tab', { name: 'Граф', exact: true }).click();
  await page.getByRole('button', { name: /Показать полный граф/ }).click();
  const base = page.locator('.react-flow__node[data-id="11"]');
  await base.click();
  await expect(base).toHaveClass(/selected/);
  const writes: string[] = [];
  page.on('request', request => {
    if (request.method() !== 'GET' && request.url().includes('/api/rsforms/')) writes.push(request.url());
  });
  await chain.focus();
  await chain.press('Enter');
  await expect(dialog.getByRole('listitem')).toHaveCount(1);
  await expect(dialog.locator(':focus')).toHaveCount(1);
  await expect(page.locator('[inert] main')).toHaveCount(1);
  await page.keyboard.press('f');
  await page.keyboard.press('Escape');
  await expect(chain).toBeFocused();
  await expect(base).toHaveClass(/selected/);
  expect(writes).toEqual([]);
  await page.getByRole('button', { name: 'Связность КС', exact: true }).click();
  await expect(dialog).toContainText('Дефект связности КС');
  const sidebar = dialog.locator('aside');
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 800 });
    await expect
      .poll(() =>
        sidebar.evaluate(el => {
          const frame = el.closest('[role="dialog"]')!;
          const rect = frame.getBoundingClientRect();
          const list = el.getBoundingClientRect();
          const graph = frame.querySelector('.react-flow')!.getBoundingClientRect();
          const header = frame.querySelector('h1')!.getBoundingClientRect();
          return Math.max(
            Math.abs(rect.right - frame.clientLeft - list.right),
            Math.abs(rect.bottom - frame.clientTop - list.bottom),
            Math.abs(header.bottom - graph.top),
            Math.abs(window.innerWidth < 768 ? graph.bottom - list.top : graph.right - list.left),
            el.scrollWidth - el.clientWidth
          );
        })
      )
      .toBeLessThan(2);
    await expect(dialog.locator('.react-flow__node').first()).toBeInViewport();
    await expect(dialog.locator('.react-flow__node').last()).toBeInViewport();
  }
  await sidebar.getByRole('button', { name: /Компонента 2/ }).click();
  await expect(sidebar.getByRole('button', { name: /Компонента 2/ })).toHaveAttribute('aria-pressed', 'true');
});

test('OSS page loads, switches tabs, and shows 404 for missing schema', async ({ page, api }) => {
  const ossID = 401;
  api.dataOss.set(ossID, createOssMock(ossID, 'Тестовая ОСС'));

  await page.goto(`/oss/${ossID}`, { waitUntil: 'domcontentloaded' });

  await expect(page.getByRole('tab', { name: 'Паспорт' })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Граф' })).toBeVisible();

  await page.getByRole('tab', { name: 'Паспорт' }).click();
  const contents = page.locator('#oss-stats-composition');
  await contents.getByText('Подробнее', { exact: true }).click();
  await expect(contents.getByText('Релятивизация', { exact: true })).toBeVisible();

  const attachments = page.locator('#oss-stats-schemas');
  await expect(attachments.getByRole('heading', { name: 'Прикреплённые схемы' })).toBeVisible();
  await attachments.getByText('Подробнее', { exact: true }).click();
  await expect(attachments.getByText('Релятивиз. схемы', { exact: true })).toBeVisible();

  const graphTab = page.getByRole('tab', { name: 'Граф' });
  await graphTab.click();
  await expect(graphTab).toHaveAttribute('aria-selected', 'true');

  await page.goto('/oss/999999', { waitUntil: 'domcontentloaded' });
  await expect(page.getByText(/отсутствует/i).first()).toBeVisible();
  await expect(page.getByRole('link', { name: 'Библиотека' }).first()).toBeVisible();
});

test('long OSS operation tooltips scroll only their content', async ({ page, api }) => {
  const oss = createOssMock(424);
  oss.operations.push({
    id: 1,
    oss: oss.id,
    operation_type: OperationType.SYNTHESIS,
    alias: 'ДС',
    title: 'Назначение дежурных',
    description: 'Смена\n'.repeat(25),
    parent: null,
    is_import: false,
    has_additions: false,
    result: null
  });
  api.dataOss.set(oss.id, oss);

  await page.setViewportSize({ width: 960, height: 850 });
  await page.goto(`/oss/${oss.id}`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('tab', { name: 'Граф' }).click();
  const tooltip = page.locator('#operation_tooltip');
  // The graph can still be fitting its nodes into the viewport on the first hover.
  await expect(async () => {
    await page.locator('[data-tooltip-id="operation_tooltip"]').hover();
    await expect(tooltip).toBeVisible({ timeout: 1500 });
  }).toPass({ timeout: 10000 });
  const content = tooltip.locator('.react-tooltip-content-wrapper');
  expect(await tooltip.evaluate(el => el.scrollHeight - el.clientHeight)).toBe(0);
  await content.hover();
  await page.mouse.wheel(0, 1000);
  // Fractional tooltip positions can round the three scroll metrics independently.
  await expect
    .poll(() => content.evaluate(el => el.scrollTop > 0 && el.scrollHeight - el.clientHeight - el.scrollTop <= 1))
    .toBe(true);
});

test('OSS synthesis warns about a function and a structure but submits the pair', async ({ page, api }) => {
  const functions = createRSFormMock(421);
  functions.items.push(createCstMock(1, 'X1', CstType.BASE), createCstMock(2, 'F1', CstType.FUNCTION, '[c∈X1] c'));
  const structures = createRSFormMock(422);
  structures.items.push(createCstMock(3, 'X2', CstType.BASE), createCstMock(4, 'S1', CstType.STRUCTURED, 'ℬ(X2×X2)'));
  const oss = createOssMock(423);
  for (const schema of [functions, structures]) {
    api.dataRSForms.set(schema.id, schema);
    const id = oss.operations.length + 1;
    oss.operations.push({
      id,
      oss: oss.id,
      operation_type: OperationType.INPUT,
      alias: schema.alias,
      title: schema.title,
      description: '',
      parent: null,
      is_import: false,
      has_additions: true,
      result: schema.id
    });
    oss.layout.push({ nodeID: `o${id}`, x: id * 200, y: 0, width: 150, height: 40 });
  }
  api.dataOss.set(oss.id, oss);
  const endpoint = `/api/oss/${oss.id}/create-synthesis`;
  await page.route(`**${endpoint}`, route => route.fulfill({ status: 201, json: { new_operation: 3, oss } }));
  await page.goto(`/oss/${oss.id}`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('tab', { name: 'Граф' }).click();
  await page.getByRole('button', { name: /^Добавить/ }).click();
  await page.getByRole('button', { name: /Синтез концептуальных схем/ }).click();
  const dialog = page.getByRole('dialog', { name: 'Синтез' });
  const create = dialog.getByRole('button', { name: 'Создать', exact: true });
  await dialog.getByRole('textbox', { name: 'Сокращение' }).fill('Syn');
  await expect(create).toBeDisabled();
  const options = page.locator('[data-slot="popover-content"][data-open]');
  for (const schema of [functions, structures]) {
    await dialog.getByRole('combobox').last().click();
    await options.getByRole('button', { name: new RegExp(`^${schema.alias}`) }).click();
  }
  await dialog.getByRole('tab', { name: 'Отождествления' }).click();
  for (const [index, alias] of ['F1', 'S1'].entries()) {
    await dialog.getByRole('combobox').filter({ hasText: 'Аргумент' }).first().click();
    await options.getByRole('button', { name: new RegExp(`^${oss.operations[index].alias}`) }).click();
    await dialog.getByRole('combobox').filter({ hasText: 'Выберите конституенту' }).first().click();
    await options.getByRole('button', { name: new RegExp(`^${alias}`) }).click();
  }
  await dialog.getByRole('button', { name: 'Добавить в таблицу отождествлений' }).click();
  await expect(dialog.locator('textarea:visible')).toHaveValue(/разным классам/);
  await expect(create).toBeEnabled();
  const saved = waitForApiResponse(page, { url: endpoint, method: 'POST' });
  await create.click();
  expect((await saved).request().postDataJSON()).toMatchObject({
    arguments: [1, 2],
    substitutions: [{ original: 4, substitution: 2 }]
  });
});

test('OSS Add offers an editable title and saves relativization from the parameters', async ({ page, api }) => {
  const schema = createRSFormMock(402, 'Родственные отношения');
  schema.items.push({
    id: 1,
    alias: 'X1',
    convention: '',
    crucial: false,
    cst_type: CstType.BASE,
    definition_formal: '',
    typification_manual: '',
    value_is_property: false,
    definition_raw: '',
    definition_resolved: '',
    term_raw: 'индивиды',
    term_resolved: 'индивиды',
    term_forms: []
  });
  api.dataRSForms.set(schema.id, schema);

  const oss = createOssMock(403);
  oss.blocks.push({ id: 1, oss: oss.id, title: 'Семья', parent: null, description: '' });
  oss.layout.push({ nodeID: 'b1', x: 0, y: 120, width: 300, height: 150 });
  oss.operations.push({
    id: 1,
    oss: oss.id,
    operation_type: OperationType.INPUT,
    alias: schema.alias,
    title: schema.title,
    description: '',
    parent: null,
    is_import: false,
    has_additions: true,
    result: schema.id
  });
  oss.layout.push({ nodeID: 'o1', x: 0, y: 0, width: 150, height: 40 });
  api.dataOss.set(oss.id, oss);

  await page.route('**/api/cctext/inflect', async route => {
    expect(route.request().postDataJSON()).toEqual({ text: 'индивиды', grams: 'gent' });
    await route.fulfill({ json: { result: 'индивидов' } });
  });

  await page.goto(`/oss/${oss.id}`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('tab', { name: 'Граф' }).click();
  const add = page.getByRole('button', { name: /^Добавить/ });
  await add.click();
  await page.getByRole('button', { name: 'Релятивизация', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Релятивизация' });
  await expect(dialog.getByRole('combobox', { name: 'Исходная схема' })).toBeFocused();
  await expect(dialog.locator('#help-concept-relativization')).toBeVisible();
  await dialog.getByRole('button', { name: 'Открыть варианты справки' }).click();
  await dialog.getByRole('button', { name: 'Быстрый гид' }).click();

  const sourceStep = page.getByRole('dialog', { name: 'Исходная схема' });
  await expect(sourceStep).toBeVisible();
  await sourceStep.getByRole('button', { name: 'Начать' }).click();
  await page
    .getByRole('dialog', { name: 'Релятивизируемая конституента и исключения' })
    .getByRole('button', { name: 'Далее' })
    .click();
  const resultStep = page.getByRole('dialog', { name: 'Паспорт операции' });
  await resultStep.getByRole('button', { name: 'Завершить' }).click();
  await expect(resultStep).toHaveCount(0);
  const passport = dialog.getByRole('group', { name: 'Паспорт операции' });
  await expect(passport.getByRole('combobox', { name: 'Родительский блок' })).toBeVisible();
  await expect(passport.getByRole('button', { name: 'Добавить описание' })).toBeVisible();

  await page.getByRole('combobox', { name: 'Исходная схема' }).click();
  await page.getByRole('button', { name: /^KS_402.*Родственные отношения/ }).click();
  await page.getByRole('combobox', { name: 'Фокус релятивизации' }).click();
  await page.getByRole('button', { name: /^X1.*индивиды/ }).click();

  const title = dialog.getByRole('textbox', { name: 'Название' });
  await expect(title).toHaveValue('Родственные отношения – релятивизация индивидов');
  await title.fill('Моё название');
  await dialog.getByRole('textbox', { name: 'Сокращение' }).fill('РО-р');
  await expect(title).toHaveValue('Моё название');
  await dialog.getByRole('textbox', { name: 'Имя одного контекста' }).fill('группа');
  await dialog.getByText('Отмена', { exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(add).toBeFocused();

  await add.click();
  await page.getByRole('button', { name: 'Релятивизация', exact: true }).click();
  await dialog.getByRole('button', { name: 'Открыть варианты справки' }).click();
  await api.setupAuth(page.context());
  const newPage = page.context().waitForEvent('page');
  await dialog.getByRole('button', { name: 'Читать справку' }).click();
  const manual = await newPage;
  await expect(manual).toHaveURL(/\/manuals\?topic=concept-relativization$/);
  await expect(manual.getByRole('heading', { name: 'Релятивизация', level: 1 })).toBeVisible();
  await manual.close();
  await expect(dialog).toBeVisible();

  const result = createRSFormMock(404, 'Результат');
  api.dataRSForms.set(result.id, result);
  const created = {
    ...oss.operations[0],
    id: 2,
    operation_type: OperationType.RELATIVIZATION,
    alias: 'РО-р',
    title: result.title,
    result: result.id
  };
  const endpoint = `/api/oss/${oss.id}/create-relativization`;
  await page.route(`**${endpoint}`, route =>
    route.fulfill({
      status: 201,
      json: {
        new_operation: created.id,
        oss: {
          ...oss,
          operations: [...oss.operations, created],
          layout: [...oss.layout, { nodeID: 'o2', x: 200, y: 0, width: 150, height: 40 }],
          arguments: [{ operation: created.id, argument: oss.operations[0].id }]
        }
      }
    })
  );
  await dialog.getByRole('combobox', { name: 'Исходная схема' }).click();
  await page.getByRole('button', { name: /^KS_402.*Родственные отношения/ }).click();
  const target = dialog.getByRole('combobox', { name: 'Фокус релятивизации' });
  await expect(target).toHaveText('Фокус релятивизации');
  const context = dialog.getByRole('textbox', { name: 'Имя одного контекста' });
  await expect(context).toHaveValue('');
  await dialog.getByRole('textbox', { name: 'Название' }).fill(result.title);
  await dialog.getByRole('textbox', { name: 'Сокращение' }).fill('РО-р');
  const create = dialog.getByRole('button', { name: 'Создать', exact: true });
  await expect(create).toBeDisabled();
  await target.click();
  await page.getByRole('button', { name: /^X1.*индивиды/ }).click();
  await expect(create).toBeDisabled();
  await context.fill('   ');
  await expect(create).toBeDisabled();
  await context.fill('  группа  ');
  await expect(create).toBeEnabled();

  const saved = waitForApiResponse(page, { url: endpoint, method: 'POST' });
  const opened = waitForAppURL(page, new RegExp(`/rsforms/${result.id}(?:[/?]|$)`));
  await page.setViewportSize({ width: 320, height: 680 });
  const panel = dialog.locator('[class*="@container/modal"]');
  await expect.poll(() => panel.evaluate(el => el.scrollWidth - el.clientWidth)).toBe(0);
  await expect(create).toBeInViewport({ ratio: 1 });
  await create.click();
  const submission = (await saved).request().postDataJSON() as CreateRelativizationDTO;
  await opened;
  expect(submission).toMatchObject({ context_name: 'группа', target: 1 });
  expect(submission).not.toHaveProperty('revision');
  expect(submission).not.toHaveProperty('edits');
  await expect(dialog).toHaveCount(0);
});

function createRelativizationResult() {
  const result = createRSFormMock(405, 'Результат релятивизации');
  result.is_produced = true;
  result.items = [
    createCstMock(41, 'X1', CstType.BASE),
    createCstMock(42, 'S1', CstType.STRUCTURED, 'ℬ(ℬ(X1))'),
    createCstMock(43, 'F1', CstType.FUNCTION, '[x∈X1] x'),
    createCstMock(44, 'A2', CstType.AXIOM, 'X1≠∅'),
    createCstMock(45, 'A3', CstType.AXIOM, 'X1=X1')
  ];
  result.projected = [41, 42, 43, 44];
  result.inheritance = [{ child: 42, child_source: result.id, parent: 1, parent_source: 402 }];
  return result;
}

test('OSS relativization locks the projected expression and leaves its texts editable', async ({ page, api }) => {
  const result = createRelativizationResult();
  api.dataRSForms.set(result.id, result);

  await page.goto('/rsforms/' + result.id + '?tab=2&active=42', { waitUntil: 'domcontentloaded' });
  const expression = page.locator('#cst_expression .cm-content');
  await expect(expression).toHaveText('ℬ(ℬ(X1))');
  await expect(expression).toHaveAttribute('contenteditable', 'false');
  await expect(page.locator('#cst_term .cm-content')).toHaveAttribute('contenteditable', 'true');
  await expect(page.locator('#cst_convention')).toBeEditable();
  await expect(page.getByRole('button', { name: /Перейти к исходной конституенте/ })).toBeEnabled();

  await page.goto('/rsforms/' + result.id + '?tab=2&active=43', { waitUntil: 'domcontentloaded' });
  await expect(expression).toHaveText('[x∈X1] x');
  await expect(expression).toHaveAttribute('contenteditable', 'false');
  await expect(page.locator('#cst_term .cm-content')).toHaveAttribute('contenteditable', 'true');
});

test('A source refresh preserves a linked passport draft and updates untouched fields', async ({ page, api }) => {
  const result = createRelativizationResult();
  api.dataRSForms.set(result.id, result);
  await page.goto('/rsforms/405', { waitUntil: 'domcontentloaded' });
  const title = page.locator('#schema_title');
  const alias = page.locator('#schema_alias');
  const description = page.locator('#schema_comment');
  await title.fill('Мой заголовок');
  await alias.fill('MyDraft');
  const save = page.getByRole('button', { name: 'Сохранить изменения' });
  await expect(save).toBeEnabled();

  api.dataRSForms.set(result.id, {
    ...result,
    time_update: '2030-01-01T00:00:00Z',
    description: 'Новое описание'
  });
  const refreshed = waitForApiResponse(page, { url: '/api/rsforms/405/details', method: 'GET' });
  await page.evaluate(() => {
    const channel = new BroadcastChannel('portal-schema-sync');
    channel.postMessage({ sourceId: 'source-tab', itemID: 402 });
    channel.close();
  });
  await refreshed;
  await expect(description).toHaveValue('Новое описание');
  await expect(title).toHaveValue('Мой заголовок');
  await expect(alias).toHaveValue('MyDraft');
  await expect(save).toBeEnabled();
  await page.getByRole('button', { name: 'Сбросить изменения' }).click();
  await expect(title).toHaveValue(result.title);
  await expect(alias).toHaveValue(result.alias);
  await expect(description).toHaveValue('Новое описание');
  await expect(save).toBeDisabled();
});

test('Generated axioms without a predecessor are protected in both editors', async ({ page, api }) => {
  const result = createRelativizationResult();
  api.dataRSForms.set(result.id, result);
  api.dataRSModels.set(406, createRSModelMock(406, result.id));

  for (const path of ['/models/406?tab=4&active=44', '/rsforms/405?tab=2&active=44']) {
    await page.goto(path, { waitUntil: 'domcontentloaded' });
    const expression = page.locator('#cst_expression .cm-content');
    await expect(expression).toHaveText('X1≠∅');
    await expect(expression).toHaveAttribute('contenteditable', 'false');
    await expect(page.getByRole('button', { name: 'Удаление конституенты' })).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Переместить выше' })).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Клонировать конституенту' })).toBeEnabled();
    await expect(page.locator('#cst_term .cm-content')).toHaveAttribute('contenteditable', 'true');
    await expect(page.locator('#cst_definition .cm-content')).toHaveAttribute('contenteditable', 'true');
  }
  await expect(page.getByRole('button', { name: 'Нет исходной конституенты' })).toBeDisabled();
  await page.getByRole('button', { name: 'Переименовать', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.locator('#dlg_cst_type')).toBeDisabled();
  const alias = dialog.locator('#dlg_cst_alias');
  await expect(alias).toHaveValue('A2');
  const rename = dialog.getByRole('button', { name: 'Переименовать', exact: true });
  await alias.fill('A3');
  await expect(rename).toBeDisabled();
  await alias.fill('A77');
  await expect(rename).toBeEnabled();
});

test('A generated axiom protects a mixed selection from deletion and reordering', async ({ page, api }) => {
  const result = createRelativizationResult();
  api.dataRSForms.set(result.id, result);
  await page.goto('/rsforms/' + result.id + '?tab=1', { waitUntil: 'domcontentloaded' });
  const list = page.locator('[data-tour="list-table"]');
  const generated = list.getByText('A2', { exact: true });
  const own = list.getByText('A3', { exact: true });
  const remove = page.getByRole('button', { name: 'Удалить выделенные', exact: true });
  await expect(generated).toHaveCSS('border-top-style', 'dashed');
  await expect(own).toHaveCSS('border-top-style', 'solid');
  await own.click();
  await expect(remove).toBeEnabled();
  await expect(page.getByRole('button', { name: 'Переместить выше' })).toBeEnabled();
  await generated.click({ modifiers: ['ControlOrMeta'] });
  await expect(page.locator('[data-tour="list-selection"]')).toHaveText('Выбраны 2 из 5');
  await expect(remove).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Переместить выше' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Переключить статус ключевой' })).toBeDisabled();
  await page.keyboard.press('Delete');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await generated.click({ modifiers: ['ControlOrMeta'] });
  await expect(remove).toBeEnabled();
  await page.keyboard.press('Delete');
  await expect(page.getByRole('dialog')).toBeVisible();
});
