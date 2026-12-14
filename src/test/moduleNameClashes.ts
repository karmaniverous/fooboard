/**
 * Finds modules that share a name: two files in one directory whose
 * names, less a module extension, are the same or differ only in case.
 * Two mechanisms make such a pair break (the scan is broader than both;
 * see `MODULE_EXTENSIONS`):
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
 * `include` expansion ranks each below its group's `.ts`, `.mts` or
 * `.cts`. */
const DECLARATION_EXTENSIONS = ['.d.ts', '.d.mts', '.d.cts'];

/** The other module extensions: those of TypeScript's `include` priority
 * groups (`.ts`, `.tsx`, `.d.ts`; `.mts`, `.d.mts`; `.cts`, `.d.cts`) and
 * those Vite tries for an extensionless import (`.mjs`, `.js`, `.mts`,
 * `.ts`, `.jsx`, `.tsx`). All of them share one key, which is broader than
 * either mechanism: TypeScript prunes only within a group, and `.cts` or
 * `.d.mts` never stands in for `.ts`. Two modules named alike but for
 * their extensions still mislead a reader, and the repo has none, so the
 * scan rejects every such pair. Vite's `.json` is left out: this repo
 * imports JSON by its full name. */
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

/** The name an index module has, less its extension, ignoring case. */
const INDEX = 'index';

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

/** Every directory holding an index module, which `./name` resolves to
 * when no module `name` stands in for it. */
const indexDirectoriesOf = (files: readonly string[]): string[] =>
  unique(
    files.flatMap((file) => {
      const extension = moduleExtension(file);
      const name = path.posix.basename(file);
      const dir = path.posix.dirname(file);
      return extension !== undefined &&
        name.slice(0, -extension.length).toLowerCase() === INDEX
        ? [dir]
        : [];
    }),
  );

/** What a path competes as: a `module` (a module file, or a directory
 * holding an index module, either of which an import can reach in place of
 * the other) or a `directory` (any directory, which a case-insensitive
 * checkout merges with one differing only in case). Paths compete only
 * within their kind. */
type KeyKind = 'module' | 'directory';

/** `name`'s key (a module's already less its extension) as `kind`. */
const keyAs = (kind: KeyKind, name: string): string =>
  `${kind}:${name.toLowerCase()}`;

/** Each group of `files` (forward-slash paths) whose modules stand in for
 * one another, each group in path order, the groups by their first path.
 * Directories, listed with a trailing slash, count two ways: one holding
 * an index module stands in for a module of its name (`./cell` tries
 * `cell.ts` before `cell/index.ts`, so `Cell.ts` beside `cell/` takes its
 * place on a case-insensitive file system), and any two differing only in
 * case become one directory there. */
export function moduleNameClashes(files: readonly string[]): string[][] {
  const asDirectory = (dir: string, kind: KeyKind) => ({
    file: `${dir}/`,
    key: keyAs(kind, dir),
  });
  const keyed = [
    ...files.flatMap((file) => {
      const key = specifierKey(file);
      return key === undefined ? [] : [{ file, key: keyAs('module', key) }];
    }),
    ...indexDirectoriesOf(files).map((dir) => asDirectory(dir, 'module')),
    ...directoriesOf(files).map((dir) => asDirectory(dir, 'directory')),
  ];
  const groups = Object.values(group(keyed, ({ key }) => key)).flatMap(
    (members) =>
      members && members.length > 1
        ? [members.map(({ file }) => file).sort(byCodeUnit)]
        : [],
  );
  // Two index directories differing in case group both ways: list them once.
  return unique(groups, (paths) => paths.join('\0')).sort((a, b) =>
    byCodeUnit(a[0] ?? '', b[0] ?? ''),
  );
}
