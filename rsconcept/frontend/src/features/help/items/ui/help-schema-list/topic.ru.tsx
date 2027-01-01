import { useTx } from '@/i18n';

import { Divider } from '@/components/container';
import {
  IconAlias,
  IconClone,
  IconDestroy,
  IconDownload,
  IconMoveDown,
  IconMoveUp,
  IconNewItem,
  IconOpenList,
  IconOSS,
  IconReset
} from '@/components/icons';

import { InfoCstStatus } from '../../../components/info-cst-status';
import { LinkTopic } from '../../../components/link-topic';
import { HelpTopic } from '../../../models/help-topic';

export function HelpSchemaListRu() {
  const tx = useTx();
  return (
    <>
      <h1>{tx('tx.schema.list')}</h1>
      <p>
        В режиме редактирования несвязной схемы можно выделить одно понятие или два понятия из разных компонент и нажать{' '}
        <b>{tx('tx.link.repair')}</b>. Каждый список содержит понятия своей компоненты. Если компонент больше двух,
        сначала выберите нужные компоненты. После принятия всех решений откройте «{tx('tx.link.preview')}», чтобы
        проверить отношение, вспомогательные понятия и аксиомы. Закройте предпросмотр для возврата к ответам. Для записи
        заполните термин и конвенцию и нажмите «{tx('tx.link.create')}».
      </p>
      <p>
        На любой вкладке откройте «{tx('tx.general.editing')}» → «{tx('tx.link.repair')}». Если нужны только некоторые
        ограничения, задайте их и нажмите «{tx('tx.link.remainingFree')}».
      </p>
      <ul>
        <li>
          <IconAlias className='inline-icon' />
          Конституенты обладают уникальным <LinkTopic text='Именем' topic={HelpTopic.CC_CONSTITUENTA} />
        </li>
        <li>при наведении на имя отображаются атрибуты</li>
        <li>
          пунктирная рамка отмечает <LinkTopic text='наследованные' topic={HelpTopic.CC_OSS} /> конституенты и
          конституенты, порождённые <LinkTopic text='релятивизацией' topic={HelpTopic.CC_RELATIVIZATION} /> в ОСС.
          Удалить их из результата вручную нельзя
        </li>
      </ul>

      <h2>{tx('tx.general.controls')}</h2>
      <ul>
        <li>
          <IconOSS className='inline-icon' /> переход к связанной <LinkTopic text='ОСС' topic={HelpTopic.CC_OSS} />
        </li>
        <li>
          <IconReset className='inline-icon' /> сбросить выделение: <kbd>ESC</kbd>
        </li>
        <li>перетаскивание строки – изменить порядок</li>
        <li>
          <kbd>Ctrl + перетаскивание</kbd> – клонировать с указанием позиции вставки (зелёная метка)
        </li>
        <li>
          <kbd>Клик</kbd> – выделение строки
        </li>
        <li>
          <kbd>Shift + клик</kbd> – расширить выделение
        </li>
        <li>
          <kbd>Alt + клик</kbd> – Редактор
        </li>
        <li>
          <kbd>Двойной клик</kbd> – Редактор
        </li>
        <li>
          <IconMoveUp className='inline-icon' />
          <IconMoveDown className='inline-icon' /> <kbd>Alt + вверх/вниз</kbd> – переместить
        </li>

        <li>
          <IconClone className='inline-icon icon-green' /> клонировать выделенные: <kbd>Alt + V</kbd>
        </li>
        <li>
          <IconNewItem className='inline-icon icon-green' /> новая конституента: <kbd>Alt + `</kbd>
        </li>
        <li>
          <IconOpenList className='inline-icon icon-green' /> быстрое добавление: <kbd>Alt + 1-6,W,E</kbd>
        </li>
        <li>
          <IconDestroy className='inline-icon icon-red' /> удаление выделенных: <kbd>Delete</kbd>
        </li>
        <li>
          <IconDownload className='inline-icon' /> выгрузка таблицы в файл
        </li>
      </ul>

      <Divider margins='my-2' />

      <InfoCstStatus title='Статусы' />
    </>
  );
}
