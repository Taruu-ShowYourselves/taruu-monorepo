import { describe, expect, it } from 'vitest';
import { scanInk, scanPage, type InkNode } from './ink-scan';
import type { PrintPalette } from './palette';

interface FakeNode {
  readonly id: string;
  readonly background?: string;
  readonly marks?: readonly string[];
  readonly lifted?: boolean;
  readonly anchored?: boolean;
  readonly hidden?: boolean;
  readonly photo?: boolean;
  readonly children?: readonly FakeNode[];
}

const adapter: InkNode<FakeNode> = {
  children: (node) => node.children ?? [],
  hidden: (node) => node.hidden === true,
  photographic: (node) => node.photo === true,
  lifted: (node) => node.lifted === true,
  anchored: (node) => node.anchored === true,
  background: (node) => node.background ?? 'rgba(0, 0, 0, 0)',
  marks: (node) => node.marks ?? [],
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
        { id: 'band', background: RED, children: [{ id: 'card', background: PAPER }] },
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
        { id: 'menu', hidden: true, children: [{ id: 'item', background: RED }] },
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
