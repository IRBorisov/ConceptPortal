'use client';

import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { toast } from 'react-toastify';
import { type Connection, type OnNodeDrag, useReactFlow } from '@xyflow/react';

import { useTx } from '@/i18n';
import { NodeType, OperationType } from '@rsconcept/domain/library';
import { type Position2D } from '@rsconcept/domain/library';
import { GRID_SIZE } from '@rsconcept/domain/library/oss-layout-api';

import { useConceptNavigation } from '@/app';

import { DiagramFlow } from '@/components/flow/diagram-flow';
import { useContinuousPan } from '@/components/flow/use-continuous-panning';
import { cn } from '@/components/utils';
import { useMainHeight } from '@/stores/app-layout';
import { usePreferencesStore } from '@/stores/preferences';
import { PARAMETER } from '@/utils/constants';

import { type UpdateOperationDTO } from '../../../backend/types';
import { useMutatingOss } from '../../../backend/use-mutating-oss';
import { useUpdateOperation } from '../../../backend/use-update-operation';
import { useOssDialogsStore } from '../../../dialogs/oss-dialog-store';
import { useOSSGraphStore } from '../../../stores/oss-graph';
import { useOssEdit } from '../oss-edit-context';

import { OgConnectionLine } from './graph/og-connection';
import { type OGNode } from './graph/og-models';
import { OssGraphNodeTypes } from './graph/og-node-types';
import { usePlacement } from './side-panel/use-placement';
import { ContextMenu, useContextMenu } from './context-menu';
import { CoordinateDisplay } from './coordinate-display';
import { useOssFlow } from './oss-flow-context';
import { SidePanel } from './side-panel';
import { ToolbarOssGraph } from './toolbar-oss-graph';
import { useDragging } from './use-dragging';
import { useGetLayout } from './use-get-layout';
import { useHandleActions } from './use-handle-actions';

export const flowOptions = {
  fitView: true,
  fitViewOptions: { padding: '11.54%', duration: PARAMETER.zoomDuration },
  edgesFocusable: false,
  nodesFocusable: false,
  nodesConnectable: true,
  elevateNodesOnSelect: true,
  maxZoom: 2,
  minZoom: 0.5,
  gridSize: GRID_SIZE,
  snapToGrid: true,
  snapGrid: [GRID_SIZE, GRID_SIZE] as [number, number]
} as const;

export function OssFlow() {
  const tx = useTx();
  const router = useConceptNavigation();
  const mainHeight = useMainHeight();
  const { schema, isMutable } = useOssEdit();
  const placement = usePlacement(schema);
  const analyzing = !!placement.target;
  const isProcessing = useMutatingOss();
  const { screenToFlowPosition, fitView, getViewport, setViewport } = useReactFlow();
  const { containMovement, nodes, onNodesChange, edges, onEdgesChange } = useOssFlow();

  const flowRef = useRef<HTMLDivElement>(null);
  useContinuousPan(flowRef);
  const canvas = useRef<HTMLDivElement>(null);
  const fitCanvas = useEffectEvent(() => {
    void fitView({ ...flowOptions.fitViewOptions, maxZoom: 1.45, duration: 0 });
  });
  useEffect(
    function fitResizedCanvas() {
      const el = canvas.current;
      if (!el) return;
      const workspace = flowRef.current;
      if (!workspace) return;
      let previous: { width: number; height: number; outerWidth: number; outerHeight: number } | undefined;
      const observer = new ResizeObserver(([entry]) => {
        const { width, height } = entry.contentRect;
        const outerWidth = workspace.clientWidth;
        const outerHeight = workspace.clientHeight;
        if (previous?.outerWidth !== outerWidth || previous.outerHeight !== outerHeight) {
          fitCanvas();
        } else {
          // Keep the user's zoom and the same graph point at the centre while the panel slides.
          const { x, y, zoom } = getViewport();
          void setViewport({ x: x + (width - previous.width) / 2, y: y + (height - previous.height) / 2, zoom });
        }
        previous = { width, height, outerWidth, outerHeight };
      });
      observer.observe(el);
      return () => observer.disconnect();
    },
    [getViewport, setViewport]
  );

  const showGrid = useOSSGraphStore(state => state.showGrid);
  const showCoordinates = useOSSGraphStore(state => state.showCoordinates);
  const showPanel = usePreferencesStore(state => state.showOssSidePanel);
  const { updateOperation } = useUpdateOperation();

  const getLayout = useGetLayout();

  const [mouseCoords, setMouseCoords] = useState<Position2D>({ x: 0, y: 0 });

  const showEditBlock = useOssDialogsStore(state => state.showEditBlock);
  const { isOpen: isContextMenuOpen, menuProps, openContextMenu, hideContextMenu } = useContextMenu();
  const { handleDragStart, handleDrag, handleDragStop } = useDragging({ hideContextMenu });
  const handleNodeDragStart: OnNodeDrag<OGNode> = (event, node) => handleDragStart(event, node);
  const handleNodeDrag: OnNodeDrag<OGNode> = event => handleDrag(event);
  const handleNodeDragStop: OnNodeDrag<OGNode> = (event, node) => handleDragStop(event, node);
  const { handleKeyDown } = useHandleActions();

  function handleNodeDoubleClick(event: React.MouseEvent<Element>, node: OGNode) {
    event.preventDefault();
    event.stopPropagation();

    if (node.type === 'block') {
      const block = node.data.block;
      if (block) {
        showEditBlock({
          ossID: schema.id,
          layout: getLayout(),
          targetID: block.id
        });
      }
    } else {
      if (node.data.operation.result) {
        router.gotoCstList(node.data.operation.result);
      }
    }
  }

  function handleMouseMove(event: React.MouseEvent<HTMLDivElement>) {
    const targetPosition = screenToFlowPosition({ x: event.clientX, y: event.clientY });
    setMouseCoords(targetPosition);
  }

  function handleNodeContextMenu(event: React.MouseEvent<Element>, node: OGNode) {
    event.preventDefault();
    event.stopPropagation();
    openContextMenu(node, event.clientX, event.clientY);
  }

  function handleConnect(connection: Connection) {
    if (!isMutable || isProcessing) {
      return;
    }
    if (!connection.source || !connection.target) {
      return;
    }
    if (connection.source === connection.target) {
      toast.error(tx('tx.graph.validate.preventCycle'));
      return;
    }

    const source = schema.itemByNodeID.get(connection.source);
    const target = schema.itemByNodeID.get(connection.target);
    if (!source || target?.nodeType !== NodeType.OPERATION || target.operation_type !== OperationType.SYNTHESIS) {
      throw new Error('Item not found');
    }
    if (schema.extendedGraph.expandAllOutputs([target.id]).includes(source.id)) {
      toast.error(tx('tx.graph.validate.preventCycle'));
      return;
    }
    if (schema.graph.hasEdge(source.id, target.id)) {
      toast.error(tx('tx.graph.validate.edgeExists'));
      return;
    }

    const data: UpdateOperationDTO = {
      target: target.id,
      item_data: {
        parent: target.parent,
        title: target.title,
        description: target.description,
        alias: target.alias
      },
      layout: getLayout(),
      arguments: [...target.arguments, source.id],
      substitutions: target.substitutions.map(sub => ({
        original: sub.original,
        substitution: sub.substitution
      }))
    };
    void updateOperation({ itemID: schema.id, data });
  }

  return (
    <div
      ref={flowRef}
      tabIndex={-1}
      className='cc-oss-workspace relative overflow-clip w-dvw max-w-480'
      data-panel-open={showPanel || analyzing}
      style={{ height: mainHeight }}
      onMouseMove={showCoordinates ? handleMouseMove : undefined}
      onKeyDown={
        analyzing
          ? event => {
              if (event.key === 'Escape') placement.select(null);
            }
          : handleKeyDown
      }
    >
      {!analyzing ? (
        <ToolbarOssGraph
          className='cc-tab-tools md:max-lg:-translate-x-12'
          openContextMenu={openContextMenu}
          isContextMenuOpen={isContextMenuOpen}
          hideContextMenu={hideContextMenu}
        />
      ) : null}

      <div className='cc-oss-graph absolute top-0 left-0'>
        {showCoordinates ? <CoordinateDisplay mouseCoords={mouseCoords} className='absolute top-1 right-2' /> : null}
        <ContextMenu isOpen={isContextMenuOpen} onHide={hideContextMenu} {...menuProps} />
        <div
          ref={canvas}
          className={cn('absolute inset-x-0 bottom-0', analyzing ? 'top-8' : 'top-22')}
          data-tour='oss-graph-canvas'
        >
          <DiagramFlow
            {...flowOptions}
            className={cn('w-full!', !containMovement && 'cursor-relocate')}
            height='100%'
            minZoom={0.12}
            fitViewOptions={{ ...flowOptions.fitViewOptions, maxZoom: 1.45 }}
            nodesDraggable={!analyzing}
            nodesConnectable={!analyzing}
            nodes={
              placement.row
                ? nodes.map(node =>
                    node.type === 'block'
                      ? node
                      : { ...node, data: { ...node.data, analysisRole: placement.role(node.data.operation.id) } }
                  )
                : nodes
            }
            edges={
              placement.row
                ? edges.map(edge => ({
                    ...edge,
                    style: {
                      ...edge.style,
                      stroke: placement.paths.has(edge.id) ? 'var(--color-primary)' : edge.style?.stroke,
                      strokeWidth: placement.paths.has(edge.id) ? 2 : 1
                    }
                  }))
                : edges
            }
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            nodeTypes={OssGraphNodeTypes}
            showGrid={showGrid}
            onClick={hideContextMenu}
            onNodeDoubleClick={analyzing ? undefined : handleNodeDoubleClick}
            onNodeContextMenu={analyzing ? undefined : handleNodeContextMenu}
            onContextMenu={hideContextMenu}
            onNodeDragStart={analyzing ? undefined : handleNodeDragStart}
            onNodeDrag={handleNodeDrag}
            onNodeDragStop={analyzing ? undefined : handleNodeDragStop}
            connectionLineComponent={OgConnectionLine}
            // onConnectStart={handleConnectStart}
            // onConnectEnd={handleConnectEnd}
            onConnect={analyzing ? undefined : handleConnect}
          />
        </div>
      </div>
      <SidePanel placement={placement} />
    </div>
  );
}
