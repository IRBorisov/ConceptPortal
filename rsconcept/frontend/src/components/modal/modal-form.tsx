'use client';

import type { KeyboardEvent, SubmitEvent, SubmitEventHandler } from 'react';
import { useEffect, useRef } from 'react';

import { useTx } from '@/i18n';

import { type HelpTopic } from '@/features/help';
import { BadgeHelp } from '@/features/help/components/badge-help';
import { endDialogTourIfActive } from '@/features/onboarding/utils/end-dialog-tour';
import { collectFocusableRoots } from '@/features/onboarding/utils/focus-containment';

import { useEscapeKey } from '@/hooks/use-escape-key';
import { useHideActiveDialog } from '@/hooks/use-hide-active-dialog';
import { useValueTooltipAnchor } from '@/hooks/use-value-tooltip-anchor';
import { prepareTooltip } from '@/utils/format';

import { Button, MiniButton, SubmitButton } from '../control';
import { IconAlert, IconClose } from '../icons';
import { type Styling } from '../props';
import { PopoverContainerContext } from '../ui/popover';
import { cn } from '../utils';

import { ModalBackdrop } from './modal-backdrop';
import { ModalPortal } from './modal-portal';
import { useModalPlacement } from './use-modal-placement';

export interface ModalProps extends Styling {
  /** Title of the modal window. */
  header?: string;

  /** Indicates that the modal window should be scrollable. */
  overflowVisible?: boolean;

  /** Help topic to be displayed in the modal window. */
  helpTopic?: HelpTopic;

  /** Open the help page separately so this dialog keeps its state. */
  openManualInNewTab?: boolean;

  /** Optional onboarding tour started from the modal help badge. */
  tourID?: string;

  /** Callback to determine if help should be displayed. */
  hideHelpWhen?: () => boolean;
}

interface ModalFormProps extends ModalProps {
  /** Text of the submit button. */
  submitText?: string;

  /** Tooltip for the submit button when the form is invalid. */
  validationHint?: string;

  /** Indicates that submit button is enabled. */
  canSubmit?: boolean;

  /** Optional action next to submit and cancel. */
  secondaryAction?: { text: string; title?: string; onClick: () => void; disabled?: boolean };
  /** Keep Tab navigation inside this modal, including its popovers. */
  containFocus?: boolean;

  /** Callback to be called before submit. */
  beforeSubmit?: () => boolean;

  /** Leave the dialog open when a form handles its own submit lifecycle. */
  closeOnSubmit?: boolean;

  /** Callback to be called after submit. */
  onSubmit: SubmitEventHandler<HTMLFormElement>;

  /** Callback to be called when modal is canceled. */
  onCancel?: () => void;

  /** Return false to keep the dialog and its active tour open on cancellation. */
  beforeCancel?: () => boolean;
  /** Disable cancellation while an operation is in progress. */
  canCancel?: boolean;

  /** Override default dialog close (active feature store). */
  onHide?: () => void;
}

/**
 * Displays a customizable modal window with submit form.
 */
export function ModalForm({
  children,

  className,
  header,
  overflowVisible,

  canSubmit = true,
  submitText,
  secondaryAction,
  containFocus,
  validationHint,
  beforeSubmit,
  closeOnSubmit = true,
  onSubmit,
  onCancel,
  beforeCancel,
  canCancel = true,
  onHide,

  helpTopic,
  openManualInNewTab,
  tourID,
  hideHelpWhen,
  ...restProps
}: React.PropsWithChildren<ModalFormProps>) {
  const tx = useTx();
  const hideActiveDialog = useHideActiveDialog();
  const closeDialog = onHide ?? hideActiveDialog;
  const validationTooltip = useValueTooltipAnchor(validationHint ?? null);
  const resolvedSubmitText = submitText ?? tx('tx.general.continue');
  const { element, isTopPlaced, setElement } = useModalPlacement<HTMLFormElement>();

  const previousFocusRef = useRef<HTMLElement | null>(null);
  useEffect(function manageFocus() {
    previousFocusRef.current = document.activeElement as HTMLElement | null;
    return function restoreFocus() {
      previousFocusRef.current?.focus();
    };
  }, []);

  function closeModal() {
    endDialogTourIfActive(tourID);
    closeDialog();
  }

  function handleCancel() {
    if (!canCancel || (beforeCancel && !beforeCancel())) {
      return;
    }
    onCancel?.();
    closeModal();
  }
  useEscapeKey(handleCancel);

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    if (beforeSubmit && !beforeSubmit()) {
      return;
    }
    onSubmit(event);
    if (closeOnSubmit) closeModal();
  }

  function handleDialogKeyDown(event: KeyboardEvent<HTMLFormElement>) {
    if (event.defaultPrevented || !(event.target instanceof HTMLElement)) return;
    if (event.target.closest('[data-slot="popover-content"]')) {
      if (event.key === 'Enter' && event.target.matches('[data-slot="command-input"]')) event.preventDefault();
      return;
    }
    if (event.key !== 'Tab') return;
    const focusable = collectFocusableRoots([event.currentTarget]).filter(control => control.tabIndex >= 0);
    const first = focusable[0];
    const last = focusable.at(-1);
    const edge = event.shiftKey ? first : last;
    if (edge && event.target !== edge) {
      const beyond = event.shiftKey ? Node.DOCUMENT_POSITION_FOLLOWING : Node.DOCUMENT_POSITION_PRECEDING;
      if (!(event.target.compareDocumentPosition(edge) & beyond)) return;
    }
    event.preventDefault();
    ((event.shiftKey ? last : first) ?? event.currentTarget).focus();
  }

  return (
    <ModalPortal>
      <div className={cn('cc-modal-wrapper', isTopPlaced && 'cc-modal-wrapper-top')}>
        <ModalBackdrop onHide={handleCancel} />
        <form
          ref={setElement}
          className={cn(
            'cc-animate-modal relative border-2 rounded-xl bg-background px-1 pb-1',
            secondaryAction ? 'flex max-h-[calc(100svh-1rem)] flex-col' : 'grid'
          )}
          role='dialog'
          aria-modal={containFocus || undefined}
          tabIndex={containFocus ? -1 : undefined}
          onKeyDown={containFocus ? handleDialogKeyDown : undefined}
          onSubmit={handleSubmit}
          aria-labelledby='modal-title'
        >
          {helpTopic && !hideHelpWhen?.() ? (
            <BadgeHelp
              topic={helpTopic}
              openManualInNewTab={openManualInNewTab}
              tourID={tourID}
              className='absolute z-pop top-1 left-1'
              contentClass='sm:max-w-160'
            />
          ) : null}

          <MiniButton
            title={prepareTooltip(tx('tx.shell.modal.close.hint'), 'ESC')}
            aria-label={tx('tx.general.close')}
            tabIndex={containFocus ? 0 : undefined}
            noPadding
            disabled={!canCancel}
            icon={<IconClose size='1.25rem' />}
            className='absolute z-pop top-2 right-2'
            onClick={handleCancel}
          />

          {header ? (
            <h1 id='modal-title' className='shrink-0 px-12 py-2 select-none'>
              {header}
            </h1>
          ) : null}

          <div
            className={cn(
              '@container/modal',
              'min-h-0 max-h-[calc(100svh-8rem)] max-w-svw xs:max-w-[calc(100svw-2rem)]',
              'overscroll-contain outline-hidden',
              overflowVisible ? 'overflow-visible' : 'overflow-auto',
              className
            )}
            {...restProps}
          >
            <PopoverContainerContext value={containFocus ? element : null}>{children}</PopoverContainerContext>
          </div>

          <div
            className={cn(
              'z-pop relative my-2 shrink-0 justify-center text-sm',
              secondaryAction ? 'grid grid-cols-2 gap-2 px-3 sm:flex sm:gap-3' : 'flex',
              !secondaryAction && !validationHint && 'gap-12'
            )}
          >
            <div className={secondaryAction ? 'col-span-2 flex justify-center' : 'contents'}>
              <SubmitButton autoFocus text={resolvedSubmitText} className='min-w-28' disabled={!canSubmit} />
              {validationHint ? (
                <div
                  className={cn(
                    'pt-0.5 w-12',
                    secondaryAction && 'order-first',
                    'text-muted-foreground cc-animate-color duration-fade',
                    canSubmit ? 'hover:text-constructive' : 'hover:text-destructive'
                  )}
                  {...validationTooltip}
                >
                  <IconAlert size='1.5rem' className='mx-auto' />
                </div>
              ) : null}
            </div>
            {secondaryAction ? <Button {...secondaryAction} className='min-w-28 font-normal' /> : null}
            <Button text={tx('tx.general.cancel')} className='min-w-28' disabled={!canCancel} onClick={handleCancel} />
          </div>
        </form>
      </div>
    </ModalPortal>
  );
}
