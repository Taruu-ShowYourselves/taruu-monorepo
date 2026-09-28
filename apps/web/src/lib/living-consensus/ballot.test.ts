import { describe, expect, it } from 'vitest';
import { DEFAULT_BALLOT_OPTIONS } from '@sync/shared';
import { byAuthoring } from './ballot';

const at = '2026-05-01T09:00:00.000Z';
const labels = (options: readonly { label: string }[]) => options.map((option) => option.label);

describe('byAuthoring', () => {
  it('reads the authoring table, even when every option shares one created_at', () => {
    // The ingest writes a topic's options in one statement, so created_at ties;
    // ids chosen so that an id order would lead with "נגד".
    const options = [
      { id: 'c', label: 'נמנע', createdAt: at },
      { id: 'a', label: 'נגד', createdAt: at },
      { id: 'b', label: 'בעד', createdAt: at },
    ];
    expect(labels([...options].sort(byAuthoring))).toEqual([...DEFAULT_BALLOT_OPTIONS]);
  });

  it('places the table over creation time', () => {
    const options = [
      { id: '1', label: 'נגד', createdAt: '2026-05-01T09:00:00.000Z' },
      { id: '2', label: 'בעד', createdAt: '2026-05-02T09:00:00.000Z' },
    ];
    expect(labels([...options].sort(byAuthoring))).toEqual(['בעד', 'נגד']);
  });

  it('puts a label outside the table after every known one, then by creation, then id', () => {
    const options = [
      { id: 'z', label: 'בהמשך', createdAt: at },
      { id: 'y', label: 'אחר', createdAt: '2026-04-01T09:00:00.000Z' },
      { id: 'x', label: 'בעד', createdAt: '2026-06-01T09:00:00.000Z' },
      { id: 'w', label: 'לא יודע', createdAt: at },
    ];
    expect(labels([...options].sort(byAuthoring))).toEqual(['בעד', 'אחר', 'לא יודע', 'בהמשך']);
  });

  it('matches a table label with stray whitespace', () => {
    const options = [
      { id: 'a', label: ' נגד ', createdAt: at },
      { id: 'b', label: 'בעד', createdAt: at },
    ];
    expect(labels([...options].sort(byAuthoring))).toEqual(['בעד', ' נגד ']);
  });
});
