import { chromium, expect, test } from '@playwright/test';
import { login, seedDocument, tinyPdf } from './helpers';

// F-VIS-01: the page canvas shows pixel for pixel; a resampled one makes the text blurry.
test('shows the pages unscaled at any zoom and display scaling', async ({
  launchOptions,
}, info) => {
  test.skip(info.project.name !== 'desktop', 'sets its own screen sizes');
  test.slow();
  for (const scaling of [1, 1.25, 1.5, 1.75, 2]) {
    // A real display scaling: the emulated one (deviceScaleFactor) rounds boxes to CSS
    // pixels, which no actual screen does.
    const browser = await chromium.launch({
      ...launchOptions,
      args: [`--force-device-scale-factor=${scaling}`, '--window-size=1366,900'],
    });
    const context = await browser.newContext({
      baseURL: info.project.use.baseURL,
      viewport: null,
      deviceScaleFactor: undefined,
      isMobile: undefined,
    });
    const page = await context.newPage();
    await login(page);
    const docId = await seedDocument(
      page,
      `Nitidez ${scaling}`,
      tinyPdf([['La fotosintesis ocurre en los cloroplastos.']]),
    );
    await page.goto(`/read/${docId}`);
    for (const zoom of ['fit-width', '1', '1.25']) {
      await page.getByRole('combobox', { name: 'Zoom' }).selectOption(zoom);
      await expect(async () => {
        const shot = (await page.screenshot()).toString('base64');
        const { ink, different } = await page.evaluate(async (png) => {
          const canvas = document.querySelector<HTMLCanvasElement>('[data-page="1"] canvas')!;
          const image = new Image();
          image.src = `data:image/png;base64,${png}`;
          await image.decode();
          const screen = document.createElement('canvas');
          screen.width = image.width;
          screen.height = image.height;
          const ctx = screen.getContext('2d')!;
          ctx.drawImage(image, 0, 0);
          const box = canvas.getBoundingClientRect();
          // The area with the line of text, well inside the visible part of the page.
          const [x, y, w, h] = [40, 40, 500, 150];
          const drawn = canvas.getContext('2d')!.getImageData(x, y, w, h).data;
          let ink = 0;
          for (let i = 0; i < drawn.length; i += 4) if (drawn[i]! < 128) ink++;
          // The browser may place the box one whole pixel away from the rounded position;
          // a resampled canvas matches at none of them.
          let different = Infinity;
          for (const dx of [-1, 0, 1]) {
            for (const dy of [-1, 0, 1]) {
              const seen = ctx.getImageData(
                Math.round(box.left * devicePixelRatio) + x + dx,
                Math.round(box.top * devicePixelRatio) + y + dy,
                w,
                h,
              ).data;
              let count = 0;
              for (let i = 0; i < drawn.length; i += 4) {
                if (Math.abs(drawn[i]! - seen[i]!) > 8) count++;
              }
              different = Math.min(different, count);
            }
          }
          return { ink, different };
        }, shot);
        expect(ink).toBeGreaterThan(100);
        expect(different, `scaling ${scaling}, zoom ${zoom}`).toBe(0);
      }).toPass({ timeout: 10_000 });
    }
    expect(await page.evaluate(() => devicePixelRatio)).toBe(scaling);
    await browser.close();
  }
});
