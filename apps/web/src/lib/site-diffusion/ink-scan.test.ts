import { describe, expect, it } from 'vitest';
import { clippedAway, ROOT_GROUND, scanInk, scanPage, type InkNode } from './ink-scan';
import type { PrintPalette } from './palette';

interface FakeNode {
  readonly id: string;
  readonly background?: string;
  readonly image?: string;
  readonly translucent?: boolean;
  readonly marks?: readonly string[];
  readonly lifted?: boolean;
  readonly anchored?: boolean;
  readonly fixed?: boolean;
  readonly hidden?: boolean;
  readonly photo?: boolean;
  readonly clips?: boolean;
  readonly text?: boolean;
  readonly control?: boolean;
  readonly unseen?: boolean;
  readonly children?: readonly FakeNode[];
}

const adapter: InkNode<FakeNode> = {
  children: (node) => node.children ?? [],
  hidden: (node) => node.hidden === true,
  photographic: (node) => node.photo === true,
  lifted: (node) => node.lifted === true,
  anchored: (node) => node.anchored === true,
  fixed: (node) => node.fixed === true,
  background: (node) => node.background ?? 'rgba(0, 0, 0, 0)',
  backgroundImage: (node) => node.image ?? 'none',
  translucent: (node) => node.translucent === true,
  marks: (node) => node.marks ?? [],
  clips: (node) => node.clips === true,
  text: (node) => node.text === true,
  control: (node) => node.control === true,
  unseen: (node) => node.unseen === true,
};

const RED = '#e0301e';
const RED_DARK = '#b0220f';
const GREEN = '#059669';
const PAPER = '#ffffff';
const INK = '#191816';

const palette: PrintPalette = {
  paper: '#f7f6f2',
  ink: INK,
  spots: [RED, GREEN],
  families: [[RED, RED_DARK], [GREEN]],
};

const scan = (root: FakeNode) =>
  scanInk(root, adapter, palette).map((found) =>
    found.kind === 'drum' ? `${found.node.id}:${found.drum}` : `${found.node.id}:image`
  );

describe('scanInk', () => {
  it('marks spot backgrounds and spot text, by exact token family', () => {
    const page: FakeNode = {
      id: 'page',
      background: PAPER,
      children: [
        { id: 'button', background: RED_DARK, marks: [PAPER] },
        { id: 'kicker', marks: [RED] },
        { id: 'for', background: GREEN },
        { id: 'body', marks: [INK] },
        { id: 'near-red', marks: ['#e0301f'] },
      ],
    };
    expect(scan(page)).toEqual(['button:1', 'kicker:1', 'for:2']);
  });

  it('resets to black where paper sits inside a spot, or floats over the page', () => {
    const page: FakeNode = {
      id: 'page',
      children: [
        {
          id: 'band',
          background: RED,
          children: [{ id: 'card', background: PAPER }],
        },
        { id: 'dialog', background: PAPER, lifted: true },
        { id: 'plain', background: PAPER },
      ],
    };
    expect(scan(page)).toEqual(['band:1', 'card:0', 'dialog:0']);
  });

  it('does not repeat a drum its surroundings already print', () => {
    const page: FakeNode = {
      id: 'band',
      background: RED,
      children: [{ id: 'label', marks: [RED] }],
    };
    expect(scan(page)).toEqual(['band:1']);
  });

  it('skips hidden subtrees and lists photographs', () => {
    const page: FakeNode = {
      id: 'page',
      children: [
        {
          id: 'menu',
          hidden: true,
          children: [{ id: 'item', background: RED }],
        },
        { id: 'plate', photo: true },
      ],
    };
    expect(scan(page)).toEqual(['plate:image']);
  });
});

describe('scanPage', () => {
  it('lists the outermost anchored surfaces, skipping hidden ones', () => {
    const page: FakeNode = {
      id: 'page',
      children: [
        {
          id: 'masthead',
          anchored: true,
          children: [{ id: 'menu', anchored: true }],
        },
        { id: 'article', children: [{ id: 'dock', anchored: true }] },
        { id: 'drawer', anchored: true, hidden: true },
      ],
    };
    expect(scanPage(page, adapter, palette).anchors.map((node) => node.id)).toEqual([
      'masthead',
      'dock',
    ]);
  });
});

describe("scanPage, the DOM's marks", () => {
  const page: FakeNode = {
    id: 'page',
    background: PAPER,
    children: [
      { id: 'meta', text: true },
      { id: 'disabled', control: true, text: true },
      {
        id: 'sr-only',
        unseen: true,
        clips: true,
        background: RED,
        children: [{ id: 'label', text: true }],
      },
      {
        id: 'strip',
        clips: true,
        children: [{ id: 'town', control: true }],
      },
      {
        id: 'dialog',
        anchored: true,
        fixed: true,
        lifted: true,
        background: PAPER,
        children: [{ id: 'title', text: true }],
      },
      { id: 'after', text: true },
    ],
  };
  const scanned = scanPage(page, adapter, palette);

  it('lists text and controls, the flow first, then each anchored surface after its occluder', () => {
    expect(scanned.marks.map((mark) => `${mark.node.id}:${mark.kind}`)).toEqual([
      'meta:text',
      'disabled:control',
      'disabled:text',
      'town:control',
      'after:text',
      'dialog:occluder',
      'title:text',
    ]);
  });

  it('carries each box with what moves it', () => {
    const carrierOf = (id: string) => scanned.marks.find((mark) => mark.node.id === id)?.carrier;
    expect(carrierOf('meta')?.kind).toBe('window');
    expect(carrierOf('town')?.node?.id).toBe('strip');
    const title = carrierOf('title');
    expect(title?.kind).toBe('anchor');
    expect(title?.escapes).toBe(true);
    expect(carrierOf('dialog')).toBe(title);
  });

  it('lists every clipping element with the surface it rides in', () => {
    expect(scanned.scrollers.map((scroller) => [scroller.node.id, scroller.anchor])).toEqual([
      ['strip', null],
    ]);
    expect(scanned.scrollers[0]?.outside.kind).toBe('window');
  });
});

describe('an unseen subtree', () => {
  it('is not read: no ink, no marks, no scroller, no anchored surface', () => {
    const scanned = scanPage(
      {
        id: 'page',
        background: PAPER,
        children: [
          {
            id: 'faded',
            unseen: true,
            clips: true,
            background: RED,
            children: [{ id: 'panel', anchored: true, fixed: true, text: true }],
          },
        ],
      },
      adapter,
      palette
    );
    expect(scanned.ink.map((candidate) => candidate.node.id)).toEqual([]);
    expect(scanned.marks).toEqual([]);
    expect(scanned.scrollers).toEqual([]);
    expect(scanned.anchors).toEqual([]);
  });
});

describe('clippedAway', () => {
  const box = { width: 200, height: 40 };

  it('reads the visually-hidden idioms as no area', () => {
    expect(clippedAway('inset(50%)', 'auto', box, false)).toBe(true);
    expect(clippedAway('inset(0px 0px 100%)', 'auto', box, false)).toBe(true);
    expect(clippedAway('none', 'rect(0px, 0px, 0px, 0px)', box, true)).toBe(true);
    expect(clippedAway('none', 'rect(0px 0px 0px 0px)', box, true)).toBe(true);
  });

  it('reads a revealed or rounded inset as showing', () => {
    expect(clippedAway('inset(0px)', 'auto', box, false)).toBe(false);
    expect(clippedAway('inset(0px 0px 0px 0px)', 'auto', box, false)).toBe(false);
    expect(clippedAway('inset(0px round 8px)', 'auto', box, false)).toBe(false);
    expect(clippedAway('inset(10px 20px)', 'auto', box, false)).toBe(false);
  });

  it('takes any other shape, and clip on a box it does not apply to, as showing', () => {
    expect(clippedAway('circle(0px)', 'auto', box, false)).toBe(false);
    expect(clippedAway('inset(calc(50% + 1px))', 'auto', box, false)).toBe(false);
    expect(clippedAway('none', 'rect(0px, 0px, 0px, 0px)', box, false)).toBe(false);
    expect(clippedAway('none', 'rect(auto, auto, auto, auto)', box, true)).toBe(false);
  });
});

describe('grounds (phase G)', () => {
  const grounds = (root: FakeNode) =>
    scanPage(root, adapter, palette).grounds.map(({ node, key }) => [node.id, key]);
  const CARD = '#eeece4';
  const BAND = '#1e222c';

  it('records the boxes that paint under their content, keyed by what they paint, in paint order', () => {
    expect(
      grounds({
        id: 'page',
        children: [
          {
            id: 'card',
            background: CARD,
            children: [
              { id: 'same', background: CARD },
              { id: 'floating', background: CARD, lifted: true },
            ],
          },
          { id: 'clear', background: 'transparent' },
          { id: 'dock', anchored: true, background: PAPER },
          { id: 'band', background: BAND },
        ],
      })
    ).toEqual([
      // A box painting the ground around it adds none unless it floats; anchored surfaces last.
      ['card', `${CARD}|none`],
      ['floating', `${CARD}|none`],
      ['band', `${BAND}|none`],
      ['dock', `${PAPER}|none`],
    ]);
  });

  it('keys what shows the ground under it with that ground, and a photograph as none', () => {
    const veil = 'rgba(0, 0, 0, 0.5)';
    expect(
      grounds({
        id: 'page',
        children: [
          { id: 'veil', background: veil },
          { id: 'faded', background: BAND, translucent: true },
          {
            id: 'card',
            background: CARD,
            children: [{ id: 'hero', image: 'url(a.png)' }],
          },
          { id: 'photo', photo: true },
        ],
      })
    ).toEqual([
      ['veil', `${veil}|none>${ROOT_GROUND}`],
      ['faded', `${BAND}|none>${ROOT_GROUND}`],
      ['card', `${CARD}|none`],
      ['hero', `rgba(0, 0, 0, 0)|url(a.png)>${CARD}|none`],
      ['photo', null],
    ]);
  });
});
