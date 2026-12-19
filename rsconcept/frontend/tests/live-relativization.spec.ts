import { randomBytes } from 'node:crypto';

import { expect, test } from '@playwright/test';

import { type OperationCreatedResponse } from '@/features/oss/backend/types';
import { type RSFormDTO } from '@/features/rsform';

function required(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing ${name} for the isolated Portal scenario`);
  }
  return value;
}

test('relativization retries a stale creation and allows editing result texts', async ({ page, context }) => {
  const site = required('PORTAL_TEST_SITE');
  const api = required('PORTAL_TEST_API');
  const username = required('PORTAL_TEST_USER');
  const password = required('PORTAL_TEST_PASSWORD');
  test.setTimeout(120_000);
  for (const endpoint of [site, api]) {
    expect(new URL(endpoint).hostname).toMatch(/^(localhost|127\.0\.0\.1)$/);
  }
  await page.goto('/login', { waitUntil: 'domcontentloaded' });
  await page.getByRole('textbox', { name: 'Логин или email' }).fill(username);
  await page.getByRole('textbox', { name: 'Пароль' }).fill(password);
  await page.getByRole('button', { name: 'Войти', exact: true }).click();
  await page.waitForURL('**/library**');

  async function call<T>(method: string, path: string, data?: object): Promise<T> {
    const cookie = (await context.cookies(api)).find(item => item.name === 'csrftoken');
    const response = await context.request.fetch(api + path, {
      method,
      data,
      headers: { 'Origin': site, 'X-CSRFToken': cookie?.value ?? '' }
    });
    expect(response.ok(), await response.text()).toBe(true);
    return response.json() as Promise<T>;
  }

  const suffix = randomBytes(4).toString('hex');
  const metadata = { alias: 'CS' + suffix, title: 'Проверка графа', access_policy: 'private', location: '/U' };
  const source = await call<{ id: number }>('POST', '/api/rsforms/create-from-data', {
    item_data: metadata,
    schema_data: {
      attribution: [],
      items: [
        {
          id: 1,
          alias: 'X1',
          cst_type: 'basic',
          term_raw: 'вершины',
          term_forms: [{ tags: 'gent,plur', text: 'вершин' }],
          convention: 'Множество вершин.'
        },
        {
          id: 2,
          alias: 'S1',
          cst_type: 'structure',
          term_raw: 'рёбра',
          definition_formal: 'ℬ(X1×X1)',
          convention: 'Упорядоченные пары вершин.'
        },
        { id: 3, alias: 'D1', cst_type: 'term', term_raw: 'число вершин', definition_formal: 'card(X1)' },
        {
          id: 4,
          alias: 'A1',
          cst_type: 'axiom',
          term_raw: 'Непустота',
          definition_formal: 'D1>0',
          definition_raw: 'Число @{X1|gent,plur} положительно.'
        }
      ]
    }
  });
  const oss = await call<{ id: number }>('POST', '/api/library', {
    ...metadata,
    alias: 'OS' + suffix,
    title: 'ОСС для проверки релятивизации',
    item_type: 'oss'
  });
  const attached = await call<OperationCreatedResponse>('POST', '/api/oss/' + oss.id + '/import-schema', {
    item_data: { alias: metadata.alias, title: metadata.title, parent: null },
    source: source.id,
    clone_source: false,
    layout: [],
    position: { x: 0, y: 0, width: 180, height: 66 }
  });

  const openGraph = async () => {
    await page.goto('/oss/' + oss.id + '?tab=1', { waitUntil: 'domcontentloaded' });
    await page.locator('.react-flow__node[data-id="o' + attached.new_operation + '"]').waitFor();
  };
  await openGraph();
  await page.locator('.react-flow__node[data-id="o' + attached.new_operation + '"]').click();
  await page.getByRole('button', { name: /^Добавить/ }).click();
  await page.getByRole('button', { name: 'Релятивизация', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Релятивизация' });
  await dialog.getByRole('combobox', { name: 'Фокус релятивизации' }).click();
  await page.getByRole('button', { name: /^X1.*вершины/ }).click();
  await dialog.getByRole('textbox', { name: 'Имя одного контекста' }).fill('набор вершин');
  await dialog.getByRole('textbox', { name: 'Сокращение' }).fill('REL' + suffix);
  const preview = dialog.getByRole('button', { name: 'Проверить тексты' });
  await preview.click();
  const summaries = dialog.locator('[data-review] > button');
  await summaries.first().waitFor();
  for (const summary of await summaries.all()) await summary.click();
  const term = dialog.locator('[data-review=F1] textarea').first();
  const manual = 'Размер выбранного набора';
  await term.fill(manual);
  for (const checkbox of await dialog.getByRole('checkbox').all()) await checkbox.click();
  const create = dialog.getByRole('button', { name: 'Подтвердить тексты и создать КС', exact: true });
  await page.route(
    '**/create-relativization',
    route =>
      route.continue({
        postData: JSON.stringify({ ...route.request().postDataJSON(), revision: '0'.repeat(64) })
      }),
    { times: 1 }
  );
  const rejected = page.waitForResponse(response => response.url().endsWith('/create-relativization'));
  await create.click();
  expect((await rejected).status()).toBe(409);
  await expect(term).toHaveValue(manual);
  const unchanged = await call<OperationCreatedResponse['oss']>('GET', '/api/oss/' + oss.id + '/details');
  expect(unchanged.operations).toHaveLength(1);
  await dialog.getByRole('button', { name: 'К параметрам релятивизации' }).click();
  await preview.click();
  await dialog.locator('[data-review=F1] > button').click();
  await expect(term).toHaveValue(manual);

  const saved = page.waitForResponse(response => response.url().endsWith('/create-relativization'));
  await create.dblclick();
  const response = await saved;
  expect(response.status(), await response.text()).toBe(201);
  const data = (await response.json()) as OperationCreatedResponse;
  const result = data.oss.operations.find(row => row.id === data.new_operation)!.result;
  const stored = await call<RSFormDTO>('GET', '/api/rsforms/' + result + '/details');
  const confirmed = stored.items.find(row => row.alias === 'F1')!;
  expect(confirmed).toMatchObject({
    term_raw: manual,
    term_resolved: manual,
    definition_formal: '[c∈S2] card(c)',
    definition_raw: 'Определяет число вершин в выбранном наборе.',
    convention: ''
  });
  expect(stored.items.find(row => row.alias === 'X1')!.term_forms).toContainEqual({
    tags: 'gent,plur',
    text: 'вершин'
  });
  const axiom = stored.items.find(row => row.alias === 'A1')!;
  expect(axiom.definition_raw).toContain('@{X1|gent,plur}');
  expect(axiom.definition_resolved).toContain('Число вершин положительно.');
  const after = await call<OperationCreatedResponse['oss']>('GET', '/api/oss/' + oss.id + '/details');
  expect(after.operations).toHaveLength(2);
  const axis = stored.items.find(row => row.term_raw === 'вершины (набор вершин)')!;
  expect(stored.items.some(row => row.term_raw === 'рёбра (набор вершин)')).toBe(true);
  expect(axis.convention).toBe(
    'Семейство «набор вершин» состоит из допустимых подмножеств множества «вершины»\n\nМножество вершин.'
  );
  expect(stored.projected).toContain(axis.id);
  const edited = 'Конвенция допустимых наборов вершин.';
  await call('PATCH', '/api/rsforms/' + result + '/update-cst', {
    target: axis.id,
    item_data: { convention: edited }
  });
  const updated = await call<RSFormDTO>('GET', '/api/rsforms/' + result + '/details');
  expect(updated.items.find(row => row.id === axis.id)?.convention).toBe(edited);
  await openGraph();
  const edge = page.locator('.react-flow__edge[data-id="o' + attached.new_operation + '-o' + data.new_operation + '"]');
  await expect(edge).toHaveCount(1);
  await expect(edge.locator('path.react-flow__edge-path')).toHaveAttribute('marker-end', /url/);
});
