import type { Page } from '@playwright/test';

/**
 * The third parties that count a page view (GA, the Convex beacon, PostHog):
 * a check's visit is not a reader's, so their requests are aborted, for every
 * page the check's context opens (a preview's popup too), before the first
 * page's first script runs.
 */
const BEACONS = /googletagmanager\.com|google-analytics\.com|\.convex\.(?:site|cloud)|posthog\.com/;

export const quietBeacons = (page: Page) => page.context().route(BEACONS, (route) => route.abort());
