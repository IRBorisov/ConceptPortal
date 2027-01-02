'use client';

import { startTransition, useEffect, useRef, useState } from 'react';
import { type Extension } from '@codemirror/state';
import { EditorView, tooltips } from '@codemirror/view';
import { tags } from '@lezer/highlight';
import { createTheme } from '@uiw/codemirror-themes';
import CodeMirror, {
  type BasicSetupOptions,
  type ReactCodeMirrorProps,
  type ReactCodeMirrorRef
} from '@uiw/react-codemirror';

import { CstType, type RSForm } from '@rsconcept/domain/library';
import { generateAlias, guessCstType } from '@rsconcept/domain/library/rsform-api';
import { type AnalysisFull, type RSErrorDescription } from '@rsconcept/domain/rslang';
import { extractGlobals } from '@rsconcept/domain/rslang/api';

import { ErrorField, Label } from '@/components/input';
import { cn } from '@/components/utils';
import { usePreferencesStore } from '@/stores/preferences';
import { APP_COLORS } from '@/styling/colors';
import { PARAMETER } from '@/utils/constants';

import { ccBracketMatching } from './bracket-matching';
import { rsNavigation } from './click-navigation';
import { rsErrorRanges } from './error-ranges';
import { RSLanguage } from './parse';
import { analyzeRSInput, diffRSContext, readRSContext, type RSEditorContext, setRSContext } from './rs-context';
import { getLigatureSymbol, getSymbolSubstitute, isPotentialLigature, RSTextWrapper } from './text-editing';
import { rsHoverTooltip } from './tooltip';

const editorSetup: BasicSetupOptions = {
  highlightSpecialChars: false,
  history: true,
  drawSelection: false,
  syntaxHighlighting: false,
  defaultKeymap: true,
  historyKeymap: true,

  lineNumbers: false,
  highlightActiveLineGutter: false,
  foldGutter: false,
  dropCursor: true,
  allowMultipleSelections: false,
  indentOnInput: false,
  bracketMatching: false,
  closeBrackets: false,
  autocompletion: false,
  rectangularSelection: false,
  crosshairCursor: false,
  highlightActiveLine: false,
  highlightSelectionMatches: false,
  closeBracketsKeymap: false,
  searchKeymap: false,
  foldKeymap: false,
  completionKeymap: false,
  lintKeymap: false
};

/**
 * Extensions shared by every RSInput. Props-dependent data reaches them through `rsContextField`,
 * so this list never changes and React re-renders do not trigger a CodeMirror reconfigure.
 */
const baseExtensions: Extension[] = [
  EditorView.lineWrapping,
  RSLanguage,
  rsErrorRanges,
  ccBracketMatching(),
  rsNavigation,
  rsHoverTooltip
];

interface RSInputProps extends Pick<
  ReactCodeMirrorProps,
  | 'id' //
  | 'height'
  | 'minHeight'
  | 'maxHeight'
  | 'value'
  | 'onFocus'
  | 'onBlur'
  | 'placeholder'
  | 'style'
  | 'className'
> {
  /** Schema for the input. */
  schema?: RSForm;
  /** CST type for the input. */
  cstType?: CstType;
  /** Alias of the edited constituent (for dependency-cycle diagnostics). */
  activeAlias?: string;
  /** Errors to show. */
  errors?: readonly RSErrorDescription[] | null;
  /** Disable auto-check. */
  noAutoCheck?: boolean;

  /** Error message to show. */
  errorMessage?: string;
  /** Input ref. */
  ref?: React.Ref<ReactCodeMirrorRef>;
  /** Label for the input. */
  label?: string;
  /** Disable the input. */
  disabled?: boolean;
  /** Enable portal tooltips. */
  portalHoverTooltips?: boolean;

  /** Called when value changes. */
  onChange?: (newValue: string) => void;
  /** Called when analyzing input. */
  onAnalyze?: () => void;
  /** Called when opening edit. */
  onOpenEdit?: (cstID: number) => void;
}

/** Represents an input field for RSLang expressions. */
export function RSInput({
  schema,
  cstType,
  activeAlias,
  errors,

  label,
  errorMessage,
  disabled,
  portalHoverTooltips,
  noAutoCheck,

  ref,
  className,
  style,
  value,

  onChange,
  onOpenEdit,
  onAnalyze,
  ...restProps
}: RSInputProps) {
  const darkMode = usePreferencesStore(state => state.darkMode);

  const internalRef = useRef<ReactCodeMirrorRef>(null);
  const thisRef = !ref || typeof ref === 'function' ? internalRef : ref;
  const isFirstParse = useRef(true);
  const parseTimerRef = useRef<number | undefined>(undefined);
  const onChangeRef = useRef(onChange);
  const [localParse, setLocalParse] = useState<AnalysisFull | null>(null);

  const effectiveErrors = errors == null ? (localParse?.errors ?? null) : errors;

  function clearScheduledParse() {
    if (parseTimerRef.current !== undefined) {
      window.clearTimeout(parseTimerRef.current);
      parseTimerRef.current = undefined;
    }
  }

  useEffect(
    function resetFirstParseOnSchemaChange() {
      isFirstParse.current = true;
    },
    [schema]
  );

  useEffect(
    function scheduleLocalParse() {
      clearScheduledParse();

      if (errors != null) {
        startTransition(function clearStaleLocalWhenExternalErrors() {
          setLocalParse(null);
        });
        return;
      }

      if (noAutoCheck || !schema) {
        return;
      }

      const currentSchema = schema;
      const text = value ?? '';

      function runLocalParse() {
        parseTimerRef.current = undefined;
        setLocalParse(analyzeRSInput(text, currentSchema, cstType ?? null, activeAlias ?? null));
      }

      if (isFirstParse.current) {
        isFirstParse.current = false;
        runLocalParse();
        return;
      }

      setLocalParse(null);

      parseTimerRef.current = window.setTimeout(runLocalParse, PARAMETER.rsInputAutoCheckDelay);

      return clearScheduledParse;
    },
    [noAutoCheck, value, schema, cstType, activeAlias, errors]
  );

  const cursor = !disabled ? 'cursor-text' : 'cursor-default';
  const identifierCursor = schema ? 'default' : cursor;
  const customTheme: Extension = createTheme({
    theme: darkMode ? 'dark' : 'light',
    settings: {
      fontFamily: 'inherit',
      background: !disabled ? APP_COLORS.bgInput : APP_COLORS.bgDefault,
      foreground: APP_COLORS.fgDefault,
      caret: APP_COLORS.fgDefault
    },
    styles: [
      { tag: tags.name, color: APP_COLORS.fgPurple, cursor: identifierCursor }, // GlobalID
      { tag: tags.variableName, color: APP_COLORS.fgGreen, cursor: identifierCursor }, // LocalID
      { tag: tags.propertyName, color: APP_COLORS.fgTeal }, // Radical
      { tag: tags.keyword, color: APP_COLORS.fgBlue }, // keywords
      { tag: tags.literal, color: APP_COLORS.fgBlue }, // literals
      { tag: tags.controlKeyword, fontWeight: '400' }, // R | I | D
      { tag: tags.unit, fontSize: '0.75rem' }, // indices
      { tag: tags.brace, color: APP_COLORS.fgPurple, fontWeight: '600' } // braces (curly brackets)
    ]
  });

  const editorExtensions = portalHoverTooltips
    ? [...baseExtensions, tooltips({ parent: document.body, position: 'fixed' })]
    : baseExtensions;

  useEffect(function syncLatestOnChange() {
    onChangeRef.current = onChange;
  });

  useEffect(
    function syncEditorContext() {
      const view = thisRef.current?.view;
      if (!view) {
        return;
      }
      const next = makeEditorContext(
        schema,
        cstType,
        activeAlias,
        effectiveErrors,
        localParse,
        setLocalParse,
        onOpenEdit
      );
      const delta = diffRSContext(readRSContext(view.state), next);
      if (delta) {
        view.dispatch({ effects: setRSContext.of(delta) });
      }
    },
    [thisRef, schema, cstType, activeAlias, effectiveErrors, localParse, onOpenEdit]
  );

  function handleCreateEditor(view: EditorView) {
    view.dispatch({
      effects: setRSContext.of(
        makeEditorContext(schema, cstType, activeAlias, effectiveErrors, localParse, setLocalParse, onOpenEdit)
      )
    });
  }

  function handleAutoComplete(text: RSTextWrapper): boolean {
    const selection = text.getSelection();
    if (!selection.empty || !schema) {
      return false;
    }
    const wordRange = text.getWord(selection.from);
    if (!wordRange) {
      return false;
    }
    const word = text.getText(wordRange.from, wordRange.to);
    if (word.length > 2 && (word.startsWith('Pr') || word.startsWith('pr'))) {
      text.setSelection(wordRange.from, wordRange.from + 2);
      if (word.startsWith('Pr')) {
        text.replaceWith('pr');
      } else {
        text.replaceWith('Pr');
      }
      return true;
    }
    const hint = text.getText(selection.from - 1, selection.from);
    const type = guessCstType(hint);
    if (type !== null) {
      text.setSelection(selection.from - 1, selection.from);
    }
    const takenAliases = [...extractGlobals(thisRef.current?.view?.state.doc.toString() ?? '')];
    const newAlias = generateAlias(type ?? CstType.TERM, schema, takenAliases);
    text.replaceWith(newAlias);
    return true;
  }

  function processInput(event: React.KeyboardEvent<HTMLDivElement>): boolean {
    const text = new RSTextWrapper(thisRef.current as Required<ReactCodeMirrorRef>);
    if ((event.ctrlKey || event.metaKey) && event.code === 'Space') {
      return handleAutoComplete(text);
    }

    const typedAt = event.key === '@';
    const altSubsetShortcut =
      event.altKey && event.shiftKey && event.code === 'Digit2' && !event.ctrlKey && !event.metaKey;
    if (event.altKey && (!typedAt || altSubsetShortcut)) {
      return text.processAltKey(event.code, event.shiftKey);
    }

    if (!(event.ctrlKey || event.metaKey)) {
      if (isPotentialLigature(event.key)) {
        const selection = text.getSelection();
        const prevSymbol = text.getText(selection.from - 1, selection.from);
        const newSymbol = getLigatureSymbol(prevSymbol, event.key);
        if (newSymbol) {
          text.setSelection(selection.from - 1, selection.to);
          text.replaceWith(newSymbol);
        }
        return !!newSymbol;
      } else {
        const newSymbol = getSymbolSubstitute(event.code, event.shiftKey);
        if (newSymbol) {
          text.replaceWith(newSymbol);
        }
        return !!newSymbol;
      }
    }

    if (event.code === 'KeyQ' && onAnalyze && !event.altKey) {
      onAnalyze();
      return true;
    }
    return false;
  }

  function handleInput(event: React.KeyboardEvent<HTMLDivElement>) {
    if (!thisRef.current) {
      return;
    }
    if (processInput(event)) {
      event.preventDefault();
      event.stopPropagation();
    }
  }

  function handleChange(value: string) {
    setLocalParse(null);
    onChangeRef.current?.(value);
  }

  return (
    <div className={cn('flex flex-col gap-2', className, cursor)} style={style}>
      <Label text={label} />
      <CodeMirror
        className={cn('font-math', errorMessage && 'cm-error')}
        ref={thisRef}
        basicSetup={editorSetup}
        theme={customTheme}
        extensions={editorExtensions}
        indentWithTab={false}
        editable={!disabled}
        onKeyDown={handleInput}
        value={value}
        onChange={handleChange}
        onCreateEditor={handleCreateEditor}
        {...restProps}
      />
      <ErrorField className='-mt-1' error={errorMessage} />
    </div>
  );
}

// ====== Internals =========
function makeEditorContext(
  schema: RSForm | undefined,
  cstType: CstType | undefined,
  activeAlias: string | undefined,
  errors: readonly RSErrorDescription[] | null,
  parse: AnalysisFull | null,
  onParse: (parse: AnalysisFull) => void,
  onOpenEdit: ((cstID: number) => void) | undefined
): RSEditorContext {
  return {
    schema: schema ?? null,
    cstType: cstType ?? null,
    activeAlias: activeAlias ?? null,
    errors: errors,
    parse: parse,
    onParse: schema ? onParse : null,
    onOpenEdit: onOpenEdit ?? null
  };
}
