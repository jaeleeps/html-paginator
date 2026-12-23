import type { PageBorder, PageConfig, PageDimensions, PageNumbering, PageSizePreset } from './types';
import { marginSides } from './pageFrame';

export const PAGE_SIZE_PRESETS: Record<PageSizePreset, PageDimensions> = {
  letter: { width: '8.5in', height: '11in' },
  legal: { width: '8.5in', height: '14in' },
  a4: { width: '210mm', height: '297mm' },
  a5: { width: '148mm', height: '210mm' },
};

export interface ResolvedPageConfig {
  size: PageDimensions;
  /** The margin, with the gutter and mirroring applied. */
  margin: string;
  mirrorMargins: boolean;
  gutter?: string;
  gutterPosition: NonNullable<PageConfig['gutterPosition']>;
  header: PageConfig['header'];
  footer: PageConfig['footer'];
  watermark: PageConfig['watermark'];
  /** Number of columns (1 = none). */
  columns: number;
  columnGap: string;
  columnRule?: string;
  lineNumbers?: PageConfig['lineNumbers'];
  headerDistance?: string;
  footerDistance?: string;
  verticalAlign: NonNullable<PageConfig['verticalAlign']>;
  pageBorder?: Required<PageBorder>;
  className?: string;
}

export const DEFAULT_COLUMN_GAP = '0.5in';

export const DEFAULT_MARGIN = '0';

/** Convert a size preset or explicit dimensions into dimensions. */
export function resolveSize(
  size: PageConfig['size'],
  orientation: PageConfig['orientation'] = 'portrait',
): PageDimensions {
  let dims: PageDimensions;
  if (size === undefined) {
    dims = PAGE_SIZE_PRESETS.letter;
  } else if (typeof size === 'string') {
    const preset = PAGE_SIZE_PRESETS[size];
    if (!preset) {
      throw new Error(`html-paginator: unknown page size preset "${size}"`);
    }
    dims = preset;
  } else {
    dims = size;
  }
  if (orientation === 'landscape') return { width: dims.height, height: dims.width };
  if (orientation !== 'portrait') {
    throw new Error(`html-paginator: unknown orientation "${orientation}" (expected portrait | landscape)`);
  }
  return dims;
}

function resolveColumns(columns: number | undefined): number {
  if (columns === undefined) return 1;
  if (!Number.isInteger(columns) || columns < 1) {
    throw new Error(`html-paginator: columns must be a positive integer, got ${columns}`);
  }
  return columns;
}

/** Width of one of `columns` columns sharing a box (CSS calc). */
export function columnWidth(columns: number, gap: string): string {
  return `calc((100% - ${columns - 1} * ${gap}) / ${columns})`;
}

/**
 * Name of the CSS named page (`@page <name>`) for a sheet size, so pages
 * of different sizes or orientations print on matching sheets.
 */
export function pageSizeName(size: PageDimensions): string {
  const part = (v: string) => v.trim().replace(/[^a-zA-Z0-9]+/g, '_');
  return `hp-${part(size.width)}-${part(size.height)}`;
}

/**
 * Word-style page variants ("Different First Page", "Different Odd & Even
 * Pages"). Odd/even follows the displayed page number, so it depends on
 * `pageNumbers.start`.
 */
export interface PageVariants {
  firstPage?: PageConfig;
  oddPages?: PageConfig;
  evenPages?: PageConfig;
  pageNumbers?: PageNumbering;
}

/**
 * Resolve the effective config for one page. Later layers win:
 * default page → odd/even variant → first-page variant → `overrides[page]`.
 *
 * `header: null` / `footer: null` in a layer explicitly removes the
 * header/footer for that page; an absent key inherits from earlier layers.
 */
export function resolvePageConfig(
  page: number,
  defaults: PageConfig | undefined,
  overrides: Record<number, PageConfig> | undefined,
  variants: PageVariants = {},
): ResolvedPageConfig {
  const pageNumber = (variants.pageNumbers?.start ?? 1) + page - 1;
  const even = pageNumber % 2 === 0;
  return bookMargins(
    mergePageLayers(defaults, even ? variants.evenPages : variants.oddPages, page === 1 ? variants.firstPage : undefined, overrides?.[page]),
    even,
  );
}

/**
 * Apply the gutter and mirror margins of a page (numbered `even` or odd) to
 * its resolved margin.
 */
export function bookMargins(config: ResolvedPageConfig, even: boolean): ResolvedPageConfig {
  if (!config.gutter && !config.mirrorMargins) return config;
  let [top, right, bottom, left] = marginSides(config.margin);
  if (config.mirrorMargins && even) [left, right] = [right, left];
  const inside = (side: string) => (config.gutter ? `calc(${side} + ${config.gutter})` : side);
  if (config.mirrorMargins) {
    if (even) right = inside(right);
    else left = inside(left);
  } else if (config.gutterPosition === 'top') top = inside(top);
  else if (config.gutterPosition === 'right') right = inside(right);
  else left = inside(left);
  return { ...config, margin: [top, right, bottom, left].join(' ') };
}

function resolveGutterPosition(value: PageConfig['gutterPosition']): ResolvedPageConfig['gutterPosition'] {
  if (value === undefined) return 'left';
  if (value !== 'left' && value !== 'right' && value !== 'top') {
    throw new Error(`html-paginator: gutterPosition must be left, right or top, got "${String(value)}"`);
  }
  return value;
}

/**
 * Merge page config layers, later ones winning per property, and resolve
 * size and margin defaults.
 */
export function mergePageLayers(...layers: (PageConfig | undefined)[]): ResolvedPageConfig {
  const merged: PageConfig = Object.assign({}, ...layers);
  return {
    size: resolveSize(merged.size, merged.orientation),
    margin: merged.margin ?? DEFAULT_MARGIN,
    mirrorMargins: merged.mirrorMargins === true,
    gutter: merged.gutter,
    gutterPosition: resolveGutterPosition(merged.gutterPosition),
    header: merged.header,
    footer: merged.footer,
    watermark: merged.watermark,
    columns: resolveColumns(merged.columns),
    columnGap: merged.columnGap ?? DEFAULT_COLUMN_GAP,
    columnRule: merged.columnRule,
    lineNumbers: merged.lineNumbers,
    headerDistance: merged.headerDistance,
    footerDistance: merged.footerDistance,
    verticalAlign: resolveVerticalAlign(merged.verticalAlign),
    pageBorder: resolvePageBorder(merged.pageBorder),
    className: merged.className,
  };
}

function resolvePageBorder(value: PageConfig['pageBorder']): Required<PageBorder> | undefined {
  if (value === undefined || value === null) return undefined;
  const border = typeof value === 'string' ? { border: value } : value;
  const from = border.from ?? 'edge';
  if (from !== 'edge' && from !== 'text') {
    throw new Error(`html-paginator: pageBorder.from must be edge or text, got "${String(from)}"`);
  }
  return { border: border.border, from, offset: border.offset ?? (from === 'edge' ? '24pt' : '4pt') };
}

const VERTICAL_ALIGNS = ['top', 'center', 'bottom'] as const;

function resolveVerticalAlign(value: PageConfig['verticalAlign']): ResolvedPageConfig['verticalAlign'] {
  if (value === undefined) return 'top';
  if (!VERTICAL_ALIGNS.includes(value)) {
    throw new Error(`html-paginator: verticalAlign must be top, center or bottom, got "${String(value)}"`);
  }
  return value;
}
