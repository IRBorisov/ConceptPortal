'use client';

import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react';
import { toast } from 'react-toastify';
import { useForm } from '@tanstack/react-form';
import { useSelector } from '@tanstack/react-store';

import { useTx } from '@/i18n';
import { type Constituenta, CstType, hasCstDiagnostic, RSDiagnosticCode, type RSForm } from '@rsconcept/domain/library';
import {
  canHaveManualTypification,
  getAnalysisFor,
  isBaseSet,
  isBasicConcept,
  isLogical
} from '@rsconcept/domain/library/rsform-api';
import { type AnalysisFull, TypeID } from '@rsconcept/domain/rslang';
import { labelType } from '@rsconcept/domain/rslang/labels';

import { urls, useRegisterUnsavedSave } from '@/app';
import { HelpTopic } from '@/features/help';
import { isManagedConstituenta } from '@/features/rsform/utils/constituent-editing';

import { TextURL } from '@/components/control';
import { TextButton } from '@/components/control/text-button';
import { Label, TextArea } from '@/components/input';
import { cn } from '@/components/utils';
import { useModificationStore } from '@/stores/modification';
import { withPreventDefault } from '@/utils/utils';

import { schemaUpdateConstituenta, type UpdateConstituentaDTO } from '../../../backend/types';
import { EditorRSExpression } from '../../../components/editor-rsexpression';
import { RefsInput } from '../../../components/refs-input';
import { SelectMultiConstituenta } from '../../../components/select-multi-constituenta';
import { TypificationInput } from '../../../components/typification-input';
import { useRsformDialogsStore } from '../../../dialogs/rsform-dialog-store';
import { describeCstDiagnostic, getRSDefinitionPlaceholder, labelRSExpression } from '../../../labels';
import { useSchemaEdit } from '../schema-edit-context';

import { ConstituentaPrimaryActions } from './cst-primary-actions';

interface FormConstituentaProps {
  id?: string;
  toggleReset: boolean;

  activeCst: Constituenta;
  schema: RSForm;
  onOpenEdit: (cstID: number) => void;
}

function constituentaDefaults(activeCst: Constituenta): UpdateConstituentaDTO {
  return {
    target: activeCst.id,
    item_data: {
      convention: activeCst.convention,
      term_raw: activeCst.term_raw,
      definition_raw: activeCst.definition_raw,
      definition_formal: activeCst.definition_formal,
      typification_manual: activeCst.typification_manual,
      value_is_property: activeCst.value_is_property
    }
  };
}

type ConstituentaDraft = UpdateConstituentaDTO['item_data'];

/** Draft fields the user changed relative to `base` that still differ from the fresh server state `next`. */
function extractPendingEdits(draft: ConstituentaDraft, base: ConstituentaDraft, next: ConstituentaDraft) {
  return (Object.keys(draft) as (keyof ConstituentaDraft)[]).filter(
    key => draft[key] !== base[key] && draft[key] !== next[key]
  );
}

export function FormConstituenta({ id, toggleReset, schema, activeCst, onOpenEdit }: FormConstituentaProps) {
  const tx = useTx();
  const isModified = useModificationStore(state => state.isModified);
  const setIsModified = useModificationStore(state => state.setIsModified);
  const onModifiedEvent = useEffectEvent(setIsModified);
  const {
    patchConstituenta,
    createCstFromData,
    openTermEditor,
    addAttribution,
    removeAttribution,
    clearAttributions,
    isProcessing,
    isContentEditable
  } = useSchemaEdit();
  const showTypification = useRsformDialogsStore(state => state.showShowTypeGraph);
  const disabled = !activeCst || !isContentEditable;

  function handleAddAttribution(attribute: Constituenta) {
    addAttribution(activeCst.id, attribute.id);
  }

  const form = useForm({
    defaultValues: constituentaDefaults(activeCst),
    validators: {
      onChange: schemaUpdateConstituenta
    },
    onSubmit: async ({ value, formApi }) => {
      await patchConstituenta(value);
      setIsModified(false);
      formApi.reset(value);
    }
  });

  /** Server snapshot behind the current draft; `useForm` overwrites `defaultValues` on every render. */
  const serverBase = useRef({ cstID: activeCst.id, toggleReset, values: constituentaDefaults(activeCst) });

  const onResetToServerState = useEffectEvent(() => {
    const next = constituentaDefaults(activeCst);
    const base = serverBase.current;
    serverBase.current = { cstID: activeCst.id, toggleReset, values: next };

    // Same constituenta re-fetched (concurrent edit by another user, 409 refetch, window focus): keep unsaved edits.
    // Cross-tab sync clears the modified flag beforehand to request an explicit discard.
    const keepDraft =
      base.cstID === activeCst.id && base.toggleReset === toggleReset && useModificationStore.getState().isModified;
    const draft = form.state.values.item_data;
    const pending = keepDraft ? extractPendingEdits(draft, base.values.item_data, next.item_data) : [];

    form.reset(next);
    for (const key of pending) {
      form.setFieldValue(`item_data.${key}`, draft[key]);
    }
    onModifiedEvent(pending.length > 0);
  });

  const definition = useSelector(form.store, state => state.values.item_data.definition_formal);
  const isDefaultValue = useSelector(form.store, state => state.isDefaultValue);
  useRegisterUnsavedSave(() => form.handleSubmit(), !isDefaultValue);

  const [forceComment, setForceComment] = useState(false);
  const [forceManualType, setForceManualType] = useState(!!activeCst.typification_manual);
  const [localParse, setLocalParse] = useState<AnalysisFull | null>(null);
  const typification = localParse ? labelType(localParse.type) : labelType(activeCst.effectiveType);

  const manualDraft = useSelector(form.store, state => state.values.item_data.typification_manual ?? '');
  const canManualType = !activeCst.is_projected && canHaveManualTypification(activeCst.cst_type);
  const showManualType = !!manualDraft || !!activeCst.typification_manual || (canManualType && forceManualType);
  const showManualTypeBtn = canManualType && !showManualType && activeCst.analysis.type === null;

  const attributions = activeCst.attributes.map(id => schema.cstByID.get(id)!);

  const isBasic = isBasicConcept(activeCst.cst_type);
  const isElementary = isBaseSet(activeCst.cst_type);
  const showConvention = !!activeCst.convention || forceComment || isBasic;
  const needsInterpretation = isBasic && !isLogical(activeCst.cst_type);

  const serverCstRevision = `${activeCst.id}:${schema.time_update}`;

  useLayoutEffect(
    function resetGlobalModifiedFlagOnCstChange() {
      onModifiedEvent(false);
    },
    [activeCst.id]
  );

  useEffect(
    function resetFormOnCstChange() {
      onResetToServerState();
    },
    [serverCstRevision, toggleReset]
  );

  useEffect(
    function resetUIStateOnCstChange() {
      const timeoutId = setTimeout(function resetConstituentaUIState() {
        setForceComment(false);
        setLocalParse(null);
        setForceManualType(!!activeCst.typification_manual);
      }, 0);
      return () => clearTimeout(timeoutId);
    },
    [activeCst.id, activeCst.typification_manual, toggleReset, schema]
  );

  useEffect(
    function syncConstituentaDirtyState() {
      onModifiedEvent(!isDefaultValue);
    },
    [isDefaultValue]
  );

  function handleTypeGraph(event: React.MouseEvent<Element>) {
    event.stopPropagation();
    event.preventDefault();

    if (!definition) {
      toast.error(tx('tx.typeGraph.fromExpression.fail'));
      return;
    }
    const parse = getAnalysisFor(definition, activeCst.cst_type, schema, activeCst.alias);
    if (!parse.type || parse.type.typeID === TypeID.logic) {
      toast.error(tx('tx.typeGraph.fromExpression.fail'));
      return;
    }
    showTypification({ items: [{ alias: activeCst.alias, type: parse.type }] });
  }

  return (
    <form
      id={id}
      className='cc-column mt-1 h-fit w-full gap-3 px-6 pb-3'
      data-tour='concept-form'
      onSubmit={withPreventDefault(() => {
        void form.handleSubmit().catch(() => {
          // MutationErrors displays the rejected save.
        });
      })}
    >
      <h2 className='text-left w-fit'>{tx('tx.cst') + ' ' + activeCst.alias}</h2>
      <ConstituentaPrimaryActions
        className='-mt-1'
        activeCst={activeCst}
        schema={schema}
        onSaveUnsaved={() => form.handleSubmit()}
      />

      <form.Field name='item_data.term_raw'>
        {field => (
          <div className='relative'>
            {!disabled ? (
              <TextButton
                text={tx('tx.lang.wordform.plural.editing')}
                className='z-pop text-sm absolute top-0 left-19'
                title={
                  disabled
                    ? undefined
                    : isModified
                      ? tx('tx.general.changes.unsaved.hint')
                      : tx('tx.lang.wordform.plural.editing.hint')
                }
                onClick={() => openTermEditor(() => form.handleSubmit())}
              />
            ) : null}

            <RefsInput
              id='cst_term'
              label={tx('tx.lang.term')}
              aria-label={tx('tx.lang.term')}
              maxHeight='8rem'
              areaClassName={
                (needsInterpretation && !field.state.value) ||
                (hasCstDiagnostic(activeCst, RSDiagnosticCode.schemaHomonym) && !field.state.meta.isDirty)
                  ? 'cm-error'
                  : ''
              }
              placeholder={disabled ? '' : tx('tx.lang.term.hint')}
              schema={schema}
              onOpenEdit={onOpenEdit}
              value={field.state.value ?? ''}
              initialValue={activeCst.term_raw}
              resolved={activeCst.term_resolved}
              onChange={newValue => field.handleChange(newValue)}
              disabled={disabled}
              error={
                field.state.meta.errors[0]?.message ??
                (needsInterpretation && !field.state.value
                  ? tx('tx.lang.term.validate.empty')
                  : !field.state.meta.isDirty
                    ? describeCstDiagnostic(activeCst, RSDiagnosticCode.schemaHomonym)
                    : undefined)
              }
            />
          </div>
        )}
      </form.Field>

      {activeCst.cst_type === CstType.NOMINAL || activeCst.attributes.length > 0 ? (
        <div className='flex flex-col gap-1'>
          <Label text={tx('tx.attribution.attribute.plural')} />
          <SelectMultiConstituenta
            items={schema.items.filter(item => item.id !== activeCst.id)}
            value={attributions}
            onAdd={handleAddAttribution}
            onClear={clearAttributions}
            onRemove={removeAttribution}
            disabled={disabled || isModified}
            placeholder={disabled ? '' : tx('tx.cst.select.multiple')}
          />
        </div>
      ) : null}

      {activeCst.cst_type !== CstType.NOMINAL ? (
        <div className='relative flex flex-col gap-3'>
          {showManualType ? (
            <form.Field name='item_data.typification_manual'>
              {field => (
                <TypificationInput
                  id='cst_typification_manual'
                  label={tx('tx.rslang.typification.manual')}
                  placeholder={disabled ? '' : tx('tx.rslang.typification.manual.hint')}
                  disabled={disabled || isManagedConstituenta(activeCst)}
                  value={field.state.value ?? ''}
                  onChange={field.handleChange}
                  onBlur={field.handleBlur}
                  error={
                    field.state.meta.errors[0]?.message ??
                    describeCstDiagnostic(activeCst, RSDiagnosticCode.schemaTypeMismatch)
                  }
                />
              )}
            </form.Field>
          ) : null}
          <TextArea
            tabIndex={-1}
            id='cst_typification'
            label={tx('tx.rslang.typification')}
            fitContent
            dense
            noResize
            noBorder
            noOutline
            transparent
            readOnly
            value={typification}
            className='cursor-default w-fit wrap-anywhere max-w-full'
          />
          {showManualTypeBtn && !disabled ? (
            <TextButton
              text={tx('tx.rslang.typification.manual.add')}
              className='absolute top-0 right-0'
              onClick={() => setForceManualType(true)}
            />
          ) : null}
        </div>
      ) : null}

      {!!activeCst.definition_formal || !isElementary ? (
        <form.Field name='item_data.definition_formal'>
          {field => (
            <EditorRSExpression
              id='cst_expression'
              label={labelRSExpression(activeCst.cst_type)}
              placeholder={disabled ? '' : getRSDefinitionPlaceholder(activeCst.cst_type)}
              value={field.state.value ?? ''}
              schema={schema}
              activeCst={activeCst}
              isProcessing={isProcessing}
              toggleReset={toggleReset}
              helpTopic={HelpTopic.UI_CST_STATUS}
              showStatus
              onChange={newValue => field.handleChange(newValue)}
              analysis={localParse}
              onAnalysis={setLocalParse}
              onOpenEdit={onOpenEdit}
              onShowTypeGraph={handleTypeGraph}
              onCreateCst={createCstFromData}
              onUpdateCst={patchConstituenta}
              onSaveUnsaved={() => form.handleSubmit()}
              disabled={disabled || isManagedConstituenta(activeCst)}
            />
          )}
        </form.Field>
      ) : null}
      {!!activeCst.definition_raw || !isElementary ? (
        <form.Field name='item_data.definition_raw'>
          {field => (
            <RefsInput
              id='cst_definition'
              label={tx('tx.lib.defineText')}
              placeholder={disabled ? '' : tx('tx.lib.defineText.hint')}
              minHeight='3.75rem'
              maxHeight='8rem'
              schema={schema}
              onOpenEdit={onOpenEdit}
              value={field.state.value ?? ''}
              initialValue={activeCst.definition_raw}
              resolved={activeCst.definition_resolved}
              onChange={newValue => field.handleChange(newValue)}
              disabled={disabled}
            />
          )}
        </form.Field>
      ) : null}

      {showConvention ? (
        <form.Field name='item_data.convention'>
          {field => (
            <TextArea
              id='cst_convention'
              fitContent
              areaClassName={cn(
                'disabled:min-h-9 max-h-32',
                needsInterpretation && !field.state.value && 'border-destructive! outline-destructive!'
              )}
              spellCheck
              label={isBasic ? tx('tx.lib.convention') : tx('tx.lib.comment')}
              placeholder={disabled ? '' : isBasic ? tx('tx.lib.convention.hint') : tx('tx.lib.comment.hint')}
              disabled={disabled || (isBasic && activeCst.is_inherited && !activeCst.is_projected)}
              value={field.state.value ?? ''}
              onChange={event => field.handleChange(event.target.value)}
              onBlur={field.handleBlur}
              error={
                field.state.meta.errors[0]?.message ??
                (needsInterpretation && !field.state.value
                  ? disabled
                    ? tx('tx.lib.convention.validate.empty')
                    : tx('tx.lib.convention.validate.empty.hint')
                  : undefined)
              }
            />
          )}
        </form.Field>
      ) : null}

      {needsInterpretation && !activeCst.convention ? (
        <div className='self-start'>
          <TextURL text={tx('tx.lib.convention.help')} href={urls.help_topic(HelpTopic.CC_CONSTITUENTA)} />
        </div>
      ) : null}

      {!showConvention && (!disabled || isProcessing) ? (
        <TextButton text={tx('tx.lib.comment.add')} className='self-start' onClick={() => setForceComment(true)} />
      ) : null}
    </form>
  );
}
