/**
 * The breakdown's consent notices (docs/LIVE_TALLY.md §4.2; L11).
 *
 * What breaks if this fails: an approved notice's words change under its
 * version, so a consent counts under a text the resident never read; a
 * draft, withdrawn or unknown version counts a ballot; a draft successor
 * closes the questions an approved notice opened; or a notice prints
 * without its words in a locale.
 */

import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { BREAKDOWN_NOTICE_TEXT, withFloor } from '../press/BreakdownNotice.copy';
import { DIMENSIONS } from './breakdown';
import { countOf } from './civic-format';
import {
  BREAKDOWN_NOTICES,
  consentNotice,
  countedUnder,
  noticeOf,
  printedNotice,
  questionsOpened,
  type BreakdownNotice,
} from './consent';

const ALL = DIMENSIONS.map((dimension) => dimension.id);
const sha256 = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex');

const notice = (version: string, status: BreakdownNotice['status']): BreakdownNotice => ({
  version,
  status,
  covers: ['gender', 'camp'],
});

describe('the registry', () => {
  it('names each version once, and covers only dimensions the table holds', () => {
    const versions = BREAKDOWN_NOTICES.map((each) => each.version);
    expect(new Set(versions).size).toBe(versions.length);
    for (const each of BREAKDOWN_NOTICES) {
      expect(each.covers.length).toBeGreaterThan(0);
      for (const id of each.covers) expect(ALL).toContain(id);
    }
  });

  it('holds the words of every version in both locales, and no words of a version it lacks', () => {
    for (const each of BREAKDOWN_NOTICES) {
      expect(BREAKDOWN_NOTICE_TEXT[each.version]?.he, each.version).toBeDefined();
      expect(BREAKDOWN_NOTICE_TEXT[each.version]?.en, each.version).toBeDefined();
    }
    expect(Object.keys(BREAKDOWN_NOTICE_TEXT).sort()).toEqual(
      BREAKDOWN_NOTICES.map((each) => each.version).sort()
    );
  });

  it('freezes every approved text under the hash it was approved with', () => {
    for (const each of BREAKDOWN_NOTICES.filter((entry) => entry.status !== 'draft')) {
      expect(each.approval, each.version).toBeDefined();
      expect(each.approval?.on, each.version).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(sha256(BREAKDOWN_NOTICE_TEXT[each.version]), each.version).toBe(
        each.approval?.textSha256
      );
    }
  });

  it('records no approval on a draft', () => {
    for (const each of BREAKDOWN_NOTICES.filter((entry) => entry.status === 'draft')) {
      expect(each.approval, each.version).toBeUndefined();
    }
  });

  it('names the floor only by its token, and prints no em dash', () => {
    const emDash = String.fromCharCode(0x2014);
    for (const [version, locales] of Object.entries(BREAKDOWN_NOTICE_TEXT)) {
      for (const text of Object.values(locales ?? {})) {
        const lines = [
          text.title,
          ...text.sections.flatMap((section) => [section.heading, section.body]),
          text.consent,
          text.ageConsent,
        ];
        for (const line of lines) {
          expect(line.replaceAll('{floor}', ''), version).not.toMatch(/[{}]|\d{2,}/);
          expect(line, version).not.toContain(emDash);
        }
      }
    }
  });
});

describe('what a consent counts', () => {
  const notices = [notice('v1', 'approved'), notice('v2', 'withdrawn'), notice('v3', 'draft')];

  it('counts the covered dimensions under an approved notice', () => {
    expect(countedUnder('v1', notices)).toEqual(['gender', 'camp']);
  });

  it.each([
    ['a withdrawn notice', 'v2'],
    ['a draft', 'v3'],
    ['a version the registry does not hold', 'v9'],
    ['no version', null],
  ])('counts nothing under %s', (_, version) => {
    expect(countedUnder(version, notices)).toEqual([]);
  });

  it('finds a notice by its version only', () => {
    expect(noticeOf('v2', notices)?.status).toBe('withdrawn');
    expect(noticeOf(null, notices)).toBeNull();
  });
});

describe('which notice the page asks under', () => {
  it('asks under the newest approved notice, past a draft successor', () => {
    const notices = [notice('v1', 'approved'), notice('v2', 'draft')];
    expect(consentNotice(notices)?.version).toBe('v1');
    expect(printedNotice(notices)?.version).toBe('v1');
  });

  it('asks under none while every notice is a draft, and prints the newest draft', () => {
    const notices = [notice('v1', 'draft'), notice('v2', 'draft')];
    expect(consentNotice(notices)).toBeNull();
    expect(printedNotice(notices)?.version).toBe('v2');
    expect(questionsOpened(notices)).toBe(false);
  });

  it('keeps the way to withdraw linked once a notice was approved, withdrawn since or not', () => {
    expect(questionsOpened([notice('v1', 'approved')])).toBe(true);
    expect(questionsOpened([notice('v1', 'withdrawn'), notice('v2', 'draft')])).toBe(true);
  });
});

describe('withFloor', () => {
  it('puts the floor in place of every token', () => {
    expect(withFloor('at least {floor} answers, in {floor} ballots', countOf(11, 'en'))).toBe(
      'at least 11 answers, in 11 ballots'
    );
  });
});
