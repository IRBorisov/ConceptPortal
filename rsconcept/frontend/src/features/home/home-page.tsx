'use client';

import { useTx } from '@/i18n';
import { LibraryItemType } from '@rsconcept/domain/library';

import { urls } from '@/app/urls';
import { useAuth } from '@/features/auth/backend/use-auth';
import { HelpTopic } from '@/features/help';

import {
  IconFormula,
  IconLibrary,
  IconManuals,
  IconNewItem2,
  IconOSS,
  IconRobot,
  IconRSForm,
  IconRSModel,
  IconSandbox2,
  IconUser2
} from '@/components/icons';
import { cn } from '@/components/utils';
import { usePreferencesStore } from '@/stores/preferences';
import { resources } from '@/utils/constants';

import { CtaButton } from './components/cta-button';
import { FeatureTile } from './components/feature-tile';
import { LanguageToggle } from './components/language-toggle';
import { ThemeToggle } from './components/theme-toggle';

export function HomePage() {
  const tx = useTx();
  const { isAnonymous } = useAuth();
  const darkMode = usePreferencesStore(state => state.darkMode);

  return (
    <main
      className='relative isolate mx-auto min-h-full w-full max-w-6xl px-4 pb-12 pt-20 sm:px-6 sm:pt-16'
      role='main'
      aria-label={tx('tx.home.header')}
      itemScope
      itemType='https://schema.org/WebPage'
    >
      <div className='absolute right-2 top-2 z-navigation flex gap-3'>
        <LanguageToggle />
        <ThemeToggle />
      </div>
      <div aria-hidden className='absolute pointer-events-none inset-0 -z-10 overflow-hidden'>
        <div
          className={cn(
            'absolute -top-30 left-1/2 -translate-x-1/2',
            'h-120 w-[min(48rem,100vw)] rounded-full',
            'blur-3xl bg-accent-blue/35 dark:bg-accent-blue/40'
          )}
        />
        <div
          className={cn(
            'absolute left-[6%] top-60',
            'h-56 w-56 rounded-full',
            'blur-3xl bg-accent-purple/45 dark:bg-accent-purple/35'
          )}
        />
        <div
          className={cn(
            'absolute bottom-24 right-[8%]',
            'h-48 w-72 rounded-full',
            'blur-3xl bg-accent-teal/40 dark:bg-accent-teal/30'
          )}
        />
      </div>

      <header className='mx-auto max-w-2xl text-center'>
        <img
          alt={darkMode ? tx('tx.shell.logo.alt.dark') : tx('tx.shell.logo.alt.light')}
          src={!darkMode ? resources.logo : resources.logo_dark}
          className='mx-auto mb-7 w-[min(78vw,20rem)] opacity-95 dark:opacity-90'
          decoding='async'
          loading='eager'
        />
        <h1 className='font-main text-[clamp(24px,3vw,36px)] font-medium leading-tight tracking-tight text-[#193865] dark:text-[#deebff]'>
          {tx('tx.home.hero1')}
        </h1>
        <p className='mt-3 text-balance mx-auto max-w-[55ch] font-main text-[15px] sm:text-[18px] leading-relaxed text-foreground/75'>
          {tx('tx.home.hero2')}
        </p>
        <nav className='mt-8 flex flex-wrap justify-center gap-3 sm:gap-5' aria-label={tx('tx.home.cta')}>
          {!isAnonymous && (
            <CtaButton
              to={urls.create_item}
              variant='primary'
              text={tx('tx.home.cta.create')}
              title={tx('tx.home.cta.create.title')}
              icon={<IconNewItem2 size='1.25rem' />}
            />
          )}
          <CtaButton
            to={urls.sandbox}
            variant={isAnonymous ? 'primary' : 'default'}
            text={isAnonymous ? tx('tx.home.cta.trySandbox') : tx('tx.sandbox')}
            title={tx('tx.home.cta.trySandbox.hint')}
            icon={<IconSandbox2 size='1.25rem' />}
          />
          {isAnonymous && (
            <CtaButton
              to={urls.login}
              text={tx('tx.general.login')}
              title={tx('tx.general.login.hint')}
              icon={<IconUser2 size='1.25rem' />}
            />
          )}
          <CtaButton
            to={urls.manuals}
            text={tx('tx.home.cta.learn')}
            title={tx('tx.home.cta.learn.hint')}
            icon={<IconManuals size='1.25rem' />}
          />
        </nav>
      </header>
      <section
        className='mt-8 sm:mt-14'
        aria-labelledby='home-features-heading'
        itemScope
        itemType='https://schema.org/ItemList'
      >
        <h2 id='home-features-heading' className='sr-only'>
          {tx('tx.home.features')}
        </h2>
        <meta itemProp='name' content={tx('tx.home.features.hint')} />
        <div className='grid gap-4 sm:grid-cols-2 lg:grid-cols-3'>
          <FeatureTile
            to={urls.library}
            icon={<IconLibrary size='1.5rem' />}
            title={tx('tx.lib.library')}
            description={tx('tx.home.feature.library.intro')}
            accentClass='from-accent-green/30 text-accent-green-foreground'
          />
          <FeatureTile
            to={urls.help_topic(HelpTopic.RSLANG)}
            icon={<IconFormula size='1.5rem' />}
            title={tx('tx.rslang')}
            description={tx('tx.home.feature.rslang.intro')}
            accentClass='from-accent-blue/30 text-accent-blue-foreground'
          />
          <FeatureTile
            to={urls.help_topic(HelpTopic.ASSISTANT)}
            icon={<IconRobot size='1.5rem' />}
            title={tx('tx.ai')}
            description={tx('tx.home.feature.ai.intro')}
            accentClass='from-accent-teal/30 text-accent-teal-foreground'
          />
          <FeatureTile
            to={urls.create_item_by_type(LibraryItemType.RSFORM)}
            icon={<IconRSForm size='1.5rem' />}
            title={tx('tx.concept.system')}
            description={tx('tx.home.feature.schema.intro')}
            accentClass='from-accent-purple/30 text-accent-purple-foreground'
          />
          <FeatureTile
            to={urls.create_item_by_type(LibraryItemType.RSMODEL)}
            icon={<IconRSModel size='1.5rem' />}
            title={tx('tx.model.plural')}
            description={tx('tx.home.feature.model.intro')}
            accentClass='from-accent-orange/30 text-accent-orange-foreground'
          />
          <FeatureTile
            to={urls.create_item_by_type(LibraryItemType.OSS)}
            icon={<IconOSS size='1.5rem' />}
            title={tx('tx.oss.plural')}
            description={tx('tx.home.feature.oss.intro')}
            accentClass='from-accent-blue/30 text-accent-blue-foreground'
          />
        </div>
      </section>
    </main>
  );
}
