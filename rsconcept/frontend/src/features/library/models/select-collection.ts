import { type LibraryItem } from '@rsconcept/domain/library';

import { type PersonalLibrary } from '../backend/types';
import { type LibraryCollection } from '../stores/library-search';

/** Always intersect account data with the already authorized, filtered list. */
export function selectCollection(items: LibraryItem[], collection: LibraryCollection, personal?: PersonalLibrary) {
  if (collection === 'all') return items;
  if (!personal) return [];
  if (collection === 'favorites') {
    const favorites = new Set(personal.favorites);
    return items.filter(item => favorites.has(item.id));
  }
  const byID = new Map(items.map(item => [item.id, item]));
  return personal.recent.flatMap(id => byID.get(id) ?? []);
}
