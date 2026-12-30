import { globalTx } from '@/i18n';

import { useUsers } from './use-users';

export function useLabelUser() {
  const { users } = useUsers();

  function getUserLabel(userID: number | null, distinguishAnonymous = false): string {
    const user = users.find(({ id }) => id === userID);
    if (!user || userID === null) {
      return userID ? anonymousUserLabel(userID, distinguishAnonymous) : globalTx('tx.general.none');
    }
    const hasFirstName = user.first_name !== '';
    const hasLastName = user.last_name !== '';
    if (hasFirstName || hasLastName) {
      if (!hasLastName) {
        return user.first_name;
      }
      if (!hasFirstName) {
        return user.last_name;
      }
      return user.last_name + ' ' + user.first_name;
    }
    return anonymousUserLabel(user.id, distinguishAnonymous);
  }
  return getUserLabel;
}

function anonymousUserLabel(userID: number, distinguishAnonymous: boolean): string {
  const label = globalTx('tx.general.user.anonymous');
  return distinguishAnonymous ? `${label} ${userID}` : label;
}
