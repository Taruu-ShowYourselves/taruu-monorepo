import { describe, expect, it } from 'vitest';
import { litDots, mostOf, townOrderOf, townsInOrder } from './national-board';

const town = (name: string, heard: number, closed: number, open: number) => ({
  town: name,
  heard,
  closed,
  open,
});

const ledgerTowns = [
  town('רעננה', 88, 257, 0),
  town('חיפה', 0, 3, 1),
  town('רחובות', 4, 0, 0),
  town('אילת', 4, 2, 0),
];

describe("the national board's town rail", () => {
  it('counts the towns that hold each state, as the map legend does', () => {
    expect(townOrderOf(ledgerTowns).counts).toEqual({ heard: 3, closed: 3, open: 1 });
  });

  it('opens on open while a town has an open vote, else on what is held, else on heard', () => {
    expect(townOrderOf(ledgerTowns).opening).toBe('open');
    expect(townOrderOf([town('רעננה', 88, 257, 0)]).opening).toBe('heard');
    expect(townOrderOf([town('רעננה', 0, 2, 0)]).opening).toBe('closed');
    expect(townOrderOf([]).opening).toBe('heard');
  });

  it('orders the towns by the chosen state, then by the others a town leads with, then by name', () => {
    expect(townsInOrder(ledgerTowns, 'heard').map((t) => t.town)).toEqual([
      'רעננה',
      'אילת',
      'רחובות',
      'חיפה',
    ]);
    expect(townsInOrder(ledgerTowns, 'open').map((t) => t.town)[0]).toBe('חיפה');
    expect(townsInOrder(ledgerTowns, 'closed').map((t) => t.town)).toEqual([
      'רעננה',
      'חיפה',
      'אילת',
      'רחובות',
    ]);
  });

  it('leaves the ledger as it was', () => {
    const before = ledgerTowns.map((t) => t.town);
    townsInOrder(ledgerTowns, 'closed');
    expect(ledgerTowns.map((t) => t.town)).toEqual(before);
  });

  it("scales each meter by the rail's most in its state", () => {
    expect(mostOf(ledgerTowns)).toEqual({ heard: 88, closed: 257, open: 1 });
    expect(mostOf([])).toEqual({ heard: 0, closed: 0, open: 0 });
    expect(litDots(88, 88, 10)).toBe(10);
    expect(litDots(4, 88, 10)).toBe(1);
    expect(litDots(44, 88, 10)).toBe(5);
    expect(litDots(0, 88, 10)).toBe(0);
    expect(litDots(3, 0, 10)).toBe(0);
  });
});
