import { type LibraryItem, LibraryItemType } from '@rsconcept/domain/library';

import { useConceptNavigation } from '@/app';

export function useOpenLibraryItem() {
  const router = useConceptNavigation();
  return function openItem(item: LibraryItem, event: React.MouseEvent<Element>) {
    if (window.getSelection()?.toString()) return;
    const newTab = event.ctrlKey || event.metaKey;
    switch (item.item_type) {
      case LibraryItemType.RSFORM:
        router.gotoRSForm(item.id, undefined, newTab);
        break;
      case LibraryItemType.OSS:
        router.gotoOss(item.id, newTab);
        break;
      case LibraryItemType.RSMODEL:
        router.gotoRSModel(item.id, newTab);
        break;
    }
  };
}
