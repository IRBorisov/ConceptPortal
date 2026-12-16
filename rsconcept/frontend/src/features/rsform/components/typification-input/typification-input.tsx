'use client';

import { applyAsciiTypeSubstitutions } from '@rsconcept/domain/rslang';

import { TextArea } from '@/components/input';
import { type Styling } from '@/components/props';

interface TypificationInputProps extends Styling {
  id?: string;
  label: string;
  placeholder?: string;
  value: string;
  disabled?: boolean;
  onChange: (value: string) => void;
  onBlur?: () => void;
  error?: string;
  areaClassName?: string;
}

/** Single-line-friendly typification editor: normalizes ASCII while typing. */
export function TypificationInput({ onChange, areaClassName, ...restProps }: TypificationInputProps) {
  return (
    <TextArea
      tabIndex={-1}
      dense
      fitContent
      noResize
      spellCheck={false}
      areaClassName={areaClassName}
      onChange={event => onChange(applyAsciiTypeSubstitutions(event.target.value))}
      {...restProps}
    />
  );
}
