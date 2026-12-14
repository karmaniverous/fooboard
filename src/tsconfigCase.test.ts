/**
 * Tests that every TypeScript project in the repo includes the same files
 * on a case-insensitive file system (Windows; macOS by default) as on
 * Linux, where CI runs. Expanding `include`, TypeScript skips a file when
 * one of the same name with a higher-priority extension is also matched
 * (`.ts` over `.tsx` over `.d.ts`), comparing names without case on such a
 * system: `badgeStrip.ts` once dropped `BadgeStrip.tsx` from the app's
 * project, so ESLint's project service couldn't find it there.
 *
 * @module
 */
import path from 'node:path';

import ts from 'typescript';
import { describe, expect, it } from 'vitest';

/** The repo's root. */
const ROOT = path.resolve(import.meta.dirname, '..');

/** The projects `tsconfig.json` references. */
const PROJECTS = [
  'tsconfig.app.json',
  'tsconfig.node.json',
  'tsconfig.e2e.json',
];

/** The files `project` includes, its names compared with or without case. */
function includedFiles(project: string, caseSensitive: boolean): string[] {
  const read = ts.readConfigFile(path.join(ROOT, project), (file) =>
    ts.sys.readFile(file),
  );
  const config: unknown = read.config;
  const host: ts.ParseConfigHost = {
    ...ts.sys,
    useCaseSensitiveFileNames: caseSensitive,
  };
  return ts.parseJsonConfigFileContent(config, host, ROOT).fileNames;
}

describe('the TypeScript projects', () => {
  it.each(PROJECTS)(
    '%s includes the same files when case is ignored',
    (project) => {
      expect(includedFiles(project, false)).toEqual(
        includedFiles(project, true),
      );
    },
  );
});
