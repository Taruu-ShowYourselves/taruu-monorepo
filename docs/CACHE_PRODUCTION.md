# The production cache: the revalidation queue and the tag cache

The site's pages and its shared readings (docs/SITE_BENTO_LIVE.md §3)
are kept by OpenNext's incremental cache on Workers. This document records
what that cache runs with today, what it cannot do without two more
pieces, and the change that adds them. It is a proposal: nothing here
changes the deploy, and the deploy is the owner's.

## 1. What runs today

| Piece | Config | Source |
| ----- | ------ | ------ |
| Incremental cache | R2 (`NEXT_INC_CACHE_R2_BUCKET`, bucket `taruu-web-cache`) behind the regional cache, `mode: 'long-lived'` | `apps/web/open-next.config.ts`, `apps/web/wrangler.jsonc` |
| Revalidation queue | `queue: 'direct'` | `apps/web/open-next.config.ts` |
| Tag cache | none | |
| Worker entry | `apps/web/worker.ts`: the generated fetch handler and a `scheduled` handler for the crons; it exports no Durable Object class | `apps/web/worker.ts` |
| Bindings | R2, the OTP KV namespace; no Durable Object, no D1, no service binding to itself | `apps/web/wrangler.jsonc` |

Installed adapter: `@opennextjs/cloudflare` 1.19.11 on Next 15.5.19.

## 2. What that cannot do

**The `direct` queue is not a production queue.** The adapter warns at
build ("The direct mode queue is not recommended for use in production",
`cli/build/utils/ensure-cf-config.js`), and the OpenNext caching guide
lists it for debugging under `wrangler dev`. Its implementation (named
`dev-queue` in `@opennextjs/aws`) sends one `HEAD` request to the site's
own address from the isolate that found the page stale: nothing dedupes
it across isolates, so two isolates can each attempt the same
regeneration against the same database, and nothing retries it when it
fails. That request goes out through the site's public address, so it
meets the zone's own protections on the way in, the country rule found in
docs/INGEST_PUBLISH.md among them. Whether that rule refuses the
Worker's own revalidation requests is read in Security Events, filtered
to requests carrying `x-prerender-revalidate`; if it does, pages refresh
today only when a request finds them stale and revalidates in place.

**No tag cache means no on-demand revalidation.** `revalidateTag` and
`revalidatePath` record an invalidation in the tag cache; without one
there is nowhere to record it, and only time-based refreshes run. The
shared readings carry tags for this (`read:<name>`, and `carries:vote` for
every reading of votes, `server/read/shared.ts`), Next attaches the tags
of the readings a page used to that page, and the moderation use case
(`server/app/space-admin/moderate-content.ts`) revalidates `carries:vote`
on a hide or an unhide (§4), but nothing records it. A
vote moderation hides therefore leaves the shared reading at a refresh
after its window (30 s for open votes, 300 s for the closed record), and
the ISR pages that printed it at their own regeneration; both windows
are refresh intervals, not deadlines, since a refresh runs on a request
and a failed one leaves the reading before it.

## 3. Options

| Piece | Option | For | Against |
| ----- | ------ | --- | ------- |
| Queue | `direct` (today) | No bindings | Preview only; per isolate; no retry |
| Queue | memory queue | Dedupes within an isolate | Not across isolates; the guide calls it not fully suitable for production; needs `WORKER_SELF_REFERENCE` |
| Queue | **Durable Object queue (`doQueue`), wrapped in `queueCache`** | Revalidations of a route group meet in one object across isolates, with retries and a timeout, and reach the Worker through a service binding, not the public address; `queueCache` drops a repeat of the same revalidation for 5 s | A Durable Object binding and class export; `WORKER_SELF_REFERENCE` (the object's constructor throws without it); deduplication, not exactly-once delivery |
| Tag cache | D1 (`d1NextTagCache`) | Simple reads | A new database and its `revalidations` table |
| Tag cache | **Durable Object sharded (`doShardedTagCache`)** | The same mechanism as the queue, no new database; shards spread tag lookups | A second Durable Object class |
| Tag cache | KV | No new object | Eventually consistent; the guide recommends against it |
| Purge | `purgeCache` on the zone | Clears the Cache API copy on `revalidateTag` | Needs a zone token; not needed while the regional cache checks the tag cache on each hit (`bypassTagCacheOnCacheHit` defaults to false) |

## 4. Recommendation

The Durable Object queue behind `queueCache`, and the Durable Object
sharded tag cache, both at their defaults; no cache purge.

`apps/web/open-next.config.ts`:

```ts
import { defineCloudflareConfig } from '@opennextjs/cloudflare';
import r2IncrementalCache from '@opennextjs/cloudflare/overrides/incremental-cache/r2-incremental-cache';
import { withRegionalCache } from '@opennextjs/cloudflare/overrides/incremental-cache/regional-cache';
import doQueue from '@opennextjs/cloudflare/overrides/queue/do-queue';
import queueCache from '@opennextjs/cloudflare/overrides/queue/queue-cache';
import doShardedTagCache from '@opennextjs/cloudflare/overrides/tag-cache/do-sharded-tag-cache';

export default defineCloudflareConfig({
  incrementalCache: withRegionalCache(r2IncrementalCache, { mode: 'long-lived' }),
  queue: queueCache(doQueue),
  tagCache: doShardedTagCache({ baseShardSize: 4 }),
});
```

`apps/web/wrangler.jsonc`, beside the R2 binding (the worker has no
Durable Object migration yet, so this is its first tag):

```jsonc
"services": [
  { "binding": "WORKER_SELF_REFERENCE", "service": "taruu-web" }
],
"durable_objects": {
  "bindings": [
    { "name": "NEXT_CACHE_DO_QUEUE", "class_name": "DOQueueHandler" },
    { "name": "NEXT_TAG_CACHE_DO_SHARDED", "class_name": "DOShardedTagCache" }
  ]
},
"migrations": [
  { "tag": "v1", "new_sqlite_classes": ["DOQueueHandler", "DOShardedTagCache"] }
]
```

`apps/web/worker.ts`, because a custom entry must export the classes the
generated worker defines:

```ts
// @ts-ignore - generated at build time by `opennextjs-cloudflare build`
export { DOQueueHandler, DOShardedTagCache } from './.open-next/worker.js';
```

The app's side is in place. Every shared reading declares what its rows
are (`carries: 'vote'`), and `sharedRead` tags it `carries:vote` beside
its name. Once `setContentModeration` has hidden or unhidden a vote, and
before the audit row, the moderation use case calls `refreshReadingsOf('vote')`
(`server/read/shared.ts`), which revalidates that one tag: every reading
of votes (the live ledger's counts and towns, open votes, the latest
and most discussed closures, the archive's pages, the closed towns, the
mandate's decided ballots), and
each ISR page that read one, regenerates when next requested. A reading
added later is covered by declaring what it carries; a page that prints
votes through a read of its own is not, and keeps its print to its own
window (docs/SITE_BENTO_LIVE.md §8, 26). It is not a fail-closed
guarantee: a revalidation Next refuses at the call is logged and never
fails the moderation, a tag read or write that fails in the tag cache
leaves the entry served, and a reader's own browser cache is outside
it. With the dummy tag cache that runs today the call records
nothing, and the readings keep their windows until the deploy.

No cache purge: with `withRegionalCache` in `long-lived` mode on Next 15
and no purge configured, a regional hit still checks the tag cache
(`bypassTagCacheOnCacheHit` defaults to false), and the sharded tag
cache's own regional caching stays off, so an invalidated entry is
refused even while its bytes sit in a region's cache. Turning either of
those on later reopens the question.

## 5. Verifying the change

1. The Worker's applied Durable Object migrations are read first (the
   dashboard's Durable Objects tab, or the last deployment's
   configuration): `v1` is right only if none was ever applied, and
   later tags are appended, never reused. A new migration deploys with a
   full deploy through the project's OpenNext deploy command, not a
   versions-only upload, and a preview environment binds
   `WORKER_SELF_REFERENCE` to its own Worker.
2. `opennextjs-cloudflare build` no longer warns about the `direct`
   queue, and `wrangler deploy --dry-run` accepts the bindings and the
   migration.
3. After deploy, a page past its window regenerates through the queue:
   its logs show the revalidation `HEAD` answered by the app, not by the
   zone, and one revalidation per route group rather than one per
   isolate.
4. On a preview deployment with a test space: hide a test vote and read
   /explore and /votes/archive from two regions.
   The vote is gone on the first request after the hide, not at the next
   window.

## 6. Second opinion

| Reviewer | Scope | Date | Status |
| -------- | ----- | ---- | ------ |
| codex (gpt-6-astra) | the queue and tag-cache choice, the bindings, the worker exports, the takedown hook, purge, deploy risks | 2026-10-08 | incorporated |
