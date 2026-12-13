import { HelpTopic } from '@/features/help';

import { IconFilterReset, IconFolderEdit, IconSortAsc, IconSubfolders } from '@/components/icons';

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
      <p>
        Выберите «Метаданные» или «Контекстный поиск». В меню «Фильтр» можно выбрать тип материала, свою роль или
        скрытые материалы. Владельца можно указать отдельно. Кнопка <IconFilterReset className='inline-icon' /> очищает
        запрос и все фильтры и возвращает к полному списку.
      </p>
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
