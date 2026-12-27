import { expect, test } from '@playwright/test';
import { login, seedDocument, tinyPdf } from './helpers';

// F-VIS-05 / F-LIB-07: the % read shows in the reader and on the card, and can go back to 0.
test('shows the reading progress and sets it back to 0 %', async ({ page }, info) => {
  await login(page);
  const title = `Progreso ${info.project.name}`;
  const docId = await seedDocument(
    page,
    title,
    tinyPdf(Array.from({ length: 10 }, (_, i) => [`Pagina ${i + 1}.`])),
  );
  const { topicId } = (await (await page.request.get(`/api/documents/${docId}`)).json()) as {
    topicId: string;
  };
  await page.goto(`/library/t/${topicId}`);
  const card = page.getByTestId('document-card').filter({ hasText: title });
  const more = card.getByRole('button', { name: `Más acciones: ${title}` });
  await expect(card).toContainText('0% leído');
  // Nothing to reset yet.
  await more.click();
  await expect(page.getByRole('menuitem', { name: 'Renombrar' })).toBeVisible();
  await expect(page.getByRole('menuitem', { name: 'Reiniciar progreso' })).toHaveCount(0);
  await page.keyboard.press('Escape');

  // The reader updates the % as pages are read.
  await card.getByRole('link', { name: title }).click();
  const progress = page.getByTestId('reading-progress');
  await expect(progress).toHaveText(/^[1-9]\d*% leído$/);
  const before = parseInt(await progress.innerText(), 10);
  const pageInput = page.getByRole('textbox', { name: 'Página' });
  await pageInput.fill('6');
  await pageInput.press('Enter');
  await expect.poll(async () => parseInt(await progress.innerText(), 10)).toBeGreaterThan(before);
  await page.screenshot({ path: info.outputPath('reader-progress.png') });
  const read = await progress.innerText();

  await page.getByRole('link', { name: 'Volver a la biblioteca' }).click();
  await expect(card).toContainText(read);

  await more.click();
  await page.getByRole('menuitem', { name: 'Reiniciar progreso' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('volverá al 0%');
  await page.screenshot({ path: info.outputPath('reset-dialog.png') });
  await dialog.getByRole('button', { name: 'Reiniciar progreso' }).click();
  await expect(card).toContainText(/\D0% leído/);
  await page.reload();
  await expect(card).toContainText(/\D0% leído/);

  // It opens at the start again.
  await card.getByRole('link', { name: title }).click();
  await expect(page.locator('[data-page="1"] .textLayer')).toContainText('Pagina 1.');
  await expect(pageInput).toHaveValue('1');
});
