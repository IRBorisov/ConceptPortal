'use client';

import { useId } from 'react';
import { useMatch } from 'react-router';

import { useTx } from '@/i18n';

import { useDropdown } from '@/components/dropdown';
import { IconClose, IconDarkTheme, IconLibrary, IconLightTheme, IconManuals, IconMenu } from '@/components/icons';
import { cn } from '@/components/utils';
import { useDialogInert } from '@/hooks/use-dialog-inert';
import { useAppLayoutStore } from '@/stores/app-layout';
import { usePreferencesStore } from '@/stores/preferences';

import { urls } from '../urls';

import { Logo } from './logo';
import { NavLocaleSwitcher } from './nav-locale-switcher';
import { NavigationButton } from './navigation-button';
import { useConceptNavigation } from './navigation-context';
import { ToggleNavigation } from './toggle-navigation';

interface NavigationBarProps {
  title?: React.ReactNode;
  children?: React.ReactNode;
  account?: React.ReactNode;
}

export function NavigationBar({ title, children, account }: NavigationBarProps) {
  const tx = useTx();
  const { push } = useConceptNavigation();
  const actionsId = useId();
  const { elementRef, triggerRef, isOpen, toggle, handleEscape, handleBlur } = useDropdown();
  const library = useMatch(urls.library);
  const manuals = useMatch(urls.manuals);
  const hidden = useAppLayoutStore(state => state.noNavigation);
  const dialogInert = useDialogInert();
  const darkMode = usePreferencesStore(state => state.darkMode);
  const toggleDarkMode = usePreferencesStore(state => state.toggleDarkMode);

  function navigate(path: string) {
    return (event: React.MouseEvent<Element>) => push({ path, newTab: event.ctrlKey || event.metaKey });
  }

  // WebKit does not focus buttons on click. Keep focus inside the active dropdown
  // so moving between triggers dismisses just the previous submenu.
  function focusNavigationButton(event: React.MouseEvent<HTMLDivElement>) {
    if (event.button !== 0 || !(event.target instanceof Element)) return;
    const button = event.target.closest('button');
    if (!button || button.disabled) return;
    event.preventDefault();
    button.focus({ preventScroll: true });
  }

  return (
    <nav
      aria-label={tx('tx.general.navigation')}
      className='z-navigation sticky top-0 h-(--visible-navigation-height) select-none bg-background'
      inert={dialogInert}
    >
      <div
        ref={elementRef}
        onBlur={handleBlur}
        onMouseDown={focusNavigationButton}
        onKeyDown={handleEscape}
        inert={hidden}
        className={cn(
          'flex h-(--navigation-height) items-center justify-between gap-1 px-2 sm:pl-4 sm:pr-12 sm:gap-3',
          'bg-linear-to-r from-accent-blue/20 via-background to-accent-teal/10 shadow-[inset_0_-1px_var(--color-border)]',
          'relative top-[calc(var(--visible-navigation-height)-var(--navigation-height))]'
        )}
      >
        <button
          type='button'
          className={cn('shrink-0 cursor-pointer rounded-md focus-outline', title && isOpen && 'max-xs:hidden')}
          aria-label={tx('tx.home.header')}
          onClick={navigate(urls.home)}
        >
          <Logo />
        </button>
        {title ? (
          <div className={cn('min-w-0 flex-1', isOpen && 'max-xs:hidden')}>{title}</div>
        ) : (
          <div className='flex-1' />
        )}
        <NavigationButton
          ref={triggerRef}
          className='order-last xs:hidden'
          title={isOpen ? tx('tx.general.close') : tx('tx.general.menu')}
          icon={isOpen ? <IconClose size='20px' /> : <IconMenu size='20px' />}
          aria-controls={actionsId}
          aria-expanded={isOpen}
          onClick={toggle}
        />
        <div
          id={actionsId}
          data-nav-labels={isOpen ? '' : undefined}
          className={cn(
            'flex h-full shrink-0 items-center gap-0.5 xs:gap-1',
            !isOpen && 'max-xs:hidden',
            isOpen &&
              'max-xs:absolute max-xs:top-full max-xs:right-2 max-xs:z-pop max-xs:mt-1 max-xs:h-auto max-xs:w-[min(16rem,calc(100vw-1rem))] max-xs:flex-col max-xs:items-stretch max-xs:rounded-md max-xs:border max-xs:bg-background max-xs:p-1 max-xs:shadow-lg max-xs:[&_button]:justify-start max-xs:[&_button]:px-2'
          )}
        >
          {children}
          <NavigationButton
            text={tx('tx.lib.library')}
            icon={<IconLibrary size='18px' />}
            current={!!library}
            onClick={navigate(urls.library)}
          />
          <NavigationButton
            text={tx('tx.general.help')}
            icon={<IconManuals size='18px' />}
            current={!!manuals}
            onClick={navigate(urls.manuals)}
          />
          <div className='mx-1 hidden h-5 border-l sm:block' />
          {account}
          <NavLocaleSwitcher />
          <NavigationButton
            title={tx('tx.shell.theme.toggle.hint')}
            icon={darkMode ? <IconDarkTheme size='17px' /> : <IconLightTheme size='17px' />}
            onClick={toggleDarkMode}
            className='rounded-full bg-foreground/5 lg:px-0'
          />
        </div>
      </div>
      <ToggleNavigation />
    </nav>
  );
}
