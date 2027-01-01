import { useEffect, useRef, useState } from 'react';

import { useTx } from '@/i18n';

import { useUnsavedChanges } from '@/app';

import { ModalForm } from '@/components/modal';
import { cn } from '@/components/utils';
import { useModificationStore } from '@/stores/modification';

import { useSchemaEdit } from '../../pages/rsform-page/schema-edit-context';

import { analyzeAnswers, type Answers, type Choice, rows, type Side } from './answers';
import { AxiomPreview } from './axiom-preview';
import { buildRelation, initialPair, propertyName, type Role, rolesFor, rolesInComponent } from './relation';
import { RelationGraph } from './relation-graph';
import { useRelationDialog } from './use-relation-dialog';

export function RelationRepair({ className }: { className?: string }) {
  const tx = useTx();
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
  if (!isContentEditable) return null;
  const roles = rolesFor(schema);
  if (!roles.some(r => r.group !== roles[0].group)) return null;
  async function start(button: HTMLButtonElement) {
    if (modified && (await promptUnsaved()) === 'cancel') return;
    launcher.current = button;
    setOpen(true);
  }
  return (
    <>
      <button
        type='button'
        className={cn(
          'pointer-events-auto mx-1 my-1 w-fit rounded-md border border-primary/40 bg-background px-2 py-1 text-sm font-medium text-primary hover:bg-accent',
          className
        )}
        disabled={isProcessing}
        onClick={event => void start(event.currentTarget)}
      >
        {tx('tx.link.repair')}
      </button>
      {open ? <Survey key={schema.id} roles={roles} close={() => setOpen(false)} /> : null}
    </>
  );
}

const input = 'w-full min-w-0 rounded-md border bg-background px-2 py-1.5 text-sm';
const toggle =
  'rounded-md border px-2 py-1 text-sm hover:bg-accent aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground';
type Filter = 'all' | 'author' | 'derived' | 'open';
const sides = [0, 1] as const;

function Survey({ roles, close }: { roles: Role[]; close: () => void }) {
  const tx = useTx();
  const { schema, selectedCst, createRelation, isProcessing } = useSchemaEdit();
  const [ids, setIds] = useState(() => initialPair(roles, selectedCst));
  const components = new Map<number, Role>();
  for (const role of roles) if (!components.has(role.group)) components.set(role.group, role);
  const [term, setTerm] = useState('');
  const [convention, setConvention] = useState('');
  const [preview, setPreview] = useState(false);
  const [diagrams, setDiagrams] = useState(true);
  const [filter, setFilter] = useState<Filter>('all');
  const [answers, setAnswers] = useState<Answers>({});
  const [error, setError] = useState(false);
  const [saving, setSaving] = useState(false);
  const pending = useRef(false);
  const { cells, valid } = analyzeAnswers(answers);
  const selected = ids.map(id => roles.find(r => r.item.id === id));
  const missing = selected.some(r => !r) || selected[0]?.group === selected[1]?.group;
  const caption = ({ item }: Role) =>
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
    setAnswers({});
    setFilter('all');
    setError(false);
  }
  function change(side: Side, id: number) {
    const target = roles.find(r => r.item.id === id);
    if (!target || target.group === selected[1 - side]?.group || id === ids[side]) return;
    const next: [number, number] = [...ids];
    next[side] = id;
    setIds(next);
    reset();
    setTerm('');
    setConvention('');
  }
  function answer(index: number, choice: Choice) {
    setAnswers(prev => ({ ...prev, [index]: prev[index] === choice ? undefined : choice }));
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
    return (
      <div key={index} className='min-w-0 px-2 py-1'>
        <span className='text-xs text-muted-foreground md:hidden'>{label && caption(label)}</span>
        <div
          className='flex items-center gap-2'
          role='group'
          aria-label={label ? propertyName(c.property) + ' · ' + caption(label) : propertyName(c.property)}
        >
          {c.inactive ? (
            <span className='flex-1 text-center text-xs text-muted-foreground'>{tx('tx.link.inactive')}</span>
          ) : c.source === 'derived' && c.implied ? (
            <span
              className='flex-1 rounded-md bg-primary/10 p-1.5 text-center font-medium text-primary'
              title={tx('tx.link.explain')}
            >
              {choices[c.implied]}
            </span>
          ) : (
            <div className='grid min-w-0 flex-1 grid-cols-3 gap-1'>
              {(['free', 'forbid', 'require'] as const).map(choice => {
                const disabled = choice === 'forbid' ? !c.canForbid : choice === 'require' ? !c.canRequire : false;
                return (
                  <button
                    key={choice}
                    type='button'
                    aria-pressed={c.value === choice}
                    disabled={disabled && choice !== c.value}
                    onClick={() => answer(index, choice)}
                    title={disabled ? tx('tx.link.impossible') : choices[choice]}
                    className={cn(
                      'rounded-md border bg-background px-0.5 py-1.5 text-xs font-medium hover:bg-accent disabled:cursor-not-allowed disabled:bg-muted disabled:opacity-40',
                      c.value === choice && 'border-primary bg-primary text-primary-foreground hover:bg-primary/90'
                    )}
                  >
                    {choices[choice]}
                  </button>
                );
              })}
            </div>
          )}
          {diagrams && !c.inactive ? (
            <div
              className={cn(
                'flex h-11 w-28 shrink-0 items-center justify-center rounded-md',
                c.source === 'derived' && 'bg-primary/5'
              )}
            >
              <RelationGraph question={c} choice={effective} one={one} />
            </div>
          ) : null}
        </div>
      </div>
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
      header={tx('tx.link.title')}
      closeOnSubmit={false}
      containFocus
      onHide={close}
      canCancel={!saving}
      canSubmit={ready}
      validationHint={ready ? undefined : tx('tx.link.pending')}
      submitText={tx('tx.link.create')}
      onSubmit={event => {
        event.preventDefault();
        void submit();
      }}
      className='w-[min(74rem,95vw)]'
    >
      <fieldset
        ref={form}
        disabled={saving}
        className='min-w-0 space-y-3 px-2 text-sm sm:px-4'
        onKeyDown={e => {
          if (e.key !== 'Escape') e.stopPropagation();
        }}
      >
        {components.size > 2 ? (
          <div className='grid gap-2 sm:grid-cols-2'>
            {sides.map(side => (
              <select
                key={side}
                className={input}
                aria-label={side ? tx('tx.link.rightComponent') : tx('tx.link.leftComponent')}
                value={selected[side]?.group}
                onChange={e => {
                  const role = components.get(Number(e.target.value));
                  if (role) change(side, role.item.id);
                }}
              >
                {Array.from(components.values())
                  .filter(r => r.group !== selected[1 - side]?.group)
                  .map(r => (
                    <option key={r.group} value={r.group}>
                      {tx('tx.link.component', { name: caption(r) })}
                    </option>
                  ))}
              </select>
            ))}
          </div>
        ) : null}
        <div className='grid gap-2 sm:grid-cols-2'>
          {sides.map(side => (
            <select
              key={side}
              className={input}
              aria-label={side ? tx('tx.link.right') : tx('tx.link.left')}
              value={ids[side]}
              onChange={e => change(side, Number(e.target.value))}
            >
              {rolesInComponent(roles, ids[side]).map(r => (
                <option key={r.item.id} value={r.item.id}>
                  {caption(r)}
                </option>
              ))}
            </select>
          ))}
        </div>
        <div className='grid gap-2 sm:grid-cols-[1fr_2fr]'>
          <input
            className={input}
            aria-label={tx('tx.lang.term')}
            placeholder={tx('tx.lang.term')}
            value={term}
            onChange={e => setTerm(e.target.value)}
          />
          <input
            className={input}
            aria-label={tx('tx.lib.convention')}
            placeholder={tx('tx.lib.convention') + ' · ' + tx('tx.link.hint')}
            value={convention}
            onChange={e => setConvention(e.target.value)}
          />
        </div>
        <div className='flex flex-wrap items-center gap-1'>
          {(['all', 'author', 'derived', 'open'] as const).map(f => (
            <button
              key={f}
              type='button'
              className={toggle}
              aria-pressed={f === filter}
              onClick={() => setFilter(filter === f ? 'all' : f)}
            >
              {filters[f]}{' '}
              <b>
                {count(f)}
                {f === 'all' ? '/12' : ''}
              </b>
            </button>
          ))}
          <label className='ml-auto flex items-center gap-1 px-2'>
            <input type='checkbox' checked={diagrams} onChange={() => setDiagrams(!diagrams)} />
            {tx('tx.link.diagrams')}
          </label>
          {complete ? (
            <button
              type='button'
              className='rounded-md border border-primary/50 px-3 py-1 font-medium text-primary hover:bg-accent'
              onClick={() => setPreview(true)}
            >
              {tx('tx.link.preview')}
            </button>
          ) : null}
        </div>
        <div className={cn('divide-y overflow-hidden rounded-lg border', diagrams && 'overflow-x-auto')}>
          <div className='hidden grid-cols-[1fr_2fr_2fr] divide-x bg-muted py-2 text-center font-medium md:grid'>
            <div className='font-math'>ℬ({selected.map(r => r?.item.alias).join(' × ')})</div>
            {sides.map(i => (
              <div key={i} className='truncate px-2'>
                {selected[i] && caption(selected[i])}
              </div>
            ))}
          </div>
          {([0, 1] as const).map(group => {
            const shown = rows
              .map((p, i) => ({ p, i }))
              .filter(({ i }) => i >= 2 === !!group && (visible(2 * i) || visible(2 * i + 1)));
            return shown.length ? (
              <div key={group} className='divide-y'>
                <div className='bg-muted/50 px-3 py-1.5 font-semibold'>
                  {group ? 'II · ' + tx('tx.link.pairs') : 'I · ' + tx('tx.link.general')}
                </div>
                {shown.map(({ p, i }) => (
                  <div
                    key={p}
                    className={cn(
                      'grid items-center md:grid-cols-[1fr_2fr_2fr] md:divide-x',
                      diagrams && 'md:min-w-[59rem]'
                    )}
                  >
                    <div className='px-3 py-2 font-medium'>{propertyName(p)}</div>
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
        <div className='flex justify-between gap-2'>
          <span title={tx('tx.link.later')}>
            <button
              type='button'
              disabled
              className='cursor-not-allowed rounded-md border px-3 py-1 text-muted-foreground opacity-60'
            >
              {tx('tx.link.quantity')}
            </button>
          </span>
          <button
            type='button'
            disabled={!count('author')}
            className='px-2 text-primary disabled:opacity-40'
            onClick={reset}
          >
            {tx('tx.general.resetAll')}
          </button>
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
