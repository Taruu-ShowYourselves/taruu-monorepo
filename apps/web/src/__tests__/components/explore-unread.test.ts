/**
 * /explore when the open votes could not be read (docs/SITE_BENTO_LIVE.md §2).
 *
 * What breaks if this fails: an outage prints "the ballot box is empty"
 * and a zero beside every authority, a claim about the record that nobody
 * read.
 */

import { describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { BENTO_COPY } from '@sync/civic/press/Bento.copy';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));

import { muniRowsOf } from '@/app/[locale]/explore/data';
import { NowDecidingDesk } from '@/app/[locale]/explore/components/NowDecidingDesk';
import { KnessetStrip } from '@/app/[locale]/explore/components/KnessetStrip';

describe('muniRowsOf', () => {
  it('withholds every open count when the open votes could not be read', () => {
    const rows = muniRowsOf(null, new Map([['חיפה', 9]]), new Map([['חיפה', 11]]));
    expect(rows.every((row) => row.open === null)).toBe(true);
    expect(rows.find((row) => row.name === 'חיפה')).toMatchObject({ open: null, heard: 9, closed: 11 });
  });

  it('prints a read zero as zero', () => {
    const rows = muniRowsOf(new Map(), new Map(), new Map());
    expect(rows.every((row) => row.open === 0)).toBe(true);
  });
});

describe('the open desks, unread', () => {
  it('says the deciding desk could not be read, never that the box is empty', () => {
    const html = renderToStaticMarkup(
      createElement(NowDecidingDesk, { locale: 'en', topics: null, discussed: [] })
    );
    expect(html).toContain(BENTO_COPY.en.unreadable);
    expect(html).toContain('role="alert"');
    expect(html).not.toContain('The ballot box is empty right now');
  });

  it("says the Knesset strip's open items could not be read", () => {
    const html = renderToStaticMarkup(
      createElement(KnessetStrip, { locale: 'en', topics: null, closures: [] })
    );
    expect(html).toContain(BENTO_COPY.en.unreadable);
  });
});
