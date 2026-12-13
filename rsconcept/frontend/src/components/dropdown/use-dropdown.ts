'use client';

import { useRef, useState } from 'react';

/**
 * Manages open/close state for a dropdown container with blur-safe dismissal.
 *
 * @remarks
 * Keeps the menu open when focus moves into a portaled popover (e.g. {@link ComboBox}).
 *
 * @returns Ref to attach to the dropdown root, visibility state, and toggle/hide handlers.
 */
export function useDropdown() {
  const [isOpen, setIsOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const elementRef = useRef<HTMLDivElement>(null);

  function handleBlur(event: React.FocusEvent<HTMLDivElement>) {
    const nextTarget = event.relatedTarget as Node | null;
    if (nextTarget && elementRef.current?.contains(nextTarget)) {
      return;
    }

    // Keep open when focus moves into a popover (e.g., ComboBox menu rendered via portal)
    if (
      nextTarget instanceof Element &&
      (nextTarget.closest("[data-slot='popover-content']") || nextTarget.closest("[data-slot='popover-trigger']"))
    ) {
      return;
    }
    setIsOpen(false);
  }

  function handleEscape(event: React.KeyboardEvent<HTMLDivElement>) {
    if (!isOpen || event.key !== 'Escape') return;
    event.stopPropagation();
    setIsOpen(false);
    triggerRef.current?.focus({ preventScroll: true });
  }

  return {
    elementRef,
    triggerRef,
    handleEscape,
    isOpen,
    setIsOpen,
    handleBlur,
    toggle: () => setIsOpen(!isOpen),
    hide: () => setIsOpen(false)
  };
}
