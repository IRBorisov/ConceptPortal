'use client';

import { Suspense } from 'react';

import { useDropdown } from '@/components/dropdown';
import { Loader } from '@/components/loader';

import { urls } from '../urls';

import { useConceptNavigation } from './navigation-context';
import { UserButton } from './user-button';
import { UserDropdown } from './user-dropdown';

export function MenuUser() {
  const router = useConceptNavigation();
  const {
    elementRef: menuRef,
    isOpen: isMenuOpen,
    toggle: toggleMenu,
    triggerRef,
    handleEscape,
    handleBlur: handleMenuBlur,
    hide: hideMenu
  } = useDropdown();
  return (
    <div
      ref={menuRef}
      onKeyDown={handleEscape}
      onBlur={handleMenuBlur}
      className='flex items-center justify-start relative h-full'
    >
      <Suspense fallback={<Loader variant='circular' scale={1.25} />}>
        <UserButton
          ref={triggerRef}
          onLogin={() => router.push({ path: urls.login, force: true })}
          onClickUser={toggleMenu}
          isOpen={isMenuOpen}
        />
      </Suspense>
      <UserDropdown isOpen={isMenuOpen} hideDropdown={() => hideMenu()} />
    </div>
  );
}
