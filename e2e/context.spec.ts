import { expect, test } from '@playwright/test';
import { inspectPages, openPaginated } from './helpers';

test.describe('context-dependent layout', () => {
  test('measures items after their siblings on the page (.s + .s margins)', async ({ page }) => {
    const errors = await openPaginated(page, 'e2e/fixtures/context.html');
    expect(errors).toEqual([]);
    const pages = await inspectPages(page);
    const sections = pages.slice(0, 4).map((p) => p.text.match(/S\d\d/g) ?? []);
    expect(sections).toEqual([
      ['S01', 'S02', 'S03'],
      ['S04', 'S05', 'S06'],
      ['S07', 'S08', 'S09'],
      ['S10', 'S11', 'S12'],
    ]);
    for (const p of pages.slice(0, 4)) expect(p.overflowPx, `page ${p.page}`).toBeLessThanOrEqual(1);
  });

  test('keeps a row of side-by-side columns together', async ({ page }) => {
    await openPaginated(page, 'e2e/fixtures/context.html');
    const pages = await inspectPages(page);
    const fill = pages.find((p) => p.text.includes('FILL'))!;
    const row = pages.find((p) => p.text.includes('ROW-LEFT'))!;
    expect(fill.text).not.toContain('ROW-LEFT');
    expect(row.text).toContain('ROW-RIGHT');
  });

  test('splits a one-column grid and a flex column between their children', async ({ page }) => {
    await openPaginated(page, 'e2e/fixtures/context.html');
    const pages = await inspectPages(page);
    for (const id of ['GRID', 'COLUMN']) {
      const first = pages.find((p) => p.text.includes(`${id}-A`))!;
      expect(first.text, id).not.toContain(`${id}-B`);
      expect(first.text, id).toContain(`${id}-FILL`);
    }
  });

  test('reports overflowing pages: an oversized block, and content measured too short', async ({ page }) => {
    await openPaginated(page, 'e2e/fixtures/context.html');
    const reported = await page.evaluate(() => {
      const describe = (r: { totalPages: number; overflows: { page: number; element: HTMLElement; clipped: boolean }[] }) =>
        r.overflows.map((o) => ({ page: o.page, text: o.element.textContent, clipped: o.clipped }));
      const w = window as unknown as { result: Parameters<typeof describe>[0]; htmlPaginator: any };
      const tall = describe(w.result);
      const marked = Array.from(document.querySelectorAll('.hp-pages > .hp-page'), (p, i) =>
        p.hasAttribute('data-hp-overflow') ? i + 1 : 0,
      ).filter(Boolean);
      // A measurer that says every item is 10px tall: page 1 gets them all.
      const short = w.htmlPaginator.createPaginator({
        source: '#src',
        page: { size: 'letter', margin: '0.5in' },
        measurer: { measure: () => 10, pageHeight: () => 960 },
      });
      const result = describe(short.paginate());
      short.reset();
      return { tall, marked, short: result };
    });
    const tallPage = reported.tall.find((o) => o.text === 'TALL');
    expect(reported.tall).toEqual([{ page: tallPage!.page, text: 'TALL', clipped: false }]);
    expect(reported.marked).toEqual([tallPage!.page]);
    // S04 is the first section to run past the bottom (826px + 313px > 960px).
    expect(reported.short[0]).toEqual({ page: 1, text: 'S04', clipped: false });
    expect(reported.short.find((o) => o.page === 2)?.text).toBe('ROW-LEFTROW-RIGHT');
  });

  test('applies CSS scoped to the source class given as pagesClass', async ({ page }) => {
    await openPaginated(page, 'e2e/fixtures/context.html');
    const scoped = await page.evaluate(() => {
      const p = Array.from(document.querySelectorAll('.hp-pages p')).find((el) => el.textContent === 'SCOPED')!;
      return { height: getComputedStyle(p).height, container: document.querySelector('.hp-pages')!.className };
    });
    expect(scoped).toEqual({ height: '50px', container: 'hp-pages scoped' });
  });

  test('keeps at least data-min-rows rows at a table split and repeats its caption', async ({ page }) => {
    await openPaginated(page, 'e2e/fixtures/context.html');
    const pages = await inspectPages(page);
    const fill = pages.find((p) => p.text.includes('TABLE-FILL'))!;
    expect(fill.text).not.toContain('TABLE-HEADING');
    const parts = pages.filter((p) => /T\d\d/.test(p.text));
    expect(parts.length).toBe(2);
    expect(parts[0]!.text).toContain('TABLE-HEADING');
    for (const p of parts) {
      expect(p.captions, `page ${p.page}`).toBe(1);
      expect(p.theads, `page ${p.page}`).toBe(1);
      expect(p.overflowPx).toBeLessThanOrEqual(1);
    }
    const last = parts[1]!.text.match(/T\d\d/g)!;
    expect(last.length).toBeGreaterThanOrEqual(2);
    expect(last[last.length - 1]).toBe('T20');
  });
});
