import { describe, expect, it } from 'vitest';
import {
  EMPTY_FIELD_STATE,
  historyModeFor,
  openedLayer,
  readFieldState,
  writeFieldState,
  type FieldUrlState,
} from './url-state';

const scopes = ['רעננה', 'בת ים'];

describe('field URL state', () => {
  it('round-trips scope and topic, Hebrew included', () => {
    const search = writeFieldState('', {
      scope: 'בת ים',
      topic: 'traffic',
      vote: null,
    });
    expect(readFieldState(search, scopes)).toEqual({
      scope: 'בת ים',
      topic: 'traffic',
      vote: null,
    });
  });

  it('keeps unrelated parameters untouched', () => {
    const search = writeFieldState('?canvasDebug=1&utm_source=x', {
      scope: 'רעננה',
      topic: null,
      vote: null,
    });
    const params = new URLSearchParams(search);
    expect(params.get('canvasDebug')).toBe('1');
    expect(params.get('utm_source')).toBe('x');
    expect(params.has('topic')).toBe(false);
  });

  it('clears to an empty query when nothing is selected', () => {
    expect(
      writeFieldState('?scope=a&topic=safety', {
        scope: null,
        topic: 'safety',
        vote: null,
      })
    ).toBe('');
  });

  it('ignores an unknown scope and drops its topic', () => {
    expect(readFieldState('?scope=nowhere&topic=safety', scopes)).toEqual(EMPTY_FIELD_STATE);
  });

  it('ignores an unknown topic but keeps a known scope', () => {
    const search = `?scope=${encodeURIComponent('רעננה')}&topic=weather`;
    expect(readFieldState(search, scopes)).toEqual({
      scope: 'רעננה',
      topic: null,
      vote: null,
    });
  });

  it('accepts the overflow and uncategorised groups', () => {
    for (const topic of ['overflow', 'uncategorised'] as const) {
      const search = writeFieldState('', { scope: 'רעננה', topic, vote: null });
      expect(readFieldState(search, scopes).topic).toBe(topic);
    }
  });
});

describe('the open proposal', () => {
  const id = '011f1186-2db8-4cd6-a9f8-e40f53276479';

  it('round-trips an open vote under its scope', () => {
    const search = writeFieldState('', {
      scope: 'רעננה',
      topic: 'safety',
      vote: id,
    });
    expect(readFieldState(search, scopes)).toEqual({
      scope: 'רעננה',
      topic: 'safety',
      vote: id,
    });
  });

  it('ignores a vote parameter that is not a vote id', () => {
    const search = `?scope=${encodeURIComponent('רעננה')}&vote=../admin`;
    expect(readFieldState(search, scopes).vote).toBeNull();
  });

  it('drops the vote with its scope', () => {
    expect(writeFieldState(`?vote=${id}`, { scope: null, topic: null, vote: id })).toBe('');
  });
});

describe('historyModeFor', () => {
  const at = (
    scope: string | null,
    topic: FieldUrlState['topic'],
    vote: string | null = null
  ): FieldUrlState => ({ scope, topic, vote });

  it('pushes when a group opens, so back closes it', () => {
    expect(historyModeFor(at('רעננה', null), at('רעננה', 'safety'))).toBe('push');
  });

  it('replaces when moving between groups, closing, or switching scope', () => {
    expect(historyModeFor(at('רעננה', 'safety'), at('רעננה', 'traffic'))).toBe('replace');
    expect(historyModeFor(at('רעננה', 'safety'), at('רעננה', null))).toBe('replace');
    expect(historyModeFor(at('רעננה', null), at('בת ים', null))).toBe('replace');
  });

  it('pushes when a proposal opens and replaces when it closes or changes', () => {
    expect(historyModeFor(at('רעננה', 'safety'), at('רעננה', 'safety', 'a'))).toBe('push');
    expect(historyModeFor(at('רעננה', 'safety', 'a'), at('רעננה', 'safety', 'b'))).toBe('replace');
    expect(historyModeFor(at('רעננה', 'safety', 'a'), at('רעננה', 'safety'))).toBe('replace');
  });

  it('steps back when closing exactly what the last push opened', () => {
    expect(historyModeFor(at('רעננה', 'safety', 'a'), at('רעננה', 'safety'), 'vote')).toBe('back');
    expect(historyModeFor(at('רעננה', 'safety'), at('רעננה', null), 'topic')).toBe('back');
  });

  it('rewrites instead when the close came with another change or no push', () => {
    expect(historyModeFor(at('רעננה', 'safety', 'a'), at('בת ים', null), 'vote')).toBe('replace');
    expect(historyModeFor(at('רעננה', 'safety'), at('רעננה', null), 'vote')).toBe('replace');
    expect(historyModeFor(at('רעננה', 'safety'), at('רעננה', null), null)).toBe('replace');
  });

  it('names the layer a push opened', () => {
    expect(openedLayer(at('רעננה', 'safety'), at('רעננה', 'safety', 'a'))).toBe('vote');
    expect(openedLayer(at('רעננה', null), at('רעננה', 'safety'))).toBe('topic');
  });
});
