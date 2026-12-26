import { expect, test } from '@playwright/test';
import { login, seedDocument, tinyPdf } from './helpers';

// F-LIB-06: the reader offers the uploaded PDF and the annotated copy (F-ANN-06).
test('downloads the open PDF, as uploaded or with annotations', async ({ page }, info) => {
  await login(page);
  const title = `Descarga ${info.project.name}`;
  const docId = await seedDocument(page, title, tinyPdf([['La celula.']]));
  await page.goto(`/read/${docId}`);
  await expect(page.locator('[data-page="1"] .textLayer')).toContainText('celula');

  const trigger = info.project.name === 'desktop' ? 'Descargar' : 'Paneles';
  for (const [action, name] of [
    ['Descargar PDF original', `${title}.pdf`],
    ['Descargar PDF con anotaciones', `${title} (anotado).pdf`],
  ] as const) {
    await page.getByRole('button', { name: trigger, exact: true }).click();
    if (action === 'Descargar PDF original')
      await page.screenshot({ path: info.outputPath('download-menu.png') });
    const [saved] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('menuitem', { name: action }).click(),
    ]);
    expect(saved.suggestedFilename()).toBe(name);
  }
  // Still in the reader.
  await expect(page).toHaveURL(new RegExp(`/read/${docId}`));
});
