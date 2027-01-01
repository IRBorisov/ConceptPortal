import { Fragment, type PropsWithChildren, useEffect, useLayoutEffect, useRef, useState } from 'react';

import { useTx } from '@/i18n';
import { type Constituenta } from '@rsconcept/domain/library';

import { useUnsavedChanges } from '@/app';
import { HelpTopic } from '@/features/help';

import { Button, MiniButton } from '@/components/control';
import { DropdownButton } from '@/components/dropdown';
import { IconConnect } from '@/components/icons';
import { Checkbox, Label, TextInput } from '@/components/input';
import { ModalForm } from '@/components/modal';
import { cn } from '@/components/utils';
import { useModificationStore } from '@/stores/modification';
import { globalIDs } from '@/utils/constants';

import { useSchemaEdit } from '../../pages/rsform-page/schema-edit-context';

import { analyzeAnswers, type Answers, type Choice, inferencePremises, rows, type Side } from './answers';
import { AxiomPreview } from './axiom-preview';
import { interpretation } from './interpretation';
import { buildRelation, initialPair, propertyName, rolesFor } from './relation';
import { RelationGraph } from './relation-graph';
import { useRelationDialog } from './use-relation-dialog';

function useRelationLauncher() {
  const { schema, isContentEditable, isProcessing } = useSchemaEdit();
  const [open, setOpen] = useState(false);
  const launcher = useRef<HTMLButtonElement | null>(null);
  useEffect(
    function restoreLauncherFocus() {
      if (open) return;
      launcher.current?.focus();
      launcher.current = null;
    },
    [open]
  );
  const modified = useModificationStore(state => state.isModified);
  const { promptUnsaved } = useUnsavedChanges();
  const roles = isContentEditable ? rolesFor(schema) : [];
  const available = roles.length >= 2;
  async function start(button: HTMLButtonElement) {
    if (modified && (await promptUnsaved()) === 'cancel') return;
    launcher.current = button;
    setOpen(true);
  }
  return {
    available,
    isProcessing,
    start,
    dialog: open && available ? <Survey key={schema.id} roles={roles} close={() => setOpen(false)} /> : null
  };
}

export function RelationRepair() {
  const tx = useTx();
  const { available, isProcessing, start, dialog } = useRelationLauncher();
  if (!available) return null;
  return (
    <>
      <MiniButton
        title={tx('tx.link.repair')}
        tabIndex={0}
        icon={<IconConnect size='1.25rem' className='icon-green' />}
        disabled={isProcessing}
        onClick={event => void start(event.currentTarget)}
      />
      {dialog}
    </>
  );
}

export function useRelationMenu(hideMenu: () => void, button: React.RefObject<HTMLButtonElement | null>) {
  const tx = useTx();
  const { available, isProcessing, start, dialog } = useRelationLauncher();
  return {
    dialog,
    item: available ? (
      <DropdownButton
        text={tx('tx.link.repair')}
        icon={<IconConnect size='1rem' className='icon-green' />}
        disabled={isProcessing}
        onClick={() => {
          hideMenu();
          if (button.current) void start(button.current);
        }}
      />
    ) : null
  };
}

const toggleStyle =
  'relative rounded-none bg-transparent font-normal focus-visible:z-10 aria-pressed:cc-selected aria-pressed:enabled:hover:bg-selected';
const controlWidth = 'min-w-[min(100%,15rem)] flex-1 min-h-6.5 max-md:min-h-[30px]';

function CellFrame({ result, children }: PropsWithChildren<{ result?: string }>) {
  const ref = useRef<HTMLDivElement>(null);
  const previous = useRef(result);
  useLayoutEffect(() => {
    const changed = previous.current !== result;
    previous.current = result;
    const element = ref.current;
    if (!changed || !result || !element?.animate || window.matchMedia('(prefers-reduced-motion: reduce)').matches)
      return;
    const highlight = element.animate(
      [
        { backgroundColor: 'color-mix(in oklab, var(--color-accent-teal) 36%, transparent)' },
        { backgroundColor: 'transparent' }
      ],
      { duration: 850, easing: 'ease-out' }
    );
    return () => highlight.cancel();
  }, [result]);
  return (
    <div ref={ref} className='flex min-w-0 flex-col justify-center px-1 py-0.75'>
      {children}
    </div>
  );
}

const input = 'h-9 w-full min-w-0 border bg-input px-2 focus-outline';
type Filter = 'all' | 'author' | 'derived' | 'open';
const sides = [0, 1] as const;

function Survey({ roles, close }: { roles: Constituenta[]; close: () => void }) {
  const tx = useTx();
  const { schema, selectedCst, createRelation, isProcessing } = useSchemaEdit();
  const [ids, setIds] = useState(() => initialPair(schema, selectedCst));
  const [term, setTerm] = useState('');
  const [convention, setConvention] = useState('');
  const [preview, setPreview] = useState(false);
  const [diagrams, setDiagrams] = useState(false);
  const [filter, setFilter] = useState<Filter>('all');
  const [answers, setAnswers] = useState<Answers>({});
  const [hovered, setHovered] = useState<number>();
  const [focused, setFocused] = useState<number>();
  const [error, setError] = useState(false);
  const [saving, setSaving] = useState(false);
  const pending = useRef(false);
  const { cells, valid } = analyzeAnswers(answers);
  const reasons = cells.map(c =>
    c.source === 'derived' && c.implied ? inferencePremises(answers, c.index, c.implied) : []
  );
  const inspected = hovered ?? focused;
  const selected = ids.map(id => roles.find(r => r.id === id));
  const domain = selected.map(item => item?.alias).join(' × ');
  const missing = selected.some(r => !r) || ids[0] === ids[1];
  const caption = (item: Constituenta) =>
    item.term_resolved.trim() ? item.term_resolved + ' · ' + item.alias : item.alias;
  const count = (source: Filter) =>
    cells.filter(c => (source === 'all' ? c.source !== 'open' : c.source === source)).length;
  const complete = !missing && valid && !count('open');
  const ready = complete && !!term.trim() && !!convention.trim() && !isProcessing && !saving;
  const choices = { free: tx('tx.link.free'), forbid: tx('tx.link.forbid'), require: tx('tx.link.require') };
  const filters = {
    all: tx('tx.link.all'),
    author: tx('tx.link.author'),
    derived: tx('tx.link.derived'),
    open: tx('tx.link.open')
  };
  function reset() {
    setHovered(undefined);
    setFocused(undefined);
    setAnswers({});
    setFilter('all');
    setError(false);
  }
  function change(side: Side, id: number) {
    const target = roles.find(r => r.id === id);
    if (!target || id === ids[side]) return;
    const next: [number, number] = [...ids];
    if (id === ids[1 - side]) next[1 - side] = ids[side];
    next[side] = id;
    setIds(next);
    reset();
  }
  function answer(index: number, choice: Choice) {
    setAnswers(prev => ({ ...prev, [index]: prev[index] === choice ? undefined : choice }));
    setError(false);
  }
  function leaveOpenFree() {
    const next = { ...answers };
    for (const cell of cells) if (cell.source === 'open') next[cell.index] = 'free';
    setAnswers(next);
    setFilter('all');
    setError(false);
  }
  async function submit() {
    if (!ready || pending.current) return;
    pending.current = true;
    setSaving(true);
    try {
      await createRelation(buildRelation(schema, ids, answers, term, convention));
      close();
    } catch {
      setError(true);
    } finally {
      pending.current = false;
      setSaving(false);
    }
  }
  function visible(index: number) {
    return filter === 'all' || cells[index].source === filter;
  }
  function cell(index: number) {
    const c = cells[index];
    const effective = c.value ?? c.implied;
    if (!visible(index)) return <div key={index} className='hidden bg-muted/20 md:block' />;
    const one = cells[c.side].value === 'require' || cells[c.side].implied === 'require';
    const label = selected[c.side];
    const premise = inspected !== undefined && reasons[inspected]?.some(q => q.index === index);
    const describe = (require: boolean) =>
      interpretation(
        c.property,
        require,
        (label && caption(label)) || '',
        selected[1 - c.side]?.term_resolved || selected[1 - c.side]?.alias || ''
      );
    const premises = reasons[index]
      .map(q => [selected[q.side]?.alias, propertyName(q.property), choices[answers[q.index]!]].join(' · '))
      .join(' + ');
    const explanation =
      c.implied && premises
        ? tx('tx.link.explain', { reasons: premises }) + '. ' + describe(c.implied === 'require')
        : undefined;
    return (
      <CellFrame key={index} result={c.source === 'derived' ? c.implied : undefined}>
        <span className='text-sm text-muted-foreground md:hidden'>{label && caption(label)}</span>
        <div
          className='flex flex-wrap items-center justify-center gap-1'
          role='group'
          aria-label={label ? propertyName(c.property) + ' · ' + caption(label) : propertyName(c.property)}
        >
          {c.inactive ? (
            <span className={cn(controlWidth, 'flex items-center justify-center text-xs text-muted-foreground')}>
              {tx('tx.link.inactive')}
            </span>
          ) : c.source === 'derived' && c.implied ? (
            <span
              role='note'
              tabIndex={0}
              data-tooltip-id={globalIDs.tooltip}
              data-tooltip-content={explanation}
              aria-description={explanation}
              onMouseEnter={() => setHovered(index)}
              onMouseLeave={() => setHovered(undefined)}
              onFocus={() => setFocused(index)}
              onBlur={() => setFocused(undefined)}
              className={cn(
                controlWidth,
                'focus-outline flex cursor-help items-center justify-center gap-2 rounded-md bg-accent-teal/8 hover:bg-accent-teal/15'
              )}
            >
              <span aria-hidden className='font-math text-lg leading-none text-accent-teal-foreground'>
                ⇒
              </span>
              {c.implied === 'require' ? tx('tx.link.impliedYes') : tx('tx.link.impliedNo')}
            </span>
          ) : (
            <div
              className={cn(
                controlWidth,
                'grid grid-cols-3 divide-x rounded-md border bg-card',
                c.source === 'open' && 'border-accent-orange-foreground/75',
                premise && 'ring-2 ring-accent-teal-foreground'
              )}
            >
              {(['free', 'forbid', 'require'] as const).map(choice => {
                const disabled = choice === 'forbid' ? !c.canForbid : choice === 'require' ? !c.canRequire : false;
                return (
                  <Button
                    dense
                    noBorder
                    text={choices[choice]}
                    key={choice}
                    aria-pressed={c.value === choice}
                    disabled={disabled && choice !== c.value}
                    onClick={() => answer(index, choice)}
                    title={
                      disabled
                        ? tx('tx.link.impossible')
                        : choice === 'free'
                          ? tx('tx.link.noConstraint')
                          : describe(choice === 'require')
                    }
                    className={cn(
                      toggleStyle,
                      'min-h-6 px-0.5 first:rounded-l-[5px] last:rounded-r-[5px] disabled:opacity-45 aria-pressed:font-medium aria-pressed:shadow-[inset_0_-2px_var(--color-primary)]'
                    )}
                  />
                );
              })}
            </div>
          )}
          {diagrams ? (
            <div className='flex h-10 w-26 shrink-0 max-md:h-9 max-md:w-23 items-center justify-center'>
              {c.inactive ? (
                <span aria-hidden className='text-muted-foreground'>
                  —
                </span>
              ) : (
                <RelationGraph question={c} choice={effective} one={one} />
              )}
            </div>
          ) : null}
        </div>
      </CellFrame>
    );
  }
  const showPreview = preview && complete;
  const form = useRelationDialog<HTMLFieldSetElement>(close, !showPreview, saving);
  if (showPreview)
    return (
      <AxiomPreview
        schema={schema}
        ids={ids}
        term={term}
        convention={convention}
        answers={answers}
        close={() => setPreview(false)}
      />
    );
  return (
    <ModalForm
      header={tx('tx.link.concept')}
      helpTopic={HelpTopic.UI_LINK_CONCEPTS}
      openManualInNewTab
      closeOnSubmit={false}
      containFocus
      onHide={close}
      canCancel={!saving}
      canSubmit={ready}
      validationHint={ready ? undefined : tx('tx.link.pending')}
      secondaryAction={
        complete ? { text: tx('tx.link.preview'), onClick: () => setPreview(true), disabled: saving } : undefined
      }
      submitText={tx('tx.link.create')}
      onSubmit={event => {
        event.preventDefault();
        void submit();
      }}
      className='w-[min(66rem,95vw)] px-1 pt-1 pb-2 sm:px-3'
    >
      <fieldset
        ref={form}
        disabled={saving}
        className='min-w-0 space-y-2 px-2 text-sm sm:px-4'
        onKeyDown={e => {
          if (e.key !== 'Escape') e.stopPropagation();
        }}
      >
        <div className='grid min-w-0 items-center gap-x-3 gap-y-2 sm:grid-cols-[auto_minmax(0,1fr)] md:grid-cols-[auto_minmax(0,1fr)_auto_minmax(0,1fr)]'>
          <Label className='sm:justify-self-end' htmlFor='relation-term' text={tx('tx.lang.term')} />
          <TextInput
            className='min-w-0'
            id='relation-term'
            placeholder={tx('tx.link.termHint')}
            value={term}
            onChange={e => setTerm(e.target.value)}
          />
          <Label className='sm:justify-self-end' htmlFor='relation-convention' text={tx('tx.lib.convention')} />
          <TextInput
            className='min-w-0'
            id='relation-convention'
            placeholder={tx('tx.link.hint', { domain })}
            value={convention}
            onChange={e => setConvention(e.target.value)}
          />
          <Label text={tx('tx.lib.defineFormal.structure')} />
          <div className='grid min-w-0 items-center gap-1 sm:max-md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] md:contents'>
            {sides.map(side => (
              <Fragment key={side}>
                {side === 1 ? (
                  <span className='text-center font-math text-lg leading-none' aria-hidden>
                    ×
                  </span>
                ) : null}
                <select
                  aria-label={side ? tx('tx.link.right') : tx('tx.link.left')}
                  className={input}
                  value={ids[side]}
                  onChange={e => change(side, Number(e.target.value))}
                >
                  {roles.map(item => (
                    <option key={item.id} value={item.id}>
                      {caption(item)}
                    </option>
                  ))}
                </select>
              </Fragment>
            ))}
          </div>
        </div>
        <div className='flex flex-wrap items-center gap-2'>
          <Button
            className='font-normal max-md:order-first'
            text={tx('tx.general.resetAll')}
            disabled={!count('author')}
            onClick={reset}
          />
          <Button
            className='font-normal max-md:order-first'
            text={tx('tx.link.remainingFree')}
            title={tx('tx.link.remainingFreeHint')}
            disabled={!count('open')}
            onClick={leaveOpenFree}
          />
          <div className='grid w-full grid-cols-2 overflow-hidden rounded-md border bg-card sm:w-[34rem] sm:grid-cols-4 sm:divide-x'>
            {(['all', 'author', 'derived', 'open'] as const).map(f => (
              <Button
                dense
                noBorder
                key={f}
                icon={
                  f === 'open' || f === 'derived' ? (
                    <span
                      aria-hidden
                      className={cn(
                        'size-2.5 shrink-0 rounded-xs',
                        f === 'open' ? 'bg-accent-orange-foreground' : 'bg-accent-teal-foreground'
                      )}
                    />
                  ) : undefined
                }
                text={filters[f] + ' ' + count(f) + (f === 'all' ? '/' + cells.length : '')}
                aria-pressed={f === filter}
                className={cn(
                  toggleStyle,
                  'gap-1.5 px-1 py-1 max-sm:min-h-[30px] max-sm:odd:border-r max-sm:nth-[-n+2]:border-b whitespace-nowrap tabular-nums focus-visible:-outline-offset-2 aria-pressed:shadow-[inset_0_-2px_var(--color-primary)]'
                )}
                onClick={() => {
                  setHovered(undefined);
                  setFocused(undefined);
                  setFilter(filter === f ? 'all' : f);
                }}
              />
            ))}
          </div>
          <Checkbox
            label={tx('tx.link.diagrams')}
            className='ml-auto px-1 max-md:order-first'
            value={diagrams}
            onChange={setDiagrams}
          />
        </div>
        <div className='divide-y overflow-hidden rounded-lg border text-[length:max(12px,0.8125rem)] leading-[max(16px,1rem)]'>
          <div className='hidden grid-cols-[1fr_2fr_2fr] divide-x bg-background text-center md:grid'>
            <div className='py-1.5 font-math'>ℬ({domain})</div>
            {sides.map(i => (
              <div key={i} className='truncate px-2 py-1.5'>
                {selected[i] && caption(selected[i])}
              </div>
            ))}
          </div>
          {([0, 1] as const).map(group => {
            const shown = rows
              .map((p, i) => ({ p, i }))
              .filter(({ i }) => i >= 2 === !!group && (visible(2 * i) || visible(2 * i + 1)));
            return shown.length ? (
              <div key={group}>
                <div className='border-b bg-secondary px-2.5 py-1.25 font-medium text-secondary-foreground'>
                  {group ? 'II · ' + tx('tx.link.pairs') : 'I · ' + tx('tx.link.general')}
                </div>
                {shown.map(({ p, i }) => (
                  <div key={p} className='grid md:grid-cols-[1fr_2fr_2fr] md:divide-x'>
                    <div className='flex items-center px-2.5 py-1'>{propertyName(p)}</div>
                    {cell(2 * i)}
                    {cell(2 * i + 1)}
                  </div>
                ))}
              </div>
            ) : null;
          })}
          {filter !== 'all' && !count(filter) ? (
            <div className='p-6 text-center text-muted-foreground'>{tx('tx.link.empty')}</div>
          ) : null}
        </div>
        {error || missing ? (
          <p role='alert' className='text-destructive'>
            {tx('tx.link.error')}
          </p>
        ) : null}
      </fieldset>
    </ModalForm>
  );
}
