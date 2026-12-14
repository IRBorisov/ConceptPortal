import { expect as baseExpect, test as base } from '@playwright/test';
import { type LibraryItem } from '@rsconcept/domain/library';

import { createAuthMock } from './mocks/auth';
import { createConceptMocks, setupConcepts } from './mocks/concepts';
import { setupLibrary } from './mocks/library';
import { setupUsers } from './mocks/users';
import { E2E_TIMEOUTS } from './timeouts';

export const expect = baseExpect.configure({ timeout: E2E_TIMEOUTS.expect });

function seedDefaultLocale() {
  if (localStorage.getItem('portal.preferences')) {
    return;
  }
  localStorage.setItem('portal.preferences', JSON.stringify({ state: { locale: 'ru' }, version: 5 }));
}

/** API transport blocks POST/PATCH/DELETE without `csrftoken` in `document.cookie`. Real Django responses set it; Playwright route mocks do not. */
function seedE2eCsrfCookie() {
  if (document.cookie.split('; ').some(row => row.startsWith('csrftoken='))) {
    return;
  }
  document.cookie = 'csrftoken=e2e-playwright-csrf; path=/; SameSite=Lax';
}

/**
 * Skip auto-start tours so invitations do not block clicks.
 * Onboarding specs set `portal.onboarding.e2e-allow-auto` to opt out.
 */
function suppressAutoStartTours() {
  if (sessionStorage.getItem('portal.onboarding.e2e-allow-auto')) {
    return;
  }
  localStorage.setItem(
    'portal.onboarding',
    JSON.stringify({
      state: {
        tours: {
          'sandbox-intro': { status: 'skipped', seenVersion: 999, resumeStep: 0 },
          'library-intro': { status: 'skipped', seenVersion: 999, resumeStep: 0 }
        },
        resumeOfferTourID: null,
        resumeNesting: []
      },
      version: 1
    })
  );
}

function createApiMocks() {
  const dataLibraryItems: LibraryItem[] = [];
  return { ...createAuthMock(), ...createConceptMocks(), dataLibraryItems };
}

export const test = base.extend<{ api: ReturnType<typeof createApiMocks> }>({
  api: async ({}, provide) => {
    await provide(createApiMocks());
  },
  page: async ({ page, api }, provide) => {
    await page.addInitScript(seedDefaultLocale);
    await page.addInitScript(seedE2eCsrfCookie);
    await page.addInitScript(suppressAutoStartTours);
    await api.setupAuth(page);
    await setupUsers(page);
    await setupLibrary(page, api.dataLibraryItems);
    await setupConcepts(page, api);

    await provide(page);
  }
});
