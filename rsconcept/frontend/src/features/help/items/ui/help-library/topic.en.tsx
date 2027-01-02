import { useTx } from '@/i18n/use-tx';

import {
  IconDownload,
  IconFilterReset,
  IconFolder,
  IconFolderClosed,
  IconFolderEdit,
  IconFolderEmpty,
  IconFolderOpened,
  IconOSS,
  IconRSModel,
  IconSortAsc,
  IconSortDesc,
  IconSubfolders,
  IconTable,
  IconText
} from '@/components/icons';
import { isMac } from '@/utils/utils';

import { LinkTopic } from '../../../components/link-topic';
import { HelpTopic } from '../../../models/help-topic';

export function HelpLibraryEn() {
  const tx = useTx();
  return (
    <>
      <h1>{tx('tx.lib.library')}</h1>
      <p>
        Sign in to star items. Recently opened shows the last 30 items you opened. Both lists are available across your
        devices.
      </p>
      <ul>
        <li>
          <span className='text-accent-green-foreground'>green </span> highlights{' '}
          <IconOSS size='1rem' className='inline-icon' />{' '}
          <LinkTopic text='operational synthesis schemas' topic={HelpTopic.CC_OSS} />
        </li>
        <li>
          <span className='text-accent-orange-foreground'>orange </span> highlights{' '}
          <IconRSModel size='1rem' className='inline-icon' />{' '}
          <LinkTopic text='conceptual models' topic={HelpTopic.CC_RSMODEL} />
        </li>
        <li>
          <kbd>click</kbd> on a row to open the schema editor
        </li>
        <li>
          <kbd>{isMac() ? 'Cmd + click' : 'Ctrl + click'}</kbd> on a row opens the schema in a new tab
        </li>
        <li>Use Filter to choose an item type, your role or hidden items. You can also filter by owner.</li>
        <li>
          <IconFilterReset className='inline-icon' /> to the left of the search box clears the query and resets the
          filters
        </li>
        <li>
          <IconSortAsc className='inline-icon' />
          <IconSortDesc className='inline-icon' /> sort by clicking a column header
        </li>
        <li>
          <IconDownload className='inline-icon' /> export table to file
        </li>
      </ul>

      <h2>{tx('tx.general.search')}</h2>
      <p>Select a context search result to preview a matching excerpt. Choose Open to go to the editor.</p>
      <ul>
        <li>Metadata mode — search by alias, title, and description of a library item</li>
        <li>
          Context search mode — search inside schemas, models, and OSS: terms, definitions, comments, operations, and
          blocks. Results include hidden schemas linked to an OSS when you have access to both the schema and the OSS.
        </li>
        <li>
          <IconText className='inline-icon' /> in the context search box lets you choose which fields to search. All
          fields are selected by default.
        </li>
      </ul>

      <h2>
        <IconTable className='inline-icon' /> {tx('tx.lib.search.fullTable')}
      </h2>
      <p>
        The button sits on the search row, after the search box. It changes the view and keeps your query and filters.
      </p>
      <p>
        On narrow screens, select it to see the alias, owner and last update in separate columns. Scroll horizontally if
        needed. Select it again to return to the compact view.
      </p>
      <p>
        On wide screens, the button appears when context search finds matches. Select it to compare the matching items
        in a table and sort them by last update, for example. Select it again to return to the matching excerpts.
      </p>

      <h2>{tx('tx.lib.location.explorer')}</h2>
      <ul>
        <li>
          <kbd>click</kbd> on a folder to expand the explorer tree
        </li>
        <li>
          <kbd>click</kbd> on a row to display its schemas on the right
        </li>
        <li>
          <kbd>
            {isMac()
              ? 'Cmd + click on a folder copies its path to the clipboard'
              : 'Ctrl + click on a folder copies its path to the clipboard'}
          </kbd>
        </li>
        <li>
          <kbd>click</kbd> on the icon to collapse/expand nested items
        </li>
        <li>
          in administrator mode, personal folders (<kbd>U</kbd>) are grouped by owner; selecting a user or their folder
          also filters the table by that owner
        </li>
        <li>
          <IconFolderEdit className='inline-icon' /> rename selected folder
        </li>
        <li>
          <IconSubfolders className='inline-icon' /> schemas in nested folders
        </li>
        <li>
          <IconFolderEmpty className='inline-icon text-foreground' /> folder with no schemas
        </li>
        <li>
          <IconFolderEmpty className='inline-icon' /> folder with nested folders but no schemas
        </li>
        <li>
          <IconFolder className='inline-icon' /> folder without nested folders
        </li>
        <li>
          <IconFolderClosed className='inline-icon' /> folder with nested folders and schemas
        </li>
        <li>
          <IconFolderOpened className='inline-icon icon-green' /> expanded folder
        </li>
      </ul>
    </>
  );
}
