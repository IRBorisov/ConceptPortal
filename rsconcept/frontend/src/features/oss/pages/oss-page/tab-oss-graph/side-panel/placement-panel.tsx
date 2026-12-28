import { useState } from 'react';
import { useReactFlow } from '@xyflow/react';

import { useTx } from '@/i18n';
import { filterConstituentaByQuery } from '@/services/search';
import { CstType } from '@rsconcept/domain/library';
import { type Placement, type PlacementLimit } from '@rsconcept/domain/library/oss-api';

import { useConceptNavigation } from '@/app';
import { AnalysisProgress } from '@/features/rsform/components/analysis-progress';
import { BadgeConstituenta } from '@/features/rsform/components/badge-constituenta';
import { ConstituentsSearchRow } from '@/features/rsform/components/view-constituents/constituents-search';
import { useRsformDialogsStore } from '@/features/rsform/dialogs/rsform-dialog-store';
import { describeConstituenta, labelCstType } from '@/features/rsform/labels';

import { IconExternalLink, IconLinkAll } from '@/components/icons';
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
  copies: 'tx.placement.brief.copies',
  limit: 'tx.placement.brief.limit',
  local: 'tx.placement.brief.local',
  noFormula: 'tx.placement.brief.noFormula',
  noSources: 'tx.placement.brief.noSources',
  mapping: 'tx.placement.brief.mapping',
  missing: 'tx.placement.brief.missing',
  projection: 'tx.oss.relativization'
} as const satisfies Record<PlacementLimit, string>;
const shortTypes: Partial<Record<CstType, `tx.${string}`>> = {
  [CstType.BASE]: 'tx.placement.brief.basic',
  [CstType.CONSTANT]: 'tx.placement.brief.constant',
  [CstType.STRUCTURED]: 'tx.placement.brief.structure',
  [CstType.NOMINAL]: 'tx.cst.type.nominal'
};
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
    if (key === 'timely') return tx('tx.placement.brief.timely');
    if (key !== 'other' || !r.reason) return tx(labels[key]);
    const typeLabel = shortTypes[r.item.cst_type];
    return tx(r.reason === 'noFormula' && typeLabel ? typeLabel : brief[r.reason]);
  }
  const { connectivity } = analysis;
  const current = target?.item ? schema.cstByID.get(target.item) : null;
  const byItem = new Map(analysis.rows.map(r => [r.item, r]));
  const found = filterConstituentaByQuery([...byItem.keys()], query).map(item => byItem.get(item)!);
  const rows = found.filter(r => matches(r, filter));
  const options = filters.map(value => ({
    value,
    label:
      tx(value === 'timely' ? 'tx.placement.brief.timely' : labels[value]) +
      ' · ' +
      found.filter(r => matches(r, value)).length
  }));
  const inherited = current ? analysis.origins.get(current.id) : undefined;
  return (
    <>
      <div className='flex flex-col flex-1 min-h-0 text-sm'>
        {state.failed ? (
          <button type='button' className={cn(link, 'p-2')} onClick={state.retry}>
            {tx('tx.placement.missing')} · {tx('tx.placement.retry')}
          </button>
        ) : null}
        {analysis.rows.length ? (
          <ConstituentsSearchRow
            id='oss-placement-search'
            stopSearchKeyPropagation
            query={query}
            hasActiveFilter={!!query || filter !== 'all'}
            onReset={() => {
              setFilter('all');
              setQuery('');
              select({ schema: schema.id, item: null });
            }}
            onSearchKeyDown={event => {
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
          >
            <label className='sr-only' htmlFor='oss-placement-search'>
              {tx('tx.general.search')}
            </label>
            <Select
              items={options}
              value={filter}
              onValueChange={value => {
                if (!value) return;
                setFilter(value);
                select({ schema: schema.id, item: null });
              }}
            >
              <SelectTrigger
                noBorder
                className='max-w-[55%] h-8 pl-2 pr-0 gap-1 font-controls text-sm opacity-50 hover:opacity-100 focus-visible:opacity-100 data-open:opacity-100 transition-opacity select-none'
                aria-label={tx('tx.general.filter')}
              >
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
          </ConstituentsSearchRow>
        ) : null}
        <div className='min-h-14 flex-1 overflow-y-auto overscroll-contain'>
          <div className='grid grid-cols-[4rem_minmax(0,1fr)_auto]'>
            <div className='sticky top-0 z-1 col-span-full grid grid-cols-subgrid cc-table-header cc-shadow-border text-xs font-medium py-1'>
              <span className='pl-5'>{tx('tx.lib.alias.short')}</span>
              <span className='px-2'>{tx('tx.lib.description')}</span>
              <span className='px-2 text-right'>{tx('tx.agents.log.status')}</span>
            </div>
            {rows.map(r => (
              <button
                type='button'
                key={r.item.id}
                aria-pressed={r === row}
                ref={node => {
                  if (node && r === row) node.scrollIntoView({ block: 'nearest' });
                }}
                className={cn(
                  'col-span-full grid grid-cols-subgrid items-center text-left border-b py-1 scroll-mt-6',
                  'focus-outline -outline-offset-2 cc-hover-bg cc-animate-background duration-fade',
                  r === row ? 'bg-selected cc-row-marker' : 'even:bg-secondary odd:bg-background'
                )}
                onClick={() => select({ schema: schema.id, item: r.item.id })}
              >
                <span className='px-2'>
                  <BadgeConstituenta value={r.item} />
                </span>
                <span className='px-2 wrap-break-word min-w-0 line-clamp-2' title={describeConstituenta(r.item)}>
                  {describeConstituenta(r.item)}
                </span>
                <span className='px-2 text-xs text-right'>
                  {filters
                    .slice(1)
                    .filter(k => matches(r, k))
                    .map(k => (
                      <span
                        key={k}
                        className={cn('block whitespace-nowrap', color[k])}
                        title={
                          r.reason === 'noFormula' && shortTypes[r.item.cst_type]
                            ? labelCstType(r.item.cst_type)
                            : tx(labels[k === 'other' && r.reason ? r.reason : k])
                        }
                      >
                        {status(r, k)}
                      </span>
                    ))}
                </span>
              </button>
            ))}
          </div>
          {!rows.length ? (
            <p className='p-3 text-muted-foreground'>
              {tx(analysis.rows.length ? 'tx.placement.empty' : 'tx.placement.noAdditions')}
            </p>
          ) : null}
        </div>
        {row ? (
          <PlacementDetails key={row.item.id} state={state} row={row} />
        ) : current || rows.length ? (
          <div className='basis-2/5 overflow-auto p-2 border-t text-muted-foreground text-xs text-center'>
            {current?.is_inherited ? (
              <>
                {current.alias} · {tx('tx.placement.origin')}
                {inherited?.length
                  ? inherited.map(({ op, item }) => (
                      <button
                        type='button'
                        key={item.id}
                        className={cn(link, 'block')}
                        onClick={() => select({ schema: item.schema, item: item.id })}
                      >
                        {op.alias} · {op.title}
                      </button>
                    ))
                  : tx('tx.placement.missing')}
              </>
            ) : (
              tx(current?.is_projected ? 'tx.placement.projection' : 'tx.cst.select')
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
              Array.from(analysis.origins, ([id, origins]) => [
                id,
                [...new Set(origins.map(o => o.op.alias))].join(', ')
              ])
            )
          })
        }
      >
        <IconLinkAll size='1.1rem' />{' '}
        {tx(
          !connectivity.components.length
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
      className='basis-2/5 wrap-anywhere overflow-auto px-3 py-2 border-t-2 bg-background text-sm space-y-1.5'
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
