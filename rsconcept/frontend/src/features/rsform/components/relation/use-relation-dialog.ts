import { useEffectEvent, useLayoutEffect, useRef } from 'react';

import { installInteractFocusContainment } from '@/features/onboarding/utils/focus-containment';

export function useRelationDialog<T extends HTMLElement>(close: () => void, active = true, saving = false) {
  const content = useRef<T>(null);
  const cancel = useEffectEvent(() => {
    if (!saving) close();
  });
  useLayoutEffect(
    function containRelationDialog() {
      const target = content.current;
      if (!active || !target) return;
      const root = target.closest<HTMLElement>('[role="dialog"]') ?? target;
      const release = installInteractFocusContainment({ roots: [root], fallbackRoot: target });
      (target.querySelector<HTMLInputElement>('#relation-term') ?? target).focus();
      // The graph and list handle shortcuts before the modal's document listener.
      function handleEscape(event: KeyboardEvent) {
        if (event.key !== 'Escape') return;
        event.preventDefault();
        event.stopPropagation();
        cancel();
      }
      document.addEventListener('keydown', handleEscape, true);
      return () => {
        release();
        document.removeEventListener('keydown', handleEscape, true);
      };
    },
    [active]
  );
  return content;
}
