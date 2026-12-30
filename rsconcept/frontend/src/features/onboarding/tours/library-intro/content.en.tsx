import { HelpTopic } from '@/features/help';

import { IconFilterReset, IconFolderEdit, IconSortAsc, IconSubfolders, IconTable } from '@/components/icons';

import { type TourStepContent } from '../../models/tour';
import { TourHelpLink } from '../shared/tour-help-links';

export const libraryIntroContentEn: Record<string, TourStepContent> = {
  welcome: {
    title: 'Library',
    body: (
      <>
        <p>
          The <TourHelpLink text='library' topic={HelpTopic.UI_LIBRARY} /> is where you browse and open conceptual
          schemas, models, and operational synthesis schemas (OSS) stored in the Portal.
        </p>
        <p>This short tour covers folders, search, and the items table.</p>
      </>
    )
  },
  folders: {
    title: 'Folders',
    body: (
      <p>
        On small screens, use the button beside the title to open the explorer. Click a folder to see its items.
        Ctrl/Cmd-click a folder to copy its path. Folder icons show whether a folder has items or nested folders.
      </p>
    )
  },
  location: {
    title: 'Current location',
    body: (
      <p>
        The path bar shows the current folder. Use <IconFolderEdit className='inline-icon' /> to edit the location and
        move your schemas (when allowed) and <IconSubfolders className='inline-icon' /> to include or hide items from
        nested folders.
      </p>
    )
  },
  search: {
    title: 'Search and filters',
    body: (
      <>
        <p>
          Choose Metadata or Context search. Context search also finds hidden schemas in OSS you can access. Filter by
          type, role or owner. The <IconFilterReset className='inline-icon' /> button to the left of the search box
          clears the query and filters.
        </p>
        <p>
          <IconTable className='inline-icon' /> Full table, on the search row after the search box, shows all columns on
          narrow screens. In context search it replaces matching excerpts with a sortable table. Select it again to go
          back.
        </p>
      </>
    )
  },
  table: {
    title: 'Items table',
    body: (
      <>
        <p>
          Click a row to open an item. Ctrl/Cmd-click opens it in a new tab. Sort with{' '}
          <IconSortAsc className='inline-icon' /> column headers.
        </p>
        <p>The badge at the start of each row shows the item type. Sign in to star items and find them in Favorites.</p>
      </>
    )
  }
};
