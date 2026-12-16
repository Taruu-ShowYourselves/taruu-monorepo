import type { Page } from '@playwright/test';
import { LOCALITY_DISMISS_KEY } from '@sync/civic/locality';

/**
 * The site's own locality dialog is not a page's: it opens when a municipal
 * switch asks for the town. A check stands it down the way a reader's "not
 * now" does, for the browser session, before the page's first script runs.
 */
export const standGateDown = (page: Page) =>
  page.addInitScript((key: string) => {
    try {
      sessionStorage.setItem(key, '1');
    } catch {
      /* storage unavailable: the modal may show, the checks still read the page */
    }
  }, LOCALITY_DISMISS_KEY);
