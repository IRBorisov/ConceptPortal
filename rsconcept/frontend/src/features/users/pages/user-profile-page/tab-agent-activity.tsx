'use client';

import { useState } from 'react';

import { useTx } from '@/i18n';

import { useAgentLogs } from '@/features/agents/backend/use-agent-logs';

import { MiniButton } from '@/components/control';
import { IconPageFirst, IconPageLast, IconPageLeft, IconPageRight } from '@/components/icons';
import { cn } from '@/components/utils';

import { ProfileTime } from './profile-time';

const PAGE_SIZE = 50;

export function TabAgentActivity() {
  const tx = useTx();
  const [offset, setOffset] = useState(0);
  const { logs, count } = useAgentLogs(offset);

  if (count === 0) {
    return <div className='px-4 py-6 text-sm text-center text-muted-foreground'>{tx('tx.agents.log.empty')}</div>;
  }

  const start = offset + 1;
  const end = Math.min(count, offset + logs.length);
  const pageCount = Math.ceil(count / PAGE_SIZE);
  const pageIndex = Math.floor(offset / PAGE_SIZE);
  const canPrev = offset > 0;
  const canNext = offset + PAGE_SIZE < count;
  const buttonClass = 'flex size-7 items-center justify-center text-foreground focus-outline disabled:opacity-30';
  return (
    <div className='px-4'>
      <div className='flex items-center justify-between text-sm tabular-nums select-none max-sm:text-base'>
        <span className='md:absolute md:top-0 md:left-4 md:leading-7.5'>
          {tx('tx.shell.pagination.range', { start, end, total: count })}
        </span>
        {pageCount > 1 ? (
          <div className='flex items-center md:absolute md:top-0 md:right-4'>
            <MiniButton
              tabIndex={0}
              noPadding
              title={tx('tx.shell.pagination.first')}
              icon={<IconPageFirst size='1.5rem' />}
              className={buttonClass}
              disabled={!canPrev}
              onClick={() => setOffset(0)}
            />
            <MiniButton
              tabIndex={0}
              noPadding
              title={tx('tx.shell.pagination.prev')}
              icon={<IconPageLeft size='1.5rem' />}
              className={buttonClass}
              disabled={!canPrev}
              onClick={() => setOffset(current => Math.max(0, current - PAGE_SIZE))}
            />
            <span className='px-1'>
              {pageIndex + 1}/{pageCount}
            </span>
            <MiniButton
              tabIndex={0}
              noPadding
              title={tx('tx.shell.pagination.next')}
              icon={<IconPageRight size='1.5rem' />}
              className={buttonClass}
              disabled={!canNext}
              onClick={() => setOffset(current => current + PAGE_SIZE)}
            />
            <MiniButton
              tabIndex={0}
              noPadding
              title={tx('tx.shell.pagination.last')}
              icon={<IconPageLast size='1.5rem' />}
              className={buttonClass}
              disabled={!canNext}
              onClick={() => setOffset((pageCount - 1) * PAGE_SIZE)}
            />
          </div>
        ) : null}
      </div>
      <table className='w-full table-fixed border-collapse text-sm max-sm:text-base select-text wrap-anywhere'>
        <thead className='max-md:sr-only'>
          <tr className='border-b text-left [&>th]:py-1 [&>th]:font-medium'>
            <th className='w-26'>{tx('tx.agents.log.time')}</th>
            <th>{tx('tx.agents.log.action')}</th>
            <th>{tx('tx.agents.log.item')}</th>
            <th>{tx('tx.agents.log.key')}</th>
            <th className='w-17'>{tx('tx.agents.log.status')}</th>
            <th className='w-1/4'>{tx('tx.agents.log.summary')}</th>
          </tr>
        </thead>
        <tbody>
          {logs.map(row => (
            <tr
              key={row.id}
              className={cn(
                'border-b align-top md:[&>td]:py-1.5 md:[&>td:not(:last-child)]:pr-2',
                'max-md:grid max-md:grid-cols-[1fr_1fr_auto] max-md:gap-x-2 max-md:gap-y-1 max-md:py-2'
              )}
            >
              <td>
                <ProfileTime value={row.created_at} seconds />
              </td>
              <td className='font-mono'>{row.action}</td>
              <td>
                <span className='md:hidden'>{tx('tx.agents.log.item')}: </span>
                {row.item_id != null ? (
                  <>
                    {row.item_alias || `#${row.item_id}`}
                    {row.item_title ? <span className='block text-foreground/75'>{row.item_title}</span> : null}
                  </>
                ) : (
                  '—'
                )}
              </td>
              <td className='max-md:col-span-2'>
                <span className='md:hidden'>{tx('tx.agents.log.key')}: </span>
                {row.key_label || row.key_prefix ? (
                  <>
                    {row.key_label}
                    {row.key_prefix ? <code className='block text-foreground/75'>rcp_{row.key_prefix}_…</code> : null}
                  </>
                ) : (
                  '—'
                )}
              </td>
              <td
                className={cn(
                  'tabular-nums max-md:col-start-3 max-md:row-start-1',
                  row.status_code >= 400 && 'text-destructive font-medium'
                )}
              >
                {row.status_code}
              </td>
              <td className='max-md:col-span-full'>
                {row.summary || (!row.request_text && '—')}
                {row.request_text ? (
                  <details>
                    <summary className='cursor-pointer text-primary focus-outline'>
                      {tx('tx.agents.log.request')}
                    </summary>
                    <pre className='max-h-40 overflow-auto whitespace-pre-wrap'>{row.request_text}</pre>
                  </details>
                ) : null}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
