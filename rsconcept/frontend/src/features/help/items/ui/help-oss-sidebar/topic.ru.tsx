import { useTx } from '@/i18n';

import {
  IconClone,
  IconDestroy,
  IconEdit,
  IconGenerateNames,
  IconLeftOpen,
  IconMoveDown,
  IconMoveUp,
  IconNewItem,
  IconRSForm,
  IconSortList,
  IconTree,
  IconTypeGraph
} from '@/components/icons';

import { LinkTopic } from '../../../components/link-topic';
import { HelpTopic } from '../../../models/help-topic';

export function HelpOssSidebarRu() {
  const tx = useTx();
  return (
    <>
      <h1>{tx('tx.oss.sidebar.contents')}</h1>
      <p>
        Выберите результат синтеза на графе и откройте вкладку «Анализ». При выборе другой КС на графе список обновится.
        Во время загрузки КС или расчёта нажмите «Отмена», чтобы остановить анализ. Кнопка «Запустить заново» повторит
        проверку для выбранной КС. Фильтр группирует собственные конституенты по результатам анализа. Нажмите на строку,
        чтобы увидеть цепочку определения и место первой выразимости или причину, по которой его нельзя установить.
        Инструменты графа доступны на обеих вкладках. Чтобы изменить конституенту, откройте «Содержание».
      </p>
      <p>
        Наведите указатель на шифр, чтобы посмотреть формулу. Раскройте «Опора и цепочка определения» и выберите
        поставщика для подсветки пути. Нажатие на название КС центрирует граф. Признаки «Поздно» и «Зависит от порядка»
        могут сочетаться, поэтому счётчики фильтров нельзя складывать. «Все КС» означает, что необходим полный синтез.
        Для «Разных копий» нужно различать ветви наследования. Кнопка внизу открывает проверку связности.{' '}
        <LinkTopic text='Определения в тезаурусе' topic={HelpTopic.THESAURUS} />.
      </p>
      <p className='m-0'>
        <IconLeftOpen className='inline-icon' />
        {'\u2009'} Боковая панель операционной схемы позволяет оперативно редактировать содержание{' '}
        <LinkTopic text='Концептуальной схемы' topic={HelpTopic.CC_SYSTEM} />, не переходя к ней напрямую.
      </p>
      <p className='mt-1'>
        Верхняя часть панели позволяет фильтровать список конституент аналогично{' '}
        <LinkTopic text='редактору конституенты' topic={HelpTopic.UI_SCHEMA_EDITOR} />.
      </p>
      <ul>
        <li>
          <IconRSForm className='inline-icon' /> меню редактирования концептуальной схемы
        </li>
        <li>
          <IconSortList className='inline-icon' /> упорядочить конституенты
        </li>
        <li>
          <IconGenerateNames className='inline-icon' /> перенумеровать
        </li>
        <li>
          <IconEdit className='inline-icon' /> редактировать конституенты
        </li>
        <li>
          <IconNewItem className='inline-icon icon-green' /> новая конституента
        </li>
        <li>
          <IconClone className='inline-icon icon-green' /> клонировать конституенту
        </li>
        <li>
          <IconDestroy className='inline-icon icon-red' /> удалить конституенты
        </li>
        <li>
          <IconMoveDown className='inline-icon' />
          <IconMoveUp className='inline-icon' /> перемещение вверх/вниз
        </li>
        <li>
          <IconTree className='inline-icon' />
          {'\u2009'}
          <LinkTopic text='граф термов' topic={HelpTopic.UI_GRAPH_TERM} />
        </li>
        <li>
          <IconTypeGraph className='inline-icon' />
          {'\u2009'}
          <LinkTopic text='граф ступеней' topic={HelpTopic.UI_TYPE_GRAPH} />
        </li>
      </ul>
    </>
  );
}
