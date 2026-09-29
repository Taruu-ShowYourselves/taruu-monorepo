import { loadYoga, type Yoga } from 'yoga-layout/load';
import { beforeAll, describe, expect, it } from 'vitest';
import { metaOf, theme } from '../components';
import { find, layout, walk, type Laid } from '../layout';
import { tableMeasurer } from '../text';
import { fluid } from '../tokens';
import { DOCK, DOCK_ID, NAV_HEIGHT, navDock } from './dock';

let yoga: Yoga;
beforeAll(async () => {
  yoga = await loadYoga();
});

const measurer = tableMeasurer({
  advance: (cp) => (cp === 0x20 ? 0.25 : 0.5),
  metrics: { ascent: 0.8, descent: 0.2 },
});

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

const ids = (laid: Laid) =>
  [...walk(laid)].flatMap((box) => (box.element.id?.startsWith('dock:') ? [box.element.id] : []));

describe('the nav dock', () => {
  const t = theme('he', 0.7);
  const at = (cssWidth: number, cssHeight: number, locale: 'he' | 'en' = 'he') => {
    const viewport = {
      width: Math.round(cssWidth * t.zoom),
      height: Math.round(cssHeight * t.zoom),
    };
    return {
      viewport,
      laid: layout(
        navDock(t, viewport, { locale }),
        { width: viewport.width, direction: locale === 'he' ? 'rtl' : 'ltr' },
        yoga,
        measurer
      ),
    };
  };

  it("stands at the viewport's top edge on opaque paper over a rule, the site's height, at the laptop", () => {
    const { viewport, laid } = at(1536, 960);
    const dock = find(laid, DOCK_ID)!;
    expect(dock.rect.x).toBe(0);
    expect(dock.rect.y).toBe(0);
    expect(dock.rect.width).toBe(viewport.width);
    expect(metaOf(dock.element)).toEqual({ role: 'paper' });
    const css = { width: 1536, height: 960 };
    const navHeight = fluid(NAV_HEIGHT, css) * t.zoom;
    // The layout rounds to whole px.
    expect(dock.rect.height).toBeGreaterThanOrEqual(navHeight + t.rule('rule') - 1);
    expect(dock.rect.height).toBeLessThan(navHeight * 1.5);
    // The rule closes the dock.
    const last = dock.children[dock.children.length - 1]!;
    expect(metaOf(last.element)).toEqual({ role: 'rule' });
    expect(last.rect.y + last.rect.height).toBeCloseTo(dock.rect.y + dock.rect.height, 0);
  });

  it("prints the wordmark, the live pulse, the three links, the founders door and the sign-in, in the site's order", () => {
    const { laid } = at(1536, 960);
    expect(ids(laid)).toEqual([
      'dock:home',
      'dock:live',
      'dock:nav:feed',
      'dock:nav:mandate',
      'dock:nav:knesset',
      'dock:founders',
      'dock:sign-in',
    ]);
    // Reading right to left: the wordmark at the start (the right), the actions at the end.
    const home = find(laid, 'dock:home')!.rect;
    const live = find(laid, 'dock:live')!.rect;
    const signIn = find(laid, 'dock:sign-in')!.rect;
    expect(home.x).toBeGreaterThan(live.x);
    expect(live.x).toBeGreaterThan(signIn.x);
    // The wordmark opens the top; the pulse is a red knockout; the door visits the founders' group.
    expect(metaOf(find(laid, 'dock:home')!.element)).toEqual({
      role: 'choice',
      target: { kind: 'opens', section: 'opening' },
    });
    expect(metaOf(find(laid, 'dock:live')!.children[0]!.element)).toEqual({
      role: 'fill',
      ink: 'red',
    });
    expect(metaOf(find(laid, 'dock:founders')!.element)).toMatchObject({
      role: 'choice',
      target: { kind: 'visits' },
      states: { hover: { fill: { ink: 'ink' } } },
    });
    // A link's hover: the red, over a red rule.
    expect(metaOf(find(laid, 'dock:nav:feed')!.element)).toEqual({
      role: 'choice',
      target: { kind: 'leaves', path: 'feed' },
      states: { hover: { ink: 'red', underline: { weight: t.rule('rule'), ink: 'red' } } },
    });
  });

  it('sets in two rows on a phone - the wordmark and the actions above, the links below - at the taller height', () => {
    const { viewport, laid } = at(390, 844);
    const dock = find(laid, DOCK_ID)!;
    expect(dock.rect.width).toBe(viewport.width);
    const home = find(laid, 'dock:home')!.rect;
    const signIn = find(laid, 'dock:sign-in')!.rect;
    const live = find(laid, 'dock:live')!.rect;
    expect(Math.abs(home.y - signIn.y)).toBeLessThan(home.height);
    expect(live.y).toBeGreaterThan(home.y + home.height - 1);
    expect(dock.rect.height).toBeGreaterThanOrEqual(DOCK.phoneHeightRem * 16 * t.zoom);
  });

  it('holds its goldens at the laptop, Hebrew and English', () => {
    expect(golden(at(1536, 960).laid)).toMatchSnapshot();
    expect(golden(at(1536, 960, 'en').laid)).toMatchSnapshot();
  });
});
