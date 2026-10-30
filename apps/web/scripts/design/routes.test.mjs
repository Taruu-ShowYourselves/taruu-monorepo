/**
 * The route table the wireframes and the Figma print read (docs/FIGMA_PRINT.md
 * §3.5): each route once, in its group, read by its group's reader.
 *
 *   node --test apps/web/scripts/design/routes.test.mjs
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { READERS, readerOf, ROUTE_GROUPS, ROUTES, stemOf } from './routes.mjs';

describe('the route table', () => {
  it('holds each route once, in group order', () => {
    assert.equal(new Set(ROUTES).size, ROUTES.length);
    assert.deepEqual(
      ROUTES,
      ROUTE_GROUPS.flatMap((entry) => entry.routes)
    );
  });

  it('gives each route a file stem of its own', () => {
    assert.equal(new Set(ROUTES.map(stemOf)).size, ROUTES.length);
    assert.deepEqual(['/', '/votes/archive', '/dashboard'].map(stemOf), ['home', 'votes_archive', 'dashboard']);
  });

  it('reads every route as a visitor but those of a member group, which a member reads', () => {
    assert.equal(readerOf('/dashboard'), 'member');
    for (const route of ['/', '/sign-in', '/votes', '/store/cart']) assert.equal(readerOf(route), 'visitor', route);
    assert.equal(readerOf('/not-in-the-table'), 'visitor');
    for (const entry of ROUTE_GROUPS) if ('reader' in entry) assert.ok(READERS.includes(entry.reader), entry.group);
  });

  it('puts the member routes in a group of their own, which only a member reads', () => {
    const members = ROUTE_GROUPS.filter((entry) => entry.routes.some((route) => readerOf(route) === 'member'));
    assert.deepEqual(
      members.map((entry) => [entry.group, entry.routes]),
      [['Member', ['/dashboard']]]
    );
  });
});
