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

export function HelpLibraryRu() {
  const tx = useTx();
  return (
    <>
      <h1>{tx('tx.lib.library')}</h1>
      <p>
        После входа звёздочка добавляет материал в избранное. В разделе «Недавние» видны последние 30 открытых
        материалов. Оба списка доступны на ваших устройствах.
      </p>
      <ul>
        <li>
          <span className='text-accent-green-foreground'>зеленым </span> выделены{' '}
          <IconOSS size='1rem' className='inline-icon' />{' '}
          <LinkTopic text='операционные схемы' topic={HelpTopic.CC_OSS} />
        </li>
        <li>
          <span className='text-accent-orange-foreground'>оранжевым </span> выделены{' '}
          <IconRSModel size='1rem' className='inline-icon' />{' '}
          <LinkTopic text='концептуальные модели' topic={HelpTopic.CC_RSMODEL} />
        </li>
        <li>
          <kbd>клик</kbd> по строке - переход к редактированию схемы
        </li>
        <li>
          <kbd>{isMac() ? 'Cmd + клик' : 'Ctrl + клик'}</kbd> по строке откроет схему в новой вкладке
        </li>
        <li>
          В меню «Фильтр» выберите тип материала, свою роль или скрытые материалы. Владельца можно выбрать отдельно.
        </li>
        <li>
          <IconFilterReset className='inline-icon' /> слева от строки поиска очищает запрос и сбрасывает фильтры
        </li>
        <li>
          <IconSortAsc className='inline-icon' />
          <IconSortDesc className='inline-icon' /> сортировка по клику на заголовок таблицы
        </li>
        <li>
          <IconDownload className='inline-icon' /> выгрузка таблицы в файл
        </li>
      </ul>

      <h2>{tx('tx.general.search')}</h2>
      <p>
        В контекстном поиске выберите результат, чтобы прочитать фрагмент с совпадением. Нажмите «Открыть» для перехода
        в редактор.
      </p>
      <ul>
        <li>режим «Метаданные» — поиск по сокращению, названию и описанию элемента библиотеки</li>
        <li>
          режим «Контекстный поиск» — поиск по тексту внутри схем, моделей и ОСС: термины, определения, комментарии,
          операции и блоки. Поиск также находит скрытые схемы из ОСС, если вам доступны и схема, и ОСС.
        </li>
        <li>
          <IconText className='inline-icon' /> в строке контекстного поиска позволяет выбрать поля. По умолчанию выбраны
          все поля.
        </li>
      </ul>

      <h2>
        <IconTable className='inline-icon' /> {tx('tx.lib.search.fullTable')}
      </h2>
      <p>
        Кнопка находится справа от переключателя режимов поиска. Она меняет вид результатов и сохраняет запрос и
        фильтры.
      </p>
      <p>
        На узком экране нажмите её, чтобы увидеть сокращение, владельца и дату обновления в отдельных столбцах. Если
        таблица не помещается, прокрутите её по горизонтали. Нажмите ещё раз, чтобы вернуться к компактному виду.
      </p>
      <p>
        На широком экране кнопка появляется, когда контекстный поиск находит совпадения. Нажмите её, чтобы сравнить
        найденные материалы в таблице и отсортировать их, например, по дате обновления. Нажмите ещё раз, чтобы вернуться
        к фрагментам с совпадениями.
      </p>

      <h2>{tx('tx.lib.location.explorer')}</h2>
      <ul>
        <li>
          <kbd>клик</kbd> по папке разворачивает дерево проводника
        </li>
        <li>
          <kbd>клик</kbd> по строке отображает справа схемы в ней
        </li>
        <li>
          <kbd>
            {isMac()
              ? 'Cmd + клик по папке копирует путь в буфер обмена'
              : 'Ctrl + клик по папке копирует путь в буфер обмена'}
          </kbd>
        </li>
        <li>
          <kbd>клик</kbd> по иконке сворачивает/разворачивает вложенные
        </li>
        <li>
          в режиме администратора личные папки (<kbd>U</kbd>) сгруппированы по владельцу; выбор пользователя или его
          папки также фильтрует таблицу по этому владельцу
        </li>
        <li>
          <IconFolderEdit className='inline-icon' /> переименовать выбранную
        </li>
        <li>
          <IconSubfolders className='inline-icon' /> схемы во вложенных папках
        </li>
        <li>
          <IconFolderEmpty className='inline-icon text-foreground' /> папка без схем
        </li>
        <li>
          <IconFolderEmpty className='inline-icon' /> папка с вложенными без схем
        </li>
        <li>
          <IconFolder className='inline-icon' /> папка без вложенных
        </li>
        <li>
          <IconFolderClosed className='inline-icon' /> папка с вложенными и схемами
        </li>
        <li>
          <IconFolderOpened className='inline-icon icon-green' /> развернутая папка
        </li>
      </ul>
    </>
  );
}
