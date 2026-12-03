import { describe, expect, it } from "vitest";
import { columnsForWidth, justifiedLayout, masonryColumns } from "@/lib/layout/gallery-layout";

const land = { width: 1500, height: 1000 };
const port = { width: 1000, height: 1500 };

describe("justifiedLayout", () => {
  it("fills every row except the last to the container width", () => {
    const items = Array.from({ length: 40 }, (_, i) => (i % 3 ? land : port));
    const rows = justifiedLayout(items, 1200, 260, 6);
    for (const row of rows.slice(0, -1)) {
      const w = row.items.reduce((n, it) => n + it.width, 0) + 6 * (row.items.length - 1);
      expect(w).toBeCloseTo(1200, 3);
      expect(row.height).toBeLessThanOrEqual(260);
    }
  });
  it("keeps every item and its aspect ratio, in order", () => {
    const items = Array.from({ length: 25 }, (_, i) => (i % 2 ? land : port));
    const rows = justifiedLayout(items, 900, 220, 4);
    const flat = rows.flatMap((r) => r.items);
    expect(flat.map((x) => x.index)).toEqual(items.map((_, i) => i));
    flat.forEach((x) => expect(x.width / x.height).toBeCloseTo(items[x.index].width / items[x.index].height, 5));
  });
  it("does not blow up a short last row", () => {
    const rows = justifiedLayout([land], 1600, 240, 6);
    expect(rows[0].height).toBe(240);
  });
  it("returns nothing for zero width", () => {
    expect(justifiedLayout([land], 0, 240, 6)).toEqual([]);
  });
});

describe("masonryColumns", () => {
  it("places every item exactly once and balances heights", () => {
    const items = Array.from({ length: 60 }, (_, i) => (i % 4 === 0 ? port : land));
    const cols = masonryColumns(items, 4);
    expect(cols.flat().sort((a, b) => a - b)).toEqual(items.map((_, i) => i));
    const heights = cols.map((c) => c.reduce((n, i) => n + items[i].height / items[i].width, 0));
    expect(Math.max(...heights) - Math.min(...heights)).toBeLessThan(1.6);
  });
  it("chooses fewer columns on phones", () => {
    expect(columnsForWidth(375)).toBe(2);
    expect(columnsForWidth(1920)).toBe(5);
  });
});
