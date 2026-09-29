import { describe, expect, it } from 'vitest';
import { DESK_TABS, HOME_SECTIONS, homeSectionAttr, isHomeSection } from './home-sections';

describe("the homepage's sections", () => {
  it("names them in the readable page's order, the desks by the site's anchors", () => {
    expect(HOME_SECTIONS).toEqual([
      'opening',
      'consensus-desk',
      'locality-desk',
      'knesset-desk',
      'join',
      'claim',
      'map-desk',
      'colophon',
    ]);
    expect(new Set(HOME_SECTIONS).size).toBe(HOME_SECTIONS.length);
  });

  it("marks a root with the section's own name and knows a stranger", () => {
    expect(homeSectionAttr('map-desk')).toBe('map-desk');
    expect(isHomeSection('colophon')).toBe(true);
    expect(isHomeSection('footer')).toBe(false);
  });

  it("names the desks' tab block and the sheet each tab is on the canvas", () => {
    expect(DESK_TABS.block).toBe('consensus-desk');
    expect(DESK_TABS.panels).toEqual({ local: 'consensus-desk', national: 'knesset-desk' });
    expect(HOME_SECTIONS.indexOf(DESK_TABS.panels.local)).toBeLessThan(
      HOME_SECTIONS.indexOf(DESK_TABS.panels.national)
    );
  });
});
