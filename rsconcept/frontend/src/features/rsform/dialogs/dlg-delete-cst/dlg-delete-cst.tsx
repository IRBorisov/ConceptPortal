'use client';

import { type SubmitEvent, useState } from 'react';

import { useTx } from '@/i18n';
import { type RSForm } from '@rsconcept/domain/library';

import { areOwnConstituents } from '@/features/rsform/utils/constituent-editing';

import { Checkbox } from '@/components/input';
import { ModalForm } from '@/components/modal';
import { prefixes } from '@/utils/constants';

import { useRsformDialogsStore } from '../rsform-dialog-store';

import { ListConstituents } from './list-constituents';

export interface DlgDeleteCstProps {
  schema: RSForm;
  selected: number[];
  onDelete: (deleted: number[]) => void;
}

export function DlgDeleteCst() {
  const tx = useTx();
  const { selected, schema, onDelete } = useRsformDialogsStore(state => state.props as DlgDeleteCstProps);

  const [expandOut, setExpandOut] = useState(false);
  const expansion: number[] = schema.graph.expandAllOutputs(selected);
  const canExpand = areOwnConstituents(schema, expansion);
  const hasInherited = selected.some(
    id => schema.inheritance.find(item => item.parent === id),
    [selected, schema.inheritance]
  );

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const deleted = expandOut && canExpand ? selected.concat(expansion) : selected;
    onDelete(deleted);
  }

  return (
    <ModalForm
      header={tx('tx.cst.delete')}
      submitText={tx('tx.general.delete')}
      onSubmit={handleSubmit}
      className='cc-column max-w-[60vw] min-w-120 px-6'
    >
      <ListConstituents
        title={tx('tx.cst.delete.list')}
        list={selected}
        schema={schema}
        prefix={prefixes.cst_delete_list}
      />
      <ListConstituents
        title={tx('tx.cst.dependant.plural')}
        list={expansion}
        schema={schema}
        prefix={prefixes.cst_dependant_list}
      />
      <Checkbox
        label={tx('tx.cst.delete.dependant')}
        className='mb-2'
        disabled={!canExpand}
        value={expandOut && canExpand}
        onChange={value => setExpandOut(value)}
      />
      {hasInherited ? <p className='text-sm clr-text-red'>{tx('tx.cst.delete.warnInherited')}</p> : null}
    </ModalForm>
  );
}
