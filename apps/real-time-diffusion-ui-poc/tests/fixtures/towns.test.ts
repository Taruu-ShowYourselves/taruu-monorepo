import { MUNICIPALITY_GEO } from '@sync/shared';
import { describe, expect, it } from 'vitest';
import { TOWN } from './towns';

describe('the test town', () => {
  it("is the geo table's own row", () => {
    const row = MUNICIPALITY_GEO.find(({ name }) => name === TOWN.name);
    expect(row).toMatchObject({ lat: TOWN.lat, lng: TOWN.lng });
  });
});
