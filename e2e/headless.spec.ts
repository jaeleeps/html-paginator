import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';

const DIST = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist');

// HTML injected with setContent (as PDF services do): no URL to import
// modules from, so the bundles are added as classic scripts.
const HTML = `<!doctype html><html><body>
  <template data-hp-config data-hp-size="letter" data-hp-margin="0.5in">
    <div data-hp-footer>{{page}} / {{totalPages}}</div>
  </template>
  <div data-hp-content>
    <div style="height: 700px">ONE</div>
    <div style="height: 700px">TWO</div>
    <div style="height: 1200px" data-break="avoid">TALL</div>
  </div>
</body></html>`;

test.describe('headless PDF flow (setContent + addScriptTag)', () => {
  test('auto.global.js exposes the print handle; runWhenReady returns the result', async ({ page }) => {
    await page.setContent(HTML);
    await page.addScriptTag({ path: path.join(DIST, 'auto.global.js') });
    const result = await page.evaluate(async () => {
      const r = await (window as any).htmlPaginator.runWhenReady();
      return { totalPages: r.totalPages, overflows: r.overflows.map((o: any) => o.page) };
    });
    expect(result).toEqual({ totalPages: 3, overflows: [3] });
    expect(await page.locator('.hp-page .hp-footer').first().textContent()).toBe('1 / 3');
  });

  test('index.global.js exposes the API namespace', async ({ page }) => {
    await page.setContent(HTML);
    await page.addScriptTag({ path: path.join(DIST, 'index.global.js') });
    const totalPages = await page.evaluate(async () => {
      const r = await (window as any).htmlPaginator.bindPrintPagination().runWhenReady();
      return r.totalPages;
    });
    expect(totalPages).toBe(3);
  });
});
