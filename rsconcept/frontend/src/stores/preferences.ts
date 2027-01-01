import { flushSync } from 'react-dom';
import { z } from 'zod';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import { type AppLocale, inferLocaleFromNavigator } from '@/i18n';

import { localStorageKeys, PARAMETER } from '@/utils/constants';

export const videoPlayerTypes = ['vk', 'youtube'] as const;

/** Represents video player type. */
export type VideoPlayerType = (typeof videoPlayerTypes)[number];

interface PreferencesStore {
  locale: AppLocale;
  setLocale: (value: AppLocale) => void;

  darkMode: boolean;
  setDarkMode: (value: boolean) => void;
  toggleDarkMode: () => void;

  showHelp: boolean;
  toggleShowHelp: () => void;

  adminMode: boolean;
  setAdminMode: (value: boolean) => void;
  toggleAdminMode: () => void;

  libraryPagination: number;
  setLibraryPagination: (value: number) => void;

  showDataText: boolean;
  toggleShowDataText: () => void;

  showExpressionControls: boolean;
  toggleShowExpressionControls: () => void;

  showOssSidePanel: boolean;
  toggleShowOssSidePanel: () => void;

  disableCache: boolean;
  toggleDisableCache: () => void;

  preferredPlayer: VideoPlayerType;
  setPreferredPlayer: (value: VideoPlayerType) => void;
}

// Older settings may be partial. Keep known values and let Zustand fill new fields.
const storedPreferences = z
  .object({
    locale: z.enum(['ru', 'en', 'fr']),
    darkMode: z.boolean(),
    showHelp: z.boolean(),
    adminMode: z.boolean(),
    libraryPagination: z.number().int().positive(),
    showDataText: z.boolean(),
    showExpressionControls: z.boolean(),
    showOssSidePanel: z.boolean(),
    disableCache: z.boolean(),
    preferredPlayer: z.enum(videoPlayerTypes)
  })
  .partial();

function migratePreferences(raw: unknown, version: number): Partial<PreferencesStore> {
  if (version > 7) throw new Error('Unsupported preferences version');
  const result = storedPreferences.safeParse(raw);
  if (result.success) return result.data;
  if (!raw || typeof raw !== 'object') return {};
  const valid = { ...raw } as Record<string, unknown>;
  for (const issue of result.error.issues) delete valid[String(issue.path[0])];
  return storedPreferences.parse(valid);
}

// The next selection can arrive before the browser applies the previous transition.
let pendingDarkMode: boolean | undefined;

export const usePreferencesStore = create<PreferencesStore>()(
  persist<PreferencesStore, [], [], Partial<PreferencesStore>>(
    (set, get) => ({
      locale: inferLocaleFromNavigator(),
      setLocale: value =>
        set(state => {
          if (state.locale === value) {
            return state;
          }
          setTimeout(function reloadAfterLocaleChange() {
            window.location.reload();
          }, 0);
          return { locale: value };
        }),

      darkMode: initializeDarkMode(),
      toggleDarkMode: () => get().setDarkMode(!(pendingDarkMode ?? get().darkMode)),
      setDarkMode: value => {
        if ((pendingDarkMode ?? get().darkMode) === value) return;
        if (!document.startViewTransition) {
          set(applyDarkMode(value));
          return;
        }
        const style = document.createElement('style');
        style.innerHTML = `
          * {
            animation: none !important;
            transition: none !important;
          }
        `;
        document.head.appendChild(style);

        pendingDarkMode = value;
        document.startViewTransition(() => {
          if (pendingDarkMode !== value) return;
          pendingDarkMode = undefined;
          flushSync(() => {
            set(applyDarkMode(value));
          });
        });

        setTimeout(function removeTransitionDisabler() {
          document.head.removeChild(style);
        }, PARAMETER.moveDuration);
      },

      showHelp: true,
      toggleShowHelp: () => set(state => ({ showHelp: !state.showHelp })),

      adminMode: false,
      setAdminMode: value => set(state => (state.adminMode === value ? state : { adminMode: value })),
      toggleAdminMode: () => set(state => ({ adminMode: !state.adminMode })),

      libraryPagination: 20,
      setLibraryPagination: value =>
        set(state => (state.libraryPagination === value ? state : { libraryPagination: value })),

      showDataText: true,
      toggleShowDataText: () => set(state => ({ showDataText: !state.showDataText })),

      showExpressionControls: true,
      toggleShowExpressionControls: () => set(state => ({ showExpressionControls: !state.showExpressionControls })),

      showOssSidePanel: true,
      toggleShowOssSidePanel: () => set(state => ({ showOssSidePanel: !state.showOssSidePanel })),

      disableCache: false,
      toggleDisableCache: () => set(state => ({ disableCache: !state.disableCache })),

      preferredPlayer: 'vk',
      setPreferredPlayer: value => set(state => (state.preferredPlayer === value ? state : { preferredPlayer: value }))
    }),
    {
      version: 7,
      migrate: migratePreferences,
      name: localStorageKeys.preferences
    }
  )
);

function initializeDarkMode(): boolean {
  let isDark = false;
  if (localStorageKeys.preferences in localStorage) {
    const storageItem = localStorage.getItem(localStorageKeys.preferences);
    try {
      const parsed: unknown = JSON.parse(storageItem ?? '{}');
      if (typeof parsed === 'object' && parsed) {
        const state = (parsed as { state?: unknown }).state;
        if (state && typeof state === 'object') {
          const darkMode = (state as { darkMode?: unknown }).darkMode;
          if (typeof darkMode === 'boolean') {
            isDark = darkMode;
          }
        }
      }
    } catch {
      // Malformed localStorage item: keep default and don't block app startup.
    }
  } else if (window.matchMedia) {
    isDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  }
  if (isDark) {
    document.documentElement.classList.add('dark');
  } else {
    document.documentElement.classList.remove('dark');
  }
  return isDark;
}

function applyDarkMode(isDark: boolean) {
  const root = window.document.documentElement;
  if (isDark) {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }
  root.setAttribute('data-color-scheme', !isDark ? 'light' : 'dark');
  return { darkMode: isDark };
}

/** Re-read persisted preferences from localStorage and sync document theme. */
export async function rehydratePreferencesFromStorage(): Promise<void> {
  await usePreferencesStore.persist.rehydrate();
  applyDarkMode(usePreferencesStore.getState().darkMode);
}
