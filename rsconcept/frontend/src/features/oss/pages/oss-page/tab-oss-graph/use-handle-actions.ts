import { useState } from 'react';
import { useReactFlow, useReactFlowStoreApi } from '@xyflow/react';
import { toPng, toSvg } from 'html-to-image';
import fileDownload from 'js-file-download';

import { globalTx } from '@/i18n';
import { NodeType, OperationType, type OssItem } from '@rsconcept/domain/library';
import { LayoutManager } from '@rsconcept/domain/library/oss-layout-api';

import { type UpdateOperationDTO } from '@/features/oss';

import { usePreferencesStore } from '@/stores/preferences';
import { APP_COLOR_CODES } from '@/styling/colors';
import { EXPORTS, PARAMETER, REACTFLOW_VIEWPORT } from '@/utils/constants';
import { cleanSvg } from '@/utils/svg';
import { dataUrlToBlob, withPreventDefault } from '@/utils/utils';

import { useDeleteBlock } from '../../../backend/use-delete-block';
import { useMutatingOss } from '../../../backend/use-mutating-oss';
import { useUpdateLayout } from '../../../backend/use-update-layout';
import { useUpdateOperation } from '../../../backend/use-update-operation';
import { useOssDialogsStore } from '../../../dialogs/oss-dialog-store';
import { useOSSGraphStore } from '../../../stores/oss-graph';
import { useOssEdit } from '../oss-edit-context';

import { useOssFlow } from './oss-flow-context';
import { useGetLayout } from './use-get-layout';

const IMAGE_PADDING_HORIZONTAL = 40;
const IMAGE_PADDING_VERTICAL = 20;

export function useHandleActions() {
  const darkMode = usePreferencesStore(state => state.darkMode);
  const { screenToFlowPosition, getNodesBounds, getNodes } = useReactFlow();
  const {
    schema,
    selectedNodes,
    selectedEdges,
    setSelectedNodes,
    selectedItems,
    isMutable,
    deselectAll,
    canDeleteSelected
  } = useOssEdit();
  const { resetView, resetGraph } = useOssFlow();
  const isProcessing = useMutatingOss();
  const store = useReactFlowStoreApi();
  const { resetSelectedElements } = store.optionsStore.getState();
  const toggleShowSidePanel = usePreferencesStore(state => state.toggleShowOssSidePanel);
  const toggleShowGrid = useOSSGraphStore(state => state.toggleShowGrid);
  const toggleEdgeStraight = useOSSGraphStore(state => state.toggleEdgeStraight);

  const getLayout = useGetLayout();
  const { updateLayout } = useUpdateLayout();
  const { deleteBlock } = useDeleteBlock();
  const { updateOperation } = useUpdateOperation();

  const showCreateOperation = useOssDialogsStore(state => state.showCreateSynthesis);
  const showCreateRelativization = useOssDialogsStore(state => state.showCreateRelativization);
  const showCreateBlock = useOssDialogsStore(state => state.showCreateBlock);
  const showCreateSchema = useOssDialogsStore(state => state.showCreateSchema);
  const showDeleteOperation = useOssDialogsStore(state => state.showDeleteOperation);
  const showDeleteReference = useOssDialogsStore(state => state.showDeleteReference);
  const showImportSchema = useOssDialogsStore(state => state.showImportSchema);
  const showOptions = useOssDialogsStore(state => state.showOssOptions);

  const [isExportingImage, setIsExportingImage] = useState(false);

  function handleShowSidePanel() {
    toggleShowSidePanel();
  }

  function handleShowOptions() {
    showOptions();
  }

  function handleToggleGrid() {
    toggleShowGrid();
  }

  function handleToggleEdge() {
    toggleEdgeStraight();
  }

  function handleSavePositions() {
    void updateLayout({ itemID: schema.id, data: getLayout() });
  }

  function handleCreateSynthesis() {
    const targetPosition = screenToFlowPosition({ x: window.innerWidth / 2, y: window.innerHeight / 2 });
    showCreateOperation({
      ossID: schema.id,
      layout: getLayout(),
      defaultX: targetPosition.x,
      defaultY: targetPosition.y,
      initialInputs: selectedItems.filter(item => item?.nodeType === NodeType.OPERATION).map(item => item.id),
      initialParent: extractBlockParent(selectedItems),
      onCreate: newID => {
        resetView();
        setTimeout(function selectCreatedOperation() {
          setSelectedNodes([`o${newID}`]);
        }, PARAMETER.minimalTimeout);
      }
    });
  }

  function handleCreateRelativization(returnFocusTo: HTMLElement | null) {
    const position = screenToFlowPosition({ x: window.innerWidth / 2, y: window.innerHeight / 2 });
    const inputs = selectedItems.filter(item => item.nodeType === NodeType.OPERATION && item.result !== null);
    showCreateRelativization({
      ossID: schema.id,
      initialSource: inputs.length === 1 ? inputs[0].id : null,
      returnFocusTo,
      initialParent: extractBlockParent(selectedItems),
      position,
      onCreate: newID => {
        resetView();
        setTimeout(function selectRelativization() {
          setSelectedNodes([`o${newID}`]);
        }, PARAMETER.minimalTimeout);
      }
    });
  }

  function handleCreateBlock() {
    const targetPosition = screenToFlowPosition({ x: window.innerWidth / 2, y: window.innerHeight / 2 });
    const parent = extractBlockParent(selectedItems);
    const needChildren = parent === null || selectedItems.length !== 1 || parent !== selectedItems[0].id;
    showCreateBlock({
      ossID: schema.id,
      layout: getLayout(),
      defaultX: targetPosition.x,
      defaultY: targetPosition.y,
      childrenBlocks: !needChildren
        ? []
        : selectedItems.filter(item => item.nodeType === NodeType.BLOCK).map(item => item.id),
      childrenOperations: !needChildren
        ? []
        : selectedItems.filter(item => item.nodeType === NodeType.OPERATION).map(item => item.id),
      initialParent: parent,
      onCreate: newID => {
        setTimeout(function resetViewAndSelectCreatedBlock() {
          resetView();
          setSelectedNodes([`b${newID}`]);
        }, PARAMETER.minimalTimeout);
      }
    });
  }

  function handleCreateSchema() {
    const targetPosition = screenToFlowPosition({ x: window.innerWidth / 2, y: window.innerHeight / 2 });
    showCreateSchema({
      ossID: schema.id,
      layout: getLayout(),
      defaultX: targetPosition.x,
      defaultY: targetPosition.y,
      initialParent: extractBlockParent(selectedItems),
      onCreate: newID => {
        resetView();
        setTimeout(function selectCreatedSchema() {
          setSelectedNodes([`o${newID}`]);
        }, PARAMETER.minimalTimeout);
      }
    });
  }

  function handleImportSchema() {
    const targetPosition = screenToFlowPosition({ x: window.innerWidth / 2, y: window.innerHeight / 2 });
    showImportSchema({
      ossID: schema.id,
      layout: getLayout(),
      defaultX: targetPosition.x,
      defaultY: targetPosition.y,
      initialParent: extractBlockParent(selectedItems),
      onCreate: newID => {
        resetView();
        setTimeout(function selectImportedSchema() {
          setSelectedNodes([`o${newID}`]);
        }, PARAMETER.minimalTimeout);
      }
    });
  }

  function deleteNode(nodeID: string) {
    const item = schema.itemByNodeID.get(nodeID);
    if (!item) {
      return;
    }
    if (item.nodeType === NodeType.OPERATION) {
      switch (item.operation_type) {
        case OperationType.REPLICA:
          showDeleteReference({
            ossID: schema.id,
            targetID: item.id,
            layout: getLayout(),
            beforeDelete: deselectAll
          });
          break;
        case OperationType.INPUT:
        case OperationType.RELATIVIZATION:
        case OperationType.SYNTHESIS:
          showDeleteOperation({
            ossID: schema.id,
            targetID: item.id,
            layout: getLayout(),
            beforeDelete: deselectAll
          });
      }
    } else {
      if (!window.confirm(globalTx('tx.general.delete.confirm') + ' ' + item.title)) {
        return;
      }
      void deleteBlock({
        itemID: schema.id,
        data: { target: item.id, layout: getLayout() },
        beforeUpdate: deselectAll
      });
    }
  }

  function deleteEdge(edgeID: string) {
    const source = schema.itemByNodeID.get(edgeID.split('-')[0]);
    const target = schema.itemByNodeID.get(edgeID.split('-')[1]);
    if (
      !source ||
      target?.nodeType !== NodeType.OPERATION ||
      target.operation_type !== OperationType.SYNTHESIS ||
      source.nodeType !== NodeType.OPERATION
    ) {
      return;
    }
    if (!window.confirm(globalTx('tx.general.delete.confirm'))) {
      return;
    }

    const newSubs = target.substitutions
      .filter(sub => sub.original_schema !== source.result && sub.substitution_schema !== source.result)
      .map(sub => ({
        original: sub.original,
        substitution: sub.substitution
      }));

    const data: UpdateOperationDTO = {
      target: target.id,
      item_data: {
        parent: target.parent,
        title: target.title,
        description: target.description,
        alias: target.alias
      },
      layout: getLayout(),
      arguments: target.arguments.filter(id => id !== source.id),
      substitutions: newSubs
    };
    void updateOperation({ itemID: schema.id, data });
  }

  function handleDeleteSelected() {
    if (!canDeleteSelected) {
      return;
    }
    if (selectedNodes.length === 1) {
      deleteNode(selectedNodes[0]);
    } else if (selectedEdges.length === 1) {
      deleteEdge(selectedEdges[0]);
    }
  }

  function handleSelectLeft() {
    const selectedOperation = selectedItems.find(item => item.nodeType === NodeType.OPERATION);
    if (!selectedOperation) {
      return;
    }
    const manager = new LayoutManager(schema, getLayout());
    const newNodeID = manager.selectLeft(selectedOperation.nodeID);
    if (newNodeID) {
      setSelectedNodes([newNodeID]);
    }
  }

  function handleSelectRight() {
    const selectedOperation = selectedItems.find(item => item.nodeType === NodeType.OPERATION);
    if (!selectedOperation) {
      return;
    }
    const manager = new LayoutManager(schema, getLayout());
    const newNodeID = manager.selectRight(selectedOperation.nodeID);
    if (newNodeID) {
      setSelectedNodes([newNodeID]);
    }
  }
  function handleSelectUp() {
    const selectedOperation = selectedItems.find(item => item.nodeType === NodeType.OPERATION);
    if (!selectedOperation) {
      return;
    }
    const manager = new LayoutManager(schema, getLayout());
    const newNodeID = manager.selectUp(selectedOperation.nodeID);
    if (newNodeID) {
      setSelectedNodes([newNodeID]);
    }
  }

  function handleSelectDown() {
    const selectedOperation = selectedItems.find(item => item.nodeType === NodeType.OPERATION);
    if (!selectedOperation) {
      return;
    }
    const manager = new LayoutManager(schema, getLayout());
    const newNodeID = manager.selectDown(selectedOperation.nodeID);
    if (newNodeID) {
      setSelectedNodes([newNodeID]);
    }
  }

  async function handleExportPNG() {
    if (isExportingImage) {
      return;
    }

    const node = document.querySelector(`.${REACTFLOW_VIEWPORT}`);
    if (!node || !(node instanceof HTMLElement)) {
      return;
    }

    setIsExportingImage(true);

    await new Promise(resolve => requestAnimationFrame(resolve));
    await new Promise(resolve => requestAnimationFrame(resolve));
    await new Promise(resolve => setTimeout(resolve, 10));

    const bounds = getNodesBounds(getNodes());
    const exportWidth = bounds.width + 2 * IMAGE_PADDING_HORIZONTAL;
    const exportHeight = bounds.height + 2 * IMAGE_PADDING_VERTICAL;

    const dataUrl = await toPng(node, {
      width: exportWidth,
      height: exportHeight,
      pixelRatio: EXPORTS.pngPixelRatio,
      backgroundColor: darkMode ? APP_COLOR_CODES.bgDark : APP_COLOR_CODES.bgLight,
      style: {
        width: `${exportWidth}px`,
        height: `${exportHeight}px`,
        transform: `translate(${IMAGE_PADDING_HORIZONTAL - bounds.x}px, ${IMAGE_PADDING_VERTICAL - bounds.y}px)`
      }
    });
    const blob = dataUrlToBlob(dataUrl);
    fileDownload(blob, 'oss.png');

    setIsExportingImage(false);
  }

  async function handleExportSVG() {
    if (isExportingImage) {
      return;
    }

    const node = document.querySelector(`.${REACTFLOW_VIEWPORT}`);
    if (!node || !(node instanceof HTMLElement)) {
      return;
    }

    setIsExportingImage(true);

    await new Promise(resolve => requestAnimationFrame(resolve));
    await new Promise(resolve => requestAnimationFrame(resolve));
    await new Promise(resolve => setTimeout(resolve, 10));

    try {
      const bounds = getNodesBounds(getNodes());

      const exportWidth = bounds.width + 2 * IMAGE_PADDING_HORIZONTAL;
      const exportHeight = bounds.height + 2 * IMAGE_PADDING_VERTICAL;

      const svgString = await toSvg(node, {
        skipFonts: true,
        width: exportWidth,
        height: exportHeight,
        style: {
          width: `${exportWidth}px`,
          height: `${exportHeight}px`,
          transform: `translate(${IMAGE_PADDING_HORIZONTAL - bounds.x}px, ${IMAGE_PADDING_VERTICAL - bounds.y}px)`
        }
      });

      const prefix = 'data:image/svg+xml;charset=utf-8,';
      let rawSvg = svgString.startsWith(prefix) ? svgString.slice(prefix.length) : svgString;
      rawSvg = decodeURIComponent(rawSvg);

      const cleanSvgStr = cleanSvg(rawSvg);

      fileDownload(cleanSvgStr, 'oss.svg');
    } catch (error) {
      console.error(error);
    } finally {
      setIsExportingImage(false);
    }
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    if (isProcessing) {
      return;
    }
    if (event.key === 'Escape') {
      withPreventDefault(resetSelectedElements)(event);
      return;
    }
    if (event.code === 'KeyG') {
      withPreventDefault(resetView)(event);
      return;
    }
    if (event.code === 'KeyV') {
      withPreventDefault(handleShowSidePanel)(event);
      return;
    }
    if (event.code === 'KeyZ') {
      withPreventDefault(resetGraph)(event);
      return;
    }
    if (event.code === 'KeyX') {
      withPreventDefault(handleToggleGrid)(event);
      return;
    }
    if (event.code === 'KeyT') {
      withPreventDefault(handleToggleEdge)(event);
      return;
    }

    if (!isMutable) {
      return;
    }
    if ((event.ctrlKey || event.metaKey) && event.code === 'KeyS') {
      withPreventDefault(handleSavePositions)(event);
      return;
    }
    if (event.code === 'Digit1') {
      withPreventDefault(handleCreateBlock)(event);
      return;
    }
    if (event.code === 'Digit2') {
      withPreventDefault(handleCreateSchema)(event);
      return;
    }
    if (event.code === 'Digit3') {
      withPreventDefault(handleImportSchema)(event);
      return;
    }
    if (event.code === 'Digit4') {
      withPreventDefault(handleCreateSynthesis)(event);
      return;
    }

    if (event.code === 'Delete' || event.code === 'Backquote') {
      withPreventDefault(handleDeleteSelected)(event);
      return;
    }

    if (event.code === 'ArrowLeft') {
      withPreventDefault(handleSelectLeft)(event);
      return;
    }
    if (event.code === 'ArrowRight') {
      withPreventDefault(handleSelectRight)(event);
      return;
    }
    if (event.code === 'ArrowUp') {
      withPreventDefault(handleSelectUp)(event);
      return;
    }
    if (event.code === 'ArrowDown') {
      withPreventDefault(handleSelectDown)(event);
      return;
    }
  }

  return {
    handleKeyDown,

    handleToggleEdge,
    handleToggleGrid,
    handleFitView: resetView,
    handleSelectLeft,
    handleSelectRight,
    handleSelectUp,
    handleSelectDown,
    handleSavePositions,
    handleCreateSynthesis,
    handleCreateRelativization,
    handleCreateBlock,
    handleCreateSchema,
    handleImportSchema,
    handleDeleteSelected,
    handleResetPositions: resetGraph,
    handleShowOptions,
    handleShowSidePanel,
    handleExportSVG,
    handleExportPNG,
    isExportingImage
  };
}

// -------- Internals --------
function extractBlockParent(selectedItems: OssItem[]): number | null {
  if (selectedItems.length === 1 && selectedItems[0].nodeType === NodeType.BLOCK) {
    return selectedItems[0].id;
  }
  const parents = selectedItems.map(item => item.parent).filter(id => id !== null);
  return parents.length === 0 ? null : parents[0];
}
