// @vitest-environment jsdom
import type { PropsWithChildren } from 'react';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

import { IntlPreferencesProvider } from '@/i18n/intl-provider';

import fixture from '../../../sandbox/models/starter-bundles/starter-bundle.ru.json';
import { loadRSForm } from '../../backend/rsform-loader';
import { schemaRSForm } from '../../backend/types';

import { RelationRepair } from './relation-repair';

vi.hoisted(() => {
  Object.defineProperty(navigator, 'languages', { value: ['ru-RU'] });
});
vi.mock('@/app', () => ({ useUnsavedChanges: () => ({}) }));
vi.mock('@/stores/modification', () => ({ useModificationStore: () => false }));
vi.mock('@/components/modal', () => ({
  ModalForm: ({ children }: PropsWithChildren) => <div>{children}</div>,
  ModalView: ({ children }: PropsWithChildren) => <div>{children}</div>
}));
const useSchemaEdit = vi.hoisted(() => vi.fn());
vi.mock('../../pages/rsform-page/schema-edit-context', () => ({ useSchemaEdit }));

afterEach(cleanup);

function openSurvey(selected: string[], extra = false) {
  const data = schemaRSForm.parse(fixture.schema);
  data.items = data.items.slice(0, 9);
  if (extra) data.items.push({ ...data.items.find(c => c.alias === 'X2')!, id: 500001, alias: 'X3' });
  const schema = loadRSForm(data);
  useSchemaEdit.mockReturnValue({
    schema,
    selectedCst: selected.map(alias => schema.cstByAlias.get(alias)!.id),
    isContentEditable: true
  });
  render(
    <IntlPreferencesProvider>
      <RelationRepair />
    </IntlPreferencesProvider>
  );
  fireEvent.click(screen.getByRole('button', { name: 'Несвязная схема · Связать' }));
  return schema;
}
const select = (label: string) => screen.getByRole<HTMLSelectElement>('combobox', { name: label });
const choices = (label: string) => Array.from(select(label).options, o => o.text.split(' · ').at(-1));
it('prefills the selected pair and lists only the corresponding component on each side', () => {
  const schema = openSurvey(['X2', 'D1']);
  expect(screen.getAllByRole('combobox')).toHaveLength(2);
  expect(choices('Первое понятие')).toEqual(['X2']);
  expect(choices('Второе понятие')).toEqual(['X1', 'S1', 'D1', 'D2', 'D3']);
  expect(select('Второе понятие').value).toBe(String(schema.cstByAlias.get('D1')!.id));
});
it('allows choosing a third component without changing the selected concept on the other side', () => {
  const schema = openSurvey(['D1'], true);
  const right = select('Вторая компонента связности');
  expect(right.options).toHaveLength(2);
  fireEvent.change(right, { target: { value: right.options[1].value } });
  expect(choices('Второе понятие')).toEqual(['X3']);
  expect(select('Первое понятие').value).toBe(String(schema.cstByAlias.get('D1')!.id));
});
it('lists helper definitions separately and keeps the answers on return', () => {
  openSurvey([]);
  fireEvent.click(screen.getAllByRole('button', { name: 'Требую' })[0]);
  fireEvent.click(screen.getByRole('button', { name: /Осталось/ }));
  for (let i = 0; i < 5; i++) fireEvent.click(screen.getAllByRole('button', { name: 'Свободно' })[0]);
  fireEvent.click(screen.getByRole('button', { name: 'Предпросмотр аксиом' }));
  const helpers = screen.getByRole('list', { name: 'Вспомогательные понятия' });
  expect(within(helpers).getAllByRole('listitem')).toHaveLength(3);
  expect(within(helpers).getByText('Pr1(S2)')).toBeTruthy();
  expect(within(helpers).getByText('Pr2(S2)')).toBeTruthy();
  expect(within(screen.getByRole('list', { name: 'Аксиомы' })).getAllByRole('listitem')).toHaveLength(1);
  fireEvent.keyDown(document, { key: 'Escape' });
  expect(screen.getByRole('button', { name: 'Предпросмотр аксиом' })).toBeTruthy();
});

it('focuses the first selector and intercepts Escape before editor shortcuts', () => {
  openSurvey([]);
  const first = select('Первое понятие');
  expect(document.activeElement).toBe(first);
  const shortcut = vi.fn();
  first.addEventListener('keydown', shortcut);
  fireEvent.keyDown(first, { key: 'Escape', code: 'Escape' });
  expect(shortcut).not.toHaveBeenCalled();
  expect(screen.queryByRole('combobox')).toBeNull();
});
