import { useState } from 'react';
import { useReactFlow } from '@xyflow/react';

import { useTx } from '@/i18n';
import { filterConstituentaByQuery } from '@/services/search';
import { CstType, OperationType } from '@rsconcept/domain/library';
import { type Placement, type PlacementLimit } from '@rsconcept/domain/library/oss-api';
import { isBaseSet } from '@rsconcept/domain/library/rsform-api';

import { useConceptNavigation } from '@/app';
import { AnalysisProgress } from '@/features/rsform/components/analysis-progress';
import { BadgeConstituenta } from '@/features/rsform/components/badge-constituenta';
import { useRsformDialogsStore } from '@/features/rsform/dialogs/rsform-dialog-store';
import { labelCstType } from '@/features/rsform/labels';

import { IconExternalLink, IconLinkAll } from '@/components/icons';
import { SearchBar } from '@/components/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/input/select';
import { cn } from '@/components/utils';

import { type PlacementState } from './use-placement';

const labels = {
  all: 'tx.placement.all',
  late: 'tx.placement.late',
  order: 'tx.placement.order',
  full: 'tx.placement.full',
  timely: 'tx.placement.timely',
  other: 'tx.placement.other',
  invalid: 'tx.placement.invalid',
  copies: 'tx.placement.copies',
  limit: 'tx.placement.limit',
  local: 'tx.placement.local',
  noFormula: 'tx.placement.noFormula',
  noSources: 'tx.placement.noSources',
  mapping: 'tx.placement.mapping',
  missing: 'tx.placement.missing',
  projection: 'tx.placement.projection'
} as const;
const brief = {
  invalid: 'tx.placement.brief.invalid',
  copies: 'tx.placement.brief.copies',
  limit: 'tx.placement.brief.limit',
  local: 'tx.placement.brief.local',
  noFormula: 'tx.placement.brief.noFormula',
  noSources: 'tx.placement.brief.noSources',
  mapping: 'tx.placement.brief.mapping',
  missing: 'tx.placement.brief.missing',
  projection: 'tx.oss.relativization'
} as const satisfies Record<PlacementLimit, string>;
const filters = ['all', 'late', 'order', 'full', 'timely', 'other'] as const;
type Filter = (typeof filters)[number];
function matches(row: Placement, filter: Filter) {
  if (filter === 'other') return !!row.reason;
  if (filter === 'timely') return !row.reason && !row.late && !row.order && !row.full;
  return filter === 'all' || row[filter];
}
const color = {
  all: 'text-primary',
  late: 'text-[#974600] dark:text-accent-orange-foreground',
  full: 'text-constructive',
  order: 'text-accent-purple-foreground',
  timely: 'text-constructive',
  other: 'text-muted-foreground'
};
const link = 'focus-outline text-primary hover:underline text-left';

export function PlacementPanel({ state }: { state: PlacementState }) {
  const tx = useTx();
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const showGraph = useRsformDialogsStore(s => s.showShowTermGraph);
  const { analysis, schema, root, row, select, target } = state;
  if (state.cancelled || state.pending || (schema && !analysis))
    return (
      <AnalysisProgress
        cancelled={state.cancelled}
        loading={state.pending ? { done: state.total - state.pending, total: state.total } : undefined}
        progress={state.progress}
        onCancel={state.cancel}
        onRestart={state.restart}
      />
    );
  if (!analysis || !schema || !root)
    return (
      <div className='p-4 flex flex-col gap-2' role='status'>
        {tx('tx.placement.missing')}
        {state.failed ? (
          <button type='button' className={link} onClick={state.retry}>
            {tx('tx.placement.retry')}
          </button>
        ) : null}
      </div>
    );
  function status(r: Placement, key: Filter) {
    if (key !== 'other' || !r.reason) return tx(labels[key]);
    const type = r.item.cst_type;
    if (r.reason === 'noFormula' && (isBaseSet(type) || type === CstType.STRUCTURED || type === CstType.NOMINAL)) {
      return labelCstType(type);
    }
    return tx(brief[r.reason]);
  }
  const { connectivity } = analysis;
  const current = target?.item ? schema.cstByID.get(target.item) : null;
  const byItem = new Map(analysis.rows.map(r => [r.item, r]));
  const found = filterConstituentaByQuery([...byItem.keys()], query).map(item => byItem.get(item)!);
  const rows = found.filter(r => matches(r, filter));
  const options = filters.map(value => ({
    value,
    label: tx(labels[value]) + ' · ' + found.filter(r => matches(r, value)).length
  }));
  const inherited = analysis.routes.filter(
    r => current?.is_inherited && r.copies.get(current.id)?.some(c => !c.is_inherited)
  );
  return (
    <>
      <div className='flex flex-col flex-1 min-h-0 text-sm'>
        {state.failed ? (
          <button type='button' className={cn(link, 'p-2')} onClick={state.retry}>
            {tx('tx.placement.missing')} · {tx('tx.placement.retry')}
          </button>
        ) : null}
        {root.operation_type === OperationType.INPUT ? (
          <p className='px-3 py-2 border-b text-muted-foreground'>{tx('tx.placement.inputHint')}</p>
        ) : null}
        {analysis.rows.length ? (
          <div className='flex items-center gap-2 px-1 py-1 border-b bg-background'>
            <label className='sr-only' htmlFor='oss-placement-search'>
              {tx('tx.general.search')}
            </label>
            <SearchBar
              id='oss-placement-search'
              noBorder
              stopKeyPropagation
              className='min-w-0 flex-1'
              query={query}
              onKeyDown={event => {
                if (event.key === 'Escape' && query) {
                  event.stopPropagation();
                  event.preventDefault();
                  setQuery('');
                }
              }}
              onChangeQuery={value => {
                setQuery(value);
                select({ schema: schema.id, item: null });
              }}
            />
            <Select
              items={options}
              value={filter}
              onValueChange={value => {
                if (!value) return;
                setFilter(value);
                select({ schema: schema.id, item: null });
              }}
            >
              <SelectTrigger className='max-w-[55%] px-2 h-8 rounded text-sm' aria-label={tx('tx.general.filter')}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent align='end'>
                {options.map(({ value, label }) => (
                  <SelectItem key={value} value={value}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        ) : null}
        <div className='min-h-14 flex-1 overflow-auto'>
          {rows.map(r => (
            <button
              type='button'
              key={r.item.id}
              aria-pressed={r === row}
              ref={node => {
                if (node && r === row) node.scrollIntoView({ block: 'nearest' });
              }}
              className={cn(
                'focus-outline -outline-offset-2 w-full flex items-center text-left gap-2 pl-[calc(0.5rem-3px)] pr-3 py-1.5 border-b border-l-[3px] border-l-transparent hover:bg-accent',
                r === row && 'bg-primary/10 border-l-primary'
              )}
              onClick={() => select({ schema: schema.id, item: r.item.id })}
            >
              <BadgeConstituenta value={r.item} />
              <span
                className='flex-1 wrap-break-word min-w-0 line-clamp-2'
                title={r.item.term_resolved || r.item.definition_formal}
              >
                {r.item.term_resolved || r.item.definition_formal}
              </span>
              <span className='text-xs text-right shrink-0 max-w-28'>
                {filters
                  .slice(1)
                  .filter(k => matches(r, k))
                  .map(k => (
                    <span
                      key={k}
                      className={cn('block', color[k])}
                      title={k === 'other' && r.reason ? tx(labels[r.reason]) : undefined}
                    >
                      {status(r, k)}
                    </span>
                  ))}
              </span>
            </button>
          ))}
          {!rows.length ? (
            <p className='p-3 text-muted-foreground'>
              {tx(analysis.rows.length ? 'tx.placement.empty' : 'tx.placement.noAdditions')}
            </p>
          ) : null}
        </div>
        {row ? (
          <PlacementDetails key={row.item.id} state={state} row={row} />
        ) : current || rows.length ? (
          <div className='p-2 border-t text-muted-foreground text-xs text-center'>
            {current?.is_inherited ? (
              <>
                {current.alias} · {tx('tx.placement.origin')}
                {inherited.length
                  ? inherited.map(r => (
                      <button
                        type='button'
                        key={r.path.join('/')}
                        className={cn(link, 'block')}
                        onClick={() =>
                          select({
                            schema: r.op.result!,
                            item: r.copies.get(current.id)!.find(c => !c.is_inherited)!.id
                          })
                        }
                      >
                        {r.op.alias} · {r.op.title}
                      </button>
                    ))
                  : tx('tx.placement.missing')}
              </>
            ) : (
              tx(current?.is_projected ? 'tx.placement.projection' : 'tx.placement.pick')
            )}
          </div>
        ) : null}
      </div>
      <button
        type='button'
        className={cn(
          'focus-outline -outline-offset-2 flex items-center gap-2 py-2.5 px-3 border-t text-left text-sm hover:bg-accent bg-background',
          connectivity.defect ? 'text-destructive' : 'text-primary'
        )}
        onClick={() =>
          showGraph({
            schema,
            connectivity: true,
            origins: Object.fromEntries(
              schema.items.map(c => [
                c.id,
                analysis.routes
                  .filter(r => r.copies.has(c.id) && r.copies.get(c.id)!.some(p => !p.is_inherited))
                  .map(r => r.op.alias)
                  .join(', ') || undefined
              ])
            ) as Record<number, string>
          })
        }
      >
        <IconLinkAll size='1.1rem' />{' '}
        {tx(
          connectivity.errors.length
            ? 'tx.placement.invalid'
            : !connectivity.components.length
              ? 'tx.placement.none'
              : connectivity.defect
                ? 'tx.placement.defect'
                : 'tx.placement.connected'
        )}{' '}
        · {connectivity.components.length}
        <span className='ml-auto'>→</span>
      </button>
    </>
  );
}

function PlacementDetails({ state, row }: { state: PlacementState; row: Placement }) {
  const tx = useTx();
  const router = useConceptNavigation();
  const { fitView } = useReactFlow();
  const { operation, root, analysis, schema } = state;
  if (!analysis || !root || !schema) return null;
  const name = (id: number) => operation(id).alias || operation(id).title || String(id);
  const targets = analysis.routes.filter(
    r => row.places.includes(r.op.id) && row.required.every(c => r.copies.has(c.id))
  );
  function center(id: number) {
    void fitView({ nodes: [{ id: operation(id).nodeID }], maxZoom: 1.4, duration: 250 });
  }
  return (
    <article
      className='max-h-[53%] wrap-anywhere overflow-auto px-3 py-2 border-t-2 bg-background text-sm space-y-1.5'
      aria-live='polite'
    >
      <div className='flex gap-2 items-center justify-between'>
        <button
          type='button'
          className={cn(link, 'font-medium flex items-center gap-1.5 min-w-0')}
          title={row.item.term_resolved || row.item.definition_formal}
          onClick={() => router.gotoCstEdit(schema.id, row.item.id, true)}
        >
          <span className='wrap-anywhere'>
            {row.item.alias} · {row.item.term_resolved || row.item.definition_formal}
          </span>
          <IconExternalLink className='shrink-0' />
        </button>
      </div>
      <div className='flex gap-x-2 flex-wrap text-sm font-medium'>
        {row.late ? (
          <span className={color.late}>{tx('tx.placement.lateLong')}</span>
        ) : row.places.length && !row.reason ? (
          <span>{tx('tx.placement.timely')}</span>
        ) : null}
        {row.full ? <span className={color.full}>{tx('tx.placement.fullLong')}</span> : null}
        {row.order ? <span className={color.order}>{tx('tx.placement.orderLong')}</span> : null}
      </div>
      {row.late ? (
        <p>
          {tx('tx.placement.explain', {
            items: row.chain
              .filter(c => targets.some(r => !r.copies.has(c.id)))
              .map(c => c.alias)
              .join(', '),
            places: row.places.map(name).join(' / ')
          })}
        </p>
      ) : null}
      {row.order ? <p>{tx('tx.placement.together', { sources: state.sources.map(name).join(' + ') })}</p> : null}
      {row.reason ? <p>{tx(labels[row.reason])}</p> : null}
      {row.places.length ? (
        <dl className='grid grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)] items-baseline gap-y-1 gap-x-2 text-xs'>
          <dt className='text-muted-foreground'>{tx('tx.placement.current')}</dt>
          <dd>
            <button type='button' className={link} onClick={() => center(root.id)}>
              {name(root.id)}
            </button>
          </dd>
          <dt className='text-muted-foreground'>{tx('tx.placement.first')}</dt>
          <dd>
            {row.places.map(id => (
              <button
                key={id}
                title={operation(id).title}
                type='button'
                className='focus-outline block text-left text-accent-green-foreground font-medium hover:underline'
                onClick={() => center(id)}
              >
                {name(id)}
              </button>
            ))}
          </dd>
          {row.sources.length ? (
            <>
              <dt className='text-muted-foreground'>{tx('tx.placement.sources')}</dt>
              <dd>
                {row.sources.map((ids, index) => (
                  <button
                    type='button'
                    key={ids.join('/')}
                    className={cn(link, 'block', row.sources.length > 1 && index === state.choice && 'underline')}
                    aria-pressed={index === state.choice}
                    onClick={() => {
                      state.choose(index);
                      state.focus(null);
                      center(ids[0]);
                    }}
                  >
                    {ids.map(name).join(' + ')}
                  </button>
                ))}
              </dd>
            </>
          ) : null}
        </dl>
      ) : null}
      <details
        className='border-t pt-1'
        onToggle={event => {
          if (event.currentTarget.open) event.currentTarget.scrollIntoView({ block: 'nearest' });
        }}
      >
        <summary className='focus-outline cursor-pointer text-primary'>{tx('tx.placement.chain')}</summary>
        <p className='py-2'>
          {tx('tx.placement.support')} · {row.support.map(c => c.alias).join(', ') || '—'}
        </p>
        {row.chain.map(c => (
          <div className='border-t py-1' key={c.id}>
            <button
              type='button'
              className={cn(link, state.supplier === c.id && 'font-bold')}
              onClick={() => state.focus(state.supplier === c.id ? null : c.id)}
            >
              {c.alias} · {c.term_resolved}
            </button>
            <div className='text-xs break-words'>{c.definition_formal}</div>
            {analysis.inputs.get(c.id)?.length ? (
              <div className='text-xs'>
                {c.alias} ←{' '}
                {analysis.inputs
                  .get(c.id)!
                  .map(id => schema.cstByID.get(id)?.alias)
                  .join(', ')}
              </div>
            ) : null}
            {targets.map(r => (
              <div key={r.path.join('/')} className='text-xs text-muted-foreground'>
                {name(r.op.id)} · {r.copies.has(c.id) ? tx('tx.placement.available') : tx('tx.placement.introduce')}
              </div>
            ))}
            {analysis.routes
              .filter(r => r.path.length > 1 && r.copies.has(c.id))
              .map(r => (
                <div key={r.path.join('/')} className='text-xs'>
                  {r.copies.get(c.id)!.map(copy => (
                    <button
                      key={copy.id}
                      type='button'
                      className={link}
                      onClick={() => router.gotoCstEdit(copy.schema, copy.id, true)}
                    >
                      {copy.alias} ↗ · {[...r.path].reverse().map(name).join(' → ')}
                    </button>
                  ))}
                </div>
              ))}
          </div>
        ))}
      </details>
    </article>
  );
}
