import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/features/auth/backend/use-auth';

import { usePreferencesStore } from '@/stores/preferences';

import { libraryApi } from './api';

export function usePersonalLibrary() {
  const { user, isAnonymous } = useAuth();
  const adminMode = usePreferencesStore(state => state.adminMode);
  const isAdmin = user.is_staff && adminMode;
  const key = libraryApi.personalKey(user.id);
  const query = useQuery({
    queryKey: [...key, isAdmin],
    queryFn: ({ signal }) => libraryApi.getPersonal(isAdmin, signal),
    enabled: !isAnonymous,
    staleTime: 0,
    refetchOnWindowFocus: true
  });

  return {
    data: isAnonymous ? undefined : query.data,
    loading: !isAnonymous && query.isPending,
    failed: !isAnonymous && query.isError
  };
}

export function useSetFavorite(itemID: number) {
  const { user } = useAuth();
  const adminMode = usePreferencesStore(state => state.adminMode);
  const client = useQueryClient();
  return useMutation({
    mutationFn: (favorite: boolean) => libraryApi.updatePersonal(itemID, { favorite }, user.is_staff && adminMode),
    onSuccess: () => client.invalidateQueries({ queryKey: libraryApi.personalKey(user.id) })
  });
}
