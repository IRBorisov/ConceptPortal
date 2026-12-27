import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { type Edge, useReactFlow } from '@xyflow/react';

import { useTx } from '@/i18n';
import { type RSForm } from '@rsconcept/domain/library';
import { type analyzeConnectivity, connectivitySteps } from '@rsconcept/domain/library/oss-api';

import { DiagramFlow } from '@/components/flow/diagram-flow';
import { IconAlert, IconFitImage, IconLinkAll } from '@/components/icons';
import { Checkbox } from '@/components/input';
import { cn } from '@/components/utils';

import { AnalysisProgress, useAnalysis } from '../../components/analysis-progress';
import { applyLayout, type TGNode } from '../../components/term-graph/graph/tg-models';
import { TGNodeTypes } from '../../components/term-graph/graph/tg-node-types';

import { flowOptions } from './tg-readonly-flow';

// Node bounds exclude the term captions below each circle.
const fitOptions = { padding: { x: '23%', y: '17%' }, maxZoom: 1.4 } as const;

interface ConnectivityProps {
  schema: RSForm;
  origins?: Record<number, string>;
}

export function ConnectivityGraph(props: ConnectivityProps) {
  const [cancelled, setCancelled] = useState(false);
  const job = useAnalysis(cancelled ? null : props.schema, connectivitySteps);
  if (!job?.result)
    return (
      <AnalysisProgress
        cancelled={cancelled}
        progress={job?.progress}
        onCancel={() => setCancelled(true)}
        onRestart={() => setCancelled(false)}
      />
    );
  return <ConnectivityView {...props} analysis={job.result} />;
}

function ConnectivityView({
  schema,
  origins,
  analysis
}: ConnectivityProps & { analysis: ReturnType<typeof analyzeConnectivity> }) {
  const tx = useTx();
  const { fitView } = useReactFlow();
  const [focus, setFocus] = useState<number | null>(null);
  const [full, setFull] = useState(false);
  const { components, inputs, overview, errors, defect } = analysis;
  const canvas = useRef<HTMLDivElement>(null);
  function fit(index: number | null, duration: number) {
    void fitView({
      nodes: index === null ? undefined : components[index].members.map(id => ({ id: String(id) })),
      ...fitOptions,
      duration
    });
  }
  const refit = useEffectEvent(() => fit(focus, 0));
  useEffect(function fitResizedGraph() {
    if (!canvas.current) return;
    let frame = 0;
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => refit());
    });
    observer.observe(canvas.current);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, []);
  if (errors.length || !components.length)
    return (
      <div className='grid place-content-center h-full overflow-auto p-6'>
        <div className='max-w-lg space-y-3 text-center'>
          <IconAlert className='mx-auto text-muted-foreground' size='2rem' />
          <p>{tx(errors.length ? 'tx.placement.invalid' : 'tx.placement.none')}</p>
          <p className='text-destructive wrap-anywhere'>{errors.map(c => c.alias).join(', ')}</p>
        </div>
      </div>
    );
  const nodes: TGNode[] = [];
  const edges: Edge[] = [];
  const hues = components.map((_, i) => 'hsl(' + ((207 + 137 * i) % 360) + ' 65% 49%)');
  components.forEach((group, i) => {
    const opacity = focus === null || i === focus ? 1 : 0.2;
    for (const id of group.members) {
      if (!full && !overview.has(id)) continue;
      const cst = schema.cstByID.get(id)!;
      nodes.push({
        id: String(id),
        type: 'concept',
        position: { x: 0, y: 0 },
        data: { cst, focused: false, component: i + 1 },
        style: { opacity, borderRadius: '50%', outline: '3px solid ' + hues[i] }
      });
      for (const source of (inputs.get(id) ?? []).filter(other => full || overview.has(other)))
        edges.push({
          id: source + '-' + id,
          source: String(source),
          target: String(id),
          style: { stroke: hues[i], opacity, strokeWidth: 2 }
        });
    }
  });
  applyLayout(nodes, edges, true);
  function select(index: number | null) {
    setFocus(index);
    fit(index, 200);
  }
  return (
    <div className='grid h-full min-h-0 grid-rows-[minmax(0,1fr)_minmax(0,auto)] md:grid-rows-1 md:grid-cols-[minmax(0,1fr)_21rem]'>
      <div ref={canvas} className='min-w-0 min-h-0 relative overflow-hidden'>
        <DiagramFlow
          {...flowOptions}
          key={String(full)}
          minZoom={0.04}
          fitViewOptions={fitOptions}
          className='w-full! h-full!'
          nodesDraggable={false}
          nodes={nodes}
          edges={edges}
          nodeTypes={TGNodeTypes}
          onNodeClick={(_, node) => select(Number(node.data.component) - 1)}
        />
        <button
          type='button'
          className='absolute bottom-3 left-3 z-pop border bg-background rounded p-1.5 text-primary hover:bg-accent focus-outline'
          title={tx('tx.flow.fitView')}
          aria-label={tx('tx.flow.fitView')}
          onClick={() => select(null)}
        >
          <IconFitImage size='1.25rem' />
        </button>
      </div>
      <aside className='min-h-0 min-w-0 overflow-auto border-t md:border-t-0 md:border-l max-md:max-h-[41svh] bg-card text-sm wrap-anywhere'>
        <div className='px-4 py-3 space-y-2 border-b'>
          <div className='flex gap-2 items-center font-medium leading-snug'>
            {defect ? (
              <IconAlert className='text-destructive shrink-0' size='1.25rem' />
            ) : (
              <IconLinkAll className='text-constructive shrink-0' size='1.25rem' />
            )}
            <span>{tx(defect ? 'tx.placement.defect' : 'tx.placement.connected')}</span>
          </div>
          <p className='text-muted-foreground text-xs leading-relaxed'>{tx('tx.placement.formal')}</p>
          <Checkbox
            role='checkbox'
            aria-checked={full}
            className='focus-outline [&>span]:whitespace-normal [&>div]:shrink-0'
            label={tx('tx.placement.showTerms')}
            value={full}
            onChange={checked => {
              setFocus(null);
              setFull(checked);
            }}
          />
        </div>
        {components.length > 1 ? (
          <button
            type='button'
            aria-pressed={focus === null}
            className='focus-outline -outline-offset-2 text-primary hover:bg-accent w-full text-left px-4 py-2 border-b flex justify-between items-center'
            onClick={() => select(null)}
          >
            {tx('tx.placement.showAll')}{' '}
            <span className='text-xs font-medium rounded-full bg-primary/10 px-2'>{components.length}</span>
          </button>
        ) : null}
        {components.map((group, index) => (
          <section key={group.members[0]} className={cn('border-b last:border-b-0', index === focus && 'bg-primary/5')}>
            <button
              type='button'
              aria-pressed={index === focus}
              className='focus-outline -outline-offset-2 flex gap-2 items-center px-4 py-2 w-full text-left font-medium bg-muted/50 hover:bg-accent'
              onClick={() => select(index === focus ? null : index)}
            >
              <span className='size-2.5 rounded-full shrink-0' style={{ backgroundColor: hues[index] }} />
              {tx('tx.placement.component')} {index + 1}
              <span className='ml-auto text-xs text-muted-foreground'>{group.concepts.length}</span>
            </button>
            <ul className='px-4 py-1 divide-y'>
              {group.concepts.map(c => (
                <li key={c.id} className='grid grid-cols-[2.5rem_minmax(0,1fr)] gap-1 items-baseline py-1.5'>
                  <span className='font-math text-primary'>{c.alias}</span>
                  <span>
                    {c.term_resolved || c.definition_formal}
                    {c.parent_schema ? (
                      <span className='text-xs text-muted-foreground block'>
                        {tx('tx.schema.short')} · {origins?.[c.id] || '#' + c.parent_schema}
                      </span>
                    ) : null}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </aside>
    </div>
  );
}
