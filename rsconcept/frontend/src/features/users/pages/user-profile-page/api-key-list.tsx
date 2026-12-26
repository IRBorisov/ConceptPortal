import { useTx } from '@/i18n';

import { type ApiKeyDTO } from '@/features/agents';
import { useApiKeys } from '@/features/agents/backend/use-api-keys';
import { useRevokeApiKey } from '@/features/agents/backend/use-revoke-api-key';
import { useAuth } from '@/features/auth/backend/use-auth';

import { Button } from '@/components/control';

import { ProfileTime } from './profile-time';

export function ApiKeyList() {
  const tx = useTx();
  const { keys } = useApiKeys();
  const { user } = useAuth();
  const { revokeKey, isPending } = useRevokeApiKey();

  function handleRevoke(id: number) {
    if (window.confirm(tx('tx.agents.key.revoke.confirm'))) {
      void revokeKey(id);
    }
  }

  function accessLabel({ scopes }: ApiKeyDTO) {
    if (scopes.includes('read')) {
      return scopes.includes('write') ? tx('tx.agents.key.accessLevel.write') : tx('tx.agents.key.accessLevel.read');
    }
    return scopes.includes('write') ? tx('tx.agents.key.scope.write') : tx('tx.agents.key.scope.none');
  }

  return (
    <section>
      <h2 className='mb-2 text-left'>{tx('tx.agents.key.list')}</h2>
      {keys.length === 0 ? (
        <p className='text-sm text-foreground/75'>{tx('tx.agents.key.empty')}</p>
      ) : (
        <ul className='divide-y border-y'>
          {keys.map(key => (
            <li
              key={key.id}
              className='grid max-w-none grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1 py-2 text-sm max-sm:text-base'
            >
              <div className='flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1 select-text'>
                <strong className='text-base font-medium wrap-anywhere'>{key.label}</strong>
                <code className='text-foreground/75'>
                  <span className='sr-only'>{tx('tx.agents.key.prefix')} </span>rcp_{key.prefix}_…
                </code>
                <span>
                  <span className='sr-only'>{tx('tx.agents.key.scopes')} </span>
                  {accessLabel(key)}
                  {user.is_staff && key.unlimited_requests ? ` · ${tx('tx.agents.key.unlimited')}` : ''}
                </span>
              </div>
              <Button
                className='px-2 text-sm max-sm:text-base'
                text={tx('tx.agents.key.revoke')}
                disabled={isPending}
                onClick={() => handleRevoke(key.id)}
              />
              <dl className='col-span-full grid gap-x-3 select-text sm:grid-cols-3 [&_dt]:text-foreground/75 max-sm:[&>div]:flex max-sm:[&>div]:justify-between max-sm:[&>div]:gap-2'>
                <div>
                  <dt>{tx('tx.agents.key.created')}</dt>
                  <dd>
                    <ProfileTime value={key.created_at} />
                  </dd>
                </div>
                <div>
                  <dt>{tx('tx.agents.key.lastUsed')}</dt>
                  <dd>{key.last_used_at ? <ProfileTime value={key.last_used_at} /> : tx('tx.agents.key.neverUsed')}</dd>
                </div>
                <div>
                  <dt>
                    {key.is_active ? (
                      key.expires_at ? (
                        tx('tx.agents.key.expiresAt')
                      ) : (
                        tx('tx.agents.key.expiry')
                      )
                    ) : (
                      <span className='font-medium text-destructive'>{tx('tx.agents.key.expiry.expired')}</span>
                    )}
                  </dt>
                  <dd>{key.expires_at ? <ProfileTime value={key.expires_at} /> : tx('tx.agents.key.expiry.none')}</dd>
                </div>
              </dl>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
