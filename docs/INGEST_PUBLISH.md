# Publishing from the fleet: the Cloudflare block on ingest

The discovery fleet publishes topics to the site with
`POST https://taruu.co.il/api/ingest/topics` (contract: docs/INGEST.md). No
publish has landed since 2026-09-11: every batch is answered by Cloudflare,
not by the app. This document records what blocks it, how that was
established, and the narrowest change that lets the fleet through without
opening the zone. It is a proposal: nothing here changes the zone, and the
change is the owner's to make in the Cloudflare dashboard.

## 1. What blocks the publisher

The evidence points to one rule: the zone `taruu.co.il` blocks requests
whose source is outside Israel. The fleet runs on Hetzner in Germany, so its
publishes are refused at the edge, before the Worker runs. The refusal is
the WAF's hard block page ("Attention Required! | Cloudflare", "Sorry, you
have been blocked"), not a challenge and not the IP-access country ban
(whose page is error 1009, "has banned the country"). That fits a WAF rule
with a Block action whose expression reads the source country, such as
`(ip.src.country ne "IL")`. The block page does not show the expression, so
the rule, its ID and its expression are confirmed in Security Events (§3)
before anything is changed; an IP list or a compound expression would
change the fix.

## 2. Evidence (2026-10-08)

| Probe | Source | Result |
| ----- | ------ | ------ |
| `GET /` and `GET /api/ingest/topics`, IPv4 | fleet node `dolev-box`, Hetzner AS24940, 159.69.249.191 | 403, WAF block page, Ray IDs `a47226923c19d2eb`, `a47226cc4e7b5a3b` |
| the same, IPv6 | the same node, 2a01:4f8:c013:4208::1 | 403, Ray ID `a47226ccad9cd384` |
| `GET /` with a browser User-Agent, and with none | the same node | 403 both, as with curl's own: the User-Agent does not let the node through |
| `GET /` with curl's User-Agent | an Israeli residential connection | 200 |
| `GET /api/ingest/topics` | the same connection | 405: the request reaches the app |
| `GET /` from check-host.net: 40 nodes asked, 29 answered over HTTP | 27 networks in 23 countries | 200 from the 2 Israeli nodes (Tel Aviv and Netanya, AS206446); 403 from the other 27, including the same AS206446 in the Netherlands and Hetzner AS24940 in Nuremberg |
| zone setting `security_level` | Cloudflare API, read-only | `high`, modified 2026-09-11 11:35 UTC |
| newest municipal vote | `/api/votes?scope=municipal&limit=1` | created 2026-09-11 10:54 UTC; 2394 municipal votes in all, none created since |

The same network passing in Israel and failing in the Netherlands rules out
a rule on the network alone and makes the source country the leading key;
it does not exclude an IP list or a compound expression, which §3 settles.
The other fleet node (`hermes`, 91.98.75.154) was unreachable over SSH
during this session; the 2026-09-30 investigation recorded the same block
for it.

The security level was changed 41 minutes after the last vote was created.
That dates a change to the zone's security on that day; it does not date
the blocking rule, which the dashboard's audit log does.

## 3. What could not be read here

The project's `CLOUDFLARE_API_TOKEN` (in `apps/web/.dev.vars`) reads the
zone and its security level, and is refused (code 10000) for the rulesets,
the custom-rule entrypoint, the IP access rules and bot management. The
rule itself is read in the dashboard:

1. Security → Events, filter by one of the Ray IDs above. The event names
   the service (custom rules, managed rules) and the rule ID.
2. Security → WAF → Custom rules: the rule with that ID, its expression and
   its position.
3. Manage Account → Audit Log, around 2026-09-11 (the last vote was
   created at 10:54 UTC, the security level changed at 11:35): when the
   rule was added or last changed, and by whom.

## 4. Options

| Option | What changes | For | Against |
| ------ | ------------ | --- | ------- |
| A. A Skip rule for the publish request | An account IP list `taruu_fleet` with the fleet's egress addresses, and one custom rule, ordered before the country rule, that skips the rest of its ruleset for the publish request | Leaves the country rule's own expression untouched | Skips every later custom rule for that request, not only the country rule; cannot undo a block set earlier at the account level |
| **B. Exclude the publish request from the country rule** | The same IP list, and the country rule's expression gains `and not (host, path, POST, ip.src in $taruu_fleet)` | Narrowest: exactly one request from named sources passes exactly one rule; every other protection holds; a new node is a list entry, not a rule edit | The country rule's expression is edited; the list must follow the fleet's addresses |
| C. Match a shared header in the rule | `http.request.headers["x-…"][0] eq "…"` | No address upkeep | Puts a secret in a rule expression, visible to every dashboard user and in event logs; the app already authenticates ingest with `INGEST_SECRET` |
| D. Publish around the zone | The fleet posts to the Worker's `workers.dev` address, or through a Cloudflare Tunnel | No zone change | `workers.dev` bypasses the zone's protection for every route, not only ingest; a tunnel is new infrastructure for one POST |
| E. Lift the country block | Remove or relax the rule | Also restores search crawlers, link previews and readers abroad (§6) | Undoes a deliberate security decision; the owner's call, not a publishing fix |

## 5. Recommendation: option B, narrowed to the ingest request

1. Create an account-level IP list `taruu_fleet` with the fleet's egress
   addresses, each a fixed address: `159.69.249.191`,
   `2a01:4f8:c013:4208::1/128`, `91.98.75.154`, and `hermes`'s IPv6 address
   once read from the node. A wider IPv6 prefix only if a node's egress
   address changes within a prefix assigned to it alone.
2. In the country rule found in §3, exclude exactly the publish request:
   `<the rule's expression> and not (http.host eq "taruu.co.il" and http.request.uri.path eq "/api/ingest/topics" and http.request.method eq "POST" and ip.src in $taruu_fleet)`.
   Every other protection on the zone, and the country rule for every other
   request, stays as it is.
3. Only if Security Events then shows another component stopping the same
   request (Security Level, Browser Integrity Check, a managed rule), add a
   Skip rule with the same predicate that skips that component alone. Bot
   Fight Mode cannot be skipped; if it is the blocker, the fleet needs an
   address outside it or the setting needs the owner's review.

Option A (a Skip rule ahead of the country rule) is the fallback where the
country rule cannot be edited: a Skip reaches only the rules after it in its
own ruleset, so it cannot undo a block set earlier, at the account level.

The app's own check is unchanged: the route still requires
`Authorization: Bearer <INGEST_SECRET>`, so the exclusion lets the fleet
reach the app; it does not let anyone publish.

## 6. Found on the way

The country rule blocks more than the fleet. Unless its expression excludes
verified bots (`not cf.client.bot`), it also refuses search engine
crawlers, the link-preview fetchers behind WhatsApp, Facebook and X, uptime
monitors abroad, and residents reading from outside Israel. The rule's
expression (§3) says whether verified bots pass; whether search indexing
has suffered is a separate read, in Security Events filtered to verified
bots and in the search engines' own consoles.

The fleet books a 403 from the zone as `skipped.batch_rejected` with
`failed_batches: 0`, so its jobs report `succeeded` while nothing lands
(`discovery.fleet_jobs.result_ref.taruu_publish.batch_statuses`). A
response that is not the app's (a Cloudflare block page, or any non-JSON
403) belongs in `failed_batches`, with an alert, in the fleet's publisher.

## 7. Verifying the fix

1. From each fleet node, over IPv4 and IPv6: an authenticated
   `POST /api/ingest/topics` reaches the app (the app's answer, not the
   block page); an unauthenticated one is refused by the app (401); and
   `GET /` still answers 403, the country rule standing for everything else.
2. The fleet's next `municipality_reduce` job carries 2xx statuses in
   `result_ref.taruu_publish.batch_statuses`, and its topics appear as votes
   (`public.votes`, status `active`) and on the site's open desks.
3. Security → Events shows no block on the fleet's ingest POSTs.

## 8. Second opinion

| Reviewer | Scope | Date | Status |
| -------- | ----- | ---- | ------ |
| codex (gpt-6-astra) | diagnosis, options, the recommended rule change, verification | 2026-10-08 | incorporated |
