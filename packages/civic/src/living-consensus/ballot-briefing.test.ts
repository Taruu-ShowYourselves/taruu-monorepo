import { describe, expect, it } from 'vitest';
import {
  parseBallotBriefing,
  sourceHrefOf,
  sourceLinksOf,
  type BallotBriefingRecord,
  type BriefingSource,
} from './ballot-briefing';

const GOOD = 'https://www.cbs.gov.il/he/mediarelease/DocLib/2025/098/06_25_098b.pdf';

describe('a briefing prints a link only to an https address', () => {
  it('keeps an absolute https URL, as the URL parser writes it', () => {
    expect(sourceHrefOf(GOOD)).toBe(GOOD);
    expect(sourceHrefOf('HTTPS://Example.org')).toBe('https://example.org/');
  });

  it('drops script, data and plain-http addresses', () => {
    expect(sourceHrefOf('javascript:alert(1)')).toBeNull();
    expect(sourceHrefOf('JavaScript:alert(1)')).toBeNull();
    expect(sourceHrefOf(' \tjavascript:alert(1)')).toBeNull();
    expect(sourceHrefOf('data:text/html,<script>alert(1)</script>')).toBeNull();
    expect(sourceHrefOf('http://www.cbs.gov.il/')).toBeNull();
  });

  it('drops relative, protocol-relative, broken and credentialled addresses', () => {
    expect(sourceHrefOf('/he/pages/teachers-agreement')).toBeNull();
    expect(sourceHrefOf('//evil.example/')).toBeNull();
    expect(sourceHrefOf('')).toBeNull();
    expect(sourceHrefOf('https://')).toBeNull();
    expect(sourceHrefOf('https://user:secret@example.org/')).toBeNull();
  });
});

describe('the links a record writes', () => {
  const written: readonly BriefingSource[] = [
    { label: 'script', href: 'javascript:alert(1)' },
    { label: 'data', href: 'data:text/html,<b>x</b>' },
    { label: 'plain', href: 'http://example.org/' },
    { label: 'record', href: GOOD },
  ];

  it('keep only the checked ones, in their order, with their labels', () => {
    expect(sourceLinksOf(written)).toEqual([{ label: 'record', href: GOOD }]);
  });

  it('pass the boundary checked in every chapter that carries them, the rest as written', () => {
    const record: BallotBriefingRecord = {
      brief: {
        opening: 'what is proposed',
        compare: null,
        changes: null,
        why: null,
        sides: null,
        unknown: null,
        sources: written,
      },
      history: { lead: 'lead', sub: 'sub', say: 'say', steps: [], charts: [], sources: written },
      impact: { lead: null, groups: [{ who: 'a group', figure: null, note: null }] },
      proposers: [{ name: 'A member', role: 'initiator', faction: null, slug: null }],
    };
    const printed = parseBallotBriefing(record);
    expect(printed.brief?.sources).toEqual([{ label: 'record', href: GOOD }]);
    expect(printed.history?.sources).toEqual([{ label: 'record', href: GOOD }]);
    expect(printed.brief?.opening).toBe('what is proposed');
    expect(printed.impact).toBe(record.impact);
    expect(printed.proposers).toBe(record.proposers);
  });

  it('leave a briefing with no brief or history as it is', () => {
    const bare: BallotBriefingRecord = { brief: null, history: null, impact: null, proposers: [] };
    expect(parseBallotBriefing(bare)).toEqual(bare);
  });
});
