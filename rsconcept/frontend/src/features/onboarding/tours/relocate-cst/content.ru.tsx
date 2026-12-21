import { HelpTopic } from '@/features/help';
import { IconRelocationUp } from '@/features/oss/components/icon-relocation-up';

import { type TourStepContent } from '../../models/tour';
import { TourHelpLink } from '../shared/tour-help-links';

export const relocateCstContentRu: Record<string, TourStepContent> = {
  overview: {
    title: 'Перенос конституент',
    body: (
      <>
        <p>
          <TourHelpLink text='Перенос' topic={HelpTopic.UI_RELOCATE_CST} /> перемещает собственные конституенты между
          схемами, связанными операцией ОСС.
        </p>
        <p>
          Выберите <b>Исходная схема</b>, переключите <b>Направление перемещения</b>{' '}
          <IconRelocationUp value={true} className='inline-icon' /> /{' '}
          <IconRelocationUp value={false} className='inline-icon' /> (вверх в аргументы или вниз в результат), затем
          укажите <b>Целевая схема</b>.
        </p>
      </>
    )
  },
  selection: {
    title: 'Что можно перенести',
    body: (
      <p>
        После выбора целевой схемы отметьте конституенты без пунктирной рамки и нажмите <b>Переместить</b>.
        Наследованные и порождённые релятивизацией конституенты остаются в исходной схеме.
      </p>
    )
  }
};
