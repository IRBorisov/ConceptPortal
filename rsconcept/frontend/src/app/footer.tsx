'use client';

import { Link } from 'react-router';

import { useTx } from '@/i18n';

import { IconExternalLink, IconLibrary, IconManuals } from '@/components/icons';
import { cn } from '@/components/utils';
import { useAppLayoutStore } from '@/stores/app-layout';
import { external_urls } from '@/utils/constants';

import { urls } from './urls';

export function Footer() {
  const tx = useTx();
  const hidden = useAppLayoutStore(state => state.noNavigation);
  const links = [
    { href: urls.library, label: tx('tx.lib.library'), Icon: IconLibrary },
    { href: urls.manuals, label: tx('tx.general.help'), Icon: IconManuals },
    { href: external_urls.concept, label: tx('tx.shell.footer.conceptCenter'), Icon: IconExternalLink }
  ];

  return (
    <footer inert={hidden} className='h-(--visible-footer-height) overflow-clip'>
      <div
        className={cn(
          'flex h-(--footer-height) items-center justify-between border-t bg-muted px-2 sm:px-4',
          'whitespace-nowrap font-main text-[12px] sm:text-[13px] text-foreground/70'
        )}
      >
        <nav className='flex h-full items-center gap-1 xs:gap-4 sm:gap-5' aria-label={tx('tx.shell.footer')}>
          {links.map(({ href, label, Icon }) => (
            <Link
              key={href}
              to={href}
              title={label}
              className='flex h-full min-w-[36px] items-center justify-center rounded-md hover:text-primary focus-outline'
            >
              <Icon size='17px' aria-hidden className='xs:hidden' />
              <span className='max-xs:sr-only'>{label}</span>
            </Link>
          ))}
        </nav>
        <p>{tx('tx.shell.footer.copyright')}</p>
      </div>
    </footer>
  );
}
