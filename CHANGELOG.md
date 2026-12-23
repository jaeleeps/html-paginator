# Changelog

All notable changes to html-paginator. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project uses [semantic versioning](https://semver.org/).

## [Unreleased]

### Added

- **Overflow reporting.** `paginate()` returns `overflows`, listing content that runs past the bottom of a page as `{ page, element, clipped }`: an unsplittable block taller than a page, or content that renders taller than it was measured (each rendered page is checked). Such pages get `data-hp-overflow`. The print handle's `run()` and `runWhenReady()` now return the result too, so a headless PDF pipeline can fail instead of shipping clipped pages.
- **Page classes.** `className` in any page layer (default, first, odd/even, override, section) adds classes to its pages, and pages carry their section name as `data-page-section`. `pagesClass` adds classes to the pages container, so CSS scoped to the source's classes (`.report p`) keeps applying to the pages. Both are on the measuring probe as well. Declaratively: `data-hp-class`, `data-hp-pages-class`.
- **Table captions on continuation pages:** `repeatTableCaption`, or `data-repeat-caption` per table. Style the repeats with `table[data-hp-continued] > caption`.
- **Least rows at a table split:** `minTableRows`, or `data-min-rows="N"` (or `"N M"`) per table, so a header is never left at the foot of a page with a single row. Engine hook: `minSplit`.
- `html-paginator/auto/global`: the auto entry as a classic script (`dist/auto.global.js`), for HTML injected with Puppeteer's `page.setContent`. The README documents it, and that the `html-paginator/global` bundle's `window.htmlPaginator` is the API namespace (`htmlPaginator.bindPrintPagination().runWhenReady()`), not the print handle.
- `repository`, `homepage` and `bugs` in package.json.

### Fixed

- Flex and grid rows of side-by-side columns are kept together (as `data-break="avoid"`) instead of splitting between columns, which put one column on the next page. Flex columns and one-column grids still split; `data-break="auto"` opts a row out.
- Items are measured after the items already on their page, so styles that depend on siblings (`.a + .a { margin-top }`, `:not(:first-child)`) no longer overflow pages, and margins collapsing between items no longer waste space. `MeasureAdapter.measure` receives those items as an optional third argument.

## [1.1.0] - 2026-11-08

Word-like layout: sections, footnotes and endnotes, a table of contents and an index, columns, running headers, facing pages and more. Everything new is opt-in, and no export was removed, but **existing documents can paginate differently** (see Changed).

### Changed

- **Paragraphs split between lines.** An element with `data-break="auto"` (the default) that holds inline text now splits between lines where it used to move to the next page whole, keeping at least 2 lines on each side (CSS `orphans` / `widows`). Pages come out fuller and a document can have fewer pages. Use `data-break="avoid"` to keep an element whole. (#20)
- **Table rows split across pages** at a line, across all cells, when a row does not fit. (#22)
- **Headings keep with the next element** (Word's "Keep with next"), so a heading is no longer left alone at the foot of a page. Turn it off with `keepHeadingsWithNext: false`. (#17)
- Items are measured on the page they land on (its margins, header and footer), and collapsed margins are measured correctly. (#12, #31)
- `MeasureAdapter.measure` receives the page number as an optional second argument (#12). `PageContext.page` is the physical page index; the new `pageNumber` holds the displayed number (#15).
- `VERSION` now reports the package version; it was stuck at `0.0.1`.

### Added

- **Page breaks and numbering:** forced page breaks (`data-break-before` / `data-break-after`, CSS `break-*`) (#14); page number formats and a start number (#15); chapter numbers in page numbers (#40).
- **Page variants and sections:** different first page and odd/even pages (#16); sections with their own numbering, headers and footers, starting on an odd or even page (#18); continuous section breaks (#37); Link to Previous (`linkToPrevious`) (#58, #59).
- **Page setup:** landscape orientation (#31); watermarks and page backgrounds (#32); header and footer distance from the sheet edge (#36); vertical alignment (#44); page borders (#45); mirror margins and gutter (#46); gutter position (#55).
- **Columns:** multi-column sections with a line between (#33); column balancing before continuous breaks and with `balanceColumns` (#37, #39, #43).
- **Tables:** columns kept aligned across pages (#23); per-table header repeat (#27).
- **Notes:** footnotes (#24) with numbering options (#26), continuation onto the next page (#30), position beneath the text (#50) and a continuation notice (#56); endnotes (#28), at the end of each section if wanted (#47); declarative note options (#48).
- **Fields and references:** table of contents and page references (#21); page fields in content (#25); numbered captions, cross-references and lists of figures (#29), with chapter numbers (#34); an index, repaginated with its real page numbers (#51).
- **Other:** line numbers (#35); running headers (Word STYLEREF) (#38); `whenContentReady` and `paginateWhenReady()` to wait for images and web fonts (#52); right-to-left columns and line numbers (#53).
- `examples/showcase.html`, a short book using most of the above, and README diagrams (#60).

### Fixed

- Content lost when a split container retried on a fresh page (#9).
- Loose text and `tfoot` dropped when splitting DOM content (#10).
- Feature interactions found by a kitchen-sink end-to-end test (#41).

### Performance

- Fewer column balancing trials (#42), and one measuring probe in the document at a time: about twice as fast on long documents (#54).

## [1.0.1] - 2026-08-23

### Fixed

- README images on npm.

## [1.0.0] - 2026-08-23

Initial release: greedy first-fit pagination with per-page headers and footers, `data-break` control, table splitting with repeated headers, a declarative mode and print-ready output.

[1.1.0]: https://github.com/jaeleeps/html-paginator/compare/21426b4...v1.1.0
[1.0.1]: https://www.npmjs.com/package/html-paginator/v/1.0.1
[1.0.0]: https://www.npmjs.com/package/html-paginator/v/1.0.0
