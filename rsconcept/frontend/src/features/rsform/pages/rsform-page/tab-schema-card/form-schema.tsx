'use client';

import { useEffect, useEffectEvent, useRef } from 'react';
import { useForm } from '@tanstack/react-form';
import { useSelector } from '@tanstack/react-store';

import { useTx } from '@/i18n';
import { type CurrentVersion, LibraryItemType } from '@rsconcept/domain/library';
import { type RSForm } from '@rsconcept/domain/library/rsform';

import { useConceptNavigation, useRegisterUnsavedSave } from '@/app';
import { HelpTopic } from '@/features/help';
import { BadgeHelp } from '@/features/help/components/badge-help';
import { schemaUpdateLibraryItem, type UpdateLibraryItemDTO } from '@/features/library';
import { useUpdateItem } from '@/features/library/backend/use-update-item';
import { SelectVersion } from '@/features/library/components/select-version';
import { ToolbarItemAccess } from '@/features/library/components/toolbar-item-access';
import { PassportTourID } from '@/features/onboarding/tours/editor-tours';

import { Button, SubmitButton } from '@/components/control';
import { IconReset, IconSave } from '@/components/icons';
import { Label, TextArea, TextInput } from '@/components/input';
import { cn } from '@/components/utils';
import { useModificationStore } from '@/stores/modification';
import { globalIDs } from '@/utils/constants';
import { prepareTooltip } from '@/utils/format';
import { isMac } from '@/utils/utils';

import { useSchemaEdit } from '../schema-edit-context';

import { ToolbarVersioning } from './toolbar-versioning';

interface FormSchemaProps {
  className?: string;
}

function itemDefaults(schema: RSForm): UpdateLibraryItemDTO {
  return {
    id: schema.id,
    item_type: LibraryItemType.RSFORM,
    title: schema.title,
    alias: schema.alias,
    description: schema.description
  };
}

export function FormSchema({ className }: FormSchemaProps) {
  const tx = useTx();
  const router = useConceptNavigation();
  const { updateItem: updateSchema } = useUpdateItem();
  const setIsModified = useModificationStore(state => state.setIsModified);
  const onModifiedEvent = useEffectEvent(setIsModified);
  const { schema, isContentEditable, isProcessing } = useSchemaEdit();

  const form = useForm({
    defaultValues: itemDefaults(schema),
    validators: {
      onChange: schemaUpdateLibraryItem
    },
    onSubmit: async ({ value, formApi }) => {
      await updateSchema(value);
      formApi.reset(value);
    }
  });

  const isDefaultValue = useSelector(form.store, state => state.isDefaultValue);
  useRegisterUnsavedSave(() => form.handleSubmit(), !isDefaultValue);

  const serverBase = useRef({ version: schema.version, values: itemDefaults(schema) });
  const onResetEvent = useEffectEvent(() => {
    const base = serverBase.current;
    const next = itemDefaults(schema);
    serverBase.current = { version: schema.version, values: next };
    // A source refresh may change this result while its passport is being edited.
    const keepDraft =
      base.values.id === next.id && base.version === schema.version && useModificationStore.getState().isModified;
    const draft = form.state.values;
    form.reset(next);
    if (keepDraft) {
      for (const key of ['title', 'alias', 'description'] as const) {
        if (draft[key] !== base.values[key] && draft[key] !== next[key]) {
          form.setFieldValue(key, draft[key]);
        }
      }
    }
  });

  useEffect(
    function resetFormOnSchemaChange() {
      onResetEvent();
    },
    [schema]
  );

  useEffect(
    function syncGlobalModified() {
      onModifiedEvent(!isDefaultValue);
    },
    [isDefaultValue]
  );

  function handleSelectVersion(version: CurrentVersion) {
    router.gotoRSForm(schema.id, version === 'latest' ? undefined : version);
  }

  function handleResetChanges() {
    form.reset(itemDefaults(schema));
  }

  return (
    <form
      id={globalIDs.library_item_editor}
      className={cn('flex flex-col pt-1', className)}
      onSubmit={event => {
        event.preventDefault();
        event.stopPropagation();
        void form.handleSubmit().catch(() => {
          // MutationErrors displays the rejected save.
        });
      }}
      data-tour='passport-form'
    >
      <div className='mb-2 flex items-center gap-2'>
        <h1 className='min-w-0 wrap-anywhere select-none'>{schema.title || tx('tx.schema')}</h1>
        <BadgeHelp topic={HelpTopic.UI_SCHEMA_CARD} tourID={PassportTourID.SCHEMA} offset={4} className='shrink-0' />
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
            disabled={!isContentEditable}
          />
        )}
      </form.Field>
      <div className='flex justify-between gap-3 mb-3'>
        <form.Field name='alias'>
          {field => (
            <TextInput
              id='schema_alias'
              label={tx('tx.lib.alias')}
              className='w-full min-w-0 sm:w-64'
              value={field.state.value}
              onChange={event => field.handleChange(event.target.value)}
              onBlur={field.handleBlur}
              error={field.state.meta.errors[0]?.message}
              disabled={!isContentEditable}
            />
          )}
        </form.Field>
        <div className='relative flex flex-col gap-2' data-tour='passport-versions'>
          <ToolbarVersioning className='absolute -top-1 right-2' blockReload={schema.oss.length > 0} />

          <Label text={tx('tx.lib.version')} className='select-none w-fit' />
          <SelectVersion
            disabled={!isContentEditable && schema.versions.length === 0}
            id='schema_version'
            className='select-none'
            value={schema.version}
            items={schema.versions}
            onChange={handleSelectVersion}
          />
        </div>
      </div>

      <div className='relative'>
        <ToolbarItemAccess
          className='absolute -top-1.5 right-2'
          schema={schema}
          isProduced={schema.is_produced}
          formDirty={!isDefaultValue}
        />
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
              disabled={!isContentEditable || isProcessing}
            />
          )}
        </form.Field>
      </div>
      {isContentEditable || !isDefaultValue ? (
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
            icon={<IconReset size='1.25rem' />}
            onClick={handleResetChanges}
            disabled={isDefaultValue || isProcessing}
          />
        </div>
      ) : null}
    </form>
  );
}
