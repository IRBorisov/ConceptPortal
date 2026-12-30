'use client';

import { useTx } from '@/i18n';

import { useAuth } from '@/features/auth/backend/use-auth';

import { IconLogin, IconUser2 } from '@/components/icons';
import { usePreferencesStore } from '@/stores/preferences';
import { globalIDs } from '@/utils/constants';

import { NavigationButton } from './navigation-button';

interface UserButtonProps {
  ref: React.Ref<HTMLButtonElement>;
  onLogin: () => void;
  onClickUser: () => void;
  isOpen: boolean;
}

export function UserButton({ ref, onLogin, onClickUser, isOpen }: UserButtonProps) {
  const tx = useTx();
  const { user, isAnonymous } = useAuth();
  const adminMode = usePreferencesStore(state => state.adminMode);
  if (isAnonymous) {
    return (
      <NavigationButton
        ref={ref}
        title={tx('tx.general.login.hint')}
        text={tx('tx.general.login')}
        phoneLabel
        icon={<IconLogin size='1.25rem' className='icon-primary' />}
        onClick={onLogin}
      />
    );
  } else {
    return (
      <NavigationButton
        ref={ref}
        title={tx('tx.general.user')}
        text={tx('tx.general.user')}
        phoneLabel
        hideTitle={isOpen}
        aria-haspopup='true'
        aria-expanded={isOpen}
        aria-controls={globalIDs.user_dropdown}
        icon={<IconUser2 size='1.25rem' className={adminMode && user.is_staff ? 'icon-primary' : ''} />}
        onClick={onClickUser}
      />
    );
  }
}
