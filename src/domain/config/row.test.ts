import { describe, expect, it } from 'vitest';

import { RepoSchema } from './row';

describe('RepoSchema', () => {
  it('accepts an owner/name repo', () => {
    expect(RepoSchema.safeParse('acme/web-app').success).toBe(true);
  });

  it.each([['acme'], ['acme/web/app'], ['acme/web app'], ['/web-app']])(
    'refuses %o, saying the form it needs',
    (repo) => {
      expect(
        RepoSchema.safeParse(repo).error?.issues.map(({ message }) => message),
      ).toEqual(['repo must be "owner/name"']);
    },
  );
});
