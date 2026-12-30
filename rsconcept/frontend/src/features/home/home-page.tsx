'use client';

import { Suspense } from 'react';
import { ErrorBoundary, type FallbackProps } from 'react-error-boundary';
import { Link } from 'react-router';

import { useTx } from '@/i18n';
import { type LibraryItem, LibraryItemType } from '@rsconcept/domain/library';

import { urls } from '@/app/urls';
import { useAuth } from '@/features/auth/backend/use-auth';
import { HelpTopic } from '@/features/help';
import { useLibrary } from '@/features/library/backend/use-library';
import { usePersonalLibrary } from '@/features/library/backend/use-personal-library';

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
import { usePreferencesStore } from '@/stores/preferences';
import { resources } from '@/utils/constants';
import { rethrowIfStaleBundleError } from '@/utils/stale-bundle-error';

import { CtaButton } from './components/cta-button';
import { FeatureTile } from './components/feature-tile';

export function HomePage() {
  const tx = useTx();
  const { isAnonymous } = useAuth();
  const darkMode = usePreferencesStore(state => state.darkMode);
  const locale = usePreferencesStore(state => state.locale);
  const createSchemaTo = isAnonymous ? urls.login : urls.create_item_by_type(LibraryItemType.RSFORM);
  const createModelTo = isAnonymous ? urls.login : urls.create_item_by_type(LibraryItemType.RSMODEL);
  const createOssTo = isAnonymous ? urls.login : urls.create_item_by_type(LibraryItemType.OSS);

  return (
    <div
      className='relative isolate mx-auto min-h-full w-full max-w-6xl px-4 pb-12 pt-8 sm:px-6'
      itemScope
      itemType='https://schema.org/WebPage'
    >
      <header className='mx-auto max-w-2xl text-center'>
        {locale === 'ru' ? (
          <img
            alt={darkMode ? tx('tx.shell.logo.alt.dark') : tx('tx.shell.logo.alt.light')}
            src={!darkMode ? resources.logo : resources.logo_dark}
            className='mx-auto mb-7 w-[min(78vw,20rem)] opacity-95 dark:opacity-90'
            decoding='async'
            loading='eager'
          />
        ) : (
          <div className='mx-auto mb-7 flex items-center justify-center gap-3'>
            <img
              alt=''
              src='/logo_sign.svg'
              className='h-14 w-14 opacity-95 dark:opacity-90'
              decoding='async'
              loading='eager'
            />
            <span className='font-main text-2xl font-medium tracking-tight'>{tx('tx.shell.seo.title')}</span>
          </div>
        )}
        <h1 className='font-main text-[clamp(24px,3vw,36px)] font-medium leading-tight tracking-tight text-foreground'>
          {tx('tx.home.hero1')}
        </h1>
        <p className='mt-3 text-balance mx-auto max-w-[55ch] font-main text-[15px] sm:text-[18px] leading-relaxed text-foreground/75'>
          {tx('tx.home.hero2')}
        </p>
        <figure className='mt-6 mx-auto max-w-xl rounded-xl border bg-card px-4 py-3 text-left'>
          <figcaption className='text-xs text-muted-foreground'>{tx('tx.home.sample.caption')}</figcaption>
          <p className='mt-1 font-math text-sm leading-relaxed'>
            X1 — {tx('tx.home.sample.base')}
            <br />
            S2[X1×X1] = X1
          </p>
        </figure>
        <nav className='mt-8 flex flex-wrap justify-center gap-3 sm:gap-5' aria-label={tx('tx.home.cta')}>
          {!isAnonymous && (
            <CtaButton
              to={urls.library}
              variant='primary'
              text={tx('tx.lib.library')}
              title={tx('tx.home.feature.library.intro')}
              icon={<IconLibrary size='1.25rem' />}
            />
          )}
          {!isAnonymous && (
            <CtaButton
              to={urls.create_item}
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
      {!isAnonymous ? (
        <ErrorBoundary FallbackComponent={RecentErrorFallback}>
          <Suspense fallback={null}>
            <HomeRecent />
          </Suspense>
        </ErrorBoundary>
      ) : null}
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
            featured
          />
          <FeatureTile
            to={urls.help_topic(HelpTopic.RSLANG)}
            icon={<IconFormula size='1.5rem' />}
            title={tx('tx.rslang')}
            description={tx('tx.home.feature.rslang.intro')}
          />
          <FeatureTile
            to={urls.help_topic(HelpTopic.ASSISTANT)}
            icon={<IconRobot size='1.5rem' />}
            title={tx('tx.ai')}
            description={tx('tx.home.feature.ai.intro')}
          />
          <FeatureTile
            to={createSchemaTo}
            icon={<IconRSForm size='1.5rem' />}
            title={tx('tx.concept.system')}
            description={isAnonymous ? tx('tx.home.feature.schema.intro.anon') : tx('tx.home.feature.schema.intro')}
          />
          <FeatureTile
            to={createModelTo}
            icon={<IconRSModel size='1.5rem' />}
            title={tx('tx.model.plural')}
            description={isAnonymous ? tx('tx.home.feature.model.intro.anon') : tx('tx.home.feature.model.intro')}
          />
          <FeatureTile
            to={createOssTo}
            icon={<IconOSS size='1.5rem' />}
            title={tx('tx.oss.plural')}
            description={isAnonymous ? tx('tx.home.feature.oss.intro.anon') : tx('tx.home.feature.oss.intro')}
          />
        </div>
      </section>
    </div>
  );
}

function RecentErrorFallback({ error }: FallbackProps) {
  rethrowIfStaleBundleError(error);
  return null;
}

function recentItemHref(item: LibraryItem): string {
  switch (item.item_type) {
    case LibraryItemType.RSFORM:
      return urls.schema(item.id);
    case LibraryItemType.OSS:
      return urls.oss(item.id);
    case LibraryItemType.RSMODEL:
      return urls.model(item.id);
  }
}

function HomeRecent() {
  const tx = useTx();
  const { items } = useLibrary();
  const personal = usePersonalLibrary();
  const recentItems = (personal.data?.recent ?? [])
    .map(id => items.find(item => item.id === id))
    .filter((item): item is NonNullable<typeof item> => !!item)
    .slice(0, 5);

  if (recentItems.length === 0) {
    return null;
  }

  return (
    <section className='mt-8' aria-labelledby='home-recent-heading'>
      <h2 id='home-recent-heading' className='text-base font-medium text-left'>
        {tx('tx.home.recent')}
      </h2>
      <ul className='mt-3 flex flex-col gap-2'>
        {recentItems.map(item => (
          <li key={item.id}>
            <Link
              to={recentItemHref(item)}
              className='block min-w-0 wrap-anywhere text-left text-primary hover:underline focus-outline rounded-sm'
            >
              {item.title || item.alias}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
