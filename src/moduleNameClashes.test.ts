/**
 * Tests that no two of the repo's modules can be reached by one import
 * on a case-insensitive file system (Windows; macOS by default), where
 * `./BadgeStrip` once reached `badgeStrip.ts` instead of
 * `BadgeStrip.tsx`: the scan finds such a pair (by case or by extension
 * alone), leaves apart names that only share a prefix or sit in other
 * directories, and finds none in `src`, `vite`, `scripts`, `e2e` or the
 * root's config files.
 *
 * @module
 */
import { readdirSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { moduleNameClashes } from './test/moduleNameClashes';

/** The repo's root. */
const ROOT = path.resolve(import.meta.dirname, '..');

/** The directories whose modules import one another, read recursively. */
const MODULE_DIRS = ['src', 'vite', 'scripts', 'e2e'];

/** Every file under `dir`, as a forward-slash path from the root. */
const filesUnder = (dir: string): string[] =>
  readdirSync(path.join(ROOT, dir), { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) =>
      path
        .relative(ROOT, path.join(entry.parentPath, entry.name))
        .replaceAll('\\', '/'),
    );

/** The root's own files (its config modules). */
const rootFiles = (): string[] =>
  readdirSync(ROOT, { withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => entry.name);

describe('the module name clash scan', () => {
  it('finds names that differ only in case and extension', () => {
    expect(
      moduleNameClashes([
        'src/board/BadgeStrip.tsx',
        'src/board/badgeStrip.ts',
        'src/board/Cell.tsx',
      ]),
    ).toEqual([['src/board/BadgeStrip.tsx', 'src/board/badgeStrip.ts']]);
  });

  it('finds names that differ only in extension', () => {
    expect(moduleNameClashes(['a/cell.ts', 'a/cell.tsx'])).toEqual([
      ['a/cell.ts', 'a/cell.tsx'],
    ]);
  });

  it('finds a declaration file and an .mjs module standing in for a module', () => {
    expect(
      moduleNameClashes([
        'a/Cell.d.ts',
        'a/cell.ts',
        'b/view.mjs',
        'b/View.tsx',
      ]),
    ).toEqual([
      ['a/Cell.d.ts', 'a/cell.ts'],
      ['b/View.tsx', 'b/view.mjs'],
    ]);
  });

  it.each(['.mts', '.cts', '.js', '.jsx', '.mjs', '.d.mts', '.d.cts'])(
    'finds a %s module standing in for a .ts one',
    (extension) => {
      expect(moduleNameClashes(['a/cell.ts', `a/Cell${extension}`])).toEqual([
        [`a/Cell${extension}`, 'a/cell.ts'],
      ]);
    },
  );

  it('lists each group in path order, and the groups by their first path', () => {
    expect(
      moduleNameClashes(['b/view.ts', 'b/View.tsx', 'a/cell.tsx', 'a/Cell.ts']),
    ).toEqual([
      ['a/Cell.ts', 'a/cell.tsx'],
      ['b/View.tsx', 'b/view.ts'],
    ]);
  });

  it('leaves apart other directories, shared prefixes and non-modules', () => {
    expect(
      moduleNameClashes([
        'a/cell.ts',
        'b/Cell.tsx',
        'a/cellView.ts',
        'a/cell.test.ts',
        'a/Cell.css',
        'a/cell.json',
      ]),
    ).toEqual([]);
  });
});

describe("the repo's modules", () => {
  it('never share an import name on a case-insensitive file system', () => {
    expect(
      moduleNameClashes([...MODULE_DIRS.flatMap(filesUnder), ...rootFiles()]),
    ).toEqual([]);
  });
});
