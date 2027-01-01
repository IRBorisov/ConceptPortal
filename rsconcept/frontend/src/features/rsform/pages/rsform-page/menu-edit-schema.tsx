'use client';

import { useRef } from 'react';

import { useTx } from '@/i18n';
import { CstType } from '@rsconcept/domain/library';

import { useConceptNavigation, useUnsavedChanges } from '@/app';
import { useAuth } from '@/features/auth/backend/use-auth';
import { useRelationMenu } from '@/features/rsform/components/relation/relation-repair';

import { Divider } from '@/components/container';
import { MiniButton } from '@/components/control';
import { Dropdown, DropdownButton, useDropdown } from '@/components/dropdown';
import {
  IconArchive,
  IconEdit2,
  IconGenerateNames,
  IconInlineSynthesis,
  IconRelativization,
  IconReplace,
  IconSortList,
  IconTemplates
} from '@/components/icons';
import { useModificationStore } from '@/stores/modification';

import { useInlineSynthesis } from '../../backend/use-inline-synthesis';
import { useResetAliases } from '../../backend/use-reset-aliases';
import { useRestoreOrder } from '../../backend/use-restore-order';
import { useSubstituteConstituents } from '../../backend/use-substitute-constituents';
import { IconCstType } from '../../components/icon-cst-type';
import { useRsformDialogsStore } from '../../dialogs/rsform-dialog-store';

import { useSchemaEdit } from './schema-edit-context';

export function MenuEditSchema() {
  const tx = useTx();
  const editButton = useRef<HTMLButtonElement>(null);
  const { isAnonymous } = useAuth();
  const isModified = useModificationStore(state => state.isModified);
  const router = useConceptNavigation();
  const { promptUnsaved } = useUnsavedChanges();
  const {
    elementRef: menuRef,
    isOpen: isMenuOpen,
    toggle: toggleMenu,
    handleBlur: handleMenuBlur,
    hide: hideMenu
  } = useDropdown();
  const relation = useRelationMenu(hideMenu, editButton);
  const { schema, isArchive, isContentEditable, promptTemplate, deselectAll, isProcessing, createCst } =
    useSchemaEdit();

  const { resetAliases } = useResetAliases();
  const { restoreOrder } = useRestoreOrder();
  const { inlineSynthesis } = useInlineSynthesis();
  const { substituteConstituents } = useSubstituteConstituents();

  const showInlineSynthesis = useRsformDialogsStore(state => state.showInlineSynthesis);
  const showRelativize = useRsformDialogsStore(state => state.showRelativize);
  const showSubstituteCst = useRsformDialogsStore(state => state.showSubstituteCst);
  const canRelativize = schema.items.some(
    item => item.cst_type === CstType.BASE || item.cst_type === CstType.STRUCTURED
  );

  function handleReindex() {
    hideMenu();
    resetAliases({ itemID: schema.id });
  }

  function handleRestoreOrder() {
    hideMenu();
    restoreOrder({ itemID: schema.id });
  }

  async function handleSubstituteCst() {
    hideMenu();
    if (isModified) {
      const outcome = await promptUnsaved();
      if (outcome === 'cancel') {
        return;
      }
    }
    showSubstituteCst({
      schema: schema,
      onSubstitute: data => substituteConstituents({ itemID: schema.id, data })
    });
  }

  function handleTemplates() {
    hideMenu();
    promptTemplate();
  }

  function handleEnableAttribution() {
    hideMenu();
    void createCst(CstType.NOMINAL);
  }

  async function handleInlineSynthesis() {
    hideMenu();
    if (isModified) {
      const outcome = await promptUnsaved();
      if (outcome === 'cancel') {
        return;
      }
    }
    showInlineSynthesis({
      receiver: schema,
      onSynthesis: data => inlineSynthesis(data, { onSuccess: deselectAll })
    });
  }

  async function handleRelativize() {
    hideMenu();
    if (isModified && (await promptUnsaved()) === 'cancel') return;
    showRelativize({
      schemaID: schema.id,
      returnFocusTo: editButton.current
    });
  }

  if (isAnonymous) {
    return null;
  }

  if (isArchive) {
    return (
      <MiniButton
        noPadding
        title={tx('tx.lib.version.archive.readOnly')}
        hideTitle={isMenuOpen}
        className='h-full px-3 bg-transparent'
        icon={<IconArchive size='1.25rem' className='icon-primary' />}
        onClick={event => router.gotoRSForm(schema.id, undefined, event.ctrlKey || event.metaKey)}
      />
    );
  }

  return (
    <div ref={menuRef} onBlur={handleMenuBlur} className='relative'>
      <MiniButton
        ref={editButton}
        tabIndex={0}
        noHover
        noPadding
        title={tx('tx.general.editing')}
        hideTitle={isMenuOpen}
        className='h-full px-3 text-muted-foreground hover:text-primary cc-animate-color'
        icon={<IconEdit2 size='1.25rem' />}
        onClick={toggleMenu}
      />
      {relation.dialog}
      <Dropdown isOpen={isMenuOpen} margin='mt-3'>
        {relation.item}
        <DropdownButton
          text={tx('tx.cst.template.plural')}
          title={tx('tx.cst.template.select')}
          icon={<IconTemplates size='1rem' className='icon-green' />}
          onClick={handleTemplates}
          disabled={!isContentEditable || isProcessing}
        />
        <DropdownButton
          text={tx('tx.schema.embed')}
          title={tx('tx.schema.embed.hint')}
          icon={<IconInlineSynthesis size='1rem' className='icon-green' />}
          onClick={() => void handleInlineSynthesis()}
          disabled={!isContentEditable || isProcessing}
        />
        <DropdownButton
          text={tx('tx.oss.relativization')}
          title={tx('tx.schema.relativization.hint')}
          icon={<IconRelativization size='1rem' className='icon-green' />}
          onClick={() => void handleRelativize()}
          disabled={!canRelativize || isProcessing}
        />
        {!schema.is_attributive ? (
          <DropdownButton
            text={tx('tx.attribution')}
            title={tx('tx.attribution.hint')}
            icon={<IconCstType value={CstType.NOMINAL} size='1rem' className='icon-green' />}
            onClick={handleEnableAttribution}
            disabled={!isContentEditable || isProcessing}
          />
        ) : null}

        <Divider margins='mx-3 my-1' />

        <DropdownButton
          text={tx('tx.schema.order.restore')}
          title={tx('tx.schema.order.restore.hint')}
          icon={<IconSortList size='1rem' className='icon-primary' />}
          onClick={handleRestoreOrder}
          disabled={!isContentEditable || isProcessing}
        />
        <DropdownButton
          text={tx('tx.schema.order.rename')}
          title={tx('tx.schema.order.rename.hint')}
          icon={<IconGenerateNames size='1rem' className='icon-primary' />}
          onClick={handleReindex}
          disabled={!isContentEditable || isProcessing}
        />
        <DropdownButton
          text={tx('tx.substitution')}
          title={tx('tx.substitution.hint')}
          icon={<IconReplace size='1rem' className='icon-red' />}
          onClick={() => void handleSubstituteCst()}
          disabled={!isContentEditable || isProcessing}
        />
      </Dropdown>
    </div>
  );
}
