'use client';

import { useEffect, useEffectEvent, useLayoutEffect, useRef } from 'react';

import { useTx } from '@/i18n';
import { isSchemaIssue } from '@rsconcept/domain/library/rsform-api';

import { RSTabID, useConceptNavigation } from '@/app/navigation/navigation-context';

import { IconStatusError } from '@/components/icons';
import { TabLabel, TabList, TabPanel, Tabs } from '@/components/tabs';
import { IndicatorPill } from '@/components/view/indicator-pill';
import { useResetAttribute } from '@/hooks/use-reset-attribute';
import { useAppLayoutStore } from '@/stores/app-layout';
import { useModificationStore } from '@/stores/modification';

import { useCstSearchStore } from '../../stores/cst-search';

import { MenuGroupSchema } from './menu-group-schema';
import { useSchemaEdit } from './schema-edit-context';
import { TabConstituenta } from './tab-constituenta';
import { TabSchemaCard } from './tab-schema-card';
import { TabSchemaGraph } from './tab-schema-graph';
import { TabSchemaList } from './tab-schema-list';

interface RSFormTabsProps {
  activeID?: number;
  activeTab: RSTabID;
}

export function RSFormTabs({ activeID, activeTab }: RSFormTabsProps) {
  const tx = useTx();
  const router = useConceptNavigation();

  const hideFooter = useAppLayoutStore(state => state.hideFooter);
  const onHideFooterEvent = useEffectEvent(hideFooter);

  const setIsModified = useModificationStore(state => state.setIsModified);
  const focusSchemaIssues = useCstSearchStore(state => state.focusSchemaIssues);
  const { schema, selectedCst, setSelectedCst, setSelectedEdges, deselectAll, pendingActiveID, clearPendingActiveID } =
    useSchemaEdit();

  const prevTabRef = useRef(activeTab);

  const problemItems = schema.items.filter(cst => isSchemaIssue(cst));
  const countProblematic = problemItems.length;
  const listSyncRef = useRef({ activeTab, activeID });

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
    function hideFooterOnForSomeTabs() {
      const nextNoFooter = activeTab !== RSTabID.CARD;
      onHideFooterEvent(nextNoFooter);
    },
    [activeTab]
  );

  useLayoutEffect(
    function clearModifiedOnTabChange() {
      if (prevTabRef.current === activeTab) {
        return;
      }
      prevTabRef.current = activeTab;
      setIsModified(false);
    },
    [activeTab, setIsModified]
  );

  useEffect(function restoreFooterOnUnmount() {
    return () => onHideFooterEvent(false);
  }, []);

  useLayoutEffect(
    function syncNavigationAndSelection() {
      if (activeTab === RSTabID.CST_LIST) {
        const prev = listSyncRef.current;
        const tabOrActiveChanged = prev.activeTab !== activeTab || prev.activeID !== activeID;
        listSyncRef.current = { activeTab, activeID };

        if (tabOrActiveChanged && activeID !== undefined && schema.cstByID.has(activeID) && selectedCst.length === 0) {
          setSelectedCst([activeID]);
        }
        return;
      }

      listSyncRef.current = { activeTab, activeID };

      if (activeTab === RSTabID.CST_EDIT) {
        // After create, URL can lag; skip syncing from stale `active` until it matches `pendingActiveID`.
        // User-driven `changeActive` / `gotoEditActive` must call `clearPendingActiveID()` so this gate does not block.
        if (pendingActiveID !== null && activeID !== pendingActiveID) {
          return;
        }
        if (pendingActiveID !== null && activeID === pendingActiveID) {
          clearPendingActiveID();
        }

        let nextSelected: number[] = [];
        const hasActiveID = activeID !== undefined;

        if (hasActiveID && schema.cstByID.has(activeID)) {
          nextSelected = [activeID];
        } else if (hasActiveID && selectedCst.length === 0 && schema.items.length > 0) {
          nextSelected = [schema.items[0].id];
        } else if (!hasActiveID && schema.items.length > 0) {
          nextSelected = [schema.items[0].id];
        } else if (hasActiveID) {
          return;
        }

        const isSameSelection =
          nextSelected.length === selectedCst.length &&
          nextSelected.every((value, index) => value === selectedCst[index]);

        if (!isSameSelection) {
          if (nextSelected.length === 0) {
            if (selectedCst.length !== 0) {
              deselectAll();
            }
          } else {
            setSelectedCst(nextSelected);
          }
        }
      }
    },
    [activeTab, activeID, selectedCst, schema, setSelectedCst, deselectAll, pendingActiveID, clearPendingActiveID]
  );

  function onSelectTab(index: number, last: number, event: Event) {
    if (last === index) {
      return;
    }
    setSelectedEdges([]);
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
    router.changeTab(index);
  }

  function onFocusSchemaIssues(event: React.MouseEvent<HTMLDivElement>) {
    focusSchemaIssues();
    if (event.ctrlKey || event.metaKey) {
      setSelectedCst(problemItems.map(cst => cst.id));
    } else {
      clearPendingActiveID();
      router.gotoEditActive(problemItems[0].id);
    }
  }

  const containerRef = useRef<HTMLDivElement>(null);
  useResetAttribute(containerRef, 'data-tooltip-id');

  return (
    <Tabs
      selectedIndex={activeTab}
      onSelect={onSelectTab}
      defaultFocus
      className='relative flex w-full min-w-0 flex-col items-center'
    >
      <div className='cc-editor-tab-list absolute z-sticky flex max-w-[calc(100vw-1rem)] border-b-2 border-x-2 bg-background'>
        {countProblematic > 0 ? (
          <IndicatorPill
            className='sticky left-0 z-10 m-1 inline-flex shrink-0 bg-background'
            icon={<IconStatusError size='0.8rem' />}
            value={countProblematic}
            color='destructive'
            title={tx('tx.schema.issue.plural', { count: countProblematic })}
            onClick={onFocusSchemaIssues}
          />
        ) : null}
        <MenuGroupSchema />

        <TabList className='flex min-w-0 overflow-x-auto divide-x-2'>
          <TabLabel label={tx('tx.lib.item.passport')} data-tour='tab-passport' />
          <TabLabel label={tx('tx.list')} data-tour='tab-list' />
          <TabLabel label={tx('tx.concept')} data-tour='tab-concept' />
          <TabLabel label={tx('tx.graph')} data-tour='tab-graph' />
        </TabList>
      </div>

      <div ref={containerRef} className='w-full min-w-0 overflow-x-hidden'>
        <TabPanel>
          <TabSchemaCard />
        </TabPanel>

        <TabPanel>
          <TabSchemaList />
        </TabPanel>

        <TabPanel>
          <TabConstituenta />
        </TabPanel>

        <TabPanel>
          <TabSchemaGraph />
        </TabPanel>
      </div>
    </Tabs>
  );
}
