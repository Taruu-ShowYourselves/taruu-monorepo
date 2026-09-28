import { loadYoga, type Yoga } from 'yoga-layout/load';
import { beforeAll, describe, expect, it } from 'vitest';
import { metaOf, theme } from '../components';
import { find, layout, walk, type Laid } from '../layout';
import { tableMeasurer } from '../text';
import { chipId, CONTROL_ID, styleControl, TOGGLE_ID } from './control';

let yoga: Yoga;
beforeAll(async () => {
  yoga = await loadYoga();
});

const measurer = tableMeasurer({
  advance: (cp) => (cp === 0x20 ? 0.25 : 0.5),
  metrics: { ascent: 0.8, descent: 0.2 },
});
const STYLES = [
  { id: 'riso', label: { he: 'דפוס ריסו', en: 'Riso print' } },
  { id: 'press', label: { he: 'עיתון', en: 'Press' } },
  { id: 'chalk', label: { he: 'גיר', en: 'Chalk' } },
];
const VIEWPORT = { width: 1536, height: 960 };

const golden = (laid: Laid) =>
  [...walk(laid)]
    .filter((box) => box.element.id !== undefined)
    .map((box) => [
      box.element.id,
      Math.round(box.rect.x),
      Math.round(box.rect.y),
      Math.round(box.rect.width),
      Math.round(box.rect.height),
    ]);

describe('the style control', () => {
  it('sits at the viewport bottom inline end, one chip per catalogue look, the pressed one filled', () => {
    const t = theme('he', 0.7);
    const laid = layout(
      styleControl(t, VIEWPORT, { locale: 'he', look: 'riso', open: true, styles: STYLES }),
      { width: VIEWPORT.width, direction: 'rtl' },
      yoga,
      measurer
    );
    const control = find(laid, CONTROL_ID)!;
    // RTL: the inline end is the left; the bottom is the viewport's.
    expect(control.rect.x).toBeCloseTo(t.space(4), 0);
    expect(control.rect.y + control.rect.height).toBeCloseTo(VIEWPORT.height - t.space(4), 0);
    expect(metaOf(control.element)).toEqual({ role: 'frame', weight: t.rule('rule') });
    // Off, riso, press: chalk is no look and prints no chip.
    const chips = [...walk(laid)].filter((box) => box.element.id?.startsWith('look:'));
    expect(chips.map((box) => box.element.id)).toEqual([
      chipId('plain'),
      chipId('riso'),
      chipId('press'),
    ]);
    const shells = chips.map((chip) => {
      const shell = [...walk(laid)].find((box) => box.children.includes(chip))!;
      return metaOf(shell.element);
    });
    expect(shells).toEqual([
      { role: 'frame', weight: t.rule('hair') },
      { role: 'fill', ink: 'ink' },
      { role: 'frame', weight: t.rule('hair') },
    ]);
    expect(metaOf(find(laid, TOGGLE_ID)!.element)).toEqual({
      role: 'choice',
      target: { kind: 'acts', act: 'fold' },
    });
  });

  it('folds its chips behind the toggle and names the look the page is in', () => {
    const t = theme('en', 0.7);
    const folded = layout(
      styleControl(t, VIEWPORT, { locale: 'en', look: 'plain', open: false, styles: STYLES }),
      { width: VIEWPORT.width, direction: 'ltr' },
      yoga,
      measurer
    );
    expect([...walk(folded)].some((box) => box.element.id?.startsWith('look:'))).toBe(false);
    const toggle = find(folded, TOGGLE_ID)!;
    const words = toggle.children.flatMap((child) =>
      child.element.kind === 'text' ? child.element.runs.map((run) => run.text) : []
    );
    expect(words).toEqual(['LIVE STYLE', 'Off ▾']);
    // LTR: the inline end is the right.
    const control = find(folded, CONTROL_ID)!;
    expect(control.rect.x + control.rect.width).toBeCloseTo(VIEWPORT.width - t.space(4), 0);
  });

  for (const locale of ['he', 'en'] as const) {
    it(`lays out ${locale} as the golden says`, () => {
      const t = theme(locale, 0.7);
      const laid = layout(
        styleControl(t, VIEWPORT, { locale, look: 'press', open: true, styles: STYLES }),
        { width: VIEWPORT.width, direction: t.direction },
        yoga,
        measurer
      );
      expect(golden(laid)).toMatchSnapshot();
    });
  }
});
