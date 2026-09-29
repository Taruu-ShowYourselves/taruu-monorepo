import type { CivicBallot } from '@sync/civic/living-consensus/ballot';
import { DESK_FRAME, pointForMunicipality } from '@sync/civic/press/israel-map';
import { mapPins } from '@sync/civic/press/map-pins';
import { loadYoga, type Yoga } from 'yoga-layout/load';
import { beforeAll, describe, expect, it } from 'vitest';
import { metaOf, theme } from '../components';
import { layout, walk, type Laid } from '../layout';
import { tableMeasurer } from '../text';
import type { Desks } from './desks';
import { LAUNCH_AT } from '@sync/civic/launch';
import { sheetReserve } from './dock';
import { HOME_SECTIONS, homePage } from './home';
import { rulers } from './intro';
import { NO_FIELD } from './intro';

let yoga: Yoga;
beforeAll(async () => {
  yoga = await loadYoga();
});

/** A deterministic face: every glyph half an em, a space a quarter. */
const measurer = tableMeasurer({
  advance: (cp) => (cp === 0x20 ? 0.25 : 0.5),
  metrics: { ascent: 0.8, descent: 0.2 },
});
const INK_RATIO = 0.7;
const NOW = Date.parse('2026-09-28T12:00:00Z');

const ballot = (id: string, title: string): CivicBallot => ({
  vote: {
    id,
    title,
    municipality: 'רעננה',
    category: 'safety',
    heat: 3,
    participants: 0,
    endDate: '2026-09-30T07:00:00Z',
  },
  openedAt: '2026-09-16T07:00:00Z',
  summary: 'תושבים דיווחו על פציעות.',
  options: [
    { id: `${id}-a`, label: 'בעד' },
    { id: `${id}-b`, label: 'נגד' },
  ],
  source: null,
});

const withTown: Desks = {
  locality: { town: 'רעננה', detected: null, failed: null, locating: false, asking: false },
  local: {
    kind: 'ready',
    ballots: [ballot('v1', 'בטיחות מדרכות'), ballot('v2', 'חניה ברחוב הראשי')],
    record: { closed: 0, unanswered: 0, recent: [] },
  },
  national: { kind: 'ready', ballots: [], record: null },
  showing: { local: null, national: null },
  map: { chosen: null },
  now: NOW,
};

const asking: Desks = {
  locality: { town: null, detected: null, failed: null, locating: false, asking: false },
  local: { kind: 'loading' },
  national: { kind: 'loading' },
  showing: { local: null, national: null },
  map: { chosen: null },
  now: NOW,
};

/** The box tree as a golden: every named box, its rect rounded. */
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

const sectionsOf = (laid: Laid) =>
  laid.children.map(({ element }) => element.id).filter((id) => id !== undefined);

/** The site's breakpoints as frame widths at this zoom: a phone, a tablet, a laptop. */
const WIDTHS = [720, 1024, 1536] as const;

describe('the homepage', () => {
  it('composes the readable homepage in its order; the town desk only with a town', () => {
    const t = theme('he', INK_RATIO);
    const frame = { width: 1536, height: 960 };
    expect(
      sectionsOf(
        layout(
          homePage(t, frame, {
            locale: 'he',
            desks: withTown,
            field: NO_FIELD,
            mandate: [],
            version: null,
          }).root,
          { width: frame.width, direction: 'rtl' },
          yoga,
          measurer
        )
      )
    ).toEqual([...HOME_SECTIONS]);
    expect(
      sectionsOf(
        layout(
          homePage(t, frame, {
            locale: 'he',
            desks: asking,
            field: NO_FIELD,
            mandate: [],
            version: null,
          }).root,
          { width: frame.width, direction: 'rtl' },
          yoga,
          measurer
        )
      )
    ).toEqual(HOME_SECTIONS.filter((id) => id !== 'consensus-desk'));
  });

  it("floors every section inside the site's main at the frame's height, the dock reserved above its content", () => {
    const t = theme('he', INK_RATIO);
    const frame = { width: 1536, height: 960 };
    const laid = layout(
      homePage(t, frame, {
        locale: 'he',
        desks: withTown,
        field: NO_FIELD,
        mandate: [],
        version: null,
      }).root,
      { width: frame.width, direction: 'rtl' },
      yoga,
      measurer
    );
    const reserve = sheetReserve(rulers(t, frame));
    const sectionOf = (id: string) => laid.children.find((child) => child.element.id === id)!;
    // The desks' block reserves its own `--space-3` (`DeskTabs.module.css` outranks the site layer).
    const desks = ['consensus-desk', 'knesset-desk'];
    const reserveOf = (id: string) => (desks.includes(id) ? t.space(3) : reserve);
    for (const id of [...desks, 'locality-desk', 'join', 'claim', 'map-desk']) {
      const sheet = sectionOf(id);
      expect(sheet.rect.height, id).toBeGreaterThanOrEqual(frame.height);
      // Nothing prints in the reserve.
      const first = Math.min(...sheet.children.map((child) => child.rect.y));
      expect(first - sheet.rect.y, id).toBeGreaterThanOrEqual(reserveOf(id) - 1);
    }
    // The desks' tab strip closes the sheet.
    for (const id of desks) {
      const sheet = sectionOf(id);
      const last = sheet.children[sheet.children.length - 1]!;
      // Within the layout's rounding.
      expect(
        Math.abs(last.rect.y + last.rect.height - (sheet.rect.y + sheet.rect.height)),
        id
      ).toBeLessThanOrEqual(1);
    }
  });

  it('prints the red where the site does: kickers with their squares, accents, the join door, the closing time', () => {
    const t = theme('he', INK_RATIO);
    const frame = { width: 1536, height: 960 };
    const laid = layout(
      homePage(t, frame, {
        locale: 'he',
        desks: withTown,
        field: NO_FIELD,
        mandate: [],
        version: null,
      }).root,
      { width: frame.width, direction: 'rtl' },
      yoga,
      measurer
    );
    const boxes = [...walk(laid)];
    const byId = (id: string) => boxes.find((box) => box.element.id === id);
    const runKeys = (box: Laid | undefined) =>
      box?.element.kind === 'text' ? box.element.runs.map((run) => run.key) : [];
    // The desks' and the colophon's headlines end in the red; the town's is its name alone.
    expect(runKeys(byId('knesset-desk:headline'))).toEqual(['body', 'red']);
    expect(runKeys(byId('colophon:head'))).toEqual(['body', 'red']);
    expect(runKeys(byId('locality-desk:headline'))).toEqual(['body', 'red']);
    expect(runKeys(byId('consensus-desk:town'))).toEqual(['body']);
    // The join door is a red knockout that leaves for sign-up.
    const joinDoor = byId('join:door');
    expect(metaOf(joinDoor!.element)).toEqual({
      role: 'choice',
      target: { kind: 'leaves', path: 'sign-up' },
      // The site's red button hovers to ink, its label to paper; pressed, it drops a hair rule.
      states: { hover: { fill: { ink: 'ink' } } },
      press: { move: { rule: 'hair' } },
    });
    expect(metaOf(joinDoor!.children[0]!.element)).toEqual({ role: 'fill', ink: 'red' });
    // The ballot's closing time in the red, the count beside it in the ink.
    const ballotLine = [...walk(byId('consensus-desk')!)].find(
      (box) =>
        box.element.kind === 'text' &&
        box.element.runs.some((run) => run.key === 'red') &&
        box.element.runs.some((run) => run.key === 'body')
    );
    expect(runKeys(ballotLine)).toEqual(['body', 'body', 'red']);
    // Every kicker's square is an empty red fill of one size: the kicker's em.
    const ticks = boxes.filter((box) => {
      const meta = metaOf(box.element);
      const { width, height } = box.rect;
      const square = Math.round(width) === Math.round(height);
      return meta?.role === 'fill' && meta.ink === 'red' && box.children.length === 0 && square;
    });
    // The locality desk, the Knesset desk, the map desk and the colophon tick their kickers; the town desk does not.
    expect(ticks).toHaveLength(4);
    expect(new Set(ticks.map((tick) => Math.round(tick.rect.width))).size).toBe(1);
  });

  it('prints the colophon on the ink paper: the live flag once launched, the field and its door, the imprint, the columns', () => {
    const t = theme('he', INK_RATIO);
    const at = (width: number, now: number) => {
      const page = homePage(
        t,
        { width, height: 960 },
        { locale: 'he', desks: { ...withTown, now }, field: NO_FIELD, mandate: [], version: null }
      );
      const laid = layout(page.root, { width, direction: t.direction }, yoga, measurer);
      return { page, laid, boxes: [...walk(laid)] };
    };
    const launched = at(1536, LAUNCH_AT);
    const byId = (boxes: Laid[], id: string) => boxes.find((box) => box.element.id === id);
    expect(launched.page.surfaces.get('colophon')).toBe('ink');
    // The headline's second line is the next vote's once launched, the first vote's before.
    const runs = (box: Laid | undefined) =>
      box?.element.kind === 'text' ? box.element.runs.map((run) => run.text).join('') : '';
    expect(runs(byId(launched.boxes, 'colophon:head'))).toContain('ההצבעה הבאה');
    expect(runs(byId(at(1536, LAUNCH_AT - 1).boxes, 'colophon:head'))).toContain('ההצבעה הראשונה');
    // The live flag: a red fill with the flag's words, only once launched.
    const flags = (boxes: Laid[]) =>
      boxes.filter((box) => {
        const meta = metaOf(box.element);
        return (
          meta?.role === 'fill' && meta.ink === 'red' && runs(box.children[0]).includes('LIVE')
        );
      });
    expect(flags(launched.boxes)).toHaveLength(1);
    expect(flags(at(1536, LAUNCH_AT - 1).boxes)).toHaveLength(0);
    // The field is a glyph-ink fill (the site's paper input) that leaves for the form, beside the red door.
    const field = byId(launched.boxes, 'colophon:field')!;
    expect(metaOf(field.element)).toEqual({
      role: 'choice',
      target: { kind: 'leaves', path: '#subscribe' },
    });
    expect(metaOf(field.children[0]!.element)).toEqual({ role: 'fill', ink: 'ink' });
    expect(metaOf(byId(launched.boxes, 'colophon:subscribe')!.element)).toMatchObject({
      target: { kind: 'leaves', path: '#subscribe' },
      states: { hover: { fill: { ink: 'ink' } } },
    });
    // The imprint: the wordmark opens the top, the founders' door visits the group, the address is a choice over a red hair rule.
    expect(metaOf(byId(launched.boxes, 'colophon:home')!.element)).toMatchObject({
      target: { kind: 'opens', section: 'opening' },
    });
    expect(metaOf(byId(launched.boxes, 'colophon:founders')!.element)).toMatchObject({
      target: { kind: 'visits' },
    });
    const mail = byId(launched.boxes, 'colophon:mail')!;
    expect(metaOf(mail.element)).toMatchObject({
      target: { kind: 'visits', url: 'mailto:shalom@taruu.co.il' },
      states: { hover: { ink: 'red' } },
    });
    const under = launched.boxes.find(
      (box) =>
        metaOf(box.element)?.role === 'fill' &&
        Math.round(box.rect.y) === Math.round(mail.rect.y + mail.rect.height)
    );
    expect(metaOf(under!.element)).toEqual({ role: 'fill', ink: 'red' });
    expect(under!.rect.height).toBeCloseTo(t.rule('hair'), 0);
    // Ten pages in three columns, in the site's order; two columns at the laptop set side by side.
    const pages = launched.boxes.flatMap((box) =>
      box.element.id?.startsWith('colophon:') &&
      metaOf(box.element)?.role === 'choice' &&
      ![
        'colophon:home',
        'colophon:founders',
        'colophon:mail',
        'colophon:field',
        'colophon:subscribe',
      ].includes(box.element.id)
        ? [box.element.id.slice('colophon:'.length)]
        : []
    );
    expect(pages).toEqual([
      'about',
      'votes',
      'economics',
      'treasury',
      'faq',
      'pricing',
      'support',
      'privacy',
      'terms',
      'refund',
    ]);
    const head = byId(launched.boxes, 'colophon:head')!.rect;
    const flag = flags(launched.boxes)[0]!.rect;
    expect(Math.abs(head.y - flag.y)).toBeLessThan(head.height + flag.height);
    // On a phone the halves stack: the form under the ask.
    const phone = at(390, LAUNCH_AT);
    const phoneHead = byId(phone.boxes, 'colophon:head')!.rect;
    expect(flags(phone.boxes)[0]!.rect.y).toBeGreaterThan(phoneHead.y + phoneHead.height - 1);
  });

  it('sets the desk in two columns at lg - the card 2.2 to the rail - and stacks them on a phone', () => {
    const t = theme('he', INK_RATIO);
    const field = {
      ...NO_FIELD,
      towns: [{ kind: 'municipality' as const, id: 'חולון', openCount: 3 }],
    };
    const laidAt = (width: number) =>
      layout(
        homePage(
          t,
          { width, height: 960 },
          { locale: 'he', desks: withTown, field, mandate: [], version: null }
        ).root,
        { width, direction: 'rtl' },
        yoga,
        measurer
      );
    const find = (laid: Laid, id: string) => [...walk(laid)].find((box) => box.element.id === id)!;
    // Frame widths are CSS widths at the theme's zoom: a laptop, a phone.
    const wide = laidAt(Math.round(1536 * t.zoom));
    const card = find(wide, 'local:ballot').rect;
    const rail = find(wide, 'local:queue:head').rect;
    expect(card.y).toBeCloseTo(rail.y, 0);
    // Side by side, the card 2.2 to the rail's 1 (the rail's head spans its column).
    const railColumn = find(wide, 'local:queue:head').rect;
    expect(
      card.x + card.width <= railColumn.x + 1 || railColumn.x + railColumn.width <= card.x + 1
    ).toBe(true);
    expect(card.width / railColumn.width).toBeCloseTo(2.2, 0);
    const narrow = laidAt(Math.round(390 * t.zoom));
    expect(find(narrow, 'local:queue:head').rect.y).toBeGreaterThan(
      find(narrow, 'local:ballot').rect.y + find(narrow, 'local:ballot').rect.height - 1
    );
    // The band names the reader's town first with its open count, the field's towns after it.
    expect(find(wide, 'consensus-desk:town:רעננה')).toBeDefined();
    expect(find(wide, 'consensus-desk:town:חולון')).toBeDefined();
    // The rail holds every question of the day; the card's is the first, its neighbour the next.
    expect(find(wide, 'local:queue:v1')).toBeDefined();
    expect(find(wide, 'local:queue:v2')).toBeDefined();
    expect(metaOf(find(wide, 'local:ballot:next').element)).toEqual({
      role: 'choice',
      target: { kind: 'acts', act: 'question', desk: 'local', vote: 'v2' },
      // `.navButton`: its heavy rule under it; hovered, the label and the rule in the red.
      states: {
        rest: { edge: { weight: expect.any(Number) as number, ink: 'ink', side: 'below' } },
        hover: {
          ink: 'red',
          edge: { weight: expect.any(Number) as number, ink: 'red', side: 'below' },
        },
      },
    });
    // Showing the second question: the card moves to it, previous leads back.
    const showing = { ...withTown, showing: { local: 'v2', national: null } };
    const laptop = Math.round(1536 * t.zoom);
    const moved = layout(
      homePage(
        t,
        { width: laptop, height: 960 },
        { locale: 'he', desks: showing, field, mandate: [], version: null }
      ).root,
      { width: laptop, direction: 'rtl' },
      yoga,
      measurer
    );
    expect(metaOf(find(moved, 'local:ballot:previous').element)).toEqual({
      role: 'choice',
      target: { kind: 'acts', act: 'question', desk: 'local', vote: 'v1' },
      states: {
        rest: { edge: { weight: expect.any(Number) as number, ink: 'ink', side: 'below' } },
        hover: {
          ink: 'red',
          edge: { weight: expect.any(Number) as number, ink: 'red', side: 'below' },
        },
      },
    });
    expect(find(moved, 'local:ballot:next')).toBeUndefined();
  });

  it("sets the locality desk as a story beside a rounded card, stacked under 800 CSS px, its face by the reader's state", () => {
    const t = theme('he', INK_RATIO);
    const at = (desks: Desks, cssWidth: number) => {
      const width = Math.round(cssWidth * t.zoom);
      return layout(
        homePage(
          t,
          { width, height: 960 },
          { locale: 'he', desks, field: NO_FIELD, mandate: [], version: null }
        ).root,
        { width, direction: 'rtl' },
        yoga,
        measurer
      );
    };
    const find = (laid: Laid, id: string) => [...walk(laid)].find((box) => box.element.id === id);
    const ids = (laid: Laid) =>
      [...walk(find(laid, 'locality-desk')!)].flatMap((box) =>
        box.element.id ? [box.element.id] : []
      );
    // Asking: the red locate door, the quick picks, the country; the panel is a rounded card beside the story.
    const asked = at(asking, 1536);
    expect(ids(asked)).toEqual(
      expect.arrayContaining([
        'locality:locate',
        'locality:town:0',
        'locality:all',
        'locality:panel',
      ])
    );
    expect(metaOf(find(asked, 'locality:panel')!.element)).toMatchObject({
      role: 'frame',
      opaque: true,
      radius: t.radius('card'),
    });
    const panel = find(asked, 'locality:panel')!.rect;
    const headline = find(asked, 'locality-desk:headline')!.rect;
    expect(Math.abs(panel.y - headline.y)).toBeLessThan(panel.height);
    expect(panel.x + panel.width <= headline.x + 1).toBe(true);
    // Stacked on a phone: the panel under the story.
    const phone = at(asking, 390);
    expect(find(phone, 'locality:panel')!.rect.y).toBeGreaterThan(
      find(phone, 'locality-desk:headline')!.rect.y +
        find(phone, 'locality-desk:headline')!.rect.height
    );
    // Settled: the change door and the country; no locate.
    const settled = ids(at(withTown, 1536));
    expect(settled).toEqual(expect.arrayContaining(['locality:change', 'locality:all']));
    expect(settled).not.toContain('locality:locate');
    // Asking again keeps the town and shows the ask.
    const again = ids(at({ ...withTown, locality: { ...withTown.locality, asking: true } }, 1536));
    expect(again).toContain('locality:locate');
    expect(again).not.toContain('locality:change');
    // Detected: confirm in the red, decline outlined.
    const detected = at({ ...asking, locality: { ...asking.locality, detected: 'חולון' } }, 1536);
    expect(metaOf(find(detected, 'locality:confirm')!.children[0]!.element)).toEqual({
      role: 'fill',
      ink: 'red',
    });
    expect(metaOf(find(detected, 'locality:dismiss')!.children[0]!.element)).toMatchObject({
      role: 'frame',
    });
  });

  it('sets the join routes three across at a laptop with their plates, one under another on a phone', () => {
    const t = theme('he', INK_RATIO);
    const at = (cssWidth: number) => {
      const width = Math.round(cssWidth * t.zoom);
      return layout(
        homePage(
          t,
          { width, height: 960 },
          { locale: 'he', desks: asking, field: NO_FIELD, mandate: [], version: null }
        ).root,
        { width, direction: 'rtl' },
        yoga,
        measurer
      );
    };
    const find = (laid: Laid, id: string) => [...walk(laid)].find((box) => box.element.id === id)!;
    const laptop = at(1536);
    const routes = ['feed', 'knesset', 'votes/create'].map(
      (href) => find(laptop, `join:route:${href}`).rect
    );
    expect(new Set(routes.map((r) => Math.round(r.y))).size).toBe(1);
    expect(
      Math.max(...routes.map((r) => r.width)) - Math.min(...routes.map((r) => r.width))
    ).toBeLessThan(2);
    const plate = find(laptop, 'join:plate:feed');
    expect(metaOf(plate.element)).toEqual({
      role: 'picture',
      src: '/press/routes/route-vote.webp',
    });
    expect(Math.round(plate.rect.width)).toBe(Math.round(routes[0]!.width));
    const phone = at(390);
    const stacked = ['feed', 'knesset', 'votes/create'].map(
      (href) => find(phone, `join:route:${href}`).rect
    );
    expect(stacked[1]!.y).toBeGreaterThan(stacked[0]!.y + stacked[0]!.height - 1);
    expect(stacked[2]!.y).toBeGreaterThan(stacked[1]!.y + stacked[1]!.height - 1);
    // The routes' doors leave for their pages, in the red.
    expect(metaOf(find(laptop, 'join:feed').element)).toEqual({
      role: 'choice',
      target: { kind: 'leaves', path: 'feed' },
      // `.routeCta:hover`: the red link turns ink.
      states: { hover: { ink: 'ink' } },
    });
  });

  it('sets the score claim full-height, its cards scattered at a laptop and stacked under it on a phone, the demo stamped', () => {
    const t = theme('he', INK_RATIO);
    const at = (cssWidth: number, scores = NO_FIELD.scores) => {
      const width = Math.round(cssWidth * t.zoom);
      const frame = { width, height: 960 };
      return layout(
        homePage(t, frame, {
          locale: 'he',
          desks: asking,
          field: { ...NO_FIELD, scores },
          mandate: [],
          version: null,
        }).root,
        { width, direction: 'rtl' },
        yoga,
        measurer
      );
    };
    const find = (laid: Laid, id: string) => [...walk(laid)].find((box) => box.element.id === id)!;
    const cardsOf = (laid: Laid) =>
      [...walk(laid)].filter((box) => /^claim:card:[^:]+$/.test(box.element.id ?? ''));
    const laptop = at(1536);
    const claim = [...walk(laptop)].find(
      (box) => box.element.id === 'claim' && metaOf(box.element)?.role === 'section'
    )!;
    expect(claim.rect.height).toBeGreaterThanOrEqual(960);
    // Six cards at their slots inside the full-bleed stage, clear of the claim's centre and its door.
    const cards = cardsOf(laptop);
    expect(cards).toHaveLength(6);
    const copy = find(laptop, 'claim:copy:2').rect;
    const chapterDoorRect = find(laptop, 'claim:2:door').rect;
    const centre = { x: copy.x + copy.width / 2, y: copy.y + copy.height / 2 };
    const within = (point: { x: number; y: number }, rect: typeof copy) =>
      point.x >= rect.x &&
      point.x <= rect.x + rect.width &&
      point.y >= rect.y &&
      point.y <= rect.y + rect.height;
    for (const card of cards) {
      expect(card.rect.x).toBeGreaterThanOrEqual(claim.rect.x);
      expect(card.rect.x + card.rect.width).toBeLessThanOrEqual(claim.rect.x + claim.rect.width);
      expect(within(centre, card.rect)).toBe(false);
      const overlapsDoor =
        card.rect.x < chapterDoorRect.x + chapterDoorRect.width &&
        card.rect.x + card.rect.width > chapterDoorRect.x &&
        card.rect.y < chapterDoorRect.y + chapterDoorRect.height &&
        card.rect.y + card.rect.height > chapterDoorRect.y;
      expect(overlapsDoor).toBe(false);
    }
    expect(copy.width).toBeLessThanOrEqual(claim.rect.width);
    // Every card a demonstration where nothing is read: each stamped in the red.
    const stamped = (card: Laid) =>
      [...walk(card)].some((box) => box.element.id === `${card.element.id}:stamp`);
    expect(cards.every(stamped)).toBe(true);
    // The door leaves for the government's score, punched from the red.
    const chapterDoor = find(laptop, 'claim:2:door');
    expect(metaOf(chapterDoor.element)).toEqual({
      role: 'choice',
      target: { kind: 'leaves', path: 'knesset' },
      states: { hover: { fill: { ink: 'ink' } } },
      press: { move: { rule: 'hair' } },
    });
    expect(metaOf(chapterDoor.children[0]!.element)).toEqual({ role: 'fill', ink: 'red' });
    // A measured score is not stamped; a score in the down band prints in the red.
    const measured = at(1536, {
      gov: { knessetNum: 25, overallScore: -40, representationScore: 20, engagementScore: null },
      authorities: [],
    });
    const overall = find(measured, 'claim:card:gov-overall');
    expect(stamped(overall)).toBe(false);
    const runKeys = (box: Laid) =>
      box.element.kind === 'text' ? box.element.runs.map((run) => run.key) : [];
    expect(runKeys(find(overall, 'claim:card:gov-overall:value'))).toEqual(['red', 'red']);
    expect(runKeys(find(measured, 'claim:card:gov-representation:value'))).toEqual([
      'body',
      'body',
    ]);
    // On a phone the first four cards stack under the copy in two rows of two.
    const phone = at(390);
    const stacked = cardsOf(phone);
    expect(stacked).toHaveLength(4);
    const phoneCopy = find(phone, 'claim:copy:2').rect;
    expect(Math.min(...stacked.map((card) => card.rect.y))).toBeGreaterThan(
      phoneCopy.y + phoneCopy.height - 1
    );
    expect(new Set(stacked.map((card) => Math.round(card.rect.y))).size).toBe(2);
  });

  it('sets the map desk as the country beside the reading at a laptop, its pins choices of the docket, stacked on a phone', () => {
    const t = theme('he', INK_RATIO);
    const map = mapPins(
      [
        { title: 'חניה', municipality: 'חיפה', ballots: 3, source: null },
        { title: 'חוף', municipality: 'בת ים', ballots: 0, source: { commentsCount: 9 } },
        { title: 'גנים', municipality: 'בת ים', ballots: 2, source: null },
      ],
      pointForMunicipality,
      'כנסת ישראל',
      12
    );
    const at = (cssWidth: number, desks: Desks = asking) => {
      const width = Math.round(cssWidth * t.zoom);
      return layout(
        homePage(
          t,
          { width, height: 960 },
          { locale: 'he', desks, field: { ...NO_FIELD, map }, mandate: [], version: null }
        ).root,
        { width, direction: 'rtl' },
        yoga,
        measurer
      );
    };
    const find = (laid: Laid, id: string) => [...walk(laid)].find((box) => box.element.id === id)!;
    const laptop = at(1536);
    const reading = find(laptop, 'map-desk:reading').rect;
    const field = find(laptop, 'map-desk:field').rect;
    // The reading column at the start (the right, in Hebrew), the country beside it.
    expect(reading.x).toBeGreaterThan(field.x + field.width - 1);
    expect(Math.abs(reading.y - field.y)).toBeLessThan(2);
    // The country's box keeps the desk frame's aspect; the outline is drawn in it.
    const country = find(laptop, 'map-desk:map').rect;
    expect(country.width / country.height).toBeCloseTo(DESK_FRAME.width / DESK_FRAME.height, 2);
    expect(metaOf(find(laptop, 'map-desk:country').element)).toEqual({ role: 'country' });
    // Bat Yam is the hottest: its docket opens, its pin is the ink one with its name over it, its row marked.
    expect(runsOf(find(laptop, 'map-desk:docket:town'))).toEqual(['בת ים']);
    const pin = find(laptop, 'map-desk:pin:בת ים');
    expect(metaOf(pin.element)).toEqual({
      role: 'choice',
      target: { kind: 'acts', act: 'map', town: 'בת ים' },
    });
    expect(metaOf(pin.children[0]!.element)).toMatchObject({ role: 'fill', ink: 'ink' });
    expect(metaOf(find(laptop, 'map-desk:pin:חיפה').children[0]!.element)).toMatchObject({
      role: 'fill',
      ink: 'red',
    });
    // Every pin's hit target is at least the layout's floor, and centred on its point.
    expect(pin.rect.width).toBeGreaterThanOrEqual(44 * t.zoom - 1);
    const label = find(laptop, 'map-desk:pin-label').rect;
    expect(label.y + label.height).toBeLessThanOrEqual(pin.rect.y + pin.rect.height / 2);
    // Haifa is one topic: no count in its pin; Bat Yam's carries its two.
    expect(find(laptop, 'map-desk:pin:חיפה').children[0]!.children).toHaveLength(0);
    expect(runsOf(find(laptop, 'map-desk:pin:בת ים').children[0]!.children[0]!)).toEqual(['2']);
    // Choosing Haifa opens its docket.
    const haifa = at(1536, { ...asking, map: { chosen: 'חיפה' } });
    expect(runsOf(find(haifa, 'map-desk:docket:town'))).toEqual(['חיפה']);
    expect(metaOf(find(haifa, 'map-desk:docket:desk').element)).toEqual({
      role: 'choice',
      target: { kind: 'leaves', path: `municipality/${encodeURIComponent('חיפה')}` },
      states: { hover: { ink: 'red' } },
    });
    // On a phone the country sets under the reading.
    const phone = at(390);
    const phoneReading = find(phone, 'map-desk:reading').rect;
    const phoneField = find(phone, 'map-desk:field').rect;
    expect(phoneField.y).toBeGreaterThan(phoneReading.y + phoneReading.height - 1);

    function runsOf(box: Laid): string[] {
      return box.element.kind === 'text' ? box.element.runs.map((run) => run.text) : [];
    }
  });

  for (const locale of ['he', 'en'] as const) {
    for (const width of WIDTHS) {
      it(`lays out ${locale} at ${width} as the golden says`, () => {
        const t = theme(locale, INK_RATIO);
        const page = homePage(
          t,
          { width, height: 960 },
          { locale, desks: withTown, field: NO_FIELD, mandate: [], version: null }
        );
        const laid = layout(page.root, { width, direction: t.direction }, yoga, measurer);
        expect(golden(laid)).toMatchSnapshot();
      });
    }
  }
});
