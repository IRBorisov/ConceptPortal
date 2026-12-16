'use client';

import { useState } from 'react';
import { ReactFlowProvider } from '@xyflow/react';
import { useDebounce } from 'use-debounce';

import { type RSForm } from '@rsconcept/domain/library/rsform';
import { type FlatAST } from '@rsconcept/domain/parsing';

import { HelpTopic } from '@/features/help';
import { DialogTourID } from '@/features/onboarding/tours/editor-tours';

import { ModalView } from '@/components/modal';
import { cn } from '@/components/utils';

import { useRsformDialogsStore } from '../rsform-dialog-store';

import { ASTFlow } from './ast-flow';
import { ShowAstSchemaProvider } from './show-ast-schema-context';

const NODE_POPUP_DELAY = 100;

export interface DlgShowFlatAstProps {
  ast: FlatAST;
  expression: string;
  schema: RSForm;
}

export function DlgShowFlatAst() {
  const { ast, expression, schema } = useRsformDialogsStore(state => state.props as DlgShowFlatAstProps);

  const [hoverID, setHoverID] = useState<number | null>(null);

  const hoverNode = ast.find(node => node.uid === hoverID);
  const [hoverNodeDebounced] = useDebounce(hoverNode, NODE_POPUP_DELAY);

  const [isDragging, setIsDragging] = useState(false);

  return (
    <ModalView
      className='relative w-[calc(100dvw-3rem)] h-[calc(100dvh-3rem)]'
      helpTopic={HelpTopic.UI_FORMULA_TREE}
      tourID={DialogTourID.FORMULA_TREE}
      fullScreen
    >
      <div
        data-tour='ast-expression'
        className={cn(
          'absolute z-pop top-2 right-1/2 translate-x-1/2',
          'w-max max-w-[min(60ch,calc(100%-5rem))] wrap-anywhere',
          'px-2 rounded-2xl',
          'backdrop-blur-xs bg-background/90',
          'font-math text-md text-center'
        )}
      >
        {!hoverNodeDebounced || isDragging ? expression : null}
        {!isDragging && hoverNodeDebounced ? (
          <div key={hoverNodeDebounced.uid}>
            <span>{expression.slice(0, hoverNodeDebounced.from)}</span>
            <span className='bg-selected cc-animate-background starting:bg-background duration-move'>
              {expression.slice(hoverNodeDebounced.from, hoverNodeDebounced.to)}
            </span>
            <span>{expression.slice(hoverNodeDebounced.to)}</span>
          </div>
        ) : null}
      </div>

      <div className='cc-mask-sides h-full w-full' data-tour='ast-canvas'>
        <ReactFlowProvider>
          <ShowAstSchemaProvider schema={schema}>
            <ASTFlow
              data={ast}
              onNodeEnter={node => setHoverID(node.data.uid)}
              onNodeLeave={() => setHoverID(null)}
              onChangeDragging={setIsDragging}
            />
          </ShowAstSchemaProvider>
        </ReactFlowProvider>
      </div>
    </ModalView>
  );
}
