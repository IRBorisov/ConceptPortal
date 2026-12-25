import { useTx } from '@/i18n';

import {
  IconConsolidation,
  IconDownload,
  IconExecute,
  IconOSS,
  IconRSFormImported,
  IconRSFormOwned,
  IconSynthesis
} from '@/components/icons';

import { LinkTopic } from '../../../components/link-topic';
import { HelpTopic } from '../../../models/help-topic';

export function HelpConceptOSSRu() {
  const tx = useTx();
  return (
    <>
      <h1>{tx('tx.oss')}</h1>
      <p>
        Работа со сложными предметными областями требует многократного{' '}
        <LinkTopic text='синтеза' topic={HelpTopic.CC_SYNTHESIS} /> для построения целевых понятий. Последовательность
        синтезов задается с помощью{' '}
        <span className='text-nowrap'>
          <IconOSS className='inline-icon' /> <b>Операционной схемы синтеза (ОСС)</b>
        </span>{' '}
        и отображается в форме <LinkTopic text='Графа синтеза' topic={HelpTopic.UI_OSS_GRAPH} />.
      </p>
      <p>
        Базовыми операциями ОСС являются <IconDownload size='1rem' className='inline-icon' /> загрузка и{' '}
        <IconSynthesis size='1rem' className='inline-icon' /> синтез. Схема может быть загружена из другой локации{' '}
        <span className='text-nowrap'>
          (<IconRSFormImported size='1rem' className='inline-icon' />
          <b>внешняя КС</b>)
        </span>{' '}
        или создана в ОСС{' '}
        <span className='text-nowrap'>
          (<IconRSFormOwned size='1rem' className='inline-icon' />
          <b>собственная КС</b>)
        </span>
        . Загрузка схем, полученных синтезом в других ОСС не допускается. Также запрещена повторная загрузка той же КС в
        рамках одной ОСС.
      </p>
      <p>
        При изменении расположения или владельца ОСС соответствующие атрибуты изменяются у собственных КС. Также при
        удалении ОСС удаляются и все собственные КС. При удалении операции, собственная КС отвязывается от ОСС и
        становится свободной КС.
      </p>
      <p>
        Операция синтеза в рамках ОСС задаются набором операций-аргументов и <b>таблицей отождествлений</b> понятий из
        КС, привязанных к выбранным аргументам. Таким образом{' '}
        <LinkTopic text='конституенты' topic={HelpTopic.CC_CONSTITUENTA} /> в каждой КС разделяются на исходные и
        наследованные. При формировании таблицы отождествлений пользователю предлагается синтезировать производные
        понятия, выражения которых совпадают после проведения заданных отождествлений.
      </p>
      <p>
        После задания аргументов и таблицы отождествления необходимо единожды{' '}
        <span className='text-nowrap'>
          <IconExecute className='inline-icon icon-green' /> активировать Синтез
        </span>
        , чтобы выполнить операцию и активировать{' '}
        <LinkTopic text='сквозные изменения' topic={HelpTopic.CC_PROPAGATION} />.
      </p>
      <p>
        <span className='text-nowrap'>
          <IconConsolidation className='inline-icon' /> <b>Ромбовидным синтезом</b>
        </span>{' '}
        называется операция, где используются КС, имеющие общих предков. При таком синтезе могут возникать дубликаты и
        неоднозначности в результате. Необходимо внимательно формировать таблицу отождествлений, добавляя дублирующиеся
        понятия из синтезируемых схем. Отождествления можно задать позже из терминальной КС. Если оба наследованных
        понятия пришли по одной ветви из одной исходной КС, отождествление выполняется в этой исходной КС. Дубликаты,
        которые впервые встречаются вместе в ромбе, попадают в таблицу этой операции.
      </p>
      <h2 id='relativization'>{tx('tx.oss.relativization')}</h2>
      <p>
        Операция <LinkTopic text='релятивизации' topic={HelpTopic.CC_RELATIVIZATION} /> получает одну исходную КС и
        строит результат по контекстам. Правки источника запускают пересчёт. Результат можно передать в следующий
        синтез, а исходную КС и параметры операции можно посмотреть в{' '}
        <LinkTopic text='паспорте ОСС' topic={HelpTopic.UI_OSS_CARD} />.
      </p>
    </>
  );
}
