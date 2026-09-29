import { describe, expect, it } from 'vitest';
import { buildScopes } from './scopes';

describe('buildScopes', () => {
  it('counts open votes per municipality, the busiest first, ties by Hebrew collation', () => {
    const scopes = buildScopes([
      { municipality: 'רעננה' },
      { municipality: 'חולון' },
      { municipality: 'רעננה' },
      { municipality: 'אשדוד' },
    ]);
    expect(scopes).toEqual([
      { kind: 'municipality', id: 'רעננה', openCount: 2 },
      { kind: 'municipality', id: 'אשדוד', openCount: 1 },
      { kind: 'municipality', id: 'חולון', openCount: 1 },
    ]);
  });

  it('is empty for no votes', () => {
    expect(buildScopes([])).toEqual([]);
  });
});
