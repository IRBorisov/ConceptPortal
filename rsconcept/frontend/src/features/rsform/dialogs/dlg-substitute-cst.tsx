'use client';

import { useForm } from '@tanstack/react-form';
import { useSelector } from '@tanstack/react-store';

import { useTx } from '@/i18n';
import { type RSForm } from '@rsconcept/domain/library';
import { SubstitutionValidator } from '@rsconcept/domain/library/oss-api';

import { HelpTopic } from '@/features/help';
import { describeSubstitutionError } from '@/features/oss/labels';

import { ErrorField, TextArea } from '@/components/input';
import { ModalForm } from '@/components/modal';

import { schemaSubstitutions, type SubstitutionsDTO } from '../backend/types';
import { PickSubstitutions } from '../components/pick-substitutions';

import { useRsformDialogsStore } from './rsform-dialog-store';

export interface DlgSubstituteCstProps {
  schema: RSForm;
  onSubstitute: (data: SubstitutionsDTO) => void;
}

export function DlgSubstituteCst() {
  const tx = useTx();
  const { onSubstitute, schema } = useRsformDialogsStore(state => state.props as DlgSubstituteCstProps);

  const defaultValues: SubstitutionsDTO = {
    substitutions: []
  };

  const form = useForm({
    defaultValues,
    validators: {
      onChange: schemaSubstitutions
    },
    onSubmit: ({ value }) => onSubstitute(value)
  });

  const values = useSelector(form.store, state => state.values);
  const substitutions = values.substitutions;
  const isValid = schemaSubstitutions.safeParse(values).success;

  const validator = new SubstitutionValidator([schema], substitutions);
  const isCorrect = validator.validate();
  const validationMessages = isCorrect
    ? [tx('tx.substitution.table.validate.success')]
    : validator.errors.map(error => describeSubstitutionError(error));

  return (
    <ModalForm
      header={tx('tx.substitution')}
      submitText={tx('tx.general.execute')}
      canSubmit={isValid && isCorrect}
      validationHint={isValid ? '' : tx('tx.substitution.table.empty')}
      onSubmit={event => {
        event.preventDefault();
        event.stopPropagation();
        void form.handleSubmit();
      }}
      className='w-160 px-6 pb-3'
      helpTopic={HelpTopic.UI_SUBSTITUTIONS}
    >
      <form.Field name='substitutions'>
        {field => (
          <>
            <PickSubstitutions
              allowSelfSubstitution
              allowInheritedOriginals
              value={field.state.value ?? []}
              onChange={field.handleChange}
              rows={6}
              schemas={[schema]}
            />
            <ErrorField className='-mt-6 px-3' error={field.state.meta.errors[0]?.message} />
          </>
        )}
      </form.Field>
      <TextArea
        disabled
        value={validationMessages.join('\n')}
        rows={4}
        className='mt-3'
        areaClassName={isCorrect ? '' : 'border-accent-red-foreground border-2'}
      />
    </ModalForm>
  );
}
