'use client';

import { useState } from 'react';
import { toast } from 'react-toastify';

import { useTx } from '@/i18n';
import { CstType } from '@rsconcept/domain/library/rsform';
import { getStructureName, isBasicConcept } from '@rsconcept/domain/library/rsform-api';
import { inferEvalStatus } from '@rsconcept/domain/library/rsmodel-api';
import { type AnalysisFull, type CalculatorResult } from '@rsconcept/domain/rslang';
import { valueStub } from '@rsconcept/domain/rslang/eval/value-api';
import { labelType } from '@rsconcept/domain/rslang/labels';
import {
  isTypification,
  TypeID,
  type TypePath,
  type Typification
} from '@rsconcept/domain/rslang/semantic/typification';

import { useConceptNavigation } from '@/app';
import { HelpTopic } from '@/features/help';
import { EditorRSExpression } from '@/features/rsform/components/editor-rsexpression/editor-rsexpression';
import { useSchemaEdit } from '@/features/rsform/pages/rsform-page/schema-edit-context';

import { TextButton } from '@/components/control/text-button';
import { Dropdown, DropdownButton, useDropdown } from '@/components/dropdown';
import { TextArea } from '@/components/input';
import { cn } from '@/components/utils';
import { usePreferencesStore } from '@/stores/preferences';
import { formatInteger } from '@/utils/format';

import { ValueInput } from '../../../components/value-input';
import { useRsmodelDialogsStore } from '../../../dialogs/rsmodel-dialog-store';
import { useCstStatus } from '../../../hooks/use-cst-status';
import { useCstValue } from '../../../hooks/use-cst-value';
import { labelValue, prepareValueString } from '../../../labels';
import { copyJsonToClipboard, downloadJsonFile, getExportJsonText } from '../export-helpers';
import { useModelEdit } from '../model-edit-context';

const VALUE_FILENAME = 'eval_value.json';

interface FormEvaluatorProps {
  id?: string;
  className?: string;
}

export function FormEvaluator({ id, className }: FormEvaluatorProps) {
  const tx = useTx();
  const router = useConceptNavigation();
  const { schema, activeCst } = useSchemaEdit();
  const { engine } = useModelEdit();

  const showDataText = usePreferencesStore(state => state.showDataText);
  const toggleShowDataText = usePreferencesStore(state => state.toggleShowDataText);
  const disableCache = usePreferencesStore(state => state.disableCache);
  const showViewValue = useRsmodelDialogsStore(state => state.showModelViewValue);

  const [evaluatedExpression, setEvaluatedExpression] = useState<string>('');
  const [expression, setExpression] = useState<string>(activeCst?.definition_formal ?? '');
  const [localEval, setLocalEval] = useState<CalculatorResult | null>(null);
  const [localParse, setLocalParse] = useState<AnalysisFull | null>(null);
  const isBasicWithoutDefinition = !!activeCst && isBasicConcept(activeCst.cst_type) && !activeCst.definition_formal;
  const storedValue = useCstValue(engine, isBasicWithoutDefinition ? activeCst : null);
  const storedStatus = useCstStatus(engine, isBasicWithoutDefinition ? activeCst : null);
  const showingStoredBasic = isBasicWithoutDefinition && localEval == null && expression === '';
  const dialogValue = showingStoredBasic ? storedValue : (localEval?.value ?? null);
  const dialogType = showingStoredBasic ? (activeCst?.effectiveType ?? null) : (localParse?.type ?? null);
  const cardinalityValue = Array.isArray(dialogValue) ? dialogValue : null;
  const valueStr =
    prepareValueString(dialogValue, dialogType, schema, engine.basics, showDataText) ??
    tx('tx.rslang.value.render.tooLarge.hint');
  const stub = cardinalityValue && dialogType?.typeID === TypeID.collection ? valueStub(cardinalityValue) : '';
  const isModified = evaluatedExpression !== expression;
  const status = showingStoredBasic
    ? storedStatus
    : isBasicWithoutDefinition
      ? inferEvalStatus(localEval?.value ?? null, activeCst.cst_type, false)
      : inferEvalStatus(localEval?.value ?? null, activeCst?.cst_type ?? CstType.TERM, !isModified);
  const errors = !localParse ? null : [...localParse.errors, ...(localEval?.errors ?? [])];
  const canOpenValueDialog = dialogValue != null && dialogType != null && isTypification(dialogType);

  const {
    elementRef: exportMenuRef,
    isOpen: isExportOpen,
    toggle: toggleExport,
    handleBlur: handleExportBlur,
    hide: hideExport
  } = useDropdown();

  function handleOpenCst(cstID: number) {
    void router.changeActive(cstID);
  }

  function handleCalculate() {
    setLocalEval(null);
    setLocalParse(null);
    setEvaluatedExpression(expression);

    const parse = schema.analyzer.checkFull(expression, { annotateTypes: true, annotateErrors: true });
    setLocalParse(parse);
    if (!parse.success || !parse.ast) {
      return;
    }

    const startTime = performance.now();
    const evaluation = engine.evaluateAst(parse.ast, { annotateErrors: true, disableCache: disableCache });
    setLocalEval(evaluation);

    const endTime = performance.now();
    const timeSpent = ((endTime - startTime) / 1000).toFixed(2);
    toast.success(tx('tx.rslang.eval.success', { timeSpent }));
  }

  function handleViewValue() {
    if (dialogValue == null) {
      toast.error(tx('tx.rslang.value.none'));
      return;
    }
    if (!dialogType || !isTypification(dialogType)) {
      return;
    }
    showViewValue({
      value: dialogValue,
      type: dialogType as Typification,
      engine,
      getHeaderText: activeCst ? (path: TypePath) => getStructureName(schema, activeCst, path) : undefined
    });
  }

  function handleClipboardExport() {
    hideExport();
    copyJsonToClipboard(getExportJsonText(dialogValue), () => toast.success(tx('tx.general.copy.toClipboard.success')));
  }

  function handleJSONExport() {
    hideExport();
    downloadJsonFile(getExportJsonText(dialogValue), VALUE_FILENAME);
  }

  function handleInput(event: React.KeyboardEvent<HTMLDivElement>) {
    if ((event.ctrlKey || event.metaKey) && event.code === 'KeyQ') {
      event.preventDefault();
      event.stopPropagation();
      handleCalculate();
      return;
    }
  }

  return (
    <div
      tabIndex={-1}
      id={id}
      className={cn('cc-column mt-2 pb-1 px-6 h-fit', className)}
      data-tour='model-evaluator-form'
      onKeyDown={handleInput}
    >
      <TextArea
        tabIndex={-1}
        fitContent
        dense
        noResize
        noBorder
        noOutline
        transparent
        readOnly
        label={tx('tx.rslang.typification')}
        value={labelType(dialogType)}
        areaClassName='cursor-default wrap-anywhere'
      />

      {isBasicWithoutDefinition ? (
        <p className='text-sm text-muted-foreground px-1'>{tx('tx.evaluation.basic.hint')}</p>
      ) : null}

      <EditorRSExpression
        label={tx('tx.lib.defineFormal')}
        placeholder={
          isBasicWithoutDefinition ? tx('tx.evaluation.basic.hint') : tx('tx.lib.defineFormal.validate.empty')
        }
        schema={schema}
        errors={errors}
        value={expression}
        expressionType={localParse?.type ?? null}
        helpTopic={HelpTopic.UI_EVAL_STATUS}
        onAnalyze={handleCalculate}
        onChange={setExpression}
        onOpenEdit={handleOpenCst}
      />

      {dialogValue != null ? (
        <div className='flex items-center justify-center gap-6 text-sm pl-6 flex-wrap'>
          <TextButton
            text={tx('tx.rslang.value.view')}
            title={canOpenValueDialog ? '' : tx('tx.rslang.value.view.wrongType')}
            disabled={!canOpenValueDialog}
            onClick={handleViewValue}
            className='text-sm'
          />
          <div ref={exportMenuRef} onBlur={handleExportBlur} className='relative'>
            <TextButton
              text={tx('tx.general.export')}
              title={tx('tx.rslang.value.export')}
              hideTitle={isExportOpen}
              onClick={toggleExport}
            />
            <Dropdown isOpen={isExportOpen} margin='mt-1'>
              <DropdownButton text={tx('tx.general.copy.toClipboard')} onClick={handleClipboardExport} />
              <DropdownButton text={tx('tx.general.download.json')} onClick={handleJSONExport} />
            </Dropdown>
          </div>
        </div>
      ) : null}
      <ValueInput
        areaClassname='max-h-100'
        rows={8}
        value={valueStr}
        stub={stub}
        valueLabel={labelValue(cardinalityValue, dialogType)}
        status={status}
        placeholder={tx('tx.rslang.value.none')}
        onCalculate={handleCalculate}
        onToggleDataText={toggleShowDataText}
        disabled
      />
      {localEval ? (
        <div className='-mt-2 font-math text-muted-foreground select-none'>
          {tx('tx.rslang.eval.iterationCount')}: {formatInteger(localEval.iterations)}
        </div>
      ) : null}
      {localEval ? (
        <div className='-mt-2 font-math text-muted-foreground select-none'>
          {tx('tx.rslang.eval.cacheHits')}: {formatInteger(localEval.cacheHits)}
        </div>
      ) : null}
    </div>
  );
}
