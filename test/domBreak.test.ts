import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  BREAK_ATTRIBUTE,
  CONTINUED_ATTRIBUTE,
  createDomBreaker,
  domChildren,
  domWrap,
  getBreakBehavior,
  hasKeepWithNext,
  hasPageBreakBefore,
  markBreakHints,
  warnNestedBreakAttributes,
} from '../src/domBreak';
import { distribute } from '../src/distribute';

function html(markup: string): HTMLElement {
  const div = document.createElement('div');
  div.innerHTML = markup.trim();
  return div.firstElementChild as HTMLElement;
}

afterEach(() => {
  vi.restoreAllMocks();
  document.body.innerHTML = '';
});

describe('getBreakBehavior', () => {
  it('defaults to auto without the attribute', () => {
    expect(getBreakBehavior(html('<div></div>'))).toBe('auto');
  });

  it('reads valid values', () => {
    expect(getBreakBehavior(html('<div data-break="avoid"></div>'))).toBe('avoid');
    expect(getBreakBehavior(html('<div data-break="clip"></div>'))).toBe('clip');
    expect(getBreakBehavior(html('<div data-break="auto"></div>'))).toBe('auto');
  });

  it('warns and falls back to auto on invalid values', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(getBreakBehavior(html('<div data-break="nope"></div>'))).toBe('auto');
    expect(warn).toHaveBeenCalledOnce();
    expect(warn.mock.calls[0]?.[0]).toContain('invalid data-break="nope"');
  });
});

describe('warnNestedBreakAttributes', () => {
  it('warns for avoid/clip nested inside avoid/clip', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const root = html(`
      <div>
        <section data-break="avoid">
          <div data-break="clip">inner</div>
        </section>
      </div>`);
    warnNestedBreakAttributes(root);
    expect(warn).toHaveBeenCalledOnce();
    expect(warn.mock.calls[0]?.[0]).toContain('nested data-break="clip" is ignored');
  });

  it('does not warn for siblings or avoid inside auto', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const root = html(`
      <div>
        <div data-break="avoid">a</div>
        <div data-break="avoid">b</div>
        <div data-break="auto"><div data-break="avoid">ok</div></div>
      </div>`);
    warnNestedBreakAttributes(root);
    expect(warn).not.toHaveBeenCalled();
  });
});

describe('domChildren', () => {
  it('returns element children, ignoring whitespace-only text', () => {
    const el = html('<div>\n  <p>a</p>\n  <p>b</p>\n</div>');
    expect(domChildren(el).map((c) => c.textContent)).toEqual(['a', 'b']);
  });

  it('treats elements with direct text as atomic (mixed inline content)', () => {
    expect(domChildren(html('<div>text<p>a</p><p>b</p></div>'))).toEqual([]);
    expect(domChildren(html('<p>Hello <b>world</b>!</p>'))).toEqual([]);
  });

  it('ignores text nested deeper than direct children', () => {
    const el = html('<div><p>a <b>b</b></p><p>c</p></div>');
    expect(domChildren(el)).toHaveLength(2);
  });

  it('returns [] for leaves', () => {
    expect(domChildren(html('<p>only text</p>'))).toEqual([]);
  });

  it('returns tbody rows for tables (not thead/tfoot rows)', () => {
    const table = html(`
      <table>
        <thead><tr><th>h</th></tr></thead>
        <tbody><tr><td>1</td></tr><tr><td>2</td></tr></tbody>
        <tfoot><tr><td>f</td></tr></tfoot>
      </table>`);
    const rows = domChildren(table);
    expect(rows.map((r) => r.textContent)).toEqual(['1', '2']);
  });

  it('never splits rows at cell level', () => {
    // <tr> needs a table context to parse
    const table = html('<table><tbody><tr><td>a</td><td>b</td></tr></tbody></table>');
    const row = table.querySelector('tr') as HTMLElement;
    expect(domChildren(row)).toEqual([]);
  });
});

describe('domWrap', () => {
  it('shallow-clones the wrapper with attributes and appends children', () => {
    const el = html('<section class="box" data-break="auto"><p>a</p><p>b</p></section>');
    const [a] = domChildren(el);
    const frag = domWrap(el, [a!], { continuation: false });
    expect(frag.tagName).toBe('SECTION');
    expect(frag.className).toBe('box');
    expect(frag.children).toHaveLength(1);
    expect(frag.hasAttribute(CONTINUED_ATTRIBUTE)).toBe(false);
  });

  it('marks continuation fragments', () => {
    const el = html('<div><p>a</p></div>');
    const frag = domWrap(el, domChildren(el), { continuation: true });
    expect(frag.hasAttribute(CONTINUED_ATTRIBUTE)).toBe(true);
  });

  const tableMarkup = `
    <table>
      <caption>Cap</caption>
      <thead><tr><th>h</th></tr></thead>
      <tbody><tr><td>1</td></tr><tr><td>2</td></tr></tbody>
    </table>`;

  it('rebuilds tables: first fragment gets caption + thead + tbody rows', () => {
    const table = html(tableMarkup);
    const rows = domChildren(table);
    const frag = domWrap(table, [rows[0]!], { continuation: false }) as HTMLTableElement;
    expect(frag.caption?.textContent).toBe('Cap');
    expect(frag.tHead).not.toBeNull();
    expect(frag.tBodies[0]?.rows).toHaveLength(1);
  });

  it('table continuations omit thead by default', () => {
    const table = html(tableMarkup);
    const rows = domChildren(table);
    const frag = domWrap(table, [rows[1]!], { continuation: true }) as HTMLTableElement;
    expect(frag.caption).toBeNull();
    expect(frag.tHead).toBeNull();
    expect(frag.tBodies[0]?.rows).toHaveLength(1);
  });

  it('repeats the caption on continuations with repeatTableCaption or data-repeat-caption', () => {
    const caption = (markup: string, options = {}) => {
      const table = html(markup);
      const rows = domChildren(table);
      return (domWrap(table, [rows[1]!], { continuation: true }, options) as HTMLTableElement).caption?.textContent;
    };
    expect(caption(tableMarkup, { repeatTableCaption: true })).toBe('Cap');
    expect(caption(tableMarkup.replace('<table>', '<table data-repeat-caption>'))).toBe('Cap');
    expect(caption(tableMarkup.replace('<table>', '<table data-repeat-caption="false">'), { repeatTableCaption: true })).toBeUndefined();
  });

  it('reads the least rows per page of a split table', () => {
    const min = (attr: string, options = {}) => createDomBreaker(options).minSplit(html(`<table ${attr}></table>`));
    expect(min('')).toBeUndefined();
    expect(min('', { minTableRows: 2 })).toEqual({ head: 2, tail: 2 });
    expect(min('data-min-rows="3"')).toEqual({ head: 3, tail: 3 });
    expect(min('data-min-rows="2 1"', { minTableRows: 4 })).toEqual({ head: 2, tail: 1 });
    expect(createDomBreaker({ minTableRows: 2 }).minSplit(html('<div></div>'))).toBeUndefined();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(min('data-min-rows="0"')).toBeUndefined();
    expect(warn).toHaveBeenCalledOnce();
  });

  const footMarkup = `
    <table>
      <thead><tr><th>h</th></tr></thead>
      <tbody><tr><td>1</td></tr><tr><td>2</td></tr><tr><td>3</td></tr></tbody>
      <tfoot><tr><td>total</td></tr></tfoot>
    </table>`;

  it('puts tfoot only on the fragment holding the last row', () => {
    const table = html(footMarkup);
    const [r1, r2, r3] = domChildren(table);
    const head = domWrap(table, [r1!, r2!], { continuation: false }) as HTMLTableElement;
    const tail = domWrap(table, [r3!], { continuation: true }) as HTMLTableElement;
    expect(head.tFoot).toBeNull();
    expect(tail.tFoot?.textContent).toBe('total');
  });

  it('keeps tfoot when a fragment is split again', () => {
    const table = html(footMarkup);
    const [, r2, r3] = domChildren(table);
    const tail = domWrap(table, [r2!, r3!], { continuation: true }) as HTMLTableElement;
    const [t2, t3] = domChildren(tail);
    expect(t2).toBe(r2);
    const mid = domWrap(tail, [t2!], { continuation: true }) as HTMLTableElement;
    const end = domWrap(tail, [t3!], { continuation: true }) as HTMLTableElement;
    expect(mid.tFoot).toBeNull();
    expect(end.tFoot?.textContent).toBe('total');
  });

  it('orders table sections caption, thead, tbody, tfoot', () => {
    const table = html(footMarkup.replace('<thead>', '<caption>c</caption><thead>'));
    const frag = domWrap(table, domChildren(table), { continuation: false });
    expect(Array.from(frag.children, (c) => c.tagName)).toEqual([
      'CAPTION',
      'THEAD',
      'TBODY',
      'TFOOT',
    ]);
  });

  it('table continuations repeat thead with repeatTableHead (but never caption)', () => {
    const table = html(tableMarkup);
    const rows = domChildren(table);
    const frag = domWrap(table, [rows[1]!], { continuation: true }, { repeatTableHead: true }) as HTMLTableElement;
    expect(frag.tHead).not.toBeNull();
    expect(frag.caption).toBeNull();
  });

  it('data-repeat-head on a table overrides repeatTableHead either way', () => {
    const on = html(tableMarkup.replace('<table', '<table data-repeat-head'));
    expect((domWrap(on, [domChildren(on)[1]!], { continuation: true }) as HTMLTableElement).tHead).not.toBeNull();
    const off = html(tableMarkup.replace('<table', '<table data-repeat-head="false"'));
    const frag = domWrap(off, [domChildren(off)[1]!], { continuation: true }, { repeatTableHead: true });
    expect((frag as HTMLTableElement).tHead).toBeNull();
  });
});

describe('integration: distribute + createDomBreaker', () => {
  it('splits DOM content across pages honoring data-break', () => {
    const source = html(`
      <div>
        <section>
          <p data-h="30">one</p>
          <p data-h="30">two</p>
          <div data-break="avoid">
            <p data-h="20">keep-a</p>
            <p data-h="20">keep-b</p>
          </div>
        </section>
      </div>`);

    // Height model: leaves report data-h; containers sum their children.
    const measure = (el: HTMLElement): number => {
      const own = el.getAttribute('data-h');
      if (own) return parseInt(own, 10);
      return domChildren(el).reduce((sum, c) => sum + measure(c), 0);
    };

    const pages = distribute<HTMLElement>({
      items: domChildren(source),
      measure,
      pageHeight: () => 60,
      ...createDomBreaker(),
    });

    // Fragments contain only element children (whitespace text nodes are not
    // carried over), so collect leaf <p> texts per page.
    const texts = pages.map((p) =>
      p.items.flatMap((i) => Array.from(i.querySelectorAll('p'), (n) => n.textContent)),
    );
    expect(texts).toEqual([
      ['one', 'two'],
      ['keep-a', 'keep-b'],
    ]);
    // Continuation fragment marked
    expect(pages[1]?.items[0]?.hasAttribute(CONTINUED_ATTRIBUTE)).toBe(true);
    // avoid block intact inside the continuation
    expect(pages[1]?.items[0]?.querySelector(`[${BREAK_ATTRIBUTE}="avoid"]`)).not.toBeNull();
  });
});

describe('markBreakHints', () => {
  /** Mount `markup` as a live source, clone it, mark breaks on the clone. */
  function marked(markup: string, css = ''): HTMLElement {
    document.head.innerHTML = css ? `<style>${css}</style>` : '';
    document.body.innerHTML = `<div id="src">${markup}</div>`;
    const source = document.getElementById('src') as HTMLElement;
    const copy = source.cloneNode(true) as HTMLElement;
    markBreakHints(source, copy);
    return copy;
  }

  const breaking = (copy: HTMLElement) =>
    Array.from(copy.querySelectorAll<HTMLElement>('*'))
      .filter(hasPageBreakBefore)
      .map((el) => el.id);

  afterEach(() => {
    document.head.innerHTML = '';
  });

  it('keeps data-break-before="page"', () => {
    expect(breaking(marked('<p id="a"></p><p id="b" data-break-before="page"></p>'))).toEqual(['b']);
  });

  it('moves data-break-after="page" onto the next element', () => {
    expect(breaking(marked('<p id="a" data-break-after="page"></p><p id="b"></p>'))).toEqual(['b']);
  });

  it('climbs out of containers to find the element after a break', () => {
    const copy = marked('<div id="a"><p id="a1"></p><p id="a2" data-break-after="page"></p></div><p id="b"></p>');
    expect(breaking(copy)).toEqual(['b']);
  });

  it('ignores a break after the very last element', () => {
    expect(breaking(marked('<p id="a"></p><p id="b" data-break-after="page"></p>'))).toEqual([]);
  });

  it('reads CSS break-before/after and legacy page-break-* from stylesheets', () => {
    const copy = marked(
      '<h2 id="a" class="chapter"></h2><p id="b" class="end"></p><p id="c"></p><p id="d" style="break-before: page"></p>',
      '.chapter { page-break-before: always } .end { break-after: page }',
    );
    expect(breaking(copy)).toEqual(['a', 'c', 'd']);
  });

  it('ignores non-forcing values', () => {
    const copy = marked('<p id="a" style="break-before: auto"></p><p id="b" style="break-after: avoid"></p><p id="c"></p>');
    expect(breaking(copy)).toEqual([]);
  });

  it('maps CSS break-inside: avoid to data-break="avoid" unless data-break is set', () => {
    const copy = marked(
      '<p id="a" class="keep"></p><p id="b" style="page-break-inside: avoid"></p><p id="c" class="keep" data-break="clip"></p><p id="d"></p>',
      '.keep { break-inside: avoid }',
    );
    const behavior = (id: string) => copy.querySelector(`#${id}`)?.getAttribute(BREAK_ATTRIBUTE);
    expect(['a', 'b', 'c', 'd'].map(behavior)).toEqual(['avoid', 'avoid', 'clip', null]);
  });

  it('keeps flex and grid containers with children side by side together', () => {
    // jsdom has no layout: children's boxes come from data-box="top left".
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      const [top = 0, left = 0] = (this.getAttribute('data-box') ?? '').split(' ').map(Number);
      return { top, left, bottom: top + 100, right: left + 100, width: 100, height: 100 } as DOMRect;
    });
    const copy = marked(
      [
        '<div id="row" style="display: flex"><div data-box="0 0"></div><div data-box="0 100"></div></div>',
        '<div id="grid" style="display: grid"><div data-box="0 0"></div><div data-box="0 100"></div></div>',
        '<div id="stack" style="display: grid"><div data-box="0 0"></div><div data-box="100 0"></div></div>',
        '<div id="block"><div data-box="0 0"></div><div data-box="0 100"></div></div>',
        '<div id="own" data-break="auto" style="display: flex"><div data-box="0 0"></div><div data-box="0 100"></div></div>',
      ].join(''),
    );
    const behavior = (id: string) => copy.querySelector(`#${id}`)?.getAttribute(BREAK_ATTRIBUTE);
    expect(['row', 'grid', 'stack', 'block', 'own'].map(behavior)).toEqual(['avoid', 'avoid', null, null, 'auto']);
  });

  it('does not touch the source', () => {
    marked('<p id="a" data-break-after="page"></p><p id="b"></p>');
    expect(document.querySelectorAll('[data-break-before]')).toHaveLength(0);
  });
});

describe('markBreakHints: keep with next', () => {
  function kept(markup: string, css = '', options = {}): string[] {
    document.head.innerHTML = css ? `<style>${css}</style>` : '';
    document.body.innerHTML = `<div id="src">${markup}</div>`;
    const source = document.getElementById('src') as HTMLElement;
    const copy = source.cloneNode(true) as HTMLElement;
    markBreakHints(source, copy, options);
    document.head.innerHTML = '';
    return Array.from(copy.querySelectorAll<HTMLElement>('*'))
      .filter(hasKeepWithNext)
      .map((el) => el.id);
  }

  it('keeps headings with next by default, like Word', () => {
    expect(kept('<h1 id="a"></h1><h3 id="b"></h3><p id="c"></p>')).toEqual(['a', 'b']);
  });

  it('lets a heading opt out with data-keep-with-next="false"', () => {
    expect(kept('<h2 id="a" data-keep-with-next="false"></h2><p id="b"></p>')).toEqual([]);
  });

  it('turns heading defaults off with keepHeadingsWithNext: false', () => {
    expect(kept('<h2 id="a"></h2><p id="b" data-keep-with-next></p>', '', { keepHeadingsWithNext: false })).toEqual([
      'b',
    ]);
  });

  it('reads CSS break-after: avoid and legacy page-break-after: avoid', () => {
    expect(
      kept(
        '<p id="a" class="lead"></p><p id="b" style="page-break-after: avoid"></p><p id="c"></p>',
        '.lead { break-after: avoid }',
      ),
    ).toEqual(['a', 'b']);
  });
});
