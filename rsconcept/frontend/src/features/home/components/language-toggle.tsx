'use client';

import { type AppLocale, localeLabel, SUPPORTED_LOCALES, useTx } from '@/i18n';

import { Dropdown, DropdownButton, useDropdown } from '@/components/dropdown';
import { IconLanguage } from '@/components/icons';
import { cn } from '@/components/utils';
import { usePreferencesStore } from '@/stores/preferences';

interface LanguageToggleProps {
  className?: string;
}

export function LanguageToggle({ className }: LanguageToggleProps) {
  const tx = useTx();
  const locale = usePreferencesStore(state => state.locale);
  const setLocale = usePreferencesStore(state => state.setLocale);
  const { elementRef, isOpen, toggle, hide, handleBlur } = useDropdown();

  function pickLocale(next: AppLocale) {
    setLocale(next);
    hide();
  }

  return (
    <div ref={elementRef} onBlur={handleBlur} className={cn('rounded-full p-0.5 pointer-events-auto', className)}>
      <button
        type='button'
        onClick={toggle}
        className={cn(
          'flex items-center justify-center gap-1 rounded-full px-2 min-h-[36px] cc-animate-color',
          'bg-background/80 text-foreground/80 shadow-sm border backdrop-blur',
          'hover:text-foreground focus-outline'
        )}
        aria-label={tx('tx.shell.language.hint')}
        aria-haspopup='true'
        aria-expanded={isOpen}
      >
        <IconLanguage size='16px' aria-hidden />
        <span className='text-[12px] font-semibold uppercase leading-none'>{locale}</span>
      </button>
      <Dropdown isOpen={isOpen} stretchLeft margin='mt-1' className='min-w-40'>
        <div className='px-3 py-1 text-xs text-muted-foreground border-b'>{tx('tx.shell.language')}</div>
        {SUPPORTED_LOCALES.map(option => (
          <DropdownButton
            key={option}
            text={localeLabel(option)}
            icon={<IconLanguage size='1rem' />}
            data-testid={`home-locale-option-${option}`}
            className={cn(locale === option && 'bg-accent')}
            onClick={() => pickLocale(option)}
          />
        ))}
      </Dropdown>
    </div>
  );
}
