'use client';

import { useTx } from '@/i18n';
import { type RSForm } from '@rsconcept/domain/library';

import { useLibrary } from '@/features/library/backend/use-library';

import { Tooltip } from '@/components/container';
import { IconHelp } from '@/components/icons';
import { globalIDs, prefixes } from '@/utils/constants';

import { colorBgSchemas } from '../../colors';

interface SchemasGuideProps {
  schema: RSForm;
}

export function SchemasGuide({ schema }: SchemasGuideProps) {
  const tx = useTx();
  const libraryItems = useLibrary().items;

  const schemas = (() => {
    const processed = new Set<number>();
    const aliases: string[] = [];
    const indexes: number[] = [];
    for (const cst of schema.items) {
      if (cst.parent_schema !== null && !processed.has(cst.parent_schema)) {
        const item = libraryItems.find(item => item.id === cst.parent_schema);
        if (item) {
          aliases.push(item.alias);
        } else {
          aliases.push(tx('tx.schema.short') + ' ' + cst.parent_schema_index);
        }
        processed.add(cst.parent_schema);
        indexes.push(cst.parent_schema_index);
      }
    }
    const result: string[] = [];
    for (let i = 1; i <= aliases.length; i++) {
      const trueIndex = indexes.findIndex(index => index === i);
      result.push(aliases[trueIndex]);
    }
    return result;
  })();

  return (
    <div className='p-1' tabIndex={-1} id={globalIDs.graph_schemas}>
      <IconHelp size='1.25rem' className='text-muted-foreground hover:icon-primary' />
      <Tooltip
        anchorSelect={`#${globalIDs.graph_schemas}`}
        place='right'
        className='z-topmost max-w-[min(25rem,calc(100dvw-1rem))] text-base'
      >
        <ul role='list' className='grid list-none gap-1'>
          {[tx('tx.schema.current'), ...schemas].map((label, index) => (
            <li key={`${prefixes.schemas_list}${index}`} className='flex items-start gap-2'>
              <span
                aria-hidden
                className='mt-1.5 size-3 shrink-0 border rounded-full'
                style={{ backgroundColor: colorBgSchemas(index) }}
              />
              <span className='wrap-anywhere'>{label}</span>
            </li>
          ))}
        </ul>
      </Tooltip>
    </div>
  );
}
