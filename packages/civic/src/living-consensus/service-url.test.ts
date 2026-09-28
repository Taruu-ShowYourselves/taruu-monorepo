import { describe, expect, it } from 'vitest';
import { styleLabelsOf, stylesUrlOf } from './service-url';

describe('the service addresses', () => {
  it('finds the catalogue beside the socket, over http', () => {
    expect(stylesUrlOf('ws://127.0.0.1:8790/ws')).toBe('http://127.0.0.1:8790/styles');
    expect(stylesUrlOf('wss://render.example.org/ws?x=1')).toBe('https://render.example.org/styles');
    expect(stylesUrlOf('not a url')).toBeNull();
  });

  it('keeps the labelled rows of a catalogue and nothing else', () => {
    expect(
      styleLabelsOf({
        styles: [
          { id: 'press', label: { he: 'עיתון', en: 'Press' }, print: { kind: 'blend' } },
          { id: 3, label: { he: 'x', en: 'y' } },
          { id: 'riso' },
          null,
        ],
      })
    ).toEqual([{ id: 'press', label: { he: 'עיתון', en: 'Press' } }]);
    expect(styleLabelsOf(null)).toEqual([]);
    expect(styleLabelsOf({ styles: 'no' })).toEqual([]);
  });
});
