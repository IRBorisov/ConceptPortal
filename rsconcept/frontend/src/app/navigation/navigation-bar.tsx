'use client';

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
  const { elementRef, isOpen, toggle, hide, handleBlur } = useDropdown();
  const library = useMatch(urls.library);
  const manuals = useMatch(urls.manuals);
  const collapsed = useAppLayoutStore(state => state.noNavigation);
  const hidden = useAppLayoutStore(state => state.noNavigationAnimation);
  const dialogInert = useDialogInert();
  const darkMode = usePreferencesStore(state => state.darkMode);
  const toggleDarkMode = usePreferencesStore(state => state.toggleDarkMode);

  function navigate(path: string) {
    return (event: React.MouseEvent<Element>) => push({ path, newTab: event.ctrlKey || event.metaKey });
  }

  return (
    <nav
      aria-label={tx('tx.general.navigation')}
      className='z-navigation sticky top-0 select-none bg-background'
      inert={dialogInert}
    >
      <div
        ref={elementRef}
        onBlur={handleBlur}
        onKeyDown={event => {
          if (event.key === 'Escape') hide();
        }}
        inert={hidden}
        className={cn(
          'flex h-(--navigation-height) items-center justify-between gap-1 px-2 sm:pl-4 sm:pr-12 sm:gap-3',
          'bg-linear-to-r from-accent-blue/20 via-background to-accent-teal/10 shadow-[inset_0_-1px_var(--color-border)]',
          'transition-transform ease-bezier duration-move',
          hidden && '-translate-y-full overflow-hidden',
          collapsed && 'h-0'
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
          <>
            <div className={cn('min-w-0 flex-1', isOpen && 'max-xs:hidden')}>{title}</div>
            <NavigationButton
              className='order-last xs:hidden'
              title={isOpen ? tx('tx.general.close') : tx('tx.general.menu')}
              icon={isOpen ? <IconClose size='20px' /> : <IconMenu size='20px' />}
              aria-expanded={isOpen}
              onClick={toggle}
            />
          </>
        ) : null}
        <div className={cn('flex h-full shrink-0 items-center gap-0.5 xs:gap-1', title && !isOpen && 'max-xs:hidden')}>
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
            className='min-w-[30px] rounded-full bg-foreground/5 sm:min-w-8 lg:px-0'
          />
        </div>
      </div>
      <ToggleNavigation />
    </nav>
  );
}
