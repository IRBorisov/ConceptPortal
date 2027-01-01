'use client';

import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { toast } from 'react-toastify';
import {
  type Connection,
  type Edge,
  MarkerType,
  type Node,
  type OnConnectStartParams,
  useEdgesState,
  useNodesState,
  useOnSelectionChange,
  useReactFlow
} from '@xyflow/react';

import { useTx } from '@/i18n';
import { addAliasReference } from '@rsconcept/domain/library/rsform-api';

import { useConceptNavigation } from '@/app';
import { isManagedConstituenta } from '@/features/rsform/utils/constituent-editing';

import { DiagramFlow } from '@/components/flow/diagram-flow';
import { useContinuousPan } from '@/components/flow/use-continuous-panning';
import { cn } from '@/components/utils';
import { useWindowSize } from '@/hooks/use-window-size';
import { useFitHeight, useMainHeight } from '@/stores/app-layout';
import { PARAMETER } from '@/utils/constants';

import { colorGraphEdge } from '../../../colors';
import { SelectionStatus } from '../../../components/selection-status';
import { TGConnectionLine } from '../../../components/term-graph/graph/tg-connection';
import { TGEdgeTypes } from '../../../components/term-graph/graph/tg-edge-types';
import { applyLayout, inferEdgeType, type TGNode } from '../../../components/term-graph/graph/tg-models';
import { TGNodeTypes } from '../../../components/term-graph/graph/tg-node-types';
import { SelectColoring } from '../../../components/term-graph/select-coloring';
import { SelectEdgeType } from '../../../components/term-graph/select-edge-type';
import { ViewHidden } from '../../../components/term-graph/view-hidden';
import { InteractionMode, TGEdgeType, useTermGraphStore, useTGConnectionStore } from '../../../stores/term-graph';
import { useSchemaEdit } from '../schema-edit-context';

import { ToolbarSchemaGraph } from './toolbar-schema-graph';
import { ToolbarTGEdit } from './toolbar-tg-edit';
import { ToolbarTGOptions } from './toolbar-tg-options';
import { useFilteredGraph } from './use-filtered-graph';
import { useHandleActions } from './use-handle-actions';

const flowOptions = {
  fitView: true,
  fitViewOptions: { padding: '11.54%', duration: PARAMETER.graphLayoutDuration },
  edgesFocusable: true,
  nodesFocusable: false,
  maxZoom: 3,
  minZoom: 0.25
} as const;

export function TGFlow() {
  const tx = useTx();
  const router = useConceptNavigation();
  const { isSmall } = useWindowSize();
  const mainHeight = useMainHeight();
  const { fitView, viewportInitialized } = useReactFlow();
  const onFitViewEvent = useEffectEvent(fitView);
  const [isAnimating, setIsAnimating] = useState(false);

  const flowRef = useRef<HTMLDivElement>(null);
  useContinuousPan(flowRef);

  const interactionMode = useTermGraphStore(state => state.mode);

  const setConnectionStart = useTGConnectionStore(state => state.setStart);
  const connectionType = useTGConnectionStore(state => state.connectionType);
  const setConnectionType = useTGConnectionStore(state => state.setConnectionType);
  const setGraphType = useTermGraphStore(state => state.setGraphType);

  useEffect(
    function initConnectionStart() {
      return setConnectionStart(null);
    },
    [setConnectionStart]
  );

  const {
    isContentEditable,
    isProcessing,
    schema,
    selectedCst,
    setSelectedCst,
    focusCst,
    setFocus,
    toggleSelectCst,
    selectedEdges,
    setSelectedEdges,
    patchConstituenta,
    addAttribution
  } = useSchemaEdit();

  useEffect(
    function enforceConnectionType() {
      if (!schema.is_attributive) {
        setConnectionType(TGEdgeType.definition);
        setGraphType(TGEdgeType.full);
      }
    },
    [schema.is_attributive, setConnectionType, setGraphType]
  );

  const [nodes, setNodes, onNodesChange] = useNodesState<TGNode>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([]);

  const filter = useTermGraphStore(state => state.filter);
  const { filteredGraph, hidden } = useFilteredGraph();
  const hiddenHeight = useFitHeight(isSmall ? '15rem + 2px' : '13.5rem + 2px', '4rem');
  const { handleKeyDown } = useHandleActions(filteredGraph);

  const isLoadingSelection = useRef(false);
  function onSelectionChange({ nodes, edges }: { nodes: Node[]; edges: Edge[] }) {
    if (isLoadingSelection.current) {
      return;
    }
    const selectedNodes = nodes.map(node => Number(node.id));
    const selectedEdges = edges.map(edge => edge.id);

    setSelectedCst(prev => {
      if (prev.length === selectedNodes.length && prev.every((id, i) => id === selectedNodes[i])) {
        return prev;
      }
      return [...prev.filter(nodeID => !filteredGraph.hasNode(nodeID)), ...selectedNodes];
    });
    setSelectedEdges(prev => {
      if (prev.length === selectedEdges.length && prev.every((id, i) => id === selectedEdges[i])) {
        return prev;
      }
      return selectedEdges;
    });
  }
  useOnSelectionChange({
    onChange: onSelectionChange
  });

  const prevNodesRef = useRef<TGNode[]>([]);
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
          const target_cst = schema.cstByID.get(target)!;
          const color =
            filter.graphType === TGEdgeType.full ? colorGraphEdge(edgeType) : colorGraphEdge(filter.graphType);
          const dashes = edgeType === TGEdgeType.definition && !target_cst.analysis.success ? '6 4' : '';
          newEdges.push({
            id: `${source.id}==${target}`,
            source: String(source.id),
            target: String(target),
            type: 'termEdge',
            style: { stroke: color, strokeDasharray: dashes },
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

      const topologyChanged =
        newNodes.length !== prevNodesRef.current.length ||
        newNodes.some(node => !prevNodesRef.current.some(prev => prev.id === node.id)) ||
        prevNodesRef.current.some(prev => !newNodes.some(node => node.id === prev.id));

      const initialLayout = prevNodesRef.current.length === 0;
      const positionsChanged =
        topologyChanged ||
        prevNodesRef.current.some(prevNode => {
          const newNode = newNodes.find(n => n.id === prevNode.id);
          return newNode?.position.x !== prevNode.position.x || newNode?.position.y !== prevNode.position.y;
        });

      // Apply immediately — deferred setNodes was cancelled when isAnimating re-rendered
      // (new filteredGraph identity), so switching to the full graph never committed.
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
      prevNodesRef.current = newNodes;

      if (initialLayout || !positionsChanged) {
        return;
      }

      const startAnimationFrame = requestAnimationFrame(function startGraphLayoutAnimation() {
        setIsAnimating(true);
      });
      const animationStopTimeout = setTimeout(function stopGraphLayoutAnimation() {
        setIsAnimating(false);
      }, PARAMETER.graphLayoutDuration);

      return () => {
        cancelAnimationFrame(startAnimationFrame);
        clearTimeout(animationStopTimeout);
        // A refresh with unchanged positions will not schedule another stop.
        setIsAnimating(false);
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

  useEffect(
    function resetViewOnChanges() {
      setTimeout(function fitViewAfterGraphChange() {
        void onFitViewEvent(flowOptions.fitViewOptions);
      }, PARAMETER.refreshTimeout);
    },
    [schema.id, filter.noText, filter.graphType, filter.overviewCore, focusCst]
  );

  const readyForUpdate = nodes.length === filteredGraph.nodes.size;
  const prevSelectedNodes = useRef<number[]>([]);
  useEffect(
    function updateSelectedNodes() {
      if (!viewportInitialized || !readyForUpdate) {
        return;
      }
      const hasChanged =
        prevSelectedNodes.current.length !== selectedCst.length ||
        prevSelectedNodes.current.some((id, i) => id !== selectedCst[i]);
      if (!hasChanged) {
        return;
      }

      isLoadingSelection.current = true;

      prevSelectedNodes.current = selectedCst;
      setNodes(prev =>
        prev.map(node => ({
          ...node,
          selected: selectedCst.includes(Number(node.id))
        }))
      );

      const frame = requestAnimationFrame(() => {
        isLoadingSelection.current = false;
      });
      return () => {
        cancelAnimationFrame(frame);
        isLoadingSelection.current = false;
      };
    },
    [viewportInitialized, selectedCst, setNodes, readyForUpdate]
  );

  const prevSelectedEdges = useRef<string[]>([]);
  useEffect(
    function updateSelectedEdges() {
      if (!viewportInitialized || !readyForUpdate) {
        return;
      }
      const hasChanged =
        prevSelectedEdges.current.length !== selectedEdges.length ||
        prevSelectedEdges.current.some((id, i) => id !== selectedEdges[i]);
      if (!hasChanged) {
        return;
      }

      isLoadingSelection.current = true;

      prevSelectedEdges.current = selectedEdges;
      setEdges(prev =>
        prev.map(edge => ({
          ...edge,
          selected: selectedEdges.includes(edge.id)
        }))
      );

      const frame = requestAnimationFrame(() => {
        isLoadingSelection.current = false;
      });
      return () => {
        cancelAnimationFrame(frame);
        isLoadingSelection.current = false;
      };
    },
    [selectedEdges, setEdges, readyForUpdate, viewportInitialized]
  );

  function handleNodeContextMenu(event: React.MouseEvent<Element>, node: TGNode) {
    event.preventDefault();
    event.stopPropagation();
    setFocus(focusCst?.id === node.data.cst.id ? null : node.data.cst);
  }

  function handleNodeDoubleClick(event: React.MouseEvent<Element>, node: TGNode) {
    event.preventDefault();
    event.stopPropagation();
    router.gotoEditActive(node.data.cst.id);
  }

  function handleConnectStart(event: MouseEvent | TouchEvent, params: OnConnectStartParams) {
    event.preventDefault();
    event.stopPropagation();
    setConnectionStart(params.nodeId);
  }

  function handleConnectEnd(event: MouseEvent | TouchEvent) {
    event.preventDefault();
    event.stopPropagation();
    setConnectionStart(null);
  }

  function handleConnect(connection: Connection) {
    if (!isContentEditable || isProcessing) {
      return;
    }
    if (!connection.source || !connection.target || connection.source === connection.target) {
      return;
    }

    const effectiveConnectionType = schema.is_attributive ? connectionType : TGEdgeType.definition;

    const sourceID = Number(connection.source);
    const targetID = Number(connection.target);
    const sourceCst = schema.cstByID.get(sourceID)!;
    const targetCst = schema.cstByID.get(targetID)!;
    if (effectiveConnectionType === TGEdgeType.definition) {
      if (isManagedConstituenta(targetCst)) {
        toast.error(tx('tx.concept.inherited.definition.readOnly'));
        return;
      }
      if (schema.graph.hasEdge(sourceID, targetID)) {
        toast.error(tx('tx.graph.validate.edgeExists'));
        return;
      }
      if (schema.graph.isReachable(targetID, sourceID)) {
        toast.error(tx('tx.graph.validate.preventCycle'));
        return;
      }

      const newExpressions = addAliasReference(targetCst.definition_formal, sourceCst.alias);
      void patchConstituenta({
        target: targetID,
        item_data: {
          definition_formal: newExpressions
        }
      });
    } else {
      if (schema.attribution_graph.hasEdge(sourceID, targetID)) {
        toast.error(tx('tx.graph.validate.edgeExists'));
        return;
      }
      if (schema.attribution_graph.isReachable(targetID, sourceID)) {
        toast.error(tx('tx.graph.validate.preventCycle'));
        return;
      }
      if (targetCst.parent_schema !== null && targetCst.parent_schema === sourceCst.parent_schema) {
        toast.error(tx('tx.termGraph.edit.validate.inheritedEdge'));
        return;
      }

      addAttribution(sourceID, targetID);
    }
  }

  return (
    <div
      ref={flowRef}
      className={cn(
        'relative',
        interactionMode === InteractionMode.explore ? 'mode-explore' : 'mode-edit',
        isAnimating && 'rf-animation'
      )}
      tabIndex={-1}
      onKeyDown={handleKeyDown}
    >
      <ToolbarSchemaGraph className='cc-tab-tools' graph={filteredGraph} />

      <div
        className='absolute z-pop top-16 sm:top-8 left-2 sm:left-3 flex flex-col pointer-events-none'
        data-tour='graph-options'
      >
        <ToolbarTGEdit className='pr-1 w-fit whitespace-nowrap backdrop-blur-xs rounded-xl' graph={filteredGraph} />
        <div className='px-2 py-1 select-none whitespace-nowrap backdrop-blur-xs rounded-xl w-fit'>
          <SelectionStatus selected={selectedCst.length} total={schema.items.length} />
        </div>
        <div className='flex'>
          <div className='flex flex-col w-54'>
            <SelectColoring className='rounded-b-none' schema={schema} />
            {schema.is_attributive ? <SelectEdgeType className='rounded-none border-t-0' /> : null}

            <div data-tour='graph-hidden'>
              <ViewHidden
                items={hidden}
                listHeight={hiddenHeight}
                schema={schema}
                selected={selectedCst}
                toggleSelect={toggleSelectCst}
                setFocus={setFocus}
                onActivate={cstID => router.gotoEditActive(cstID)}
              />
            </div>
          </div>
          <ToolbarTGOptions
            className='px-1 whitespace-nowrap backdrop-blur-xs rounded-xl h-fit'
            graph={filteredGraph}
          />
        </div>
      </div>

      <div data-tour='graph-canvas'>
        <DiagramFlow
          {...flowOptions}
          height={mainHeight}
          nodes={nodes}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          edges={edges}
          nodeTypes={TGNodeTypes}
          edgeTypes={TGEdgeTypes}
          onContextMenu={event => event.preventDefault()}
          onNodeContextMenu={handleNodeContextMenu}
          onNodeDoubleClick={handleNodeDoubleClick}
          nodesConnectable={interactionMode === InteractionMode.edit}
          connectionLineComponent={TGConnectionLine}
          onConnectStart={handleConnectStart}
          onConnectEnd={handleConnectEnd}
          onConnect={handleConnect}
        />
      </div>
    </div>
  );
}
