import { useState } from 'react';
import { type Edge, useReactFlow } from '@xyflow/react';

import { useTx } from '@/i18n';
import { type RSForm } from '@rsconcept/domain/library';
import { analyzeConnectivity } from '@rsconcept/domain/library/oss-api';

import { DiagramFlow } from '@/components/flow/diagram-flow';
import { Checkbox } from '@/components/input';
import { cn } from '@/components/utils';

import { applyLayout, type TGNode } from '../../components/term-graph/graph/tg-models';
import { TGNodeTypes } from '../../components/term-graph/graph/tg-node-types';

import { flowOptions } from './tg-readonly-flow';

// Node bounds exclude the term captions below each circle.
const fitOptions = { padding: { x: '23%', y: '17%' }, maxZoom: 1.4 } as const;

export function ConnectivityGraph({ schema, origins }: { schema: RSForm; origins?: Record<number, string> }) {
  const tx = useTx();
  const { fitView } = useReactFlow();
  const [focus, setFocus] = useState<number | null>(null);
  const [full, setFull] = useState(false);
  const { components, inputs, overview, errors, defect } = analyzeConnectivity(schema);
  if (errors.length || !components.length)
    return (
      <div className='p-6'>
        {tx(errors.length ? 'tx.placement.invalid' : 'tx.placement.none')} {errors.map(c => c.alias).join(', ')}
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
    void fitView({
      nodes: index === null ? undefined : components[index].members.map(id => ({ id: String(id) })),
      ...fitOptions,
      duration: 200
    });
  }
  return (
    <div className='flex h-full min-h-0 w-full flex-col md:flex-row'>
      <DiagramFlow
        {...flowOptions}
        key={String(full)}
        minZoom={0.04}
        fitViewOptions={fitOptions}
        className='w-full! min-h-0 flex-1'
        nodesDraggable={false}
        nodes={nodes}
        edges={edges}
        nodeTypes={TGNodeTypes}
        onNodeClick={(_, node) => select(Number(node.data.component) - 1)}
      />
      <aside className='shrink-0 max-md:max-h-[45%] md:w-80 overflow-auto border-l p-3 md:pt-6 wrap-anywhere space-y-2 text-sm'>
        <h3 className={cn('font-medium', defect ? 'text-destructive' : 'text-constructive')}>
          {tx(defect ? 'tx.placement.defect' : 'tx.placement.connected')}
        </h3>
        <p>{tx('tx.placement.formal')}</p>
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
        <button type='button' className='focus-outline text-primary hover:underline' onClick={() => select(null)}>
          {tx('tx.placement.showAll')} · {components.length}
        </button>
        {components.map((group, index) => (
          <button
            type='button'
            key={group.members[0]}
            aria-pressed={index === focus}
            className={cn(
              'focus-outline w-full text-left p-2 border border-l-4 rounded hover:bg-muted',
              index === focus && 'bg-muted'
            )}
            style={{ borderLeftColor: hues[index] }}
            onClick={() => select(index)}
          >
            <b>
              {tx('tx.placement.component')} {index + 1}
            </b>
            {group.concepts.map(c => (
              <span className='block mt-1' key={c.id}>
                {c.alias}
                {c.term_resolved ? ' · ' + c.term_resolved : ''}
                <span className='text-xs text-muted-foreground block'>
                  {c.parent_schema ? (origins?.[c.id] ?? tx('tx.schema.short') + ' #' + c.parent_schema) : schema.alias}
                </span>
              </span>
            ))}
          </button>
        ))}
      </aside>
    </div>
  );
}
