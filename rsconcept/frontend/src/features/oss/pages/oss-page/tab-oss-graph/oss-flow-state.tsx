'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { type Edge, MarkerType, useEdgesState, useNodesState, useOnSelectionChange, useReactFlow } from '@xyflow/react';

import { NodeType, type OperationSchema, OperationType, type Position2D } from '@rsconcept/domain/library';
import { constructNodeID } from '@rsconcept/domain/library/oss-api';

import { APP_COLORS } from '@/styling/colors';
import { PARAMETER } from '@/utils/constants';

import { useOSSGraphStore } from '../../../stores/oss-graph';
import { useOssEdit } from '../oss-edit-context';

import { type OGNode, type OperationNodeType } from './graph/og-models';
import { flowOptions } from './oss-flow';
import { OssFlowContext } from './oss-flow-context';

const Z_BLOCK = 1;
const Z_SCHEMA = 10;

export const OssFlowState = ({ children }: React.PropsWithChildren) => {
  const { schema, selectedNodes, setSelectedNodes, setSelectedEdges, selectedEdges, isMutable } = useOssEdit();
  const { fitView, viewportInitialized } = useReactFlow();
  const edgeAnimate = useOSSGraphStore(state => state.edgeAnimate);
  const edgeStraight = useOSSGraphStore(state => state.edgeStraight);

  const [containMovement, setContainMovement] = useState(false);
  const [nodes, setNodes, onNodesChange] = useNodesState<OGNode>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([]);
  const prevSelectedNodes = useRef<string[]>(selectedNodes);
  const prevSelectedEdges = useRef<string[]>([]);

  const isLoadingSelection = useRef(false);
  function onSelectionChange({ nodes, edges }: { nodes: OGNode[]; edges: Edge[] }) {
    if (isLoadingSelection.current) {
      return;
    }
    const newNodes = nodes.map(node => node.id);
    const newEdges = edges.map(edge => edge.id);

    setSelectedNodes(prev => {
      if (prev.length === newNodes.length && prev.every((id, i) => id === newNodes[i])) {
        return prev;
      }
      return newNodes;
    });
    setSelectedEdges(prev => {
      if (prev.length === newEdges.length && prev.every((id, i) => id === newEdges[i])) {
        return prev;
      }
      return newEdges;
    });
  }

  useOnSelectionChange({
    onChange: onSelectionChange
  });

  const reloadData = useCallback(() => {
    const newNodes: OGNode[] = schema.hierarchy.topologicalOrder().map(nodeID => {
      const item = schema.itemByNodeID.get(nodeID)!;
      if (item.nodeType === NodeType.BLOCK) {
        return {
          id: nodeID,
          type: 'block',
          selected: prevSelectedNodes.current.includes(item.nodeID),
          data: { label: item.title, block: item },
          position: computeRelativePosition(schema, { x: item.x, y: item.y }, item.parent),
          style: {
            width: item.width,
            height: item.height
          },

          parentId: item.parent ? constructNodeID(NodeType.BLOCK, item.parent) : undefined,
          zIndex: Z_BLOCK
        };
      } else {
        return {
          id: item.nodeID,
          type: item.operation_type.toString() as OperationNodeType,
          selected: prevSelectedNodes.current.includes(item.nodeID),
          data: { label: item.alias, operation: item },
          position: computeRelativePosition(schema, { x: item.x, y: item.y }, item.parent),
          parentId: item.parent ? constructNodeID(NodeType.BLOCK, item.parent) : undefined,
          zIndex: Z_SCHEMA
        };
      }
    });

    const newEdges: Edge[] = schema.arguments.map(argument => {
      const source = schema.operationByID.get(argument.argument)!;
      const target = schema.operationByID.get(argument.operation)!;
      const relativization = target.operation_type === OperationType.RELATIVIZATION;
      return {
        id: `${source.nodeID}-${target.nodeID}`,
        source: source.nodeID,
        target: target.nodeID,
        type: edgeStraight ? 'straight' : 'simplebezier',
        animated: edgeAnimate,
        selectable: isMutable && !relativization,
        markerEnd: relativization ? { type: MarkerType.ArrowClosed, color: APP_COLORS.border } : undefined,
        focusable: false,
        targetHandle: relativization ? 'left' : source.x > target.x ? 'right' : 'left',
        style: {
          stroke: APP_COLORS.border
        }
      };
    });

    setNodes(newNodes);
    setEdges(newEdges);
  }, [schema, setNodes, setEdges, edgeAnimate, edgeStraight, isMutable]);

  useEffect(
    function reloadDataOnSchemaOrOptionsChange() {
      reloadData();
    },
    [schema, edgeAnimate, edgeStraight, reloadData]
  );

  function resetView() {
    setTimeout(function fitViewAfterReset() {
      void fitView(flowOptions.fitViewOptions);
    }, PARAMETER.refreshTimeout);
  }

  function resetGraph() {
    setSelectedNodes([]);
    prevSelectedNodes.current = [];
    reloadData();
    setTimeout(function fitViewAfterGraphReset() {
      void fitView(flowOptions.fitViewOptions);
    }, PARAMETER.refreshTimeout);
  }

  useEffect(
    function updateSelectedNodes() {
      if (!viewportInitialized) {
        return;
      }
      const hasChanged =
        prevSelectedNodes.current.length !== selectedNodes.length ||
        prevSelectedNodes.current.some((id, i) => id !== selectedNodes[i]);
      if (!hasChanged) {
        return;
      }

      isLoadingSelection.current = true;

      prevSelectedNodes.current = selectedNodes;
      setNodes(prev =>
        prev.map(node => ({
          ...node,
          selected: selectedNodes.includes(node.id)
        }))
      );

      const frame = requestAnimationFrame(() => {
        isLoadingSelection.current = false;
      });
      return () => cancelAnimationFrame(frame);
    },
    [viewportInitialized, selectedNodes, setNodes]
  );

  useEffect(
    function updateSelectedEdges() {
      if (!viewportInitialized) {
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
      return () => cancelAnimationFrame(frame);
    },
    [selectedEdges, setEdges, viewportInitialized]
  );

  return (
    <OssFlowContext
      value={{
        containMovement,
        setContainMovement,

        nodes,
        setNodes,
        onNodesChange,
        edges,
        setEdges,
        onEdgesChange,

        resetView,
        resetGraph
      }}
    >
      {children}
    </OssFlowContext>
  );
};

// ====== Internals =========
function computeRelativePosition(schema: OperationSchema, position: Position2D, parent: number | null): Position2D {
  if (!parent) {
    return position;
  }

  const parentBlock = schema.blockByID.get(parent);
  if (!parentBlock) {
    return position;
  }

  return {
    x: position.x - parentBlock.x,
    y: position.y - parentBlock.y
  };
}
