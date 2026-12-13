import { create } from 'zustand';

/** Application layout state manager. */
interface AppLayoutStore {
  noNavigation: boolean;
  toggleNoNavigation: () => void;

  noFooter: boolean;
  hideFooter: (value?: boolean) => void;

  toastBottom: boolean;
  setToastBottom: (value: boolean) => void;
}

export const useAppLayoutStore = create<AppLayoutStore>()(set => ({
  noNavigation: false,
  toggleNoNavigation: () => set(state => ({ noNavigation: !state.noNavigation })),

  noFooter: false,
  hideFooter: value =>
    set(state => {
      const next = value ?? true;
      return state.noFooter === next ? state : { noFooter: next };
    }),

  toastBottom: false,
  setToastBottom: value => set(state => (state.toastBottom === value ? state : { toastBottom: value }))
}));

// Portaled dialogs outside the layout inherit only the static dimensions.
export function useFooterHeight(): string {
  const noFooter = useAppLayoutStore(state => state.noFooter);
  const hidden = useAppLayoutStore(state => state.noNavigation);
  return noFooter ? '0px' : `var(--visible-footer-height, ${hidden ? '0px' : 'var(--footer-height)'})`;
}

/** Scroll viewport below the navigation, including the footer. */
export function useViewportHeight(): string {
  const hidden = useAppLayoutStore(state => state.noNavigation);
  return `calc(100dvh - var(--visible-navigation-height, ${hidden ? '0px' : 'var(--navigation-height)'}))`;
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
