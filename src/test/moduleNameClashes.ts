/**
 * Finds modules that stand in for one another: two files in one directory
 * whose names, less a module extension, are the same or differ only in
 * case. Two mechanisms make such a pair break:
 *
 * - Expanding a project's `include`, TypeScript skips a file when one of
 *   the same name with a higher-priority extension is also matched
 *   (`.ts` over `.tsx`). On Windows (and macOS by default) it compares the
 *   names without case, so `badgeStrip.ts` dropped `BadgeStrip.tsx` from
 *   the app's project there and ESLint's project service couldn't find it
 *   (`src/tsconfigCase.test.ts` checks the projects themselves). A
 *   same-case pair (`cell.ts`, `cell.tsx`) is dropped on Linux too.
 * - TypeScript and Vite resolve an extensionless import by trying
 *   extensions in order, so on such a system `./BadgeStrip` reached
 *   `badgeStrip.ts`, and typecheck and build failed there.
 *
 * On Linux, where CI runs, a pair differing in case passes both.
 *
 * @module
 */
import path from 'node:path';

import { group, unique } from 'radash';

/** Declaration extensions, each one extension of two parts: TypeScript's
 * `include` expansion ranks them below `.ts`, `.mts` and `.cts`. */
const DECLARATION_EXTENSIONS = ['.d.ts', '.d.mts', '.d.cts'];

/** The other extensions a module may stand in with: TypeScript's
 * `include` priority groups (`.ts`, `.tsx`; `.mts`; `.cts`) and what Vite
 * tries for an extensionless import (`.mjs`, `.js`, `.mts`, `.ts`, `.jsx`,
 * `.tsx`). Vite's `.json` is left out: this repo imports JSON by its
 * full name. */
const MODULE_EXTENSIONS = new Set([
  '.ts',
  '.tsx',
  '.mts',
  '.cts',
  '.mjs',
  '.js',
  '.jsx',
]);

/** `file`'s module extension, or `undefined` when it isn't a module. */
const moduleExtension = (file: string): string | undefined => {
  const declaration = DECLARATION_EXTENSIONS.find((e) => file.endsWith(e));
  if (declaration !== undefined) return declaration;
  const extension = path.posix.extname(file);
  return MODULE_EXTENSIONS.has(extension) ? extension : undefined;
};

/** `file`'s path less its module extension, ignoring case, or
 * `undefined` when it isn't a module. */
const specifierKey = (file: string): string | undefined => {
  const extension = moduleExtension(file);
  return extension === undefined
    ? undefined
    : file.slice(0, -extension.length).toLowerCase();
};

/** Orders paths by UTF-16 code unit (uppercase before lowercase), as
 * `Array.prototype.sort` does by default, so the order is the same on
 * every machine whatever its locale. */
const byCodeUnit = (a: string, b: string): number =>
  a < b ? -1 : a > b ? 1 : 0;

/** Every directory holding one of `files`, without its trailing slash. */
const directoriesOf = (files: readonly string[]): string[] =>
  unique(
    files.flatMap((file) =>
      file
        .split('/')
        .slice(0, -1)
        .map((_, i, parts) => parts.slice(0, i + 1).join('/')),
    ),
  );

/** Each group of `files` (forward-slash paths) whose modules stand in for
 * one another, each group in path order, the groups by their first path.
 * The directories holding them count too, listed with a trailing slash:
 * `./cell` tries `cell.ts` before `cell/index.ts`, so `Cell.ts` beside
 * `cell/` stands in for it on a case-insensitive file system. */
export function moduleNameClashes(files: readonly string[]): string[][] {
  const keyed = [
    ...files.flatMap((file) => {
      const key = specifierKey(file);
      return key === undefined ? [] : [{ file, key }];
    }),
    ...directoriesOf(files).map((dir) => ({
      file: `${dir}/`,
      key: dir.toLowerCase(),
    })),
  ];
  return Object.values(group(keyed, ({ key }) => key))
    .flatMap((members) =>
      members && members.length > 1
        ? [members.map(({ file }) => file).sort(byCodeUnit)]
        : [],
    )
    .sort((a, b) => byCodeUnit(a[0] ?? '', b[0] ?? ''));
}
