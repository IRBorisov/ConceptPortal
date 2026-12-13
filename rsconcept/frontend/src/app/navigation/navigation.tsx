'use client';

import { useTx } from '@/i18n';
import { LibraryItemType } from '@rsconcept/domain/library';

import { useAIStore } from '@/features/ai/stores/ai-context';
import { useAuth } from '@/features/auth/backend/use-auth';
import { labelVersion } from '@/features/library/labels';

import { Dropdown, DropdownButton, useDropdown } from '@/components/dropdown';
import { IconNewItem2, IconOSS, IconRSForm, IconRSModel, IconSandbox } from '@/components/icons';

import { urls } from '../urls';

import { CurrentTitle } from './current-title';
import { MenuAI } from './menu-ai';
import { MenuUser } from './menu-user';
import { NavigationBar } from './navigation-bar';
import { NavigationButton } from './navigation-button';
import { useConceptNavigation } from './navigation-context';

export function Navigation() {
  const tx = useTx();
  const { push } = useConceptNavigation();
  const { isAnonymous } = useAuth();

  const currentOSS = useAIStore(state => state.oss);
  const currentModel = useAIStore(state => state.model);
  const currentSchema = useAIStore(state => state.schema);
  const currentItem = currentOSS || currentModel || currentSchema;
  const archiveVersionLabel =
    currentSchema && currentSchema.version !== 'latest'
      ? labelVersion(currentSchema.version, currentSchema.versions)
      : undefined;
  const {
    elementRef: createRef,
    isOpen: isCreateOpen,
    toggle: toggleCreate,
    hide: hideCreate,
    triggerRef,
    handleEscape,
    handleBlur: handleCreateBlur
  } = useDropdown();

  function navigateCreateSchema(event: React.MouseEvent<Element>) {
    hideCreate();
    push({
      path: urls.create_item_by_type(LibraryItemType.RSFORM),
      newTab: event.ctrlKey || event.metaKey
    });
  }

  function navigateCreateModel(event: React.MouseEvent<Element>) {
    hideCreate();
    push({
      path: urls.create_item_by_type(LibraryItemType.RSMODEL),
      newTab: event.ctrlKey || event.metaKey
    });
  }

  function navigateCreateOSS(event: React.MouseEvent<Element>) {
    hideCreate();
    push({
      path: urls.create_item_by_type(LibraryItemType.OSS),
      newTab: event.ctrlKey || event.metaKey
    });
  }

  function navigateSandbox(event: React.MouseEvent<Element>) {
    push({ path: urls.sandbox, newTab: event.ctrlKey || event.metaKey });
  }

  return (
    <NavigationBar
      title={
        currentItem ? (
          <CurrentTitle
            itemType={currentItem.item_type}
            title={currentItem.title}
            archiveVersionLabel={archiveVersionLabel}
          />
        ) : null
      }
      account={
        <>
          <MenuAI />
          <MenuUser />
        </>
      }
    >
      {isAnonymous ? (
        <NavigationButton
          primary
          text={tx('tx.sandbox')}
          title={tx('tx.sandbox.hint')}
          icon={<IconSandbox size='1.25rem' />}
          onClick={navigateSandbox}
        />
      ) : (
        <div ref={createRef} onKeyDown={handleEscape} onBlur={handleCreateBlur} className='relative'>
          <NavigationButton
            ref={triggerRef}
            aria-expanded={isCreateOpen}
            hideTitle={isCreateOpen}
            text={tx('tx.general.create')}
            icon={<IconNewItem2 size='1.25rem' />}
            onClick={toggleCreate}
          />
          <Dropdown isOpen={isCreateOpen} margin='mt-2'>
            <DropdownButton
              text={tx('tx.schema')}
              icon={<IconRSForm size='1rem' className='icon-green' />}
              onClick={navigateCreateSchema}
            />
            <DropdownButton
              text={tx('tx.model')}
              icon={<IconRSModel size='1rem' className='text-accent-orange' />}
              onClick={navigateCreateModel}
            />
            <DropdownButton
              text={tx('tx.oss.short')}
              icon={<IconOSS size='1rem' className='icon-primary' />}
              onClick={navigateCreateOSS}
            />
          </Dropdown>
        </div>
      )}
    </NavigationBar>
  );
}
