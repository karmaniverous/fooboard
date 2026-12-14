/**
 * Finds module files that one import specifier could reach on a
 * case-insensitive file system (Windows, and macOS by default): two files
 * in one directory whose names, less a resolvable extension, differ at
 * most in case. TypeScript and Vite resolve an extensionless import by
 * trying extensions in order, so on such a system `./BadgeStrip` reaches
 * `badgeStrip.ts` before `BadgeStrip.tsx`, and the component is never
 * part of the program; on Linux, where CI runs, both resolve as written.
 *
 * @module
 */
import path from 'node:path';

import { group } from 'radash';

/** The extensions an extensionless import may resolve to. */
const RESOLVED_EXTENSIONS = new Set([
  '.ts',
  '.tsx',
  '.js',
  '.jsx',
  '.mts',
  '.cts',
]);

/** The name `file` is imported by in its directory, ignoring case, or
 * `undefined` when an import can't name it without its extension. */
const specifierKey = (file: string): string | undefined => {
  const extension = path.posix.extname(file);
  if (!RESOLVED_EXTENSIONS.has(extension)) return undefined;
  return file.slice(0, -extension.length).toLowerCase();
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
