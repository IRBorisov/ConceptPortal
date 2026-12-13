import { create } from 'zustand';

import { PARAMETER } from '@/utils/constants';

/** Application layout state manager. */
interface AppLayoutStore {
  noNavigation: boolean;
  noNavigationAnimation: boolean;
  toggleNoNavigation: () => void;

  noFooter: boolean;
  hideFooter: (value?: boolean) => void;

  toastBottom: boolean;
  setToastBottom: (value: boolean) => void;
}

export const useAppLayoutStore = create<AppLayoutStore>()(set => ({
  noNavigation: false,
  noNavigationAnimation: false,
  toggleNoNavigation: () =>
    set(state => {
      if (state.noNavigation) {
        return { noNavigation: false, noNavigationAnimation: false };
      } else {
        setTimeout(function hideNavigationAfterAnimation() {
          set({ noNavigation: true, noNavigationAnimation: true });
        }, PARAMETER.moveDuration);
        return { noNavigation: false, noNavigationAnimation: true };
      }
    }),

  noFooter: false,
  hideFooter: value =>
    set(state => {
      const next = value ?? true;
      return state.noFooter === next ? state : { noFooter: next };
    }),

  toastBottom: false,
  setToastBottom: value => set(state => (state.toastBottom === value ? state : { toastBottom: value }))
}));

export const FOOTER_HEIGHT = '32px';

export function useFooterHeight(): string {
  return useAppLayoutStore(state => (state.noNavigation || state.noFooter ? '0px' : FOOTER_HEIGHT));
}

/** Scroll viewport below the navigation, including the footer. */
export function useViewportHeight(): string {
  const noNavigation = useAppLayoutStore(state => state.noNavigation);
  return noNavigation ? '100dvh' : 'calc(100dvh - var(--navigation-height))';
}

export function useMainHeight(): string {
  const viewportHeight = useViewportHeight();
  const footerHeight = useFooterHeight();
  return `calc(${viewportHeight} - ${footerHeight})`;
}

/** Keep compound offsets grouped when subtracting them from the main area. */
export function useFitHeight(offset: string, minimum: string = '0px'): string {
  const mainHeight = useMainHeight();
  return `max(calc(${mainHeight} - (${offset})), ${minimum})`;
}
