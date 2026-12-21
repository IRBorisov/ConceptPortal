'use client';

import { FormattedMessage } from 'react-intl';

interface SelectionStatusProps {
  selected: number;
  total: number;
  messageId?: 'tx.general.selection.status' | 'tx.termGraph.hidden.status';
}

export function SelectionStatus({ selected, total, messageId = 'tx.general.selection.status' }: SelectionStatusProps) {
  // Reserve enough digits for "select all" so the text after the count stays put.
  const count = (
    <span className='inline-block text-center' style={{ minWidth: `${String(total).length}ch` }}>
      {selected}
    </span>
  );
  return (
    <span className='whitespace-nowrap tabular-nums'>
      <FormattedMessage id={messageId} values={{ selected: count, total }} />
    </span>
  );
}
