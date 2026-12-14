/**
 * Tests that no two of the repo's modules share a name, less their
 * extensions and ignoring case; that none shares one with a directory
 * beside it holding an index module; and that no two directories beside
 * each other differ only in case. On Windows (and macOS by default)
 * `badgeStrip.ts` once took the place of `BadgeStrip.tsx`. The scan finds
 * such pairs (by case, by extension, a declaration file, an index
 * directory, a case-only directory pair), leaves apart names that only
 * share a prefix, sit in other directories or name a directory with no
 * index module, and finds none among the files git would commit (tracked,
 * or untracked and not ignored) that are on disk, so neither a local
 * ignored file nor a deletion not yet staged can fail it.
 *
 * @module
 */
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { moduleNameClashes } from './test/moduleNameClashes';

/** The repo's root. */
const ROOT = path.resolve(import.meta.dirname, '..');

/** The files git would commit: tracked or untracked, not ignored, and on
 * disk (a file deleted but not yet staged doesn't count), as
 * forward-slash paths from the root. */
function committableFiles(): string[] {
  let listed: string;
  try {
    listed = execFileSync(
      'git',
      ['ls-files', '-z', '--cached', '--others', '--exclude-standard'],
      { cwd: ROOT, encoding: 'utf8' },
    );
  } catch (err) {
    throw new Error(
      'listing files with `git ls-files` failed (see the cause): the module name scan needs git and a checkout it may read',
      { cause: err },
    );
  }
  return listed
    .split('\0')
    .filter((file) => file !== '' && existsSync(path.join(ROOT, file)));
}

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
    "finds a %s module sharing a .ts one's name, broader than both resolvers",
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

  it('finds a module beside a directory of the same name', () => {
    expect(
      moduleNameClashes(['a/Cell.ts', 'a/cell/index.ts', 'a/cell/view.ts']),
    ).toEqual([['a/Cell.ts', 'a/cell/']]);
  });

  it('finds a directory differing only in case from a module beside it', () => {
    expect(moduleNameClashes(['a/cell.ts', 'a/Cell/index.ts'])).toEqual([
      ['a/Cell/', 'a/cell.ts'],
    ]);
  });

  it('finds directories differing only in case, at every depth', () => {
    expect(moduleNameClashes(['a/Board/sub/x.ts', 'a/board/sub/y.ts'])).toEqual(
      [
        ['a/Board/', 'a/board/'],
        ['a/Board/sub/', 'a/board/sub/'],
      ],
    );
  });

  it('finds a directory whose index module differs in case', () => {
    expect(moduleNameClashes(['a/Cell.ts', 'a/cell/Index.tsx'])).toEqual([
      ['a/Cell.ts', 'a/cell/'],
    ]);
  });

  it('finds directories differing only in case when one holds an index module', () => {
    expect(moduleNameClashes(['a/Board/index.ts', 'a/board/view.ts'])).toEqual([
      ['a/Board/', 'a/board/'],
    ]);
  });

  it('takes index.d.ts as an index module, and index.test.ts as none', () => {
    expect(moduleNameClashes(['a/cell.ts', 'a/cell/index.d.ts'])).toEqual([
      ['a/cell.ts', 'a/cell/'],
    ]);
    expect(moduleNameClashes(['a/view.ts', 'a/view/index.test.ts'])).toEqual(
      [],
    );
  });

  it('leaves apart a module beside a directory with no index module', () => {
    expect(moduleNameClashes(['a/rules.tsx', 'a/rules/view.ts'])).toEqual([]);
  });

  it('lists index directories differing only in case once, beside their modules', () => {
    expect(
      moduleNameClashes(['a/Board/index.ts', 'a/board/index.tsx']),
    ).toEqual([
      ['a/Board/', 'a/board/'],
      ['a/Board/index.ts', 'a/board/index.tsx'],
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
    expect(moduleNameClashes(committableFiles())).toEqual([]);
  });
});
