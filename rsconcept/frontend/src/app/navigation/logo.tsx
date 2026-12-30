'use client';

import { useTx } from '@/i18n';

import { useWindowSize } from '@/hooks/use-window-size';
import { usePreferencesStore } from '@/stores/preferences';

export function Logo() {
  const tx = useTx();
  const darkMode = usePreferencesStore(state => state.darkMode);
  const locale = usePreferencesStore(state => state.locale);
  const size = useWindowSize();
  const useNeutralMark = locale !== 'ru' && !size.isSmall;

  return (
    <span className='flex items-center gap-2'>
      <img
        alt=''
        className='max-h-7 w-fit max-w-46 cursor-pointer'
        src={size.isSmall || useNeutralMark ? '/logo_sign.svg' : !darkMode ? '/logo_full.svg' : '/logo_full_dark.svg'}
      />
      {useNeutralMark ? (
        <span className='font-main text-sm font-medium whitespace-nowrap'>{tx('tx.shell.seo.title')}</span>
      ) : null}
    </span>
  );
}
