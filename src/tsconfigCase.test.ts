/**
 * Tests that every TypeScript project in the repo includes the same files
 * on a case-insensitive file system (Windows; macOS by default) as on
 * Linux, where CI runs. Expanding `include`, TypeScript skips a file when
 * one of the same name with a higher-priority extension in its group is
 * also matched (`.ts` over `.tsx` over `.d.ts`), comparing names without
 * case on such a system: `badgeStrip.ts` once dropped `BadgeStrip.tsx`
 * from the app's project, so ESLint's project service couldn't find it
 * there. Only that comparison is turned off here: `ts.sys.readDirectory`
 * still matches `include` and `exclude` patterns with case, which no
 * project here depends on (none has `exclude` or a mixed-case pattern).
 * Same-case pairs (`cell.ts`, `cell.tsx`) are pruned both ways, so
 * `src/moduleNameClashes.test.ts` catches those.
 *
 * @module
 */
import path from 'node:path';

import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';

/** The repo's root. */
const ROOT = path.resolve(import.meta.dirname, '..');

/** A tsconfig file, read as TypeScript reads it. */
const readConfig = (file: string) =>
  ts.readConfigFile(path.join(ROOT, file), (name) => ts.sys.readFile(name));

/** The part of `tsconfig.json` naming its projects. */
const SolutionSchema = z.object({
  references: z.array(z.object({ path: z.string() })),
});

/** The projects `tsconfig.json` references, as paths from the root. */
const projects = (): string[] =>
  SolutionSchema.parse(readConfig('tsconfig.json').config).references.map(
    (reference) => path.posix.normalize(reference.path),
  );

/** What `project` includes, its names compared with or without case, and
 * the problems reading or expanding it. */
function expand(project: string, caseSensitive: boolean) {
  const read = readConfig(project);
  const config: unknown = read.config;
  const host: ts.ParseConfigHost = {
    ...ts.sys,
    useCaseSensitiveFileNames: caseSensitive,
  };
  const parsed = ts.parseJsonConfigFileContent(config, host, ROOT);
  return {
    fileNames: parsed.fileNames,
    problems: [...(read.error ? [read.error] : []), ...parsed.errors].map(
      (problem) => ts.flattenDiagnosticMessageText(problem.messageText, '\n'),
    ),
  };
}

describe('the TypeScript projects', () => {
  it('are the ones tsconfig.json references', () => {
    expect(projects()).toEqual([
      'tsconfig.app.json',
      'tsconfig.node.json',
      'tsconfig.e2e.json',
    ]);
  });

  it.each(projects())(
    '%s reads cleanly and includes the same files when case is ignored',
    (project) => {
      const sensitive = expand(project, true);
      expect(sensitive.problems).toEqual([]);
      expect(expand(project, false).fileNames).toEqual(sensitive.fileNames);
    },
  );
});
