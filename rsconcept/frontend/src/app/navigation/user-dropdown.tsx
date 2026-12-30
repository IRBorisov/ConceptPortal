'use client';

import { useTx } from '@/i18n';

import { useAuth } from '@/features/auth/backend/use-auth';
import { useLogout } from '@/features/auth/backend/use-logout';

import { Dropdown, DropdownButton } from '@/components/dropdown';
import {
  IconAdmin,
  IconAdminOff,
  IconAlert,
  IconDatabase,
  IconDBStructure,
  IconHelp,
  IconHelpOff,
  IconImage,
  IconLogout,
  IconRESTapi,
  IconUser
} from '@/components/icons';
import { usePreferencesStore } from '@/stores/preferences';
import { globalIDs } from '@/utils/constants';

import { urls } from '../urls';

import { useConceptNavigation } from './navigation-context';

interface UserDropdownProps {
  isOpen: boolean;
  hideDropdown: () => void;
}

export function UserDropdown({ isOpen, hideDropdown }: UserDropdownProps) {
  const tx = useTx();
  const router = useConceptNavigation();
  const { user } = useAuth();
  const { logout } = useLogout();

  const showHelp = usePreferencesStore(state => state.showHelp);
  const toggleShowHelp = usePreferencesStore(state => state.toggleShowHelp);
  const adminMode = usePreferencesStore(state => state.adminMode);
  const toggleAdminMode = usePreferencesStore(state => state.toggleAdminMode);

  function navigateProfile(event: React.MouseEvent<Element>) {
    hideDropdown();
    router.push({ path: urls.profile, newTab: event.ctrlKey || event.metaKey });
  }

  function logoutAndRedirect() {
    hideDropdown();
    void logout().then(() => router.push({ path: urls.login, force: true }));
  }

  function gotoAdmin() {
    hideDropdown();
    void logout().then(() => router.push({ path: urls.admin, force: true, newTab: true }));
  }

  function gotoIcons(event: React.MouseEvent<Element>) {
    hideDropdown();
    router.push({ path: urls.icons, newTab: event.ctrlKey || event.metaKey });
  }

  function gotoRestApi() {
    hideDropdown();
    router.push({ path: urls.rest_api, newTab: true });
  }

  function gotoDatabaseSchema(event: React.MouseEvent<Element>) {
    hideDropdown();
    router.push({ path: urls.database_schema, newTab: event.ctrlKey || event.metaKey });
  }

  function gotoSentryTest(event: React.MouseEvent<Element>) {
    hideDropdown();
    router.push({ path: urls.sentry_test, newTab: event.ctrlKey || event.metaKey });
  }

  return (
    <Dropdown id={globalIDs.user_dropdown} className='w-max min-w-[18ch]' stretchLeft margin='mt-1' isOpen={isOpen}>
      <DropdownButton
        text={user.username}
        title={tx('tx.general.user.profile')}
        icon={<IconUser size='1rem' />}
        onClick={navigateProfile}
      />
      <DropdownButton
        text={showHelp ? tx('tx.shell.help.on') : tx('tx.shell.help.off')}
        title={tx('tx.shell.help.toggle.hint')}
        icon={showHelp ? <IconHelp size='1rem' /> : <IconHelpOff size='1rem' />}
        onClick={toggleShowHelp}
      />
      {user.is_staff ? (
        <>
          <div className='px-3 py-1 text-muted-foreground border-t text-nowrap'>{tx('tx.shell.admin.tools')}</div>
          <DropdownButton
            text={adminMode ? tx('tx.shell.admin.on') : tx('tx.shell.admin.off')}
            title={tx('tx.shell.admin.toggle.hint')}
            icon={adminMode ? <IconAdmin size='1rem' /> : <IconAdminOff size='1rem' />}
            onClick={toggleAdminMode}
          />
          <DropdownButton
            text='REST API'
            title={tx('tx.shell.link.restApi.hint')}
            icon={<IconRESTapi size='1rem' />}
            onClick={gotoRestApi}
          />
        </>
      ) : null}
      {user.is_staff ? (
        <DropdownButton
          text={tx('tx.shell.link.database')}
          title={tx('tx.shell.link.database.hint')}
          icon={<IconDatabase size='1rem' />}
          onClick={gotoAdmin}
        />
      ) : null}
      {user?.is_staff ? (
        <DropdownButton
          text={tx('tx.shell.link.icon.plural')}
          title={tx('tx.shell.link.icon.plural.hint')}
          icon={<IconImage size='1rem' />}
          onClick={gotoIcons}
        />
      ) : null}
      {user.is_staff ? (
        <DropdownButton
          text={tx('tx.shell.link.dbStructure.short')}
          title={tx('tx.shell.link.dbStructure.hint')}
          icon={<IconDBStructure size='1rem' />}
          onClick={gotoDatabaseSchema}
        />
      ) : null}
      {user.is_staff ? (
        <DropdownButton
          text={tx('tx.shell.link.sentryTest')}
          title={tx('tx.shell.link.sentryTest.hint')}
          icon={<IconAlert size='1rem' />}
          onClick={gotoSentryTest}
          className='border-b'
        />
      ) : null}
      <DropdownButton
        text={tx('tx.general.logout')}
        title={tx('tx.general.logout.hint')}
        className='font-semibold'
        icon={<IconLogout size='1rem' />}
        onClick={logoutAndRedirect}
      />
    </Dropdown>
  );
}
