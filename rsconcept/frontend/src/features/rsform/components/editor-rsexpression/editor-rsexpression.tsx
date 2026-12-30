'use client';

import { useEffect, useRef, useState } from 'react';
import { toast } from 'react-toastify';
import { type ReactCodeMirrorRef } from '@uiw/react-codemirror';

import { useTx } from '@/i18n';
import { type Constituenta, CstStatus, RSDiagnosticCode, type RSForm } from '@rsconcept/domain/library';
import { getAnalysisFor, inferStatus, isLogical } from '@rsconcept/domain/library/rsform-api';
import { type AstNode, buildTree, flattenAst } from '@rsconcept/domain/parsing';
import { type AnalysisFull, type ExpressionType, type RSErrorDescription, TokenID } from '@rsconcept/domain/rslang';
import { rslangParser } from '@rsconcept/domain/rslang';

import { type UnsavedSaveHandler, useUnsavedChanges } from '@/app';
import { type HelpTopic } from '@/features/help';
import {
  type ConstituentaCreatedResponse,
  type CreateConstituentaDTO,
  type RSFormDTO,
  type UpdateConstituentaDTO
} from '@/features/rsform/backend/types';
import { isManagedConstituenta } from '@/features/rsform/utils/constituent-editing';

import { cn } from '@/components/utils';
import { useResetOnChange } from '@/hooks/use-reset-on-change';
import { useModificationStore } from '@/stores/modification';
import { usePreferencesStore } from '@/stores/preferences';

import { useRsformDialogsStore } from '../../dialogs/rsform-dialog-store';
import { describeCstDiagnostic } from '../../labels';
import { RSInput } from '../rs-input';
import { RSTextWrapper } from '../rs-input/text-editing';
import { ViewErrors } from '../view-errors';

import { RSEditorControls } from './rs-edit-controls';
import { StatusBar } from './status-bar';
import { ToolbarRSExpression } from './toolbar-rsexpression';

interface EditorRSExpressionProps {
  id?: string;
  className?: string;
  value: string;
  onChange: (newValue: string) => void;
  schema: RSForm;
  activeCst?: Constituenta;

  label: string;
  placeholder?: string;
  disabled?: boolean;
  isProcessing?: boolean;
  toggleReset?: boolean;
  errors?: RSErrorDescription[] | null;
  analysis?: AnalysisFull | null;
  status?: CstStatus;
  showStatus?: boolean;
  helpTopic?: HelpTopic;
  expressionType?: ExpressionType | null;
  extractionDisabled?: boolean;

  onAnalyze?: (event: React.MouseEvent<Element> | null) => void;
  onAnalysis?: (typification: AnalysisFull | null) => void;
  onOpenEdit: (cstID: number) => void;
  onShowTypeGraph?: (event: React.MouseEvent<Element>) => void;
  onCreateCst?: (data: CreateConstituentaDTO) => Promise<ConstituentaCreatedResponse>;
  onUpdateCst?: (data: UpdateConstituentaDTO) => Promise<RSFormDTO>;
  onSaveUnsaved?: UnsavedSaveHandler;
}

export function EditorRSExpression({
  activeCst,
  className,
  disabled,
  errors: externalErrors,
  analysis,
  value,
  toggleReset,
  schema,
  isProcessing,
  status: statusProp,
  showStatus,
  helpTopic,
  expressionType,
  extractionDisabled,
  onChange,
  onAnalyze,
  onAnalysis,
  onOpenEdit,
  onShowTypeGraph,
  onCreateCst,
  onUpdateCst,
  onSaveUnsaved,
  ...restProps
}: EditorRSExpressionProps) {
  const tx = useTx();
  const isModified = useModificationStore(state => state.isModified);
  const { promptUnsaved } = useUnsavedChanges();
  const [needsAnalyze, setNeedsAnalyze] = useState(false);
  const rsInput = useRef<ReactCodeMirrorRef>(null);

  const showControls = usePreferencesStore(state => state.showExpressionControls);
  const showFlatAst = useRsformDialogsStore(state => state.showShowFlatAst);
  const showAstExtract = useRsformDialogsStore(state => state.showShowAstExtract);
  const showTypification = useRsformDialogsStore(state => state.showShowTypeGraph);
  const [errors, setErrors] = useState<RSErrorDescription[] | null>(analysis?.errors ?? null);

  function resetHandler() {
    setNeedsAnalyze(false);
    onAnalysis?.(null);
  }

  useEffect(
    function syncErrors() {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setErrors(analysis?.errors ?? null);
    },
    [analysis]
  );

  const cstHash = activeCst ? extractCstData(activeCst) : null;
  useResetOnChange([cstHash, toggleReset], resetHandler);

  const displayedErrors = externalErrors === undefined ? errors : externalErrors;
  const status = displayedErrors && displayedErrors.length > 0 ? CstStatus.INCORRECT : (statusProp ?? getStatus());

  function getStatus() {
    if (needsAnalyze) {
      return CstStatus.UNKNOWN;
    }
    if (analysis) {
      return inferStatus(analysis.success, analysis.valueClass);
    } else if (activeCst) {
      return inferStatus(activeCst.analysis.success, activeCst.analysis.valueClass);
    }
    return CstStatus.UNKNOWN;
  }

  function handleChange(newValue: string) {
    onChange(newValue);
    if (activeCst) {
      setNeedsAnalyze(newValue !== activeCst.definition_formal);
    }
    if (!newValue.trim()) {
      setErrors(null);
      return;
    }
    try {
      const parse = activeCst
        ? getAnalysisFor(newValue, activeCst.cst_type, schema, activeCst.alias)
        : schema.analyzer.checkFull(newValue, { annotateTypes: true, annotateErrors: true });
      setErrors(parse.errors.length > 0 ? parse.errors : null);
      if (parse.errors.length > 0) {
        setNeedsAnalyze(false);
      } else if (activeCst) {
        setNeedsAnalyze(newValue !== activeCst.definition_formal);
      } else {
        setNeedsAnalyze(false);
      }
    } catch {
      setErrors(null);
    }
  }

  function handleCheckExpression(event: React.MouseEvent<Element> | null, callback?: (parse: AnalysisFull) => void) {
    event?.preventDefault();
    event?.stopPropagation();
    if (onAnalyze) {
      onAnalyze(event);
      return;
    }
    if (!activeCst || !onAnalysis) {
      return;
    }
    try {
      const parse = getAnalysisFor(value, activeCst.cst_type, schema, activeCst.alias);
      onAnalysis(parse);
      if (parse.errors.length > 0) {
        handleShowError(parse.errors[0]);
      } else {
        rsInput.current?.view?.focus();
      }
      setNeedsAnalyze(false);
      callback?.(parse);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      toast.error(message);
      console.error(err);
    }
  }

  function handleShowError(error: RSErrorDescription) {
    if (!rsInput.current) {
      return;
    }
    rsInput.current?.view?.dispatch({
      selection: {
        anchor: error.from,
        head: error.to
      }
    });
    rsInput.current?.view?.focus();
  }

  function handleEdit(id: TokenID, key?: string) {
    if (!rsInput.current?.editor || !rsInput.current.state || !rsInput.current.view) {
      return;
    }
    const text = new RSTextWrapper(rsInput.current as Required<ReactCodeMirrorRef>);
    if (id === TokenID.ID_LOCAL) {
      text.replaceWith(key ?? 'unknown_local');
    } else {
      text.insertToken(id);
    }
    rsInput.current?.view?.focus();
    setNeedsAnalyze(true);
  }

  function openAstExtractDialog(ast: AstNode) {
    if (!activeCst || !onCreateCst || !onUpdateCst) {
      return;
    }
    showAstExtract({
      initial: {
        ast,
        expression: value,
        schema
      },
      targetID: activeCst.id,
      onCreate: onCreateCst,
      onUpdate: onUpdateCst
    });
  }

  function handleShowAST(event: React.MouseEvent<Element>) {
    if (event.ctrlKey || event.metaKey) {
      const tree = rslangParser.parse(value);
      const ast = buildTree(tree.cursor());
      const flatAst = flattenAst(ast);
      showFlatAst({
        ast: flatAst,
        expression: value,
        schema
      });
    } else {
      const parse = schema.analyzer.checkFull(value, { annotateTypes: true, annotateErrors: true });
      const ast = parse.ast;
      if (!ast) {
        toast.error(tx('tx.rsexpression.ast.fail'));
        return;
      }
      if (!ast.hasError && !extractionDisabled && !disabled && activeCst && onCreateCst && onUpdateCst) {
        if (isModified) {
          void promptUnsaved({
            onSave: onSaveUnsaved,
            onConfirm: () => openAstExtractDialog(ast)
          });
        } else {
          openAstExtractDialog(ast);
        }
      } else {
        showFlatAst({
          ast: flattenAst(ast),
          expression: value,
          schema
        });
      }
    }
  }

  function handleShowTypeGraph(event: React.MouseEvent<Element>) {
    event.preventDefault();
    event.stopPropagation();
    if (onShowTypeGraph) {
      onShowTypeGraph(event);
      return;
    }

    let targetType = expressionType;
    if (!targetType) {
      const parse = schema.analyzer.checkFast(value);
      targetType = parse.type;
    }
    if (!targetType) {
      toast.error(tx('tx.typeGraph.fromExpression.fail'));
      return;
    }
    showTypification({ items: [{ alias: activeCst?.alias ?? 'TARGET', type: targetType }] });
  }

  return (
    <div className={cn('relative', className)}>
      <ToolbarRSExpression
        className='absolute -top-1 right-0'
        showAST={handleShowAST}
        showTypeGraph={handleShowTypeGraph}
        hideTypeGraph={!!activeCst && isLogical(activeCst.cst_type)}
        disabled={disabled}
        isProcessing={isProcessing}
        helpTopic={helpTopic}
      />

      {showStatus ? (
        <StatusBar
          className='absolute -top-1 right-1/2 translate-x-1/2'
          status={status}
          onAnalyze={event => handleCheckExpression(event)}
        />
      ) : null}

      <RSInput
        ref={rsInput}
        value={value}
        schema={schema}
        cstType={activeCst?.cst_type}
        activeAlias={activeCst?.alias}
        errors={displayedErrors}
        minHeight='3.75rem'
        maxHeight='8rem'
        onChange={handleChange}
        onAnalyze={() => handleCheckExpression(null)}
        onOpenEdit={onOpenEdit}
        disabled={disabled}
        errorMessage={
          activeCst?.definition_formal === value
            ? (describeCstDiagnostic(activeCst, RSDiagnosticCode.schemaDependencyCycle) ??
              describeCstDiagnostic(activeCst, RSDiagnosticCode.schemaFormalDuplicate))
            : undefined
        }
        {...restProps}
      />

      <RSEditorControls
        isOpen={showControls && (!disabled || (!!isProcessing && (!activeCst || !isManagedConstituenta(activeCst))))}
        onEdit={handleEdit}
        disabled={disabled}
      />

      <ViewErrors
        isOpen={!!displayedErrors && displayedErrors.length > 0}
        errors={displayedErrors ?? null}
        onShowError={error => handleShowError(error)}
        disabled={disabled}
      />
    </div>
  );
}

function extractCstData(cst: Constituenta) {
  return {
    id: cst.id,
    alias: cst.alias,
    type: cst.cst_type,
    definition_formal: cst.definition_formal,
    definition_raw: cst.definition_raw,
    term_raw: cst.term_raw,
    term_resolved: cst.term_resolved,
    term_forms: cst.term_forms,
    convention: cst.convention
  };
}
