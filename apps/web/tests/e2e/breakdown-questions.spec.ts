/**
 * The breakdown questions' page (docs/LIVE_TALLY.md §4.2; L11). The servers
 * the acceptance runs against read the production database, so nothing here
 * may reach it: every API request is answered by the test, the session and
 * the questions' read and writes by fixtures, and every other one with a
 * failure, recorded, so a write the page was not meant to make fails the test
 * instead of reaching anything. What the server takes is held by the route's
 * own test (src/__tests__/api/voter-profile.test.ts), and what a revision
 * refuses by the database's (supabase/tests/voter_profile_writes.sql).
 * Run against a production build, as the site acceptance is:
 * PLAYWRIGHT_BASE_URL=http://localhost:3602.
 */

import { expect, test, type Page, type Request } from '@playwright/test';
import { FROM_DOCUMENT } from '@sync/civic/living-consensus/breakdown';
import { questionsOpened } from '@sync/civic/living-consensus/consent';
import { countOf, formatCivicDate } from '@sync/civic/living-consensus/civic-format';
import { BREAKDOWN_SETTINGS_COPY, SETTINGS_SHELF_COPY } from '@sync/civic/press/ActSettings.copy';
import { BREAKDOWN_COPY, valueLabel } from '@sync/civic/press/Breakdown.copy';
import { BREAKDOWN_NOTICE_TEXT } from '@sync/civic/press/BreakdownNotice.copy';
import { standGateDown } from './locality-gate';

const t = BREAKDOWN_SETTINGS_COPY.he;
const b = BREAKDOWN_COPY.he;
const VERSION = 'breakdown-notice-v1';
const notice = BREAKDOWN_NOTICE_TEXT[VERSION]?.he;
const WIDE = { width: 1440, height: 900 } as const;
const NARROW = { width: 390, height: 844 } as const;
const CONSENT_AT = '2026-10-23T09:00:00.000001+00:00';
const COVERS = ['gender', 'community', 'camp', 'religiosity', 'age'];

interface View {
  notice: { version: string; status: string; covers: string[] } | null;
  floor: number;
  revision: number;
  profile: {
    answers: Record<string, string>;
    consentVersion: string;
    consentAt: string;
    counted: string[];
  } | null;
  document: boolean;
}

const viewOf = (overrides: Partial<View> = {}): View => ({
  notice: { version: VERSION, status: 'approved', covers: COVERS },
  floor: 13,
  revision: 0,
  profile: null,
  document: true,
  ...overrides,
});

const PROFILE: NonNullable<View['profile']> = {
  answers: { camp: 'left', age: FROM_DOCUMENT },
  consentVersion: VERSION,
  consentAt: CONSENT_AT,
  counted: COVERS,
};

type Fulfil = { status: number; contentType: string; body: string };

const json = (body: unknown, status = 200): Fulfil => ({
  status,
  contentType: 'application/json',
  body: JSON.stringify(body),
});

/** Each save answers the revision after the one it named, as the database does. */
const saving = (request: Request) => {
  const sent = request.postDataJSON() as { revision?: number } | null;
  return json({ revision: (sent?.revision ?? 0) + 1, consentAt: CONSENT_AT });
};

/**
 * The page under fixtures: a resident signed in, the questions read as
 * `view`, and writes answered by `write`. Every other API request fails and
 * is kept in `stray`; the writes the page made are kept in `writes`.
 */
async function open(
  page: Page,
  screen: { width: number; height: number },
  view: View,
  write: (request: Request) => Fulfil | Promise<Fulfil> = saving
) {
  const stray: string[] = [];
  const writes: { method: string; body: unknown }[] = [];
  await standGateDown(page);
  await page.setViewportSize(screen);
  await page.addInitScript(() => {
    try {
      localStorage.setItem(
        'sync-auth-storage',
        JSON.stringify({
          state: {
            user: { id: 'e2e-resident', email: 'resident@example.test' },
            accessToken: 'e2e-fixture',
            isAuthenticated: true,
          },
          version: 0,
        })
      );
    } catch {
      // A page without storage opens signed out, and the test fails at its first read.
    }
  });
  // Registered first, so it answers only what nothing after it does.
  await page.route('**/api/**', (route) => {
    stray.push(`${route.request().method()} ${new URL(route.request().url()).pathname}`);
    return route.fulfill(json({ error: 'not in this test' }, 503));
  });
  await page.route('**/api/auth/session', (route) =>
    route.fulfill(json({ user: { id: 'e2e-resident', email: 'resident@example.test' } }))
  );
  await page.route('**/api/user/voter-profile', async (route) => {
    const request = route.request();
    if (request.method() === 'GET') return route.fulfill(json(view));
    writes.push({ method: request.method(), body: request.postDataJSON() as unknown });
    return route.fulfill(await write(request));
  });
  await page.goto('/settings/breakdown', { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('heading', { name: t.title, level: 1 })).toBeVisible({
    timeout: 20_000,
  });
  return { stray, writes };
}

const consentBox = (page: Page) => page.getByRole('checkbox', { name: notice?.consent });
const ageBox = (page: Page) => page.getByRole('checkbox', { name: notice?.ageConsent });
const saveButton = (page: Page) => page.getByRole('button', { name: t.save });
const withdrawButton = (page: Page) => page.getByRole('button', { name: t.withdraw });
const question = (page: Page, id: keyof typeof b.dimensions) =>
  page.getByRole('group', { name: b.dimensions[id], exact: true });

/** Every request the page made outside its fixtures was a read, never a write. */
const noStrayWrite = (stray: readonly string[]) =>
  expect(stray.filter((line) => !line.startsWith('GET '))).toEqual([]);

test.describe('L11 the breakdown questions', () => {
  test('prints the notice in full first, with the floor it read', async ({ page }) => {
    const { stray } = await open(page, WIDE, viewOf());
    await expect(page.getByRole('heading', { name: notice?.title })).toBeVisible();
    for (const section of notice?.sections ?? []) {
      await expect(page.getByRole('heading', { name: section.heading })).toBeVisible();
    }
    await expect(page.getByRole('main')).toContainText(`${countOf(13, 'he').text} תשובות לפחות`);
    noStrayWrite(stray);
  });

  test('sends nothing without the box, and starts every question at "prefer not to say"', async ({
    page,
  }) => {
    const { writes, stray } = await open(page, WIDE, viewOf());

    await expect(consentBox(page)).not.toBeChecked();
    await expect(saveButton(page)).toBeDisabled();
    await expect(question(page, 'camp').getByRole('radio', { name: t.preferNot })).toBeDisabled();

    await consentBox(page).check();
    for (const id of ['gender', 'community', 'camp', 'religiosity'] as const) {
      await expect(question(page, id).getByRole('radio', { name: t.preferNot })).toBeChecked();
    }
    await expect(ageBox(page)).not.toBeChecked();
    expect(writes).toEqual([]);
    noStrayWrite(stray);
  });

  test('saves the choices made, and only those, at the revision it read, then at the one saved', async ({
    page,
  }) => {
    const { writes, stray } = await open(page, WIDE, viewOf());

    await consentBox(page).check();
    await question(page, 'camp').getByRole('radio', { name: b.values.camp.centre }).check();
    await ageBox(page).check();
    await saveButton(page).click();

    await expect(page.getByRole('status').filter({ hasText: t.saved })).toBeVisible();
    await expect(page.getByText(t.counted(formatCivicDate(CONSENT_AT, 'he') ?? ''))).toBeVisible();

    await saveButton(page).click();
    await expect.poll(() => writes.length).toBe(2);
    expect(writes).toEqual([
      {
        method: 'PUT',
        body: {
          consentVersion: VERSION,
          answers: { camp: 'centre', age: FROM_DOCUMENT },
          revision: 0,
        },
      },
      {
        method: 'PUT',
        body: {
          consentVersion: VERSION,
          answers: { camp: 'centre', age: FROM_DOCUMENT },
          revision: 1,
        },
      },
    ]);
    noStrayWrite(stray);
  });

  test("shows the resident's own answers, kept and chosen, and saves over the revision it read", async ({
    page,
  }) => {
    const { writes } = await open(page, WIDE, viewOf({ revision: 4, profile: PROFILE }));

    await expect(consentBox(page)).toBeChecked();
    await expect(
      question(page, 'camp').getByRole('radio', { name: b.values.camp.left })
    ).toBeChecked();
    await expect(ageBox(page)).toBeChecked();
    const kept = page.getByRole('list', { name: t.keptLabel });
    await expect(kept).toContainText(`${b.dimensions.camp}: ${valueLabel(b, 'camp', 'left')}`);
    await expect(kept).toContainText(`${b.dimensions.age}: ${t.fromDocument}`);

    await question(page, 'camp').getByRole('radio', { name: t.preferNot }).check();
    await saveButton(page).click();

    await expect(page.getByRole('status').filter({ hasText: t.saved })).toBeVisible();
    expect(writes[0]?.body).toEqual({
      consentVersion: VERSION,
      answers: { age: FROM_DOCUMENT },
      revision: 4,
    });
  });

  test('asks only what the notice covers, lists every kept answer, and sends only the covered', async ({
    page,
  }) => {
    const { writes } = await open(
      page,
      WIDE,
      viewOf({
        notice: { version: VERSION, status: 'approved', covers: ['gender', 'camp'] },
        revision: 2,
        profile: {
          ...PROFILE,
          answers: {
            camp: 'left',
            gender: 'retired-value',
            religiosity: 'secular',
            age: FROM_DOCUMENT,
          },
          counted: ['gender', 'camp'],
        },
      })
    );

    await expect(question(page, 'camp')).toBeVisible();
    await expect(question(page, 'religiosity')).toHaveCount(0);
    await expect(ageBox(page)).toHaveCount(0);
    // A value the table no longer takes asks as no answer, and is listed as kept.
    await expect(question(page, 'gender').getByRole('radio', { name: t.preferNot })).toBeChecked();
    const kept = page.getByRole('list', { name: t.keptLabel });
    await expect(kept).toContainText(
      `${b.dimensions.religiosity}: ${valueLabel(b, 'religiosity', 'secular')}`
    );
    await expect(kept).toContainText(t.retired(b.dimensions.gender, 'retired-value'));

    await saveButton(page).click();

    await expect(page.getByRole('status').filter({ hasText: t.saved })).toBeVisible();
    expect(writes[0]?.body).toEqual({
      consentVersion: VERSION,
      answers: { camp: 'left' },
      revision: 2,
    });
    await expect(kept).not.toContainText(b.dimensions.religiosity);
    await expect(kept).not.toContainText('retired-value');
  });

  test('holds the box and the questions while a save is on its way, so no later choice is lost', async ({
    page,
  }) => {
    let land: () => void = () => undefined;
    const landed = new Promise<void>((resolve) => {
      land = resolve;
    });
    const { writes } = await open(page, WIDE, viewOf({ profile: PROFILE }), async (request) => {
      await landed;
      return saving(request);
    });

    await saveButton(page).click();
    await expect.poll(() => writes.length).toBe(1);
    await expect(consentBox(page)).toBeDisabled();
    await expect(question(page, 'camp').getByRole('radio', { name: t.preferNot })).toBeDisabled();
    await expect(ageBox(page)).toBeDisabled();

    land();
    await expect(page.getByRole('status').filter({ hasText: t.saved })).toBeVisible();
    await expect(question(page, 'camp').getByRole('radio', { name: t.preferNot })).toBeEnabled();
    await expect(
      question(page, 'camp').getByRole('radio', { name: b.values.camp.left })
    ).toBeChecked();
  });

  test('asks for a fresh read when a save was overtaken', async ({ page }) => {
    await open(page, WIDE, viewOf({ profile: PROFILE }), () => json({ error: 'stale' }, 409));

    await saveButton(page).click();

    await expect(page.getByRole('alert').filter({ hasText: t.stale })).toBeVisible();
  });

  test('closes the age box without a verified document, and says how to open it', async ({
    page,
  }) => {
    await open(page, WIDE, viewOf({ document: false }));

    await consentBox(page).check();
    await expect(ageBox(page)).toBeDisabled();
    await expect(page.getByText(t.noDocument)).toBeVisible();
    await expect(page.getByRole('link', { name: t.verifyDocument })).toHaveAttribute(
      'href',
      /\/verification$/
    );
  });

  test('withdraws only on the second, inline question, and saves after it at its revision', async ({
    page,
  }) => {
    const { writes } = await open(
      page,
      WIDE,
      viewOf({ revision: 4, profile: PROFILE }),
      (request) =>
        request.method() === 'DELETE' ? json({ withdrawn: true, revision: 5 }) : saving(request)
    );

    await withdrawButton(page).click();
    await expect(page.getByText(t.withdrawQuestion)).toBeVisible();
    expect(writes).toEqual([]);

    await page.getByRole('button', { name: t.withdrawKeep }).click();
    await expect(page.getByText(t.withdrawQuestion)).toHaveCount(0);
    expect(writes).toEqual([]);

    await withdrawButton(page).click();
    await page.getByRole('button', { name: t.withdrawConfirm }).click();

    await expect(page.getByText(t.withdrawn)).toBeVisible();
    expect(writes).toEqual([{ method: 'DELETE', body: null }]);
    await expect(page.getByText(t.notCounted)).toBeVisible();
    await expect(page.getByRole('list', { name: t.keptLabel })).toHaveCount(0);
    await expect(consentBox(page)).not.toBeChecked();
    await expect(withdrawButton(page)).toHaveCount(0);

    await consentBox(page).check();
    await saveButton(page).click();
    await expect.poll(() => writes.length).toBe(2);
    expect(writes[1]).toEqual({
      method: 'PUT',
      body: { consentVersion: VERSION, answers: {}, revision: 5 },
    });
  });

  test('withdraws a kept row with no notice to print, the questions closed', async ({ page }) => {
    const { writes } = await open(
      page,
      WIDE,
      viewOf({ notice: null, revision: 3, profile: { ...PROFILE, counted: [] } }),
      () => json({ withdrawn: true, revision: 4 })
    );

    await expect(page.getByText(t.noNotice)).toBeVisible();
    await expect(page.getByText(t.lapsed)).toBeVisible();
    await expect(page.getByText(t.consentAgain)).toHaveCount(0);
    await expect(page.getByRole('checkbox')).toHaveCount(0);
    await expect(saveButton(page)).toHaveCount(0);

    await withdrawButton(page).click();
    await page.getByRole('button', { name: t.withdrawConfirm }).click();

    await expect(page.getByText(t.withdrawn)).toBeVisible();
    expect(writes).toEqual([{ method: 'DELETE', body: null }]);
  });

  test('counts nothing under an older notice, and asks again with the box unticked', async ({
    page,
  }) => {
    const { writes } = await open(
      page,
      WIDE,
      viewOf({
        revision: 6,
        profile: { ...PROFILE, consentVersion: 'breakdown-notice-v0', counted: [] },
      })
    );

    await expect(page.getByText(`${t.lapsed} ${t.consentAgain}`)).toBeVisible();
    await expect(consentBox(page)).not.toBeChecked();
    await expect(saveButton(page)).toBeDisabled();
    await expect(
      question(page, 'camp').getByRole('radio', { name: b.values.camp.left })
    ).toBeChecked();

    await consentBox(page).check();
    await saveButton(page).click();

    await expect(page.getByRole('status').filter({ hasText: t.saved })).toBeVisible();
    expect(writes[0]?.body).toEqual({
      consentVersion: VERSION,
      answers: { camp: 'left', age: FROM_DOCUMENT },
      revision: 6,
    });
    await expect(page.getByText(t.counted(formatCivicDate(CONSENT_AT, 'he') ?? ''))).toBeVisible();
  });

  test('prints a draft notice with the questions closed', async ({ page }) => {
    await open(
      page,
      WIDE,
      viewOf({ notice: { version: VERSION, status: 'draft', covers: COVERS } })
    );

    await expect(page.getByRole('heading', { name: notice?.title })).toBeVisible();
    await expect(page.getByText(t.draft)).toBeVisible();
    await expect(page.getByRole('checkbox')).toHaveCount(0);
    await expect(saveButton(page)).toHaveCount(0);
    await expect(withdrawButton(page)).toHaveCount(0);
  });

  test('lists the questions on the shelf only once a notice has been approved', async ({
    page,
  }) => {
    await open(page, WIDE, viewOf());

    const shelf = page.getByRole('navigation', { name: SETTINGS_SHELF_COPY.he.label });
    await expect(
      shelf.getByRole('link', { name: SETTINGS_SHELF_COPY.he.pages.profile })
    ).toBeVisible();
    await expect(
      shelf.getByRole('link', { name: SETTINGS_SHELF_COPY.he.pages.breakdown })
    ).toHaveCount(questionsOpened() ? 1 : 0);
  });

  test('fits the narrow screen', async ({ page }) => {
    await open(page, NARROW, viewOf({ profile: PROFILE }));

    const fit = await page.evaluate(() => {
      const stage = document.querySelector<HTMLElement>('[data-live]') ?? document.body;
      return stage.scrollWidth - stage.clientWidth;
    });
    expect(fit).toBe(0);
  });
});
