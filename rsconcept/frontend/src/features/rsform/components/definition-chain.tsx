import { useEffect, useRef } from 'react';

import { useTx } from '@/i18n';
import { type Constituenta, type RSForm } from '@rsconcept/domain/library';
import { analyzeDefinition } from '@rsconcept/domain/library/oss-api';

import { ModalView } from '@/components/modal';
import { cn } from '@/components/utils';

import { useRsformDialogsStore } from '../dialogs/rsform-dialog-store';
import { labelCstType } from '../labels';

import { BadgeConstituenta } from './badge-constituenta';

export interface DefinitionChainProps {
  schema: RSForm;
  item: Constituenta;
  trigger: HTMLElement;
}

export function DefinitionChain() {
  const { schema, item, trigger } = useRsformDialogsStore(state => state.props as DefinitionChainProps);
  const list = useRef<HTMLOListElement>(null);
  useEffect(
    function focusList() {
      list.current?.focus();
      return () => trigger.focus({ preventScroll: true });
    },
    [trigger]
  );
  const tx = useTx();
  const { chain, inputs, support } = analyzeDefinition(schema, item);
  return (
    <ModalView
      flush
      header={tx('tx.placement.chain')}
      noFooterButton
      className='w-[min(38rem,calc(100dvw-2rem))] text-sm'
    >
      <ol ref={list} tabIndex={-1} className='divide-y outline-hidden'>
        {[...chain].reverse().map(c => {
          const parents = inputs.get(c.id) ?? [];
          return (
            <li key={c.id} className={cn('flex gap-3 px-4 py-3 items-start', c.id === item.id && 'bg-primary/5')}>
              <BadgeConstituenta value={c} />
              <div className='min-w-0 flex-1 wrap-anywhere'>
                <div className='font-medium'>{c.term_resolved || labelCstType(c.cst_type)}</div>
                {c.definition_formal ? <div className='font-math'>{c.definition_formal}</div> : null}
                {c.typification_manual ? (
                  <div>
                    {tx('tx.rslang.typification')} · <span className='font-math'>{c.typification_manual}</span>
                  </div>
                ) : null}
                {parents.length ? (
                  <div className='text-xs text-muted-foreground mt-1'>
                    {c.alias} ← {parents.map(id => schema.cstByID.get(id)?.alias).join(', ')}
                  </div>
                ) : null}
              </div>
            </li>
          );
        })}
      </ol>
      <div className='flex flex-wrap items-center gap-2 border-t bg-muted/40 px-4 py-3'>
        <span className='text-muted-foreground'>{tx('tx.placement.support')}</span>
        {support.length ? support.map(c => <BadgeConstituenta key={c.id} value={c} />) : '—'}
      </div>
    </ModalView>
  );
}
