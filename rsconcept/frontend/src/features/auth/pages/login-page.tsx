'use client';

import { toast } from 'react-toastify';
import { useForm } from '@tanstack/react-form';

import { useTx } from '@/i18n';

import { urls, useConceptNavigation } from '@/app';

import { isAxiosError, isCsrfAxiosFailure } from '@/backend/api-transport';
import { isCsrfMissingClientError } from '@/backend/csrf-token';
import { SubmitButton, TextURL } from '@/components/control';
import { type ErrorData } from '@/components/info-error';
import { TextInput } from '@/components/input';
import { useQueryStrings } from '@/hooks/use-query-strings';
import { usePreferencesStore } from '@/stores/preferences';
import { resources } from '@/utils/constants';
import { rethrowIfStaleBundleError } from '@/utils/stale-bundle-error';

import { type IUserLoginDTO, schemaUserLogin } from '../backend/types';
import { useAuth } from '../backend/use-auth';
import { useLogin } from '../backend/use-login';
import { ExpectedAnonymous } from '../components/expected-anonymous';

export function LoginPage() {
  const tx = useTx();
  const router = useConceptNavigation();
  const query = useQueryStrings();
  const initialName = query.get('username') ?? '';

  const { isAnonymous } = useAuth();
  const { login, isPending, error: serverError, reset: clearServerError } = useLogin();
  const locale = usePreferencesStore(state => state.locale);
  const darkMode = usePreferencesStore(state => state.darkMode);

  const form = useForm({
    defaultValues: { username: initialName, password: '' } satisfies IUserLoginDTO,
    validators: {
      onChange: schemaUserLogin
    },
    onSubmit: async ({ value }) => {
      await login(value).then(() => {
        if (router.canBack()) {
          router.back();
        } else {
          router.push({ path: urls.library, force: true });
        }
      });
    }
  });

  function resetErrors() {
    clearServerError();
    toast.dismiss();
  }

  if (!isAnonymous) {
    return <ExpectedAnonymous />;
  }
  return (
    <form
      className='cc-column w-full max-w-96 mx-auto pt-12 pb-6 px-6'
      onSubmit={event => {
        event.preventDefault();
        event.stopPropagation();
        toast.dismiss();
        void form.handleSubmit();
      }}
      onChange={resetErrors}
    >
      <h1 className='sr-only'>{tx('tx.general.login')}</h1>
      {locale === 'ru' ? (
        <img
          alt={tx('tx.shell.logo.alt')}
          src={!darkMode ? resources.logo : resources.logo_dark}
          className='max-h-10 min-w-10 mb-3'
        />
      ) : (
        <div className='mb-3 flex items-center gap-2'>
          <img alt='' src='/logo_sign.svg' className='h-10 w-10' />
          <span className='font-main text-base font-medium'>{tx('tx.shell.seo.title')}</span>
        </div>
      )}
      <form.Field name='username'>
        {field => (
          <TextInput
            id='username'
            autoComplete='username'
            label={tx('tx.shell.auth.username')}
            autoFocus
            allowEnter
            spellCheck={false}
            value={field.state.value}
            onChange={event => field.handleChange(event.target.value)}
            onBlur={field.handleBlur}
            error={field.state.meta.isTouched ? field.state.meta.errors[0]?.message : undefined}
          />
        )}
      </form.Field>
      <form.Field name='password'>
        {field => (
          <TextInput
            id='password'
            type='password'
            autoComplete='current-password'
            label={tx('tx.general.password')}
            allowEnter
            value={field.state.value}
            onChange={event => field.handleChange(event.target.value)}
            onBlur={field.handleBlur}
            error={field.state.meta.isTouched ? field.state.meta.errors[0]?.message : undefined}
          />
        )}
      </form.Field>

      <SubmitButton text={tx('tx.general.login')} className='self-center w-48 mt-3' loading={isPending} />
      <div className='flex flex-col text-sm'>
        <TextURL text={tx('tx.shell.auth.restore.hint')} href='/restore-password' />
        <TextURL text={tx('tx.shell.signup.hint')} href='/signup' />
      </div>
      {serverError ? <ServerError error={serverError} /> : null}
    </form>
  );
}

// ====== Internals =========
function ServerError({ error }: { error: ErrorData }): React.ReactElement | null {
  const tx = useTx();
  rethrowIfStaleBundleError(error);

  if (isCsrfMissingClientError(error) || (isAxiosError(error) && isCsrfAxiosFailure(error))) {
    return (
      <div role='alert' className='text-sm select-text text-destructive'>
        {tx('tx.shell.error.csrfLost')}
      </div>
    );
  }
  if (isAxiosError(error) && error.response?.status === 400) {
    return (
      <div role='alert' className='text-sm select-text text-destructive'>
        {tx('tx.shell.auth.validation.password')}
      </div>
    );
  }
  throw error as Error;
}
