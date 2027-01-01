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
  await page.clock.install();
  await page.goto('/rsforms/747?tab=3');
  const edges = page.locator('.react-flow__edge');
  await expect(edges).toHaveCount(2);
  await expect(edges.first()).toHaveCSS('opacity', '1');
  await expect(edges.last()).toHaveCSS('opacity', '1');

  // Interrupt a real layout transition before its one-second stop timer can fire.
  await page.clock.pauseAt(new Date((await page.evaluate(() => Date.now())) + 1000));
  await page.locator('[data-tour=graph-toggle-labels]').dispatchEvent('click');
  await page.clock.runFor(100);
  const animation = page.locator('.rf-animation');
  await expect(animation).toHaveCount(1);
  // This filter preserves the positions of all three nodes.
  await page.getByRole('button', { name: /порожденные/ }).dispatchEvent('click');
  await page.clock.runFor(100);
  await expect(animation).toHaveCount(0);
  await page.clock.resume();
  await expect(edges).toHaveCount(2);
  await expect(edges.first()).toHaveCSS('opacity', '1');
  await expect(edges.last()).toHaveCSS('opacity', '1');
  await page.locator('[data-tour=tab-list]').click();
  await expect(edges).toHaveCount(0);
  await page.locator('[data-tour=tab-graph]').click();
  await expect(edges).toHaveCount(2);
  await expect(edges.first()).toHaveCSS('opacity', '1');
});
