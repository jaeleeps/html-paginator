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
});
