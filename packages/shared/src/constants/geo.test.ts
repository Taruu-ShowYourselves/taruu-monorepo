import { describe, expect, it } from 'vitest';
import {
  MUNICIPALITY_GEO,
  MUNICIPALITY_GEOGRAPHY,
  MUNICIPALITY_UNPLACED,
  answersPosition,
  municipalityFromCoords,
  municipalityFromText,
} from './geo';
import { MUNICIPALITIES } from './index';

const byName = (name: string) => MUNICIPALITY_GEO.find((muni) => muni.name === name);

describe('the authority registry', () => {
  it('places every authority the fleet covers, or says why it does not', () => {
    const placed = MUNICIPALITY_GEO.map((muni) => muni.name);
    const unplaced = Object.keys(MUNICIPALITY_UNPLACED);
    expect([...placed, ...unplaced].sort()).toEqual([...MUNICIPALITIES].sort());
    for (const reason of Object.values(MUNICIPALITY_UNPLACED))
      expect(reason.length).toBeGreaterThan(0);
  });

  it('puts every point inside the seed geography', () => {
    const { south, west, north, east } = MUNICIPALITY_GEOGRAPHY;
    for (const { name, lat, lng } of MUNICIPALITY_GEO) {
      expect({ name, inside: lat >= south && lat <= north && lng >= west && lng <= east }).toEqual({
        name,
        inside: true,
      });
    }
  });

  it('lists the largest first, an unstated population last', () => {
    const counted = MUNICIPALITY_GEO.filter((muni) => muni.population !== null);
    const counts = counted.map((muni) => muni.population ?? 0);
    expect(counts).toEqual([...counts].sort((a, b) => b - a));
    expect(MUNICIPALITY_GEO.slice(counted.length).every((muni) => muni.population === null)).toBe(
      true
    );
  });
});

describe('a position', () => {
  it('resolves to a town, never to a council seat', () => {
    expect(MUNICIPALITY_GEO.some((muni) => !answersPosition(muni))).toBe(true);
    for (const council of MUNICIPALITY_GEO.filter((muni) => !answersPosition(muni))) {
      expect(municipalityFromCoords(council.lat, council.lng)?.kind ?? 'town').toBe('town');
    }
  });

  it('standing in Sderot is Sderot, not the council that surrounds it', () => {
    const sderot = byName('שדרות');
    expect(sderot).toBeDefined();
    expect(municipalityFromCoords(sderot?.lat ?? 0, sderot?.lng ?? 0)?.name).toBe('שדרות');
  });

  it('standing in a town the old table lacked is that town', () => {
    const nessZiona = byName('נס ציונה');
    expect(municipalityFromCoords(nessZiona?.lat ?? 0, nessZiona?.lng ?? 0)?.name).toBe('נס ציונה');
  });

  it('is nowhere when no town is within reach', () => {
    expect(municipalityFromCoords(51.5, -0.12)).toBeNull();
  });
});

describe('typed text', () => {
  it('reads a name, an alias, and a hyphen as a space', () => {
    expect(municipalityFromText('תל אביב')?.name).toBe('תל אביב-יפו');
    expect(municipalityFromText('ת"א')?.name).toBe('תל אביב-יפו');
    expect(municipalityFromText('מודיעין מכבים רעות')?.name).toBe('מודיעין-מכבים-רעות');
  });

  it('takes a prefix only when one authority carries it', () => {
    expect(municipalityFromText('קרית')).toBeNull();
    expect(municipalityFromText('ירוש')?.name).toBe('ירושלים');
  });
});
