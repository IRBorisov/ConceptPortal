'use client';

import { useState } from 'react';
import { toast } from 'react-toastify';
import { useForm } from '@tanstack/react-form';

import { useTx } from '@/i18n';

import { type ApiKeyCreatedDTO, type ApiKeyScope } from '@/features/agents';
import { schemaApiKeyScope, schemaCreateApiKey } from '@/features/agents/backend/types';
import { useCreateApiKey } from '@/features/agents/backend/use-create-api-key';
import { useAuth } from '@/features/auth/backend/use-auth';

import { Tooltip } from '@/components/container';
import { Button, SubmitButton } from '@/components/control';
import { IconHelp } from '@/components/icons';
import { Checkbox, Label, TextInput } from '@/components/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/input/select';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';

import { ApiKeyList } from './api-key-list';

const schemaKeyForm = schemaCreateApiKey.pick({ label: true }).extend({ accessLevel: schemaApiKeyScope });
const initialValues: { label: string; accessLevel: ApiKeyScope } = { label: '', accessLevel: 'read' };
const scopesByAccessLevel: Record<ApiKeyScope, ApiKeyScope[]> = {
  read: ['read'],
  write: ['read', 'write']
};

export function TabApiKeys() {
  const tx = useTx();
  const { user } = useAuth();
  const [unlimited, setUnlimited] = useState(false);
  const { createKey, isPending } = useCreateApiKey();
  const [createdSecret, setCreatedSecret] = useState<ApiKeyCreatedDTO | null>(null);
  const [accessHelp, setAccessHelp] = useState<'idle' | 'open' | 'dismissed'>('idle');
  const accessHelpLabel = tx('tx.agents.key.accessLevel.help');
  const accessHelpContent = (
    <>
      <p>{tx('tx.agents.key.scopes.hint')}</p>
      <p className='mt-2'>{tx('tx.agents.key.limits')}</p>
    </>
  );

  const [expiryDays, setExpiryDays] = useState('90');
  const accessLevels = [
    { value: 'read', label: tx('tx.agents.key.accessLevel.read') },
    { value: 'write', label: tx('tx.agents.key.accessLevel.write') }
  ] satisfies { value: ApiKeyScope; label: string }[];
  const expiryOptions = [
    ...[7, 30, 90].map(days => ({ value: String(days), label: tx('tx.agents.key.expiry.days', { days }) })),
    { value: 'never', label: tx('tx.agents.key.expiry.none') }
  ];

  const form = useForm({
    defaultValues: initialValues,
    validators: { onChange: schemaKeyForm },
    onSubmit: async ({ value: { label, accessLevel }, formApi }) => {
      const expires_at =
        expiryDays === 'never' ? null : new Date(Date.now() + Number(expiryDays) * 86400000).toISOString();
      const created = await createKey({
        label,
        scopes: scopesByAccessLevel[accessLevel],
        expires_at,
        ...(user.is_staff && unlimited ? { unlimited_requests: true } : {})
      });
      setUnlimited(false);
      setCreatedSecret(created);
      formApi.reset(initialValues);
    }
  });

  function handleCopy(secret: string) {
    void navigator.clipboard.writeText(secret).then(
      () => toast.success(tx('tx.general.copy.toClipboard.success')),
      () => toast.error(tx('tx.general.copy.toClipboard.fail'))
    );
  }

  return (
    <div className='cc-column mx-auto mt-2 max-w-3xl gap-5 px-4'>
      <form
        className='grid items-start gap-x-6 gap-y-2 md:grid-cols-[1fr_1.15fr] max-md:mx-auto max-md:w-full max-md:max-w-md'
        onSubmit={event => {
          event.preventDefault();
          event.stopPropagation();
          void form.handleSubmit();
        }}
      >
        <form.Field name='label'>
          {field => (
            <TextInput
              id='api_key_label'
              dense
              allowEnter
              className='min-w-0 [&_label]:w-36 [&_label]:shrink-0'
              label={tx('tx.agents.key.label')}
              value={field.state.value}
              onChange={event => field.handleChange(event.target.value)}
              onBlur={field.handleBlur}
              error={field.state.meta.errors[0]?.message}
            />
          )}
        </form.Field>
        <form.Field name='accessLevel'>
          {field => (
            <div className='flex items-center gap-3'>
              <div className='flex w-36 shrink-0 items-center gap-1'>
                <Label htmlFor='api_key_access_level' text={tx('tx.agents.key.accessLevel')} />
                <Popover open={accessHelp === 'open'} onOpenChange={open => setAccessHelp(open ? 'open' : 'dismissed')}>
                  <PopoverTrigger
                    id='api_key_access_help'
                    tabIndex={-1}
                    onBlur={() => {
                      if (accessHelp === 'dismissed') setAccessHelp('idle');
                    }}
                    type='button'
                    className='focus-outline cursor-pointer text-foreground/75 hover:text-foreground'
                    aria-label={accessHelpLabel}
                  >
                    <IconHelp size='1rem' aria-hidden='true' />
                  </PopoverTrigger>
                  <PopoverContent
                    align='start'
                    aria-label={accessHelpLabel}
                    className='max-h-(--available-height) overflow-y-auto rounded-lg text-sm'
                  >
                    {accessHelpContent}
                  </PopoverContent>
                </Popover>
              </div>
              <KeySelect
                id='api_key_access_level'
                items={accessLevels}
                value={field.state.value}
                onChange={field.handleChange}
                onBlur={field.handleBlur}
              />
            </div>
          )}
        </form.Field>
        {accessHelp !== 'open' && (
          <Tooltip
            id='api_key_access_help_tooltip'
            anchorSelect='#api_key_access_help'
            className='max-w-xs'
            clickable
            openEvents={{ mouseover: true, focus: accessHelp === 'idle' }}
            globalCloseEvents={{ escape: true }}
          >
            {accessHelpContent}
          </Tooltip>
        )}
        <div className='flex items-center gap-3'>
          <Label className='w-36 shrink-0' htmlFor='api_key_expiry' text={tx('tx.agents.key.expiry')} />
          <KeySelect id='api_key_expiry' items={expiryOptions} value={expiryDays} onChange={setExpiryDays} />
        </div>
        <div className='flex flex-wrap items-center gap-2'>
          {user.is_staff ? (
            <Checkbox
              role='checkbox'
              aria-checked={unlimited}
              label={tx('tx.agents.key.unlimited')}
              value={unlimited}
              onChange={setUnlimited}
            />
          ) : null}
          <SubmitButton
            className='ml-auto h-9 text-sm max-sm:text-base'
            text={tx('tx.agents.key.create')}
            loading={isPending}
          />
        </div>
      </form>

      {createdSecret ? (
        <div className='rounded border border-primary/40 bg-secondary px-4 py-3 cc-column gap-2'>
          <div className='font-semibold'>{tx('tx.agents.key.secret.title')}</div>
          <p className='text-sm text-foreground/80'>{tx('tx.agents.key.secret.hint')}</p>
          <code className='block break-all rounded bg-background px-2 py-2 text-sm select-all'>
            {createdSecret.secret}
          </code>
          <div className='flex flex-wrap gap-2'>
            <Button text={tx('tx.agents.key.secret.copy')} onClick={() => handleCopy(createdSecret.secret)} />
            <Button text={tx('tx.general.close')} onClick={() => setCreatedSecret(null)} />
          </div>
        </div>
      ) : null}

      <ApiKeyList />
    </div>
  );
}

interface KeySelectProps<T extends string> {
  id: string;
  items: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  onBlur?: () => void;
}

function KeySelect<T extends string>({ id, items, value, onChange, onBlur }: KeySelectProps<T>) {
  return (
    <Select
      modal={false}
      items={items}
      value={value}
      onValueChange={next => {
        if (next !== null) onChange(next);
      }}
    >
      <SelectTrigger id={id} className='min-w-0 flex-1' onBlur={onBlur}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {items.map(item => (
          <SelectItem key={item.value} value={item.value}>
            {item.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
