// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

import { IntlPreferencesProvider } from '@/i18n/intl-provider';
import { LibraryItemType } from '@rsconcept/domain/library';

import { FormCreateItem } from './form-create-item';

vi.mock('../../components/pick-location', () => ({ PickLocation: () => null }));
vi.hoisted(() => {
  Object.defineProperty(navigator, 'languages', { value: ['ru-RU'] });
});
const createItem = vi.fn();
vi.mock('@/app', () => ({ useConceptNavigation: () => ({}), urls: {} }));
vi.mock('../../backend/use-library', () => ({ useLibrary: () => ({ items: [] }) }));
vi.mock('../../backend/use-create-item', () => ({
  useCreateItem: () => ({ createItem, isPending: false, reset: vi.fn() })
}));

afterEach(cleanup);

it('shows required fields on an empty OSS submission and blocks the request', async () => {
  render(
    <IntlPreferencesProvider>
      <FormCreateItem initialType={LibraryItemType.OSS} />
    </IntlPreferencesProvider>
  );
  fireEvent.click(screen.getByRole('button', { name: 'Создать' }));
  expect(await screen.findAllByText('Обязательное поле')).toHaveLength(2);
  expect(createItem).not.toHaveBeenCalled();
});
