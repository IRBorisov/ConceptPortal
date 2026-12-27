'use client';

import { useEffect, useRef } from 'react';

import { useTx } from '@/i18n';

import { BadgeHelp } from '@/features/help/components/badge-help';
import { endDialogTourIfActive } from '@/features/onboarding/utils/end-dialog-tour';

import { useEscapeKey } from '@/hooks/use-escape-key';
import { useHideActiveDialog } from '@/hooks/use-hide-active-dialog';
import { prepareTooltip } from '@/utils/format';

import { Button, MiniButton } from '../control';
import { IconClose } from '../icons';
import { cn } from '../utils';

import { ModalBackdrop } from './modal-backdrop';
import { type ModalProps } from './modal-form';
import { ModalPortal } from './modal-portal';
import { useModalPlacement } from './use-modal-placement';

interface ModalViewProps extends ModalProps {
  /** Let edge-to-edge views meet the frame and clip them to its rounded corners. */
  flush?: boolean;

  /** Float all UI elements on top of contents. */
  fullScreen?: boolean;

  /** Hides the footer close button. */
  noFooterButton?: boolean;

  /** Callback to close the modal. Defaults to the active feature dialog store. */
  onHide?: () => void;
}

/**
 * Read-only modal window with header, help badge, and close controls.
 */
export function ModalView({
  children,
  className,
  header,
  overflowVisible,
  helpTopic,
  tourID,
  hideHelpWhen,
  noFooterButton,
  fullScreen,
  flush,
  onHide,
  ...restProps
}: React.PropsWithChildren<ModalViewProps>) {
  const tx = useTx();
  const hideActiveDialog = useHideActiveDialog();
  function handleHide() {
    endDialogTourIfActive(tourID);
    (onHide ?? hideActiveDialog)();
  }
  useEscapeKey(handleHide);
  const { isTopPlaced, setElement } = useModalPlacement<HTMLDivElement>(!fullScreen);

  const previousFocusRef = useRef<HTMLElement | null>(null);
  useEffect(function manageFocus() {
    previousFocusRef.current = document.activeElement as HTMLElement | null;
    return function restoreFocus() {
      previousFocusRef.current?.focus();
    };
  }, []);

  return (
    <ModalPortal>
      <div className={cn('cc-modal-wrapper', isTopPlaced && 'cc-modal-wrapper-top')}>
        <ModalBackdrop onHide={handleHide} />
        <div
          ref={setElement}
          className={cn(
            'cc-animate-modal',
            'relative grid border-2 rounded-xl bg-background',
            flush ? 'overflow-hidden' : 'px-1 pb-1'
          )}
          role='dialog'
        >
          {helpTopic && !hideHelpWhen?.() ? (
            <BadgeHelp
              topic={helpTopic}
              tourID={tourID}
              className='absolute z-pop top-1 left-1'
              contentClass='sm:max-w-160'
            />
          ) : null}

          <MiniButton
            title={prepareTooltip(tx('tx.shell.modal.close.hint'), 'ESC')}
            aria-label={tx('tx.general.close')}
            noPadding
            icon={<IconClose size='1.25rem' />}
            className='absolute z-pop top-2 right-2'
            onClick={handleHide}
          />

          {header ? (
            <h1
              className={cn(
                'px-12 py-2 select-none',
                fullScreen &&
                  'z-pop absolute top-0 right-1/2 translate-x-1/2 backdrop-blur-xs bg-background/90 rounded-2xl'
              )}
            >
              {header}
            </h1>
          ) : null}

          <div
            className={cn(
              '@container/modal',
              'max-w-svw xs:max-w-[calc(100svw-2rem)]',
              'overscroll-contain outline-hidden',
              overflowVisible ? 'overflow-visible' : 'overflow-auto',
              fullScreen ? 'max-h-[calc(100svh-2rem)]' : 'max-h-[calc(100svh-8rem)]',
              className
            )}
            {...restProps}
          >
            {children}
          </div>

          {noFooterButton ? null : !fullScreen ? (
            <Button
              text={tx('tx.general.close')}
              aria-label={tx('tx.general.close')}
              className='my-2 mx-auto text-sm min-w-28'
              onClick={handleHide}
            />
          ) : (
            <div className='z-pop absolute bottom-0 right-1/2 translate-x-1/2 p-3 rounded-xl bg-background/90 backdrop-blur-xs'>
              {' '}
              <Button
                text={tx('tx.general.close')}
                aria-label={tx('tx.general.close')}
                className='text-sm min-w-28'
                onClick={handleHide}
              />
            </div>
          )}
        </div>
      </div>
    </ModalPortal>
  );
}
