'use client';

import { useState } from 'react';
import { toast } from 'react-toastify';

import { useTx } from '@/i18n';
import { type Constituenta, type LibraryItem, type RSForm, type Substitution } from '@rsconcept/domain/library';

import { SelectLibraryItem } from '@/features/library/components/select-library-item';

import { MiniButton } from '@/components/control';
import { createColumnHelper, DataTable, type IConditionalStyle } from '@/components/data-table';
import { IconAccept, IconPageLeft, IconPageRight, IconRemove, IconReplace } from '@/components/icons';
import { type Styling } from '@/components/props';
import { cn } from '@/components/utils';
import { NoData } from '@/components/view';

import { BadgeConstituenta } from './badge-constituenta';
import { SelectConstituenta } from './select-constituenta';

interface IMultiSubstitution {
  original_source: LibraryItem;
  original: Constituenta;
  substitution: Constituenta;
  substitution_source: LibraryItem;
  is_suggestion: boolean;
}

interface PickSubstitutionsProps extends Styling {
  value: Substitution[];
  onChange: (newValue: Substitution[]) => void;

  suggestions?: Substitution[];

  rows?: number;
  allowSelfSubstitution?: boolean;
  /** Schema-level identification may delete inherited constituents and route the change upstream. */
  allowInheritedOriginals?: boolean;
  /** Inline synthesis only removes originals from the receiving schema. */
  receiverID?: number;

  schemas: RSForm[];
  filterCst?: (cst: Constituenta) => boolean;
}

const columnHelper = createColumnHelper<IMultiSubstitution>();

export function PickSubstitutions({
  value,
  onChange,
  suggestions,
  rows,
  schemas,
  filterCst,
  allowSelfSubstitution,
  allowInheritedOriginals,
  receiverID,
  className,
  ...restProps
}: PickSubstitutionsProps) {
  const tx = useTx();
  const [leftArgument, setLeftArgument] = useState<LibraryItem | null>(schemas.length === 1 ? schemas[0] : null);
  const [rightArgument, setRightArgument] = useState<LibraryItem | null>(
    schemas.length === 1 && allowSelfSubstitution ? schemas[0] : null
  );

  const [leftCst, setLeftCst] = useState<Constituenta | null>(null);
  const [rightCst, setRightCst] = useState<Constituenta | null>(null);

  const leftItems = !leftArgument
    ? []
    : (leftArgument as RSForm).items.filter(
        cst =>
          cst.id !== rightCst?.id && //
          !value.find(item => item.original === cst.id) &&
          (!filterCst || filterCst(cst))
      );

  const rightItems = !rightArgument
    ? []
    : (rightArgument as RSForm).items.filter(
        cst =>
          cst.id !== leftCst?.id && //
          !value.find(item => item.original === cst.id) &&
          (!filterCst || filterCst(cst))
      );

  const [deleteRight, setDeleteRight] = useState(true);
  const toggleDelete = () => setDeleteRight(prev => !prev);

  const [ignores, setIgnores] = useState<Substitution[]>([]);
  const filteredSuggestions =
    suggestions?.filter(
      item =>
        !ignores.find(
          ignore =>
            (ignore.original === item.original && ignore.substitution === item.substitution) ||
            (ignore.original === item.substitution && ignore.substitution === item.original)
        )
    ) ?? [];

  const substitutionData: IMultiSubstitution[] = [
    ...value.map(item => ({
      original_source: getSchemaByCst(item.original)!,
      original: getConstituenta(item.original)!,
      substitution: getConstituenta(item.substitution)!,
      substitution_source: getSchemaByCst(item.substitution)!,
      is_suggestion: false
    })),
    ...filteredSuggestions.map(item => ({
      original_source: getSchemaByCst(item.original)!,
      original: getConstituenta(item.original)!,
      substitution: getConstituenta(item.substitution)!,
      substitution_source: getSchemaByCst(item.substitution)!,
      is_suggestion: true
    }))
  ];

  function onChangeLeftArgument(item: LibraryItem | null) {
    setLeftArgument(item);
    setLeftCst(null);
  }

  function onChangeRightArgument(item: LibraryItem | null) {
    setRightArgument(item);
    setRightCst(null);
  }

  function getSchemaByCst(id: number): RSForm | undefined {
    for (const schema of schemas) {
      const cst = schema.cstByID.get(id);
      if (cst) {
        return schema;
      }
    }
    return undefined;
  }

  function getConstituenta(id: number): Constituenta | undefined {
    for (const schema of schemas) {
      const cst = schema.cstByID.get(id);
      if (cst) {
        return cst;
      }
    }
    return undefined;
  }

  function addSubstitution() {
    if (!leftCst || !rightCst) {
      return;
    }
    const original = deleteRight ? rightCst : leftCst;
    const newSubstitution: Substitution = {
      original: original.id,
      substitution: deleteRight ? leftCst.id : rightCst.id
    };
    const toDelete = value.map(item => item.original);
    const replacements = value.map(item => item.substitution);
    if (
      toDelete.includes(newSubstitution.original) ||
      toDelete.includes(newSubstitution.substitution) ||
      replacements.includes(newSubstitution.original)
    ) {
      toast.error(tx('tx.substitution.error.reuseOriginal'));
      return;
    }
    const replacement = deleteRight ? leftCst : rightCst;
    const removesOriginal = leftCst.schema === rightCst.schema || original.schema === receiverID;
    if (removesOriginal && original.is_projected) {
      toast.error(tx('tx.substitution.error.substituteProjected'));
      return;
    }
    if (removesOriginal && original.is_inherited) {
      if (!allowInheritedOriginals) {
        toast.error(tx('tx.substitution.error.substituteInherited'));
        return;
      }
      if (!replacement.is_inherited || replacement.is_projected) {
        toast.error(tx('tx.substitution.error.substituteInheritedLocal'));
        return;
      }
    }
    onChange([...value, newSubstitution]);
    setLeftCst(null);
    setRightCst(null);
  }

  function handleDeclineSuggestion(item: IMultiSubstitution) {
    setIgnores([...value, { original: item.original.id, substitution: item.substitution.id }]);
  }

  function handleAcceptSuggestion(item: IMultiSubstitution) {
    onChange([...value, { original: item.original.id, substitution: item.substitution.id }]);
  }

  function handleDeleteSubstitution(target: IMultiSubstitution) {
    handleDeclineSuggestion(target);
    onChange(
      value.filter(item => item.original !== target.original.id || item.substitution !== target.substitution.id)
    );
  }

  const columns = [
    columnHelper.accessor(item => item.substitution_source.alias, {
      id: 'left_schema',
      size: 100,
      cell: props => <div className='min-w-43 text-ellipsis text-left'>{props.getValue()}</div>
    }),
    columnHelper.accessor(item => item.substitution.alias, {
      id: 'left_alias',
      size: 65,
      cell: props => <BadgeConstituenta value={props.row.original.substitution} />
    }),
    columnHelper.display({
      id: 'status',
      size: 0,
      cell: () => <IconPageRight size='1.2rem' />
    }),
    columnHelper.accessor(item => item.original.alias, {
      id: 'right_alias',
      size: 65,
      cell: props => <BadgeConstituenta value={props.row.original.original} />
    }),
    columnHelper.accessor(item => item.original_source.alias, {
      id: 'right_schema',
      size: 100,
      cell: props => <div className='min-w-32 text-ellipsis text-right'>{props.getValue()}</div>
    }),
    columnHelper.display({
      id: 'actions',
      size: 0,
      cell: props =>
        props.row.original.is_suggestion ? (
          <div className='flex max-w-fit'>
            <MiniButton
              title={tx('tx.substitution.suggestion.accept')}
              icon={<IconAccept size='1rem' className='icon-green' />}
              onClick={() => handleAcceptSuggestion(props.row.original)}
            />
            <MiniButton
              title={tx('tx.substitution.suggestion.decline')}
              icon={<IconRemove size='1rem' className='icon-red' />}
              onClick={() => handleDeclineSuggestion(props.row.original)}
            />
          </div>
        ) : (
          <div className='max-w-fit'>
            <MiniButton
              title={tx('tx.general.delete')}
              icon={<IconRemove size='1rem' className='icon-red' />}
              onClick={() => handleDeleteSubstitution(props.row.original)}
            />
          </div>
        )
    })
  ];

  const conditionalRowStyles: IConditionalStyle<IMultiSubstitution>[] = [
    {
      when: (item: IMultiSubstitution) => item.is_suggestion,
      className: 'bg-accent-orange50'
    }
  ];

  return (
    <div className={cn('flex flex-col', className)} {...restProps}>
      <div className='flex items-center gap-3'>
        <div className='w-60 grow flex flex-col basis-1/2 gap-1 border-x border-t bg-input rounded-t-md'>
          <SelectLibraryItem
            id='substitute-left-schema'
            noBorder
            placeholder={tx('tx.operation.argument')}
            items={allowSelfSubstitution ? schemas : schemas.filter(item => item.id !== rightArgument?.id)}
            value={leftArgument}
            onChange={onChangeLeftArgument}
          />
          <SelectConstituenta noBorder items={leftItems} value={leftCst} onChange={setLeftCst} />
        </div>
        <div className='flex flex-col justify-center gap-1'>
          <MiniButton
            title={deleteRight ? tx('tx.substitution.replaceRight') : tx('tx.substitution.replaceLeft')}
            onClick={toggleDelete}
            icon={
              deleteRight ? (
                <IconPageRight size='1.5rem' className='text-primary' />
              ) : (
                <IconPageLeft size='1.5rem' className='text-primary' />
              )
            }
          />
          <MiniButton
            title={tx('tx.substitution.add.hint')}
            className='grow-0'
            icon={<IconReplace size='1.5rem' className='icon-primary' />}
            onClick={addSubstitution}
            disabled={!leftCst || !rightCst || (leftCst === rightCst && !allowSelfSubstitution)}
          />
        </div>

        <div className='w-60 grow basis-1/2 flex flex-col gap-1 border-x border-t bg-input rounded-t-md'>
          <SelectLibraryItem
            id='substitute-right-schema'
            noBorder
            placeholder={tx('tx.operation.argument')}
            items={allowSelfSubstitution ? schemas : schemas.filter(item => item.id !== leftArgument?.id)}
            value={rightArgument}
            onChange={onChangeRightArgument}
          />
          <SelectConstituenta noBorder items={rightItems} value={rightCst} onChange={setRightCst} />
        </div>
      </div>

      <DataTable
        dense
        noHeader
        noFooter
        className='text-sm border rounded-t-none select-none cc-scroll-y'
        rows={rows}
        contentHeight='1.3rem'
        data={substitutionData}
        columns={columns}
        noDataComponent={
          <NoData className='min-h-8'>
            <p>{tx('tx.list.empty')}</p>
            <p>{tx('tx.substitution.add')}</p>
          </NoData>
        }
        conditionalRowStyles={conditionalRowStyles}
      />
    </div>
  );
}
