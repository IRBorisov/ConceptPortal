import { useEffect, useState } from 'react';
import { useQueries } from '@tanstack/react-query';

import { NodeType, type OperationSchema, OperationType } from '@rsconcept/domain/library';
import { analyzePlacement, placementOperations } from '@rsconcept/domain/library/oss-api';

import { rsformsApi } from '@/features/rsform/backend/api';

import { useQueryStrings } from '@/hooks/use-query-strings';
import { usePreferencesStore } from '@/stores/preferences';

import { useOssEdit } from '../../oss-edit-context';

interface Target {
  schema: number;
  item: number | null;
}

export function usePlacement(oss: OperationSchema, enabled: boolean) {
  const { selectedItems, setSelectedNodes, setSelectedEdges } = useOssEdit();
  const selectedOperation =
    selectedItems.length === 1 && selectedItems[0].nodeType === NodeType.OPERATION ? selectedItems[0] : null;
  const query = useQueryStrings();
  const linkedSchema = Number(query.get('analysis'));
  const [inspection, open] = useState<Target | null>(() =>
    linkedSchema ? { schema: linkedSchema, item: Number(query.get('constituent')) || null } : null
  );
  useEffect(
    function openLinkedAnalysis() {
      if (!linkedSchema) return;
      const preferences = usePreferencesStore.getState();
      if (!preferences.showOssSidePanel) preferences.toggleShowOssSidePanel();
    },
    [linkedSchema]
  );
  const analyzing = !!inspection;
  const result = selectedOperation?.result;
  const target =
    inspection && result ? { schema: result, item: inspection.schema === result ? inspection.item : null } : null;
  const root = enabled && target ? original(target.schema) : null;
  function original(id: number) {
    return oss.operations.find(op => op.operation_type !== OperationType.REPLICA && op.result === id);
  }
  const operations = root ? placementOperations(oss, root.id) : [];
  const ids = Array.from(new Set(operations.flatMap(op => (op.result ? [op.result] : []))));
  const { queries, forms } = useQueries({
    combine: results => ({
      queries: results,
      forms: results.flatMap(q => (q.data && !q.isError ? [q.data.transformed] : []))
    }),
    queries: ids.map(itemID => ({ ...rsformsApi.getRSFormQueryOptions({ itemID }), retry: false }))
  });
  const pending = queries.filter(q => q.isPending || q.isFetching).length;

  const schema = forms.find(form => form.id === root?.result);
  const analysis = schema && root && !pending ? analyzePlacement(oss, root, schema, forms) : null;
  const row = analysis?.rows.find(r => r.item.id === target?.item);
  const [choice, choose] = useState(0);
  const [supplier, focus] = useState<number | null>(null);
  const sources = row?.sources[choice] ?? row?.sources[0] ?? [];
  const needed = new Set(supplier ? [supplier] : []);
  for (const id of needed) for (const parent of analysis?.inputs.get(id) ?? []) needed.add(parent);
  const routes =
    analysis?.routes.filter(
      r => sources.includes(r.op.id) && row?.required.some(c => (!supplier || needed.has(c.id)) && r.copies.has(c.id))
    ) ?? [];
  const paths = new Set<string>();
  for (const { path } of routes) {
    for (let i = 1; i < path.length; i++) {
      const targetOp = operation(path[i - 1]);
      // Only argument edges are drawn. The original-to-replica reference is virtual.
      if (targetOp.operation_type !== OperationType.REPLICA)
        paths.add(operation(path[i]).nodeID + '-' + targetOp.nodeID);
    }
  }
  function select(next: Target | null) {
    if (next && next.schema !== result) {
      const origin = original(next.schema);
      if (!origin) return;
      setSelectedNodes([origin.nodeID]);
      setSelectedEdges([]);
    }
    open(next);
    choose(0);
    focus(null);
  }
  function role(id: number): 'first' | 'source' | 'path' | 'other' | 'current' | undefined {
    if (!root || !row) return;
    if (row.places.includes(id)) return 'first';
    if (root.id === id) return 'current';
    if (routes.some(r => r.op.id === id)) return 'source';
    if (routes.some(r => r.path.includes(id))) return 'path';
    return 'other';
  }
  function operation(id: number) {
    return oss.operationByID.get(id)!;
  }
  return {
    selectedOperation,
    analyzing,
    target,
    select,
    root,
    schema,
    analysis,
    row,
    sources,
    choose,
    choice,
    operation,
    paths,
    role,
    supplier,
    focus,
    pending,
    total: ids.length,
    retry: () =>
      queries.forEach(q => {
        if (q.isError) void q.refetch();
      }),
    failed: queries.some(q => q.isError)
  };
}
export type PlacementState = ReturnType<typeof usePlacement>;
