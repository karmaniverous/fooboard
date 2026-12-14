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

import { group } from 'radash';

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

/** Each group of `files` (forward-slash paths) one import could reach on
 * a case-insensitive file system, each group sorted, in path order. */
export function moduleNameClashes(files: readonly string[]): string[][] {
  const keyed = files.flatMap((file) => {
    const key = specifierKey(file);
    return key === undefined ? [] : [{ file, key }];
  });
  return Object.values(group(keyed, ({ key }) => key))
    .flatMap((members) =>
      members && members.length > 1
        ? [members.map(({ file }) => file).sort()]
        : [],
    )
    .sort((a, b) => (a[0] ?? '').localeCompare(b[0] ?? ''));
}
