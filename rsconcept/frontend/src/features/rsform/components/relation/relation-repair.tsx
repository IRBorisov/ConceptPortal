import { useEffect, useRef, useState } from 'react';

import { useTx } from '@/i18n';

import { useUnsavedChanges } from '@/app';

import { Button, MiniButton } from '@/components/control';
import { DropdownButton } from '@/components/dropdown';
import { IconConnect } from '@/components/icons';
import { Checkbox, Label, TextInput } from '@/components/input';
import { ModalForm } from '@/components/modal';
import { cn } from '@/components/utils';
import { useModificationStore } from '@/stores/modification';

import { useSchemaEdit } from '../../pages/rsform-page/schema-edit-context';

import { analyzeAnswers, type Answers, type Choice, rows, type Side } from './answers';
import { AxiomPreview } from './axiom-preview';
import { interpretation } from './interpretation';
import { buildRelation, initialPair, propertyName, type Role, rolesFor, rolesInComponent } from './relation';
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
  const available = roles.some(r => r.group !== roles[0].group);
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

const input = 'h-9 w-full min-w-0 border bg-input px-2 focus-outline';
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
  const [diagrams, setDiagrams] = useState(false);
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
    return (
      <div key={index} className='min-w-0 px-2 py-1'>
        <span className='text-xs text-muted-foreground md:hidden'>{label && caption(label)}</span>
        <div
          className='flex flex-wrap items-center gap-2'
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
              {c.implied === 'require' ? tx('tx.link.impliedYes') : tx('tx.link.impliedNo')}
            </span>
          ) : (
            <div className='grid min-w-[min(100%,15rem)] flex-1 grid-cols-3 gap-1'>
              {(['free', 'forbid', 'require'] as const).map(choice => {
                const disabled = choice === 'forbid' ? !c.canForbid : choice === 'require' ? !c.canRequire : false;
                return (
                  <Button
                    dense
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
                          : interpretation(
                              c.property,
                              choice === 'require',
                              (label && caption(label)) || '',
                              selected[1 - c.side]?.item.term_resolved || selected[1 - c.side]?.item.alias || ''
                            )
                    }
                    className='min-h-7 px-1 text-xs aria-pressed:bg-primary aria-pressed:text-primary-foreground disabled:opacity-40'
                  />
                );
              })}
            </div>
          )}
          {diagrams && !!effective && !c.inactive ? (
            <div
              className={cn(
                'flex h-11 w-24 shrink-0 items-center justify-center rounded-md',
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
      className='w-[min(66rem,95vw)] px-1 pb-2 sm:px-3'
    >
      <fieldset
        ref={form}
        disabled={saving}
        className='min-w-0 space-y-3 px-2 text-sm sm:px-4'
        onKeyDown={e => {
          if (e.key !== 'Escape') e.stopPropagation();
        }}
      >
        <div className='grid gap-3 sm:grid-cols-2'>
          {sides.map(side => (
            <div className='min-w-0 space-y-1' key={side}>
              {components.size > 2 ? (
                <>
                  <Label
                    htmlFor={'relation-group-' + side}
                    text={side ? tx('tx.link.rightComponent') : tx('tx.link.leftComponent')}
                  />
                  <select
                    id={'relation-group-' + side}
                    className={input}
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
                </>
              ) : null}
              <Label htmlFor={'relation-role-' + side} text={side ? tx('tx.link.right') : tx('tx.link.left')} />
              <select
                id={'relation-role-' + side}
                className={input}
                value={ids[side]}
                onChange={e => change(side, Number(e.target.value))}
              >
                {rolesInComponent(roles, ids[side]).map(r => (
                  <option key={r.item.id} value={r.item.id}>
                    {caption(r)}
                  </option>
                ))}
              </select>
            </div>
          ))}
        </div>
        <div className='grid gap-3 sm:grid-cols-[1fr_2fr]'>
          <TextInput
            className='min-w-0'
            id='relation-term'
            label={tx('tx.lang.term')}
            value={term}
            onChange={e => setTerm(e.target.value)}
          />
          <TextInput
            className='min-w-0'
            id='relation-convention'
            label={tx('tx.lib.convention')}
            placeholder={tx('tx.link.hint')}
            value={convention}
            onChange={e => setConvention(e.target.value)}
          />
        </div>
        <div className='flex flex-wrap items-center gap-1'>
          {(['all', 'author', 'derived', 'open'] as const).map(f => (
            <Button
              dense
              key={f}
              text={filters[f] + ' ' + count(f) + (f === 'all' ? '/' + cells.length : '')}
              aria-pressed={f === filter}
              className='px-2 py-1 aria-pressed:bg-primary aria-pressed:text-primary-foreground'
              onClick={() => setFilter(filter === f ? 'all' : f)}
            />
          ))}
          <Checkbox label={tx('tx.link.diagrams')} className='ml-auto px-1' value={diagrams} onChange={setDiagrams} />
        </div>
        <div className='divide-y overflow-hidden border'>
          <div className='hidden grid-cols-[1fr_2fr_2fr] divide-x bg-background py-2 text-center font-medium md:grid'>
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
                <div className='bg-secondary px-3 py-1.5 font-medium text-secondary-foreground'>
                  {group ? 'II · ' + tx('tx.link.pairs') : 'I · ' + tx('tx.link.general')}
                </div>
                {shown.map(({ p, i }) => (
                  <div key={p} className='grid items-center md:grid-cols-[1fr_2fr_2fr] md:divide-x'>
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
        <div className='flex flex-wrap items-center justify-between gap-2'>
          <Button text={tx('tx.general.resetAll')} disabled={!count('author')} onClick={reset} />
          {complete ? (
            <Button text={tx('tx.link.preview')} onClick={() => setPreview(true)} />
          ) : (
            <Button
              text={tx('tx.link.remainingFree')}
              title={tx('tx.link.noConstraint')}
              disabled={!count('open')}
              onClick={leaveOpenFree}
            />
          )}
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
