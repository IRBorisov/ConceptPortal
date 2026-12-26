import { useIntl } from 'react-intl';

export function ProfileTime({ value, seconds = false }: { value: string; seconds?: boolean }) {
  const intl = useIntl();
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return (
    <time dateTime={value} className='tabular-nums' title={date.toLocaleString(intl.locale)}>
      {intl.formatDate(date, { dateStyle: 'short', timeStyle: seconds ? 'medium' : 'short' })}
    </time>
  );
}
