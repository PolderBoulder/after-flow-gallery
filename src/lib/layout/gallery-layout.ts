// Pure layout maths for the gallery engine (unit-tested in tests/unit/layout.test.ts).

export type Sized = { width: number; height: number };
export type JustifiedItem = { index: number; width: number; height: number };
export type JustifiedRow = { items: JustifiedItem[]; height: number };

/**
 * Justified rows (Flickr-style): fill each row to the container width while keeping
 * every photo's aspect ratio. The last row is left at the target height (not stretched).
 */
export function justifiedLayout(items: Sized[], containerWidth: number, targetHeight: number, gap: number): JustifiedRow[] {
  const rows: JustifiedRow[] = [];
  if (containerWidth <= 0) return rows;
  let current: number[] = [];
  let ratioSum = 0;
  const flush = (last: boolean) => {
    if (!current.length) return;
    const gaps = gap * (current.length - 1);
    let h = (containerWidth - gaps) / ratioSum;
    if (last && h > targetHeight * 1.25) h = targetHeight;
    const rowItems = current.map((i) => {
      const r = ratio(items[i]);
      return { index: i, width: r * h, height: h };
    });
    rows.push({ items: rowItems, height: h });
    current = [];
    ratioSum = 0;
  };
  items.forEach((it, i) => {
    current.push(i);
    ratioSum += ratio(it);
    const rowHeight = (containerWidth - gap * (current.length - 1)) / ratioSum;
    if (rowHeight <= targetHeight) flush(false);
  });
  flush(true);
  return rows;
}

/** Masonry: place each item into the currently shortest column (keeps reading order roughly top-down). */
export function masonryColumns(items: Sized[], columnCount: number): number[][] {
  const cols = Array.from({ length: Math.max(1, columnCount) }, () => [] as number[]);
  const heights = new Array(cols.length).fill(0);
  items.forEach((it, i) => {
    let target = 0;
    for (let c = 1; c < cols.length; c++) if (heights[c] < heights[target] - 0.001) target = c;
    cols[target].push(i);
    heights[target] += 1 / ratio(it);
  });
  return cols;
}

export function columnsForWidth(width: number) {
  if (width < 560) return 2;
  if (width < 1024) return 3;
  if (width < 1600) return 4;
  return 5;
}

export function targetRowHeight(width: number) {
  if (width < 560) return 180;
  if (width < 1024) return 240;
  return 320;
}

function ratio(it: Sized) {
  const r = it.width > 0 && it.height > 0 ? it.width / it.height : 1;
  return Math.min(Math.max(r, 0.25), 4);
}
