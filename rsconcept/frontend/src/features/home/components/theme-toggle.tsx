'use client';

import { useTx } from '@/i18n';

import { IconDarkTheme, IconLightTheme } from '@/components/icons';
import { cn } from '@/components/utils';
import { usePreferencesStore } from '@/stores/preferences';

interface ThemeToggleProps {
  className?: string;
}

export function ThemeToggle({ className }: ThemeToggleProps) {
  const tx = useTx();
  const darkMode = usePreferencesStore(state => state.darkMode);
  const toggleDarkMode = usePreferencesStore(state => state.toggleDarkMode);

  return (
    <div
      className={cn('rounded-full p-0.5 pointer-events-auto', className)}
      role='group'
      aria-label={tx('tx.shell.theme')}
    >
      <div className='flex rounded-full bg-foreground/5'>
        <button
          type='button'
          onClick={darkMode ? toggleDarkMode : undefined}
          className={cn(
            'flex items-center justify-center rounded-full size-[36px] focus-outline cc-animate-color',
            !darkMode ? 'bg-card shadow-sm text-foreground' : 'text-muted-foreground hover:text-foreground'
          )}
          aria-pressed={!darkMode}
          aria-label={tx('tx.shell.theme.light')}
        >
          <IconLightTheme size='16px' aria-hidden />
        </button>
        <button
          type='button'
          onClick={darkMode ? undefined : toggleDarkMode}
          className={cn(
            'flex items-center justify-center rounded-full size-[36px] focus-outline cc-animate-color',
            darkMode ? 'bg-card shadow-sm text-foreground' : 'text-muted-foreground hover:text-foreground'
          )}
          aria-pressed={darkMode}
          aria-label={tx('tx.shell.theme.dark')}
        >
          <IconDarkTheme size='16px' aria-hidden />
        </button>
      </div>
    </div>
  );
}
