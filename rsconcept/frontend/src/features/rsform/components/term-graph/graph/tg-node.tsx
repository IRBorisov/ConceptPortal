'use client';

import { Handle, type NodeProps, Position } from '@xyflow/react';

import { cn } from '@/components/utils';
import { useValueTooltipAnchor } from '@/hooks/use-value-tooltip-anchor';
import { APP_COLORS } from '@/styling/colors';

import { colorBgGraphNode } from '../../../colors';
import { describeCstNodeTooltip } from '../../../labels';
import { useTermGraphStore, useTGConnectionStore } from '../../../stores/term-graph';

import { type TGNode } from './tg-models';

const DESCRIPTION_THRESHOLD = 15;
const LABEL_THRESHOLD = 3;

export function TGNodeComponent(node: NodeProps<TGNode>) {
  const filter = useTermGraphStore(state => state.filter);
  const coloring = useTermGraphStore(state => state.coloring);
  const connectionStart = useTGConnectionStore(state => state.start);
  const tooltipAnchor = useValueTooltipAnchor(describeCstNodeTooltip(node.data.cst));
  const isConnecting = connectionStart !== null;

  const label = node.data.cst.alias;
  const description =
    filter.noText && !node.data.component ? '' : node.data.cst.term_resolved || node.data.cst.definition_resolved;

  return (
    <>
      <div
        className={cn(
          'relative h-full w-full pointer-events-auto! border rounded-full',
          !node.data.component && 'cc-fade-in duration-transform delay-move'
        )}
        {...tooltipAnchor}
      >
        {node.data.component ? (
          <span className='absolute z-pop -top-4 -right-2 rounded-full bg-background px-1 text-xs border'>
            {node.data.component}
          </span>
        ) : null}
        {connectionStart !== node.id ? (
          <Handle
            type='target'
            position={Position.Top}
            className='rf-handle rf-handle-target'
            isConnectableStart={false}
          />
        ) : null}
        {!isConnecting ? (
          <Handle
            type='source'
            position={Position.Bottom}
            className={cn('rf-handle rf-handle-source', isConnecting && 'pointer-events-none')}
          />
        ) : null}
        <div
          className={cn(
            'w-full h-full flex items-center justify-center rounded-full rf-node-outline',
            node.data.cst.crucial && 'text-primary',
            node.data.focused && 'border-2 border-selected',
            label.length > LABEL_THRESHOLD ? 'text-[12px]/[16px]' : 'text-[14px]/[20px]'
          )}
          style={{
            backgroundColor: node.selected
              ? APP_COLORS.bgActiveSelection
              : node.data.focused
                ? APP_COLORS.bgDefault
                : colorBgGraphNode(node.data.cst, coloring)
          }}
        >
          <div className='cc-node-label'>{label}</div>
        </div>
      </div>
      {description ? (
        <div
          className={cn(
            node.data.cst.crucial && 'text-primary',
            'mt-[4px] w-[150px] px-[4px] text-center translate-x-[calc(-50%+20px)]',
            'pointer-events-none',
            !node.data.component && 'cc-fade-in duration-transform delay-move',
            description.length > DESCRIPTION_THRESHOLD ? 'text-[10px]/[12px]' : 'text-[12px]/[16px]'
          )}
        >
          <div className='absolute top-0 px-[4px] left-0 text-center w-full line-clamp-3 hover:line-clamp-none'>
            {description}
          </div>
          <div aria-hidden className='line-clamp-3 hover:line-clamp-none cc-text-outline'>
            {description}
          </div>
        </div>
      ) : null}
    </>
  );
}
