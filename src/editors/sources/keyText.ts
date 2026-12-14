/**
 * What a source rule key's header says: how many translations it has.
 * Pure.
 *
 * @module
 */

/** A key's header summary. */
export const translationCount = (n: number): string =>
  n === 1 ? '1 translation' : `${String(n)} translations`;
