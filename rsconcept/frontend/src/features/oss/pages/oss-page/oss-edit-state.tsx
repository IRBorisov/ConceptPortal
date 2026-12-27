'use client';

import { useEffect, useEffectEvent, useState } from 'react';

import { useTx } from '@/i18n';
import { NodeType, type Operation, OperationType } from '@rsconcept/domain/library';

import { urls, useConceptNavigation } from '@/app';
import { useAIStore } from '@/features/ai/stores/ai-context';
import { useAuth } from '@/features/auth/backend/use-auth';
import { useDeleteItem } from '@/features/library/backend/use-delete-item';
import { useLibrarySearchStore } from '@/features/library/stores/library-search';
import { RsformDialogHost } from '@/features/rsform/dialogs/rsform-dialog-host';
import { UserRole } from '@/features/users';
import { useRoleStore } from '@/features/users/stores/role';
import { useAdjustRole } from '@/features/users/stores/use-adjust-role';

import { useQueryStrings } from '@/hooks/use-query-strings';
import { usePreferencesStore } from '@/stores/preferences';

import { useOss } from '../../backend/use-oss';
import { OssDialogHost } from '../../dialogs/oss-dialog-host';

import { OssEditContext } from './oss-edit-context';

interface OssEditStateProps {
  itemID: number;
}

export const OssEditState = ({ itemID, children }: React.PropsWithChildren<OssEditStateProps>) => {
  const tx = useTx();
  const router = useConceptNavigation();
  const adminMode = usePreferencesStore(state => state.adminMode);

  const role = useRoleStore(state => state.role);
  const setSearchLocation = useLibrarySearchStore(state => state.setLocation);
  const searchLocation = useLibrarySearchStore(state => state.location);
  const setCurrentOSS = useAIStore(state => state.setOSS);
  const onSetOSS = useEffectEvent(setCurrentOSS);
  const setCurrentBlock = useAIStore(state => state.setBlock);
  const onSetBlock = useEffectEvent(setCurrentBlock);
  const setCurrentOperation = useAIStore(state => state.setOperation);
  const onSetOperation = useEffectEvent(setCurrentOperation);

  const { user } = useAuth();
  const { schema } = useOss({ itemID: itemID });

  const isOwned = !!user.id && user.id === schema.owner;
  const isMutable = role > UserRole.READER && !schema.read_only;
  const isEditor = !!user.id && schema.editors.includes(user.id);

  const query = useQueryStrings();
  const [selectedNodes, setSelectedNodes] = useState<string[]>(() => {
    const id = Number(query.get('analysis'));
    const op = schema.operations.find(item => item.result === id && item.operation_type !== OperationType.REPLICA);
    return op ? [op.nodeID] : [];
  });
  const selectedItems = selectedNodes.map(id => schema.itemByNodeID.get(id)).filter(item => !!item);
  const [selectedEdges, setSelectedEdges] = useState<string[]>([]);

  const { deleteItem } = useDeleteItem();

  useAdjustRole({
    isOwner: isOwned,
    isEditor: isEditor,
    isStaff: user.is_staff,
    adminMode: adminMode
  });

  function canDeleteOperation(target: Operation) {
    if (target.operation_type === OperationType.INPUT || target.operation_type === OperationType.REPLICA) {
      return true;
    }
    return schema.graph.expandOutputs([target.id]).length === 0;
  }

  const canDeleteSelected = (() => {
    if (!isMutable) {
      return false;
    }
    if (selectedNodes.length === 1) {
      const item = schema.itemByNodeID.get(selectedNodes[0]);
      if (item?.nodeType === NodeType.OPERATION) {
        return canDeleteOperation(item);
      }
      return true;
    }
    if (selectedEdges.length === 1) {
      return true;
    }
    return false;
  })();

  useEffect(
    function syncGlobalOSS() {
      onSetOSS(schema);
      return () => onSetOSS(null);
    },
    [schema]
  );

  useEffect(
    function syncGlobalBlock() {
      const selectedBlock = selectedItems.find(item => item.nodeType === NodeType.BLOCK);
      if (selectedBlock) {
        onSetBlock(selectedBlock);
        return () => onSetBlock(null);
      }
      onSetBlock(null);
    },
    [selectedItems]
  );

  useEffect(
    function syncGlobalOperation() {
      const selectedOperation = selectedItems.find(item => item.nodeType === NodeType.OPERATION);
      if (selectedOperation) {
        onSetOperation(selectedOperation);
        return () => onSetOperation(null);
      }
      onSetOperation(null);
    },
    [selectedItems]
  );

  function deleteSchema() {
    if (!window.confirm(tx('tx.oss.delete.confirm'))) {
      return;
    }
    void deleteItem({
      target: schema.id,
      beforeInvalidate: () => {
        if (searchLocation === schema.location) {
          setSearchLocation('');
        }
        return router.pushAsync({ path: urls.library, force: true });
      }
    });
  }

  function deselectAll() {
    setSelectedNodes([]);
    setSelectedEdges([]);
  }

  return (
    <>
      <OssDialogHost />
      <RsformDialogHost />
      <OssEditContext
        value={{
          schema,
          selectedNodes,
          selectedEdges,
          selectedItems,
          canDeleteSelected,

          isOwned,
          isMutable,

          canDeleteOperation,
          deleteSchema,
          setSelectedNodes,
          setSelectedEdges,
          deselectAll
        }}
      >
        {children}
      </OssEditContext>
    </>
  );
};
