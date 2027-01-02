'use client';

import { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';

import { useTx } from '@/i18n';

import { Button } from '@/components/control';
import { cn } from '@/components/utils';

import { scheduleFocusRestore } from '../utils/focus';

interface TourInvitationProps {
  /** Tour title shown in the invitation heading. */
  title: string;
  /** Short purpose blurb for the offered tour. */
  purpose: React.ReactNode;
  /** Number of steps; shown as a localized count label. */
  stepCount: number;
  /** When true, primary action uses Resume wording and resumes at a saved step. */
  canResume: boolean;
  /** Accepts the offer and starts/resumes the tour. */
  onStart: () => void;
  /** Dismisses the offer for this session only (`sessionDismissed`). */
  onDecline: () => void;
}

/**
 * Soft auto-start offer: no dimmed backdrop, no `#root` inert.
 * Focus stays in the invitation until Start or Not now.
 * Escape and Not now only suppress the offer for this session.
 */
export function TourInvitation({ title, purpose, stepCount, canResume, onStart, onDecline }: TourInvitationProps) {
  const tx = useTx();
  const titleId = useId();
  const purposeId = useId();
  const stepsId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const declinedRef = useRef(false);
  const stepsLabel = tx('tx.onboarding.invite.steps', { count: stepCount });
  const primaryLabel = canResume ? tx('tx.onboarding.resume') : tx('tx.onboarding.start');

  function decline() {
    declinedRef.current = true;
    onDecline();
  }

  useEffect(
    function declineOnEscape() {
      function onKeyDown(event: KeyboardEvent) {
        if (event.key === 'Escape') {
          declinedRef.current = true;
          onDecline();
        }
      }
      // Bubble phase so capture-phase handlers on other overlays can take Escape first.
      window.addEventListener('keydown', onKeyDown);
      return function removeEscapeListener() {
        window.removeEventListener('keydown', onKeyDown);
      };
    },
    [onDecline]
  );

  useEffect(function trapInvitationFocus() {
    const dialog = dialogRef.current;
    if (!dialog) {
      return;
    }
    const invitationDialog = dialog;
    previousFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;

    function invitationButtons() {
      return [...invitationDialog.querySelectorAll<HTMLButtonElement>('button')].filter(button => !button.disabled);
    }

    invitationButtons()[0]?.focus();

    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Tab') {
        return;
      }
      const buttons = invitationButtons();
      if (buttons.length === 0) {
        return;
      }
      const first = buttons[0];
      const last = buttons[buttons.length - 1];
      const active = document.activeElement;
      if (!(active instanceof Node) || !invitationDialog.contains(active)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
        return;
      }
      if (event.shiftKey && active === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    }

    function onFocusIn(event: FocusEvent) {
      if (event.target instanceof Node && !invitationDialog.contains(event.target)) {
        invitationButtons()[0]?.focus();
      }
    }

    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('focusin', onFocusIn);
    return function removeTrap() {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('focusin', onFocusIn);
      if (declinedRef.current) {
        scheduleFocusRestore(previousFocusRef.current);
      }
    };
  }, []);

  return createPortal(
    <div
      className='fixed inset-0 z-topmost'
      data-testid='tour-invitation-layer'
      onMouseDown={event => {
        if (event.target === event.currentTarget) {
          event.preventDefault();
          dialogRef.current?.querySelector<HTMLElement>('button')?.focus();
        }
      }}
    >
      <div
        data-testid='tour-invitation-backdrop'
        className='pointer-events-none absolute inset-0 bg-transparent'
        aria-hidden
      />
      <div
        className={cn(
          'pointer-events-none absolute',
          'inset-x-3 bottom-[calc(var(--footer-height)+0.75rem)] sm:inset-x-auto sm:right-4 sm:left-auto',
          'motion-reduce:transition-none'
        )}
      >
        <div
          ref={dialogRef}
          role='dialog'
          aria-modal='true'
          aria-labelledby={titleId}
          aria-describedby={`${purposeId} ${stepsId}`}
          data-testid='tour-invitation'
          className={cn(
            'pointer-events-auto w-full sm:w-96 max-w-[calc(100vw-1.5rem)]',
            'flex flex-col gap-3 px-4 py-3',
            'rounded-xl border shadow-lg outline-hidden',
            'bg-popover text-popover-foreground',
            'transition-opacity duration-200 ease-in-out motion-reduce:transition-none'
          )}
        >
          <div className='flex flex-col gap-1.5'>
            <strong id={titleId} className='text-base leading-tight'>
              {title}
            </strong>
            <div id={purposeId} className='text-sm leading-relaxed line-clamp-3'>
              {purpose}
            </div>
            <p id={stepsId} className='text-xs text-muted-foreground'>
              {stepsLabel}
            </p>
          </div>

          <div className='flex flex-wrap items-center justify-center gap-6 text-sm'>
            <Button text={tx('tx.onboarding.notNow')} title={tx('tx.onboarding.notNow')} onClick={decline} />
            <Button data-tour-primary-action text={primaryLabel} title={primaryLabel} onClick={onStart} colorSubmit />
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
