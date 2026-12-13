import { type Page } from '@playwright/test';
import { type LibraryItem } from '@rsconcept/domain/library';

import { BACKEND_URL } from './constants';

export const dataLibraryItems: LibraryItem[] = [];

export async function setupLibrary(page: Page) {
  const favorites = new Set<number>();
  let recent: number[] = [];
  await page.route(`${BACKEND_URL}/api/library/personal*`, async route => {
    await route.fulfill({ json: { favorites: [...favorites], recent } });
  });
  await page.route(`${BACKEND_URL}/api/library/*/personal*`, async route => {
    const id = Number(new URL(route.request().url()).pathname.split('/').at(-2));
    const data = route.request().postDataJSON() as { favorite?: boolean; opened?: boolean };
    if (data.favorite === true) favorites.add(id);
    if (data.favorite === false) favorites.delete(id);
    if (data.opened) recent = [id, ...recent.filter(value => value !== id)];
    await route.fulfill({ status: 204 });
  });
  await page.route(`${BACKEND_URL}/api/library/all`, async route => {
    await route.fulfill({ json: dataLibraryItems });
  });
  await page.route(`${BACKEND_URL}/api/library/active`, async route => {
    await route.fulfill({ json: dataLibraryItems });
  });
}
