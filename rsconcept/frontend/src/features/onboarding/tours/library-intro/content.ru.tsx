import { HelpTopic } from '@/features/help';

import { IconFilterReset, IconFolderEdit, IconSortAsc, IconSubfolders, IconTable } from '@/components/icons';

import { type TourStepContent } from '../../models/tour';
import { TourHelpLink } from '../shared/tour-help-links';

export const libraryIntroContentRu: Record<string, TourStepContent> = {
  welcome: {
    title: 'Библиотека',
    body: (
      <>
        <p>
          <TourHelpLink text='Библиотека' topic={HelpTopic.UI_LIBRARY} /> — место, где вы просматриваете и открываете
          концептуальные схемы, модели и операционные схемы синтеза (ОСС), хранящиеся в Портале.
        </p>
        <p>Этот короткий тур охватывает папки, поиск и таблицу элементов.</p>
      </>
    )
  },
  folders: {
    title: 'Папки',
    body: (
      <p>
        На узком экране откройте проводник кнопкой слева от заголовка. Щелчок по папке показывает её содержимое.
        Ctrl/Cmd+щелчок копирует путь. Иконки папок показывают, есть ли в папке элементы или вложенные папки.
      </p>
    )
  },
  location: {
    title: 'Текущее расположение',
    body: (
      <p>
        Строка пути показывает текущую папку. Кнопка <IconFolderEdit className='inline-icon' /> редактирует расположение
        и перемещает ваши схемы (если доступно), а <IconSubfolders className='inline-icon' /> включает или скрывает
        элементы из вложенных папок.
      </p>
    )
  },
  search: {
    title: 'Поиск и фильтры',
    body: (
      <>
        <p>
          Выберите «Метаданные» или «Контекстный поиск». Контекстный поиск находит и скрытые схемы из доступных ОСС.
          Уточните результаты по типу, роли или владельцу. Кнопка <IconFilterReset className='inline-icon' /> слева от
          строки поиска очищает запрос и фильтры.
        </p>
        <p>
          Кнопка <IconTable className='inline-icon' /> «Полная таблица» в строке поиска после поля поиска показывает все
          столбцы на узком экране. В контекстном поиске она открывает таблицу с сортировкой. Нажмите ещё раз, чтобы
          вернуться к фрагментам.
        </p>
      </>
    )
  },
  table: {
    title: 'Таблица элементов',
    body: (
      <>
        <p>
          Щелчок по строке открывает элемент. Ctrl/Cmd+щелчок — в новой вкладке. Сортировка — по заголовкам столбцов{' '}
          <IconSortAsc className='inline-icon' />.
        </p>
        <p>
          Метка в начале строки показывает тип материала. После входа можно отметить материал звёздочкой и найти его в
          избранном.
        </p>
      </>
    )
  }
};
