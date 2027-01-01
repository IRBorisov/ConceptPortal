import { CstType } from '@rsconcept/domain/library';

import { createCstMock, createRSFormMock } from './mocks/concepts';
import { expect, test } from './setup';

test('direct graph entry shows the same edges as switching tabs', async ({ page, api }) => {
  api.authAdmin();
  const schema = createRSFormMock(747);
  delete schema.version;
  schema.items = [
    createCstMock(1, 'X1', CstType.BASE),
    createCstMock(2, 'X2', CstType.BASE),
    createCstMock(3, 'S1', CstType.STRUCTURED, 'ℬ(X1 × X2)')
  ];
  api.dataRSForms.set(schema.id, schema);
  await page.goto('/rsforms/747?tab=3');
  const edges = page.locator('.react-flow__edge');
  await expect(edges).toHaveCount(2);
  // Updating the filter does not move any node in this schema.
  await page.getByRole('button', { name: /порожденные/ }).click();
  await expect(edges).toHaveCount(2);
  await expect(edges.first()).toHaveCSS('opacity', '1');
  await expect(edges.last()).toHaveCSS('opacity', '1');
  await page.locator('[data-tour=tab-list]').click();
  await expect(edges).toHaveCount(0);
  await page.locator('[data-tour=tab-graph]').click();
  await expect(edges).toHaveCount(2);
  await expect(edges.first()).toHaveCSS('opacity', '1');
});
