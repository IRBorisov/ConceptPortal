'use client';

import { type AppLocale, localeLabel, SUPPORTED_LOCALES, useTx } from '@/i18n';

import { Dropdown, DropdownButton, useDropdown } from '@/components/dropdown';
import { IconLanguage } from '@/components/icons';
import { cn } from '@/components/utils';
import { usePreferencesStore } from '@/stores/preferences';

import { NavigationButton } from './navigation-button';

export function NavLocaleSwitcher() {
  const tx = useTx();
  const locale = usePreferencesStore(state => state.locale);
  const setLocale = usePreferencesStore(state => state.setLocale);
  const { elementRef, triggerRef, isOpen, toggle, hide, handleEscape, handleBlur } = useDropdown();

  function pickLocale(next: AppLocale) {
    setLocale(next);
    hide();
  }

  return (
    <div ref={elementRef} onKeyDown={handleEscape} onBlur={handleBlur} className='relative flex items-center h-full'>
      <NavigationButton
        ref={triggerRef}
        text={locale.toUpperCase()}
        title={tx('tx.shell.language.hint')}
        hideTitle={isOpen}
        onClick={toggle}
        aria-haspopup='true'
        aria-expanded={isOpen}
        className='text-[12px] lg:px-1.5'
      />
      <Dropdown isOpen={isOpen} stretchLeft margin='mt-1' className='min-w-40'>
        <div className='px-3 py-1 text-muted-foreground border-b text-nowrap'>{tx('tx.shell.language')}</div>
        {SUPPORTED_LOCALES.map(option => (
          <DropdownButton
            key={option}
            text={localeLabel(option)}
            icon={<IconLanguage size='1rem' />}
            data-testid={`nav-locale-option-${option}`}
            className={cn(locale === option && 'bg-accent')}
            onClick={() => pickLocale(option)}
          />
        ))}
      </Dropdown>
    </div>
  );
}
