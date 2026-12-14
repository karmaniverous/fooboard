/**
 * Styles shared by a cell, its line layout and its detail.
 *
 * @module
 */
import { ITEM_GAP_EM } from './packing';

/** The gap between items on a line (C-13). */
export const gapStyle = { gap: `${String(ITEM_GAP_EM)}em` };

/** Secondary text on the detail's dark surface (the sheet and the hover
 * card are slate in both themes): the theme's muted text is too dim on
 * it in light (spec.md §3.10, contrast; 4.5:1 or more on slate-900). */
export const SHEET_MUTED = 'text-slate-400';
