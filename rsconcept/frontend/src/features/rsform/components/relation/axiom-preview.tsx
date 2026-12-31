import { useEffect, useRef } from 'react';

import { useTx } from '@/i18n';
import { CstType } from '@rsconcept/domain/library';

import { ModalView } from '@/components/modal';

import { previewAxioms, type PreviewInput } from './relation';

export function AxiomPreview({ close, ...props }: PreviewInput & { close: () => void }) {
  const tx = useTx();
  const content = useRef<HTMLDivElement>(null);
  useEffect(
    function focusPreview() {
      content.current?.focus();
      // The graph handles Escape before ModalView's document listener.
      function returnToForm(event: KeyboardEvent) {
        if (event.key !== 'Escape') return;
        event.stopPropagation();
        event.preventDefault();
        close();
      }
      document.addEventListener('keydown', returnToForm, true);
      return () => document.removeEventListener('keydown', returnToForm, true);
    },
    [close]
  );
  let draft: ReturnType<typeof previewAxioms> | undefined;
  try {
    draft = previewAxioms(props);
  } catch {
    draft = undefined;
  }
  const sections: { title: string; types: CstType[] }[] = [
    { title: tx('tx.link.relation'), types: [CstType.STRUCTURED] },
    { title: tx('tx.link.helpers'), types: [CstType.TERM, CstType.FUNCTION] },
    { title: tx('tx.link.validation'), types: [CstType.STATEMENT] },
    { title: tx('tx.link.axioms'), types: [CstType.AXIOM] }
  ];
  return (
    <ModalView header={tx('tx.link.preview')} onHide={close} className='w-[min(56rem,93vw)] px-4 py-2'>
      <div ref={content} tabIndex={-1} className='space-y-3 outline-none' onKeyDown={event => event.stopPropagation()}>
        {!draft ? (
          <p role='alert' className='text-destructive'>
            {tx('tx.link.error')}
          </p>
        ) : (
          sections.map(({ title, types }) => {
            const rows = draft.filter(row => types.includes(row.cst_type));
            return (
              <section key={title}>
                <h2 className='rounded-md bg-muted px-2 py-1 text-sm font-semibold'>{title}</h2>
                {rows.length === 0 ? (
                  <p className='px-2 py-3 text-sm'>{tx('tx.link.noAxioms')}</p>
                ) : (
                  <div role='list' aria-label={title} className='divide-y'>
                    {rows.map(row => (
                      <div
                        role='listitem'
                        key={row.alias}
                        className='grid grid-cols-[2.5rem_1fr] gap-x-2 gap-y-1 px-2 py-2 text-sm'
                      >
                        <span className='font-semibold text-primary'>{row.alias}</span>
                        <div className='min-w-0 space-y-1 wrap-anywhere'>
                          <div className='font-medium'>{row.term_resolved}</div>
                          <div className='font-math'>{row.definition_formal}</div>
                          {row.definition_resolved ? <p>{row.definition_resolved}</p> : null}
                          {row.cst_type === CstType.STRUCTURED && props.convention.trim() ? (
                            <p>{props.convention}</p>
                          ) : null}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            );
          })
        )}
      </div>
    </ModalView>
  );
}
