import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/features/auth/backend/use-auth';

import { usePreferencesStore } from '@/stores/preferences';

import { libraryApi } from './api';
import { type PersonalLibrary } from './types';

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
  const isAdmin = user.is_staff && adminMode;
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (favorite: boolean) => {
      await libraryApi.updatePersonal(itemID, { favorite }, isAdmin);
      return { key: libraryApi.personalKey(user.id), isAdmin, itemID };
    },
    onSuccess: async (saved, favorite) => {
      const queryKey = [...saved.key, saved.isAdmin];
      await client.cancelQueries({ queryKey });
      client.setQueryData<PersonalLibrary>(queryKey, previous => {
        if (!previous || previous.favorites.includes(saved.itemID) === favorite) return previous;
        const favorites = favorite
          ? [...previous.favorites, saved.itemID]
          : previous.favorites.filter(id => id !== saved.itemID);
        return { ...previous, favorites };
      });
      await client.invalidateQueries({ queryKey: saved.key });
    }
  });
}
