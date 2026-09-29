import { describe, expect, it } from 'vitest';
import {
  placeOf,
  readLook,
  readVersion,
  readPlace,
  readTown,
  scrollOf,
  writeLook,
  writeVersion,
  writePlace,
  writeTown,
} from './history';

const plain = { crossings: [], smallestInk: 40 };
const sections = [
  { id: 'masthead', y: 0, height: 400, digest: 'a', surface: 'paper' as const, ...plain },
  { id: 'opening', y: 400, height: 900, digest: 'b', surface: 'paper' as const, ...plain },
];

describe('the place in the URL', () => {
  it('names the section at the top and the offset into it, and reads it back', () => {
    const place = placeOf(sections, 560, 32);
    expect(place).toEqual({ section: 'opening', offset: 5 });
    const url = writePlace(new URL('http://x/zero'), place);
    expect(url.hash).toBe('#opening');
    expect(url.searchParams.get('y')).toBe('5.00');
    expect(scrollOf(sections, readPlace(url), 32)).toBe(560);
  });

  it('carries the town beside the place, and only a town', () => {
    const isTown = (name: string | null): name is string => name === 'רעננה';
    const url = writeTown(writePlace(new URL('http://x/zero'), placeOf(sections, 0, 32)), 'רעננה');
    expect(url.hash).toBe('#masthead');
    expect(readTown(url, isTown)).toBe('רעננה');
    expect(readTown(writeTown(url, 'elsewhere'), isTown)).toBeNull();
    expect(writeTown(url, null).searchParams.has('m')).toBe(false);
  });

  it('carries the look, plain as its absence, and only a look', () => {
    const url = writePlace(new URL('http://x/zero'), placeOf(sections, 0, 32));
    expect(readLook(url)).toBe('plain');
    const riso = writeLook(url, 'riso');
    expect(riso.searchParams.get('look')).toBe('riso');
    expect(readLook(riso)).toBe('riso');
    expect(riso.hash).toBe('#masthead');
    expect(writeLook(riso, 'plain').searchParams.has('look')).toBe(false);
    riso.searchParams.set('look', 'chalk');
    expect(readLook(riso)).toBe('plain');
  });
});

describe('the version of the votes section', () => {
  it('reads a version from the URL, none for the homepage, and writes it beside the town', () => {
    const url = new URL('https://example.test/zero?m=%D7%A8%D7%A2%D7%A0%D7%A0%D7%94');
    expect(readVersion(url)).toBeNull();
    const closing = writeVersion(url, 'closing');
    expect(closing.searchParams.get('v')).toBe('closing');
    expect(closing.searchParams.get('m')).toBe('רעננה');
    expect(readVersion(closing)).toBe('closing');
    expect(readVersion(new URL('https://example.test/zero?v=nonsense'))).toBeNull();
    expect(writeVersion(closing, null).searchParams.has('v')).toBe(false);
  });
});
