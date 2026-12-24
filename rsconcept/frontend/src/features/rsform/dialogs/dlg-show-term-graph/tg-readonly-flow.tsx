'use client';

import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { type Edge, MarkerType, type Node, useEdgesState, useNodesState, useReactFlow } from '@xyflow/react';

import { type Constituenta, type RSForm } from '@rsconcept/domain/library';

import { DiagramFlow } from '@/components/flow/diagram-flow';
import { useContinuousPan } from '@/components/flow/use-continuous-panning';
import { cn } from '@/components/utils';
import { useFitHeight } from '@/stores/app-layout';
import { PARAMETER } from '@/utils/constants';

import { colorGraphEdge } from '../../colors';
import { FocusLabel } from '../../components/term-graph/focus-label';
import { TGEdgeTypes } from '../../components/term-graph/graph/tg-edge-types';
import {
  applyLayout,
  inferEdgeType,
  produceFilteredGraph,
  type TGNode
} from '../../components/term-graph/graph/tg-models';
import { TGNodeTypes } from '../../components/term-graph/graph/tg-node-types';
import { SelectColoring } from '../../components/term-graph/select-coloring';
import { SelectEdgeType } from '../../components/term-graph/select-edge-type';
import { ToolbarFocusedCst } from '../../components/term-graph/toolbar-focused-cst';
import { ViewHidden } from '../../components/term-graph/view-hidden';
import { TGEdgeType, useTermGraphStore } from '../../stores/term-graph';

import ToolbarGraphFilter from './toolbar-graph-filter';

export const flowOptions = {
  fitView: true,
  fitViewOptions: { padding: '11.54%', duration: PARAMETER.zoomDuration },
  edgesFocusable: false,
  nodesFocusable: false,
  nodesConnectable: false,
  maxZoom: 3,
  minZoom: 0.25
} as const;

export interface TGReadonlyFlowProps {
  schema: RSForm;
}

export function TGReadonlyFlow({ schema }: TGReadonlyFlowProps) {
  const [focusCst, setFocusCst] = useState<Constituenta | null>(null);
  const flowRef = useRef<HTMLDivElement>(null);
  const [isAnimating, setIsAnimating] = useState(false);

  useContinuousPan(flowRef);

  const filter = useTermGraphStore(state => state.filter);
  const setGraphType = useTermGraphStore(state => state.setGraphType);
  const filteredGraph = useMemo(() => produceFilteredGraph(schema, filter, focusCst), [schema, filter, focusCst]);
  const hidden = useMemo(
    () => schema.items.filter(cst => !filteredGraph.hasNode(cst.id)).map(cst => cst.id),
    [schema.items, filteredGraph]
  );
  const hiddenHeight = useFitHeight('15.5rem + 2px', '4rem');

  const [nodes, setNodes, onNodesChange] = useNodesState<TGNode>([]);
  const [edges, setEdges] = useEdgesState<Edge>([]);
  const { fitView, viewportInitialized } = useReactFlow();

  useEffect(
    function enforceConnectionType() {
      if (!schema.is_attributive) {
        setGraphType(TGEdgeType.full);
      }
    },
    [schema.is_attributive, setGraphType]
  );

  useEffect(
    function updateGraph() {
      if (!viewportInitialized) {
        return;
      }
      const nodeIDs = Array.from(filteredGraph.nodes.keys());
      const newNodes: TGNode[] = nodeIDs.map(nodeID => {
        const cst = schema.cstByID.get(nodeID);
        if (!cst) {
          throw new Error(`Node not found ${nodeID}`);
        }
        return {
          id: String(nodeID),
          type: 'concept',
          position: { x: 0, y: 0 },
          data: { cst: cst, focused: focusCst?.id === cst.id }
        };
      });

      const newEdges: Edge[] = [];
      for (const source of filteredGraph.nodes.values()) {
        for (const target of source.outputs) {
          const edgeType = inferEdgeType(schema, source.id, target);
          const color = filter.graphType === 'full' ? colorGraphEdge(edgeType) : colorGraphEdge(filter.graphType);
          newEdges.push({
            id: String(newEdges.length + 1),
            source: String(source.id),
            target: String(target),
            type: 'termEdge',
            style: { stroke: color },
            focusable: false,
            markerEnd: {
              type: MarkerType.ArrowClosed,
              width: 20,
              height: 20,
              color: color
            }
          });
        }
      }

      applyLayout(newNodes, newEdges, !filter.noText);

      setNodes(prev =>
        newNodes.map(node => ({
          ...node,
          selected: prev.find(item => item.id === node.id)?.selected ?? false
        }))
      );
      setEdges(prev =>
        newEdges.map(edge => ({
          ...edge,
          selected: prev.find(item => item.id === edge.id)?.selected ?? false
        }))
      );

      const startAnimationFrame = requestAnimationFrame(function startReadonlyGraphLayoutAnimation() {
        setIsAnimating(true);
      });
      const animationStopTimeout = setTimeout(function stopReadonlyGraphLayoutAnimation() {
        setIsAnimating(false);
      }, PARAMETER.graphLayoutDuration);

      return () => {
        cancelAnimationFrame(startAnimationFrame);
        clearTimeout(animationStopTimeout);
      };
    },
    [
      schema,
      filteredGraph,
      setNodes,
      setEdges,
      filter.noText,
      filter.graphType,
      filter.overviewCore,
      viewportInitialized,
      focusCst
    ]
  );
  const onFitViewEvent = useEffectEvent(fitView);

  useEffect(
    function adjustViewOnChange() {
      setTimeout(function fitViewAfterReadonlyGraphChange() {
        void onFitViewEvent({ ...flowOptions.fitViewOptions, duration: PARAMETER.graphLayoutDuration });
      }, 4 * PARAMETER.minimalTimeout);
    },
    [schema.id, filter.noText, filter.graphType, focusCst]
  );

  function handleNodeContextMenu(event: React.MouseEvent<Element>, node: Node) {
    event.preventDefault();
    event.stopPropagation();
    setFocusCst(focusCst?.id === (node as TGNode).data.cst.id ? null : (node as TGNode).data.cst);
  }

  return (
    <div ref={flowRef} className={cn('relative w-full h-full flex flex-col', isAnimating && 'rf-animation')}>
      <div className='cc-tab-tools mt-2 flex flex-col items-center  rounded-b-2xl backdrop-blur-xs'>
        <ToolbarGraphFilter />
        {focusCst ? <ToolbarFocusedCst resetFocus={() => setFocusCst(null)} /> : null}
        {focusCst ? <FocusLabel label={focusCst.alias} /> : null}
      </div>
      <div className='absolute z-pop top-24 sm:top-16 left-2 sm:left-3 w-54 flex flex-col pointer-events-none'>
        <SelectColoring className='rounded-b-none' schema={schema} />
        {schema.is_attributive ? <SelectEdgeType className='rounded-none border-t-0' /> : null}
        <ViewHidden items={hidden} listHeight={hiddenHeight} schema={schema} setFocus={setFocusCst} />
      </div>

      <DiagramFlow
        {...flowOptions}
        className='cc-mask-sides w-full h-full'
        nodes={nodes}
        onNodesChange={onNodesChange}
        edges={edges}
        nodeTypes={TGNodeTypes}
        edgeTypes={TGEdgeTypes}
        onContextMenu={event => event.preventDefault()}
        onNodeContextMenu={handleNodeContextMenu}
      />
    </div>
  );
}
