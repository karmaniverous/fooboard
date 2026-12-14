/**
 * Packing a cell's content into lines (spec.md C-13): the lead (icon,
 * label, badge strip) has the first line; when everything fits on it, the board
 * is one line per cell. Otherwise the items fill the following lines left
 * to right, starting a new line only when the next will not fit, and one
 * arrangement (the most demanding content's breaks) applies to every cell.
 * Free text needs only a few characters and is cut off. Badge strips and group
 * labels are measured as drawn, at their own sizes (`boardText`). Pure.
 *
 * @module
 */
import {
  type ChipSize,
  labelWidth,
  stripWidth,
  type TextEms,
} from './boardText';

/** The items a cell can show after its lead, in display order. */
export type ItemKey = 'time' | 'commit' | 'branch' | 'message' | 'extra';

/** One line per cell, or items packed onto lines after the lead's. */
export type CellFormat = 'line' | 'packed';

/** Space between items on a line, in ems. */
export const ITEM_GAP_EM = 0.45;
/** Free text needs room for at least this many characters. */
const FREE_TEXT_MIN_CHARS = 8;
export interface Item {
  key: ItemKey;
  text: string;
  /** Free text: needs only a few characters, cut off with "…". */
  free?: boolean;
  /** The badge strip drawn after this item (the commit, from rung 3):
   * room for the widest of these. */
  strips?: readonly (readonly ChipSize[])[];
}

/** What one box shows at a rung: the unbreakable lead (with an optional
 * badge strip), then items. */
export interface Content {
  /** Columns the box spans (group labels); its width is shared by them. */
  span?: number;
  lead: string;
  /** The lead is a group label, drawn in capitals at the label size. */
  label?: boolean;
  /** The badge strip after the lead: room for the widest of these. */
  strips?: readonly (readonly ChipSize[])[];
  /** Room kept after the lead, in ems (a header's or label's settings
   * gear), so what appears there never reflows the board. */
  trail?: number;
  items: readonly Item[];
}

export type Measure = (text: string, fontPx: number) => number;

/** Which line each item sits on; line 0 is the lead's. */
export type LineMap = Partial<Record<ItemKey, number>>;

/** Widths of a content's lead and items at a text size, the smaller
 * texts at `ems`. */
function widths(
  content: Content,
  fontPx: number,
  measure: Measure,
  ems: TextEms,
) {
  const gap = ITEM_GAP_EM * fontPx;
  // Every strip a status cell may show is reserved (0.4.0, Decision 124).
  const strip = (strips?: readonly (readonly ChipSize[])[]) =>
    Math.max(
      0,
      ...(strips ?? [])
        .filter((s) => s.length > 0)
        .map((s) => gap + stripWidth(s, fontPx, ems, measure)),
    );
  const freeMin = measure('x'.repeat(FREE_TEXT_MIN_CHARS), fontPx);
  return {
    gap,
    lead:
      (content.label
        ? labelWidth(content.lead, fontPx, ems, measure)
        : measure(content.lead, fontPx)) +
      strip(content.strips) +
      (content.trail ?? 0) * fontPx,
    items: content.items.map(
      (i) =>
        (i.free
          ? Math.min(measure(i.text, fontPx), freeMin)
          : measure(i.text, fontPx)) + strip(i.strips),
    ),
  };
}

/** The narrowest width a content can be packed into. */
export function minWidth(
  content: Content,
  fontPx: number,
  measure: Measure,
  ems: TextEms,
): number {
  const w = widths(content, fontPx, measure, ems);
  return Math.max(w.lead, ...w.items) / Math.max(1, content.span ?? 1);
}

/** Pack a content into `width`: everything on one line if it fits, else
 * the lead alone, then items left to right across the following lines.
 * Returns null when the lead or an item cannot fit at all. */
export function packContent(
  content: Content,
  width: number,
  fontPx: number,
  measure: Measure,
  ems: TextEms,
): { oneLine: boolean; lines: number; lineOf: LineMap } | null {
  const span = Math.max(1, content.span ?? 1);
  const room = width * span;
  const w = widths(content, fontPx, measure, ems);
  if (w.lead > room + 0.01) return null;
  const all = w.lead + w.items.reduce((sum, x) => sum + w.gap + x, 0);
  if (all <= room + 0.01) {
    const lineOf: LineMap = {};
    for (const i of content.items) lineOf[i.key] = 0;
    return { oneLine: true, lines: 1, lineOf };
  }
  if (w.items.some((x) => x > room + 0.01)) return null;
  const lineOf = greedy(content, w, room);
  const last = Math.max(0, ...Object.values(lineOf));
  return { oneLine: false, lines: last + 1, lineOf };
}

/** Fill items left to right from line 1, a new line when the next will
 * not fit. */
function greedy(
  content: Content,
  w: { gap: number; items: number[] },
  room: number,
): LineMap {
  const lineOf: LineMap = {};
  let line = 1;
  let used = 0;
  for (const [n, item] of content.items.entries()) {
    const x = w.items[n] ?? 0;
    const need = used > 0 ? w.gap + x : x;
    if (used > 0 && used + need > room + 0.01) {
      line += 1;
      used = x;
    } else {
      used += need;
    }
    lineOf[item.key] = line;
  }
  return lineOf;
}

/** Pack every content at one width, as one arrangement: one line only if
 * all fit on one; otherwise the breaks of the richest content apply to all.
 * Null when anything cannot fit. */
export function packBoard(
  contents: readonly Content[],
  width: number,
  fontPx: number,
  measure: Measure,
  ems: TextEms,
): { format: CellFormat; lines: number; lineOf: LineMap } | null {
  const packs = [];
  for (const c of contents) {
    const p = packContent(c, width, fontPx, measure, ems);
    if (!p) return null;
    packs.push({ c, p });
  }
  if (packs.every(({ p }) => p.oneLine)) {
    const lineOf: LineMap = {};
    for (const { p } of packs) Object.assign(lineOf, p.lineOf);
    return { format: 'line', lines: 1, lineOf };
  }
  // If one cell wraps, all wrap: every content is packed after the lead's
  // line, and the richest content's breaks win for shared items.
  const ordered = [...packs].sort(
    (a, b) => b.c.items.length - a.c.items.length,
  );
  const lineOf: LineMap = {};
  for (const { c } of ordered) {
    const room = width * Math.max(1, c.span ?? 1);
    const own = greedy(c, widths(c, fontPx, measure, ems), room);
    for (const { key } of c.items) {
      const line = own[key];
      if (line !== undefined) lineOf[key] ??= line;
    }
  }
  let lines = 1;
  for (const { c } of packs) {
    for (const i of c.items) lines = Math.max(lines, (lineOf[i.key] ?? 0) + 1);
  }
  return { format: 'packed', lines, lineOf };
}
