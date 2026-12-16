'use client';

import { useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import { ReactFlowProvider } from '@xyflow/react';

import { useTx } from '@/i18n';
import { type Constituenta, CstType, type RSForm } from '@rsconcept/domain/library';
import { generateAlias, inferNewSpawnPosition } from '@rsconcept/domain/library/rsform-api';
import { type SPNode, StructurePlanner } from '@rsconcept/domain/library/structure-planner';

import { useUnsavedChanges } from '@/app';
import { HelpTopic } from '@/features/help';
import { DialogTourID } from '@/features/onboarding/tours/editor-tours';

import { MiniButton } from '@/components/control';
import { IconNewItem, IconReset, IconSave } from '@/components/icons';
import { ModalView } from '@/components/modal';
import { cn } from '@/components/utils';
import { useValueTooltipAnchor } from '@/hooks/use-value-tooltip-anchor';
import { prepareTooltip } from '@/utils/format';
import { isMac } from '@/utils/utils';

import { loadRSForm } from '../../backend/rsform-loader';
import {
  type ConstituentaCreatedResponse,
  type CreateConstituentaDTO,
  type RSFormDTO,
  type UpdateConstituentaDTO
} from '../../backend/types';
import { RefsInput } from '../../components/refs-input';
import { useRsformDialogsStore } from '../rsform-dialog-store';

import { StructureFlow } from './structure-flow';

const DEFINITION_TRUNCATE = 35;

export interface DlgStructurePlannerProps {
  schema: RSForm;
  targetID: number;
  isMutable: boolean;
  onCreate: (data: CreateConstituentaDTO) => Promise<ConstituentaCreatedResponse>;
  onUpdate: (data: UpdateConstituentaDTO) => Promise<RSFormDTO>;
}

export function DlgStructurePlanner() {
  const tx = useTx();
  const { promptUnsaved } = useUnsavedChanges();
  const { schema, targetID, isMutable, onCreate, onUpdate } = useRsformDialogsStore(
    state => state.props as DlgStructurePlannerProps
  );
  const hideDialog = useRsformDialogsStore(state => state.hideDialog);
  const [currentSchema, setCurrentSchema] = useState(schema);

  const target = currentSchema.cstByID.get(targetID) ?? null;
  const items = target ? new StructurePlanner(currentSchema, target).build() : [];

  const [selectedKey, setSelectedKey] = useState(items[0].key ?? '');
  const [term, setTerm] = useState<string>(
    (isMutable ? items[0].existing?.term_raw : items[0].existing?.term_resolved) ?? ''
  );

  const selectedNode = items.find(node => node.key === selectedKey) ?? items[0];
  const isDefinitionTooLong = (selectedNode?.definition.length ?? 0) > DEFINITION_TRUNCATE;
  const definitionTooltip = useValueTooltipAnchor(isDefinitionTooLong && selectedNode ? selectedNode.definition : null);
  const hasInvalidInput = !target?.effectiveType || items.length === 0;

  useEffect(
    function notifyInvalidStructurePlannerInput() {
      if (!hasInvalidInput) {
        return;
      }
      toast.error(tx('tx.concept.expandStructure.fail'));
      hideDialog();
    },
    [hasInvalidInput, hideDialog, tx]
  );

  if (hasInvalidInput) {
    return null;
  }

  const selectedCst = selectedNode?.existing;
  const isDirty = isMutable && ((selectedCst && term !== selectedCst?.term_raw) || (!selectedCst && term !== ''));
  const canSaveDirty = isDirty && term !== '';

  async function handleSelectNode(nextKey: string) {
    const node = items.find(item => item.key === nextKey);
    if (!node || node.key === selectedNode?.key) {
      return;
    }
    if (isDirty) {
      const outcome = await promptUnsaved({
        onSave: canSaveDirty ? () => saveTerm(selectedNode) : undefined
      });
      if (outcome === 'cancel') {
        return;
      }
    }
    setSelectedKey(node.key);
    setTerm(node.existing?.term_raw ?? '');
  }

  function resetTerm() {
    setTerm(selectedCst?.term_raw ?? '');
  }

  function submitSelectedNode() {
    if (!canSaveDirty) {
      return;
    }
    void saveTerm(selectedNode);
  }

  async function handleHide() {
    if (!isDirty) {
      hideDialog();
      return;
    }

    const outcome = await promptUnsaved({
      onSave: canSaveDirty ? () => saveTerm(selectedNode) : undefined
    });
    if (outcome !== 'cancel') {
      hideDialog();
    }
  }

  async function saveTerm(node: SPNode): Promise<void> {
    if (node.existing) {
      const data: UpdateConstituentaDTO = {
        target: node.existing.id,
        item_data: { term_raw: term }
      };
      const nextSchemaDTO = await onUpdate(data);
      setCurrentSchema(loadRSForm(nextSchemaDTO));
    } else {
      if (!target) {
        return;
      }
      const homonyms = currentSchema.items.filter(
        item => item.term_raw.trim().toLocaleLowerCase() === term.trim().toLocaleLowerCase()
      );
      if (homonyms.length > 0) {
        const aliases = homonyms.map(cst => cst.alias).join(', ');
        if (!window.confirm(tx('tx.concept.homonym.confirm', { aliases }))) {
          return;
        }
      }
      const data: CreateConstituentaDTO = {
        insert_after: inferNewSpawnPosition(currentSchema, target.id),
        cst_type: inferDraftType(target.cst_type),
        alias: inferAlias(node, currentSchema, target),
        term_raw: term,
        typification_manual: '',
        value_is_property: false,
        definition_formal: node.definition,
        definition_raw: '',
        convention: '',
        crucial: false,
        term_forms: []
      };
      const created = await onCreate(data);
      setCurrentSchema(loadRSForm(created.schema));
      setTerm(data.term_raw);
    }
  }

  return (
    <ModalView
      className='w-[calc(100dvw-3rem)] h-[calc(100dvh-3rem)]'
      fullScreen
      noFooterButton
      helpTopic={HelpTopic.UI_STRUCTURE_PLANNER}
      tourID={DialogTourID.STRUCTURE_PLANNER}
      onHide={() => void handleHide()}
    >
      <div className='flex h-full flex-col'>
        <div
          data-tour='structure-planner-panel'
          className={cn(
            'mx-auto flex w-full max-w-216 flex-wrap items-start gap-2 px-2 py-2',
            '@2xl/modal:flex-nowrap @2xl/modal:px-10'
          )}
        >
          <div
            className={cn(
              'flex w-full min-w-0 items-center justify-center px-10',
              '@2xl/modal:w-auto @2xl/modal:max-w-1/3 @2xl/modal:px-0 @2xl/modal:pt-1.5'
            )}
          >
            {/* Keep the gap inside the scroll area to accommodate glyph overflow in WebKit. */}
            <div
              className='font-math min-w-0 max-h-18 overflow-auto pr-3 wrap-anywhere text-right'
              {...definitionTooltip}
            >
              {selectedNode.definition}
            </div>
            <div className={cn('shrink-0 font-medium', !selectedCst && 'text-constructive')}>
              {selectedCst?.alias ?? inferAlias(selectedNode, currentSchema, target)}
            </div>
          </div>

          <div className='min-w-0 flex-1'>
            <RefsInput
              id='dlg_structure_term'
              placeholder={tx('tx.lang.term.validate.empty')}
              maxHeight='6.75rem'
              portalHoverTooltips
              schema={currentSchema}
              value={term}
              initialValue={selectedCst?.term_raw}
              resolved={selectedCst?.term_resolved ?? ''}
              disabled={!isMutable}
              onChange={setTerm}
              onModSave={submitSelectedNode}
            />
          </div>

          {isMutable ? (
            <div className='cc-icons shrink-0 pt-1'>
              <MiniButton
                title={prepareTooltip(
                  selectedCst ? tx('tx.general.changes.save') : tx('tx.cst.create'),
                  isMac() ? 'Cmd + S' : 'Ctrl + S'
                )}
                icon={
                  selectedCst ? (
                    <IconSave size='1.25rem' className='icon-primary' />
                  ) : (
                    <IconNewItem size='1.25rem' className='icon-green' />
                  )
                }
                onClick={submitSelectedNode}
                disabled={!canSaveDirty}
              />
              <MiniButton
                title={tx('tx.general.changes.reset')}
                icon={<IconReset size='1.25rem' className='icon-primary' />}
                onClick={resetTerm}
                disabled={!isDirty || !selectedCst}
              />
            </div>
          ) : null}
        </div>

        <ReactFlowProvider>
          <div className='min-h-0 flex-1' data-tour='structure-planner-graph'>
            <StructureFlow
              items={items}
              rootType={target.effectiveType!}
              selected={selectedKey}
              setSelected={key => void handleSelectNode(key)}
            />
          </div>
        </ReactFlowProvider>
      </div>
    </ModalView>
  );
}

function inferDraftType(type: CstType): CstType {
  if (type === CstType.FUNCTION) {
    return CstType.FUNCTION;
  }
  return CstType.TERM;
}

function inferAlias(node: SPNode, schema: RSForm, root: Constituenta) {
  return node.existing?.alias ?? generateAlias(inferDraftType(root.cst_type), schema);
}
