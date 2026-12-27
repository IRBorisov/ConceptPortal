import { useTx } from '@/i18n';

import { Divider } from '@/components/container';
import {
  IconAnimation,
  IconAnimationOff,
  IconChild,
  IconClone,
  IconConnect,
  IconConsolidation,
  IconCoordinates,
  IconDestroy,
  IconEdit2,
  IconExecute,
  IconFitImage,
  IconGrid,
  IconImage,
  IconLeftOpen,
  IconLineStraight,
  IconLineWave,
  IconNewItem,
  IconNewRSForm,
  IconReference,
  IconReset,
  IconRSForm,
  IconRSFormImported,
  IconRSFormOwned,
  IconSave,
  IconSettings
} from '@/components/icons';

import { LinkTopic } from '../../../components/link-topic';
import { HelpTopic } from '../../../models/help-topic';

export function HelpOssGraphRu() {
  const tx = useTx();
  return (
    <>
      <h1 className='sm:pr-24'>{tx('tx.oss')}</h1>
      <p>
        Выберите операцию с КС. На вкладке «Анализ» можно проверить размещение конституент и связность КС. Инструменты
        графа остаются доступны.
      </p>
      <div className='flex flex-col sm:flex-row'>
        <div className='sm:w-64'>
          <h2>Настройка графа</h2>
          <ul>
            <li>
              <IconReset className='inline-icon' /> Сбросить изменения
            </li>
            <li>
              <IconFitImage className='inline-icon' /> Вписать в экран
            </li>
            <li>
              <IconLeftOpen className='inline-icon' /> Панель содержания
            </li>
            <li>
              <IconImage className='inline-icon' /> Сохранить изображение
            </li>
            <li>
              <IconSettings className='inline-icon' /> Диалог настроек
            </li>

            <li>
              <IconGrid className='inline-icon' /> Отображение сетки
            </li>
            <li>
              <IconLineWave className='inline-icon' />
              <IconLineStraight className='inline-icon' /> Тип линии
            </li>
            <li>
              <IconAnimation className='inline-icon' />
              <IconAnimationOff className='inline-icon' /> Анимация
            </li>
            <li>
              <IconCoordinates className='inline-icon' /> Отображение координат
            </li>
          </ul>
        </div>

        <Divider vertical margins='mx-3 mt-3' className='hidden sm:block' />

        <div className='sm:w-76'>
          <h2>Изменение узлов</h2>
          <ul>
            <li>
              <kbd>Клик</kbd> на операцию – выделение
            </li>
            <li>
              <kbd>Esc</kbd> – сбросить выделение
            </li>
            <li>
              <kbd>Двойной клик</kbd> – переход к связанной <LinkTopic text='КС' topic={HelpTopic.CC_SYSTEM} />
            </li>
            <li>
              <IconNewItem className='inline-icon icon-green' /> Новый узел
            </li>
            <li>
              <IconEdit2 className='inline-icon' /> Редактирование узла
            </li>
            <li>
              <IconDestroy className='inline-icon icon-red' /> <kbd>Delete</kbd> – удалить выбранный
            </li>
          </ul>
        </div>
      </div>

      <Divider margins='my-2' className='hidden sm:block' />

      <div className='flex flex-col-reverse mb-3 sm:flex-row'>
        <div className='sm:w-64'>
          <h2>Общие</h2>
          <ul>
            <li>
              <IconSave className='inline-icon' /> Сохранить положения узлов
            </li>
            <li>
              <IconRSForm className='inline-icon icon-green' /> Статус связанной{' '}
              <LinkTopic text='КС' topic={HelpTopic.CC_SYSTEM} />
            </li>
            <li>
              <IconConsolidation className='inline-icon' />{' '}
              <LinkTopic text='Ромбовидный синтез' topic={HelpTopic.CC_OSS} />
            </li>
            <li>
              <IconRSFormOwned className='inline-icon icon-green' /> Загрузка:{' '}
              <LinkTopic text='собственная' topic={HelpTopic.CC_OSS} /> КС
            </li>
            <li>
              <IconRSFormImported className='inline-icon icon-green' /> Загрузка:{' '}
              <LinkTopic text='внешняя' topic={HelpTopic.CC_OSS} /> КС
            </li>

            <li>
              <kbd>Space</kbd> – перемещение экрана
            </li>
            <li>
              <kbd>Shift</kbd> – расширять границы
            </li>
            <li>
              <kbd>Стрелки</kbd> – выделение
            </li>
          </ul>
        </div>

        <Divider vertical margins='mx-3' className='hidden sm:block' />

        <div className='dense w-76'>
          <h2>Контекстное меню</h2>
          <ul>
            <li>
              <IconNewRSForm className='inline-icon icon-green' /> Создать пустую КС для загрузки
            </li>

            <li>
              <IconConnect className='inline-icon' /> Задать КС для загрузки
            </li>
            <li>
              <IconChild className='inline-icon icon-green' />{' '}
              <LinkTopic text='Перенести конституенты' topic={HelpTopic.UI_RELOCATE_CST} />
            </li>
            <li>
              <IconExecute className='inline-icon icon-green' /> Активировать операцию
            </li>
            <li>
              <IconReference className='inline-icon icon-green' /> Создать реплику
            </li>
            <li>
              <IconClone className='inline-icon icon-green' /> Клонировать КС и загрузить
            </li>
            <li>
              <IconRSForm className='inline-icon' /> Открыть привязанную КС
            </li>
            <li>
              <IconReference className='inline-icon' /> Выделить оригинал реплики
            </li>
          </ul>
        </div>
      </div>
    </>
  );
}
