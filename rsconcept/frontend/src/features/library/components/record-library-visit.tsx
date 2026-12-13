'use client';

import { useEffect, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/features/auth/backend/use-auth';

import { usePreferencesStore } from '@/stores/preferences';

import { libraryApi } from '../backend/api';

/** Mount inside the loaded page, never for a prefetched or embedded schema. */
export function RecordLibraryVisit({ itemID }: { itemID: number }) {
  const { user } = useAuth();
  const adminMode = usePreferencesStore(state => state.adminMode);
  const client = useQueryClient();
  const recorded = useRef<string | null>(null);
  useEffect(
    function recordVisit() {
      const visit = `${user.id}:${itemID}`;
      if (user.id === null || recorded.current === visit) return;
      recorded.current = visit;
      void libraryApi
        .updatePersonal(itemID, { opened: true }, user.is_staff && adminMode)
        .then(() => client.invalidateQueries({ queryKey: libraryApi.personalKey(user.id) }))
        // A direct link may be readable but absent from the user's library.
        .catch(() => undefined);
    },
    [adminMode, client, itemID, user.id, user.is_staff]
  );
  return null;
}
