// @vitest-environment jsdom
import type { ComponentProps, PropsWithChildren } from 'react';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

import { IntlPreferencesProvider } from '@/i18n/intl-provider';

import type { ModalForm } from '@/components/modal';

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
  ModalForm: ({ children, secondaryAction }: ComponentProps<typeof ModalForm>) => (
    <div>
      {children}
      {secondaryAction ? (
        <button type='button' disabled={secondaryAction.disabled} onClick={secondaryAction.onClick}>
          {secondaryAction.text}
        </button>
      ) : null}
    </div>
  ),
  ModalView: ({ children }: PropsWithChildren) => <div>{children}</div>
}));
const useSchemaEdit = vi.hoisted(() => vi.fn());
vi.mock('../../pages/rsform-page/schema-edit-context', () => ({ useSchemaEdit }));

afterEach(cleanup);

function openSurvey(selected: string[], connected = false) {
  const data = schemaRSForm.parse(fixture.schema);
  data.items = data.items.slice(0, connected ? 10 : 9);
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
  fireEvent.click(screen.getByRole('button', { name: 'Связать понятия' }));
  return schema;
}
const select = (label: string) => screen.getByRole<HTMLSelectElement>('combobox', { name: label });
const choices = (label: string) => Array.from(select(label).options, o => o.text.split(' · ').at(-1));
it('lists every eligible concept on both sides and preserves a same-component pair', () => {
  const schema = openSurvey(['X1', 'D1']);
  expect(choices('Левый множитель')).toEqual(['X1', 'X2', 'S1', 'D1', 'D2', 'D3']);
  expect(choices('Правый множитель')).toEqual(choices('Левый множитель'));
  const left = select('Левый множитель'),
    right = select('Правый множитель');
  const x1 = String(schema.cstByAlias.get('X1')!.id),
    d1 = String(schema.cstByAlias.get('D1')!.id);
  expect([left.value, right.value]).toEqual([x1, d1]);
  fireEvent.change(left, { target: { value: d1 } });
  expect([left.value, right.value]).toEqual([d1, x1]);
});
it('opens and previews a relation on an already connected schema', () => {
  openSurvey([], true);
  fireEvent.click(screen.getByRole('button', { name: 'Остальным — «Свободно»' }));
  fireEvent.click(screen.getByRole('button', { name: 'Предпросмотр аксиом' }));
  expect(screen.getByText('ℬ(X1 × X2)')).toBeTruthy();
});
it('identifies the decision behind an inference and removes the explanation on undo', () => {
  openSurvey([]);
  const requireOne = screen.getAllByRole('button', { name: 'Требую' })[0];
  fireEvent.click(requireOne);
  const notes = screen.getAllByRole('note');
  expect(notes).toHaveLength(6);
  expect(notes[0].getAttribute('aria-description')).toContain('X1 · Однозначность · Требую');
  fireEvent.click(requireOne);
  expect(screen.queryByRole('note')).toBeNull();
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

it('focuses the new term and intercepts Escape before editor shortcuts', () => {
  openSurvey([]);
  const first = screen.getByRole('textbox', { name: 'Термин' });
  expect(document.activeElement).toBe(first);
  const shortcut = vi.fn();
  first.addEventListener('keydown', shortcut);
  fireEvent.keyDown(first, { key: 'Escape', code: 'Escape' });
  expect(shortcut).not.toHaveBeenCalled();
  expect(screen.queryByRole('combobox')).toBeNull();
});
