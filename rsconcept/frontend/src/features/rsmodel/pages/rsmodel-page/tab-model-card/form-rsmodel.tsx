'use client';

import { useEffect, useEffectEvent } from 'react';
import { useForm } from '@tanstack/react-form';
import { useSelector } from '@tanstack/react-store';

import { useTx } from '@/i18n';
import { LibraryItemType, type RSModel } from '@rsconcept/domain/library';

import { useConceptNavigation, useRegisterUnsavedSave } from '@/app';
import { buildModelToSchemaQuery } from '@/app/navigation/cross-rs-query';
import { HelpTopic } from '@/features/help';
import { BadgeHelp } from '@/features/help/components/badge-help';
import { schemaUpdateLibraryItem, type UpdateLibraryItemDTO } from '@/features/library';
import { useUpdateItem } from '@/features/library/backend/use-update-item';
import { ToolbarItemAccess } from '@/features/library/components/toolbar-item-access';
import { PassportTourID } from '@/features/onboarding/tours/editor-tours';
import { useSchemaEdit } from '@/features/rsform/pages/rsform-page/schema-edit-context';

import { Button, SubmitButton } from '@/components/control';
import { IconReset, IconRSForm, IconSave } from '@/components/icons';
import { TextArea, TextInput } from '@/components/input';
import { cn } from '@/components/utils';
import { ValueIcon } from '@/components/view';
import { useModificationStore } from '@/stores/modification';
import { globalIDs } from '@/utils/constants';
import { prepareTooltip } from '@/utils/format';
import { isMac } from '@/utils/utils';

import { useModelEdit } from '../model-edit-context';

interface FormRSModelProps {
  className?: string;
}

function modelDefaults(model: RSModel): UpdateLibraryItemDTO {
  return {
    id: model.id,
    item_type: LibraryItemType.RSMODEL,
    title: model.title,
    alias: model.alias,
    description: model.description
  };
}

export function FormRSModel({ className }: FormRSModelProps) {
  const tx = useTx();
  const router = useConceptNavigation();
  const { updateItem } = useUpdateItem();
  const setIsModified = useModificationStore(state => state.setIsModified);
  const onModifiedEvent = useEffectEvent(setIsModified);
  const { model, isMutable } = useModelEdit();
  const { schema, isProcessing } = useSchemaEdit();

  const form = useForm({
    defaultValues: modelDefaults(model),
    validators: {
      onChange: schemaUpdateLibraryItem
    },
    onSubmit: async ({ value, formApi }) => {
      await updateItem(value);
      formApi.reset(value);
    }
  });

  const isDefaultValue = useSelector(form.store, state => state.isDefaultValue);
  useRegisterUnsavedSave(() => form.handleSubmit(), !isDefaultValue);

  const onResetEvent = useEffectEvent((next: UpdateLibraryItemDTO) => {
    form.reset(next);
  });

  useEffect(
    function resetFormOnModelChange() {
      onResetEvent(modelDefaults(model));
    },
    [model]
  );

  useEffect(
    function syncGlobalModified() {
      onModifiedEvent(!isDefaultValue);
    },
    [isDefaultValue]
  );

  function handleNavigateSchema() {
    router.gotoRSForm(model.schema, undefined, undefined, buildModelToSchemaQuery());
  }

  function handleResetChanges() {
    form.reset(modelDefaults(model));
  }

  return (
    <form
      id={globalIDs.library_item_editor}
      className={cn('flex flex-col pt-1', className)}
      onSubmit={event => {
        event.preventDefault();
        event.stopPropagation();
        void form.handleSubmit();
      }}
      data-tour='passport-form'
    >
      <div className='mb-2 flex items-center gap-2'>
        <h1 className='min-w-0 wrap-anywhere select-none'>{model.title || tx('tx.model')}</h1>
        <BadgeHelp topic={HelpTopic.UI_MODEL_CARD} tourID={PassportTourID.MODEL} offset={4} className='shrink-0' />
      </div>
      <form.Field name='title'>
        {field => (
          <TextInput
            id='schema_title'
            aria-label={tx('tx.lib.title')}
            placeholder={tx('tx.lib.title')}
            className='mb-3'
            value={field.state.value}
            onChange={event => field.handleChange(event.target.value)}
            onBlur={field.handleBlur}
            error={field.state.meta.errors[0]?.message}
            disabled={!isMutable}
          />
        )}
      </form.Field>
      <div className='flex justify-between gap-3 mb-3 items-center'>
        <form.Field name='alias'>
          {field => (
            <TextInput
              id='schema_alias'
              label={tx('tx.lib.alias')}
              className='w-64'
              value={field.state.value}
              onChange={event => field.handleChange(event.target.value)}
              onBlur={field.handleBlur}
              error={field.state.meta.errors[0]?.message}
              disabled={!isMutable}
            />
          )}
        </form.Field>
        <ToolbarItemAccess className='mt-6 mr-2' schema={model} isProduced={false} formDirty={!isDefaultValue} />
      </div>

      <form.Field name='description'>
        {field => (
          <TextArea
            id='schema_comment'
            label={tx('tx.lib.description')}
            placeholder={tx('tx.lib.description.hint')}
            rows={5}
            value={field.state.value}
            onChange={event => field.handleChange(event.target.value)}
            onBlur={field.handleBlur}
            error={field.state.meta.errors[0]?.message}
            disabled={!isMutable || isProcessing}
          />
        )}
      </form.Field>
      {isMutable || !isDefaultValue ? (
        <div className='w-full mt-4 flex justify-between gap-3'>
          <SubmitButton
            text={tx('tx.general.changes.save')}
            title={prepareTooltip(tx('tx.general.changes.save'), isMac() ? 'Cmd + S' : 'Ctrl + S')}
            loading={isProcessing}
            icon={<IconSave size='1.25rem' />}
            disabled={isDefaultValue}
          />
          <Button
            text={tx('tx.general.changes.reset')}
            title={tx('tx.general.changes.reset')}
            icon={<IconReset size='1.25rem' className='icon-primary' />}
            onClick={handleResetChanges}
            disabled={isDefaultValue || isProcessing}
          />
        </div>
      ) : null}

      <div data-tour='passport-schema-link'>
        <ValueIcon
          className='mt-3 -mb-1'
          icon={<IconRSForm size='1.25rem' className='icon-primary' />}
          value={schema.alias}
          title={tx('tx.schema')}
          onClick={handleNavigateSchema}
          disabled={false}
        />
      </div>
    </form>
  );
}
