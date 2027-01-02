'use client';

import { useEffect, useEffectEvent, useLayoutEffect, useRef } from 'react';

import { useTx } from '@/i18n';

import { OssTabID, useConceptNavigation } from '@/app/navigation/navigation-context';

import { TabLabel, TabList, TabPanel, Tabs } from '@/components/tabs';
import { cn } from '@/components/utils';
import { useResetAttribute } from '@/hooks/use-reset-attribute';
import { useAppLayoutStore } from '@/stores/app-layout';

import { MenuOssTabs } from './menu-oss-tabs';
import { useOssEdit } from './oss-edit-context';
import { TabOssCard } from './tab-oss-card';
import { TabOssGraph } from './tab-oss-graph';

interface OssTabsProps {
  activeTab: OssTabID;
}

export function OssTabs({ activeTab }: OssTabsProps) {
  const tx = useTx();
  const router = useConceptNavigation();
  const { schema, deselectAll } = useOssEdit();

  const hideFooter = useAppLayoutStore(state => state.hideFooter);
  const onHideFooterEvent = useEffectEvent(hideFooter);

  const containerRef = useRef<HTMLDivElement>(null);
  useResetAttribute(containerRef, 'data-tooltip-id');

  useLayoutEffect(
    function updateWindowTitle() {
      const oldTitle = document.title;
      document.title = schema.title;
      return () => {
        document.title = oldTitle;
      };
    },
    [schema.title]
  );

  useLayoutEffect(
    function hideFooterForGraphTab() {
      onHideFooterEvent(activeTab === OssTabID.GRAPH);
    },
    [activeTab]
  );

  useEffect(function restoreFooterOnUnmount() {
    return () => onHideFooterEvent(false);
  }, []);

  function onSelectTab(index: number, last: number, event: Event) {
    if (last === index) {
      return;
    }
    if (event.type == 'keydown') {
      const kbEvent = event as KeyboardEvent;
      if (kbEvent.altKey) {
        if (kbEvent.code === 'ArrowLeft') {
          router.back();
          return;
        } else if (kbEvent.code === 'ArrowRight') {
          router.forward();
          return;
        }
      }
    }
    deselectAll();
    router.changeTab(index);
  }

  return (
    <Tabs
      selectedIndex={activeTab}
      onSelect={onSelectTab}
      defaultFocus
      className='relative mx-auto flex w-full min-w-0 flex-col items-center'
    >
      <TabList
        className={cn(
          'absolute z-sticky flex border-b-2 border-x-2 divide-x-2 bg-background',
          activeTab === OssTabID.GRAPH && 'md:max-lg:-translate-x-12'
        )}
      >
        <MenuOssTabs />

        <TabLabel label={tx('tx.lib.item.passport')} data-tour='tab-passport' />
        <TabLabel label={tx('tx.graph')} data-tour='tab-graph' />
      </TabList>

      <div ref={containerRef} className='w-full min-w-0 overflow-x-hidden'>
        <TabPanel>
          <TabOssCard />
        </TabPanel>

        <TabPanel>
          <TabOssGraph />
        </TabPanel>
      </div>
    </Tabs>
  );
}
