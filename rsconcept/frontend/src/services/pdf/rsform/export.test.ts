import { createRequire } from 'node:module';
import { dirname } from 'node:path';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { beforeAll, describe, expect, it } from 'vitest';

import { type AppLocale } from '@/i18n';
import { Graph } from '@rsconcept/domain/graph';
import { type Constituenta, CstClass, CstType, type RSForm } from '@rsconcept/domain/library';

type CreateSchemaFileFn = (data: RSForm, locale: AppLocale) => Promise<Blob>;
type CstListToFileFn = (data: Constituenta[], locale: AppLocale) => Promise<Blob>;

function mockConstituenta(
  partial: Pick<Constituenta, 'id' | 'alias' | 'definition_formal' | 'cst_class' | 'cst_type'> &
    Partial<Pick<Constituenta, 'definition_resolved' | 'term_resolved' | 'convention'>>
): Constituenta {
  return {
    schema: 1,
    crucial: false,
    convention: '',
    definition_raw: '',
    definition_resolved: '',
    term_raw: '',
    term_resolved: '',
    term_forms: [],
    typification_manual: '',
    value_is_property: false,
    diagnostics: [],
    analysis: { success: true } as Constituenta['analysis'],
    effectiveType: null,
    is_type_mismatch: false,
    status: 'verified',
    is_template: false,
    is_simple_expression: true,
    parent_schema_index: 0,
    parent_schema: null,
    is_inherited: false,
    has_inherited_children: false,
    attributes: [],
    spawn: [],
    spawn_alias: [],
    ...partial
  };
}

function mockSchema(items: Constituenta[]): RSForm {
  return {
    id: 1,
    title: 'Test schema',
    alias: 'S1',
    items,
    graph: new Graph(items.map(item => [item.id]))
  } as RSForm;
}

const standardFontDataUrl =
  dirname(createRequire(import.meta.url).resolve('pdfjs-dist/package.json')) + '/standard_fonts/';

async function checkPageNumbers(blob: Blob) {
  const task = getDocument({ data: await blob.arrayBuffer(), standardFontDataUrl });
  try {
    const pdf = await task.promise;
    expect(pdf.numPages).toBeGreaterThan(1);
    const pages: string[] = [];
    for (let index = 1; index <= pdf.numPages; index++) {
      const page = await pdf.getPage(index);
      const { items } = await page.getTextContent();
      pages.push(items.map(item => ('str' in item ? item.str : '')).join(''));
      // PDF coordinates start at the bottom. The footer sits 10 mm above the edge, below the 20 mm body margin.
      const ranges = items.flatMap(item =>
        'str' in item && item.transform[5] < 50 ? (item.str.match(/-?\d+\s*\/\s*\d+/g) ?? []) : []
      );
      expect(ranges).toEqual([index + ' / ' + pdf.numPages]);
    }
    return pages;
  } finally {
    await task.destroy();
  }
}

describe('rsform PDF export', { timeout: 20_000 }, () => {
  let createSchemaFile: CreateSchemaFileFn;
  let cstListToFile: CstListToFileFn;

  beforeAll(async () => {
    ({ createSchemaFile, cstListToFile } = await import('./export'));
  });

  it('renders correct page numbers in schema PDF footers', async () => {
    const items = Array.from({ length: 40 }, (_, index) =>
      mockConstituenta({
        id: index + 1,
        alias: `X${index + 1}`,
        cst_class: CstClass.BASIC,
        cst_type: CstType.BASE,
        definition_formal: `[α∈ℬ(R)]Pr1(β${index})`,
        definition_resolved:
          'Длинное текстовое описание конституенты для переноса на следующие страницы PDF-документа.',
        term_resolved: `термин ${index + 1}`
      })
    );

    const blob = await createSchemaFile(mockSchema(items), 'ru');
    await checkPageNumbers(blob);
  });

  it('renders schema PDF when text definition exceeds one page height', async () => {
    const longDefinition = 'Длинное текстовое определение конституенты с подробным описанием смысла. '.repeat(120);
    const items = [
      mockConstituenta({
        id: 1,
        alias: 'X1',
        cst_class: CstClass.BASIC,
        cst_type: CstType.BASE,
        definition_formal: '[α∈ℬ(R)]',
        definition_resolved: longDefinition + 'ENDMARK',
        term_resolved: 'термин'
      })
    ];

    const blob = await createSchemaFile(mockSchema(items), 'ru');
    const pages = await checkPageNumbers(blob);
    expect(pages.slice(1).join('')).toContain('ENDMARK');
  });

  it('renders correct page numbers in constituent list PDF footers', async () => {
    const items = Array.from({ length: 35 }, (_, index) =>
      mockConstituenta({
        id: index + 1,
        alias: `D${index + 1}`,
        cst_class: CstClass.DERIVED,
        cst_type: CstType.PREDICATE,
        definition_formal: `D${index + 1} ≡ Pr1(α${index})`,
        definition_resolved: 'Comment column text long enough to affect pagination in exported PDF.',
        term_resolved: `term ${index + 1}`
      })
    );

    const blob = await cstListToFile(items, 'en');
    await checkPageNumbers(blob);
  });
});
