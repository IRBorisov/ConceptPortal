'use client';

import { useMemo } from 'react';
import { useForm } from '@tanstack/react-form';
import { useSelector } from '@tanstack/react-store';

import { useTx } from '@/i18n';
import { type Constituenta, type CstType, type RSForm } from '@rsconcept/domain/library';
import { generateAlias, validateNewAlias } from '@rsconcept/domain/library/rsform-api';

import { HelpTopic } from '@/features/help';
import { isManagedConstituenta } from '@/features/rsform/utils/constituent-editing';

import { TextInput } from '@/components/input';
import { ModalForm } from '@/components/modal';
import { withPreventDefault } from '@/utils/utils';

import { schemaUpdateConstituenta, type UpdateConstituentaDTO } from '../backend/types';
import { SelectCstType } from '../components/select-cst-type';

import { useRsformDialogsStore } from './rsform-dialog-store';

export interface DlgRenameCstProps {
  schema: RSForm;
  target: Constituenta;
  onRename: (data: UpdateConstituentaDTO) => void;
}

export function DlgRenameCst() {
  const tx = useTx();
  const { schema, target, onRename } = useRsformDialogsStore(state => state.props as DlgRenameCstProps);
  const defaultValues: UpdateConstituentaDTO = {
    target: target.id,
    item_data: {
      alias: target.alias,
      cst_type: target.cst_type
    }
  };

  const form = useForm({
    defaultValues,
    validators: {
      onChange: schemaUpdateConstituenta
    },
    onSubmit: ({ value }) => onRename(value)
  });

  const values = useSelector(form.store, state => state.values);
  const alias = values.item_data.alias!;
  const cst_type = values.item_data.cst_type!;
  const canSubmit = useMemo(() => {
    const parsed = schemaUpdateConstituenta.safeParse(values).success;
    return parsed && alias !== target.alias && validateNewAlias(alias, cst_type, schema);
  }, [values, alias, cst_type, target.alias, schema]);

  function handleChangeType(newType: CstType) {
    form.setFieldValue('item_data.cst_type', newType);
    form.setFieldValue('item_data.alias', generateAlias(newType, schema));
  }

  return (
    <ModalForm
      header={tx('tx.cst.rename')}
      submitText={tx('tx.general.rename')}
      canSubmit={canSubmit}
      validationHint={canSubmit ? '' : tx('tx.cst.alias.validate')}
      onSubmit={withPreventDefault(() => void form.handleSubmit())}
      className='w-120 py-6 pr-3 pl-6 flex gap-3 justify-center items-center'
      helpTopic={HelpTopic.CC_CONSTITUENTA}
    >
      <SelectCstType
        id='dlg_cst_type' //
        value={cst_type}
        onChange={handleChangeType}
        disabled={isManagedConstituenta(target)}
      />
      <form.Field name='item_data.alias'>
        {field => (
          <TextInput
            id='dlg_cst_alias'
            dense
            label={tx('tx.lib.alias.short')}
            className='w-28'
            value={field.state.value ?? ''}
            onChange={event => field.handleChange(event.target.value)}
            onBlur={field.handleBlur}
            error={field.state.meta.errors[0]?.message}
          />
        )}
      </form.Field>
    </ModalForm>
  );
}
