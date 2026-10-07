import { describe, expect, it } from 'vitest';
import { pointForMunicipality } from './israel-map';
import { heardScaleOf, leadStateOf, legendOf, marksOfPins, marksOfTowns } from './map-marks';

const town = (name: string, heard: number, closed: number, open: number) => ({
  town: name,
  heard,
  closed,
  open,
});

describe('the ledger map', () => {
  it('places every placeable town in the ledger order and leaves the rest off', () => {
    const marks = marksOfTowns(
      [town('רעננה', 88, 257, 0), town('nowhere', 5, 0, 0), town('חיפה', 0, 3, 1)],
      pointForMunicipality
    );
    expect(marks.map((mark) => mark.name)).toEqual(['רעננה', 'חיפה']);
    expect(marks[0]).toMatchObject({ heard: 88, closed: 257, open: 0 });
  });

  it('counts each state by the towns that show it, so a town can sit in several', () => {
    const marks = marksOfTowns(
      [town('רעננה', 88, 257, 0), town('חיפה', 0, 3, 1), town('רחובות', 4, 0, 0)],
      pointForMunicipality
    );
    expect(legendOf(marks)).toEqual({ heard: 2, closed: 2, open: 1 });
  });

  it('reads the open-vote pins as towns with open votes only', () => {
    const [mark] = marksOfPins([{ name: 'חיפה', x: 1, y: 2, heat: 9, count: 3, topics: [] }]);
    expect(mark).toEqual({ name: 'חיפה', x: 1, y: 2, heard: 0, closed: 0, open: 3 });
  });

  it('leads with open, then heard, then closed', () => {
    const at = { name: 't', x: 0, y: 0 };
    expect(leadStateOf({ ...at, heard: 2, closed: 1, open: 1 })).toBe('open');
    expect(leadStateOf({ ...at, heard: 2, closed: 1, open: 0 })).toBe('heard');
    expect(leadStateOf({ ...at, heard: 0, closed: 1, open: 0 })).toBe('closed');
    expect(leadStateOf({ ...at, heard: 0, closed: 0, open: 0 })).toBeNull();
  });

  it('sizes a heard ring by its share of the most heard town, as an area', () => {
    const at = { name: 't', x: 0, y: 0, closed: 0, open: 0 };
    const marks = [{ ...at, heard: 100 }, { ...at, heard: 25 }, { ...at, heard: 0 }];
    const scale = heardScaleOf(marks);
    expect(marks.map(scale)).toEqual([1, 0.5, 0]);
    expect(heardScaleOf([{ ...at, heard: 0 }])({ ...at, heard: 0 })).toBe(0);
  });
});
