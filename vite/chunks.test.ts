import { createRequire } from 'node:module';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import viteConfig from '../vite.config';
import { vendorChunk } from './chunks';

/** A module id as Rolldown gives it: absolute, with forward slashes. */
const rolldownId = (file: string): string => file.replaceAll('\\', '/');

const root = path.resolve(import.meta.dirname, '..');
const zod = createRequire(import.meta.url).resolve('zod');
const zodJitless = path.join(root, 'src', 'zodJitless.ts');

describe('vendorChunk', () => {
  it('puts zod in a vendor chunk', () => {
    expect(vendorChunk(rolldownId(zod))).toBeDefined();
  });

  it.each([
    ['as Rolldown gives it', rolldownId(zodJitless)],
    ['with Windows separators', zodJitless.replaceAll('/', '\\')],
  ])('puts src/zodJitless.ts in zod’s chunk, %s', (_form, id) => {
    expect(vendorChunk(id)).toBe(vendorChunk(rolldownId(zod)));
  });

  it('leaves the app’s other modules, zodJitless’s test and its raw text to Rolldown', () => {
    expect(vendorChunk(`${rolldownId(zodJitless)}?raw`)).toBe(undefined);
    expect(vendorChunk(rolldownId(path.join(root, 'src', 'main.tsx')))).toBe(
      undefined,
    );
    expect(
      vendorChunk(rolldownId(path.join(root, 'src', 'zodJitless.test.ts'))),
    ).toBe(undefined);
  });

  it.each([
    ['react-dom', 'react-vendor'],
    ['@aws-sdk/client-amplify', 'aws-amplify'],
    ['lucide-react', 'ui-vendor'],
    ['json-p3', 'data-vendor'],
  ])('puts %s in %s', (pkg, chunk) => {
    expect(
      vendorChunk(rolldownId(path.join(root, 'node_modules', pkg, 'index.js'))),
    ).toBe(chunk);
  });
});

describe('the build’s code-splitting groups', () => {
  it('label each group named by a function, or Rolldown warns at every build', () => {
    const output = viteConfig.build?.rolldownOptions?.output;
    const splitting = Array.isArray(output) ? undefined : output?.codeSplitting;
    const groups =
      typeof splitting === 'object' ? (splitting.groups ?? []) : [];
    expect(groups).not.toHaveLength(0);
    expect(
      groups.filter(
        ({ name, debugName }) => typeof name === 'function' && !debugName,
      ),
    ).toEqual([]);
  });
});
