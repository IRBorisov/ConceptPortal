import { CstClass } from '@rsconcept/domain/library';

import { colorBgCstClass } from '@/features/rsform/colors';
import { describeCstClass, labelCstClass } from '@/features/rsform/labels';

import { prefixes } from '@/utils/constants';

interface InfoCstClassProps {
  header?: string;
}

export function InfoCstClass({ header }: InfoCstClassProps) {
  return (
    <div className='grid grid-cols-[max-content_max-content_1fr] gap-1 mb-2 dense'>
      {header ? <h1 className='col-span-full'>{header}</h1> : null}
      {Object.values(CstClass).map((cstClass, index) => {
        return (
          <p
            key={`${prefixes.cst_status_list}${index}`}
            className='col-span-full grid grid-cols-subgrid items-baseline'
          >
            <span
              className='min-w-28 px-1 border text-center text-sm font-controls'
              style={{ backgroundColor: colorBgCstClass(cstClass) }}
            >
              {labelCstClass(cstClass)}
            </span>
            <span> - </span>
            <span>{describeCstClass(cstClass).toLocaleLowerCase()}</span>
          </p>
        );
      })}
    </div>
  );
}
