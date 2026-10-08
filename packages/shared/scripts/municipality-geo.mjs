#!/usr/bin/env node
/**
 * Generates src/constants/municipality-geo.data.ts: one display point per
 * key of MUNICIPALITIES, from Wikidata (CC0), by the rule in
 * docs/SITE_BENTO_LIVE.md §3.1. Rerun when the discovery seed (and so
 * MUNICIPALITIES) changes:
 *
 *   node packages/shared/scripts/municipality-geo.mjs
 *
 * The table is written whole or not at all: a key with no match, two
 * matches, two coordinates or a point outside the seed's geography fails
 * the run, and is resolved in municipality-qids.json, never by typing a
 * coordinate.
 */
import { readFileSync, writeFileSync } from 'node:fs';

const HERE = new URL('.', import.meta.url);
const CONSTANTS = new URL('../src/constants/', HERE);
const OUT = new URL('municipality-geo.data.ts', CONSTANTS);
const SPARQL = 'https://query.wikidata.org/sparql';
const AGENT = 'taruu-geo/1.0 (https://taruu.co.il)';

/** The seed's geography: Israel with the Golan and the West Bank. A plausibility bound, not an identity. */
const GEOGRAPHY = { south: 29.45, west: 34.2, north: 33.35, east: 35.95 };

/**
 * Item classes a key may match, best first; an item's rank is its best
 * class. A town is matched to the place itself (its point, its population)
 * before the organisation that runs it; a regional council exists only as
 * its council.
 */
const CLASSES = [
  { rank: 0, kind: 'regional', qids: ['Q1022469'] }, // regional council of Israel
  { rank: 0, kind: 'town', qids: ['Q515', 'Q1549591', 'Q3957', 'Q1674675', 'Q1288520'] }, // city, big city, town, development town, local council in Israel
  { rank: 1, kind: 'town', qids: ['Q582706', 'Q917146', 'Q161387', 'Q1501046'] }, // Israeli settlement, moshav, kibbutz, community settlement
  { rank: 2, kind: 'town', qids: ['Q3505887'] }, // city council, the organisation
  { rank: 3, kind: 'town', qids: ['Q486972', 'Q532'] }, // human settlement, village
];
const CLASS_OF = new Map(CLASSES.flatMap((entry) => entry.qids.map((qid) => [qid, entry])));
/** The rank of a place that is only a settlement: the last in the table. */
const GENERIC_RANK = Math.max(...CLASSES.map((entry) => entry.rank));

/** Countries an item may carry and still be one of the seed's places. */
const HOME_COUNTRIES = new Set(['Q801', 'Q219060']); // Israel, State of Palestine
const ISRAEL = 'Q801';

/** The keys, as the generated MUNICIPALITIES array spells them. */
const keysOf = (source) => {
  const block = source.match(/export const MUNICIPALITIES = \[([\s\S]*?)\] as const;/);
  if (!block) throw new Error('MUNICIPALITIES not found in constants/index.ts');
  return [...block[1].matchAll(/'((?:\\.|[^'\\])*)'/g)].map(([, key]) =>
    key.replace(/\\(.)/g, '$1')
  );
};

const COUNCIL_PREFIX =
  /^(?:ה?מועצה (?:האזורית|המקומית|אזורית|מקומית)(?: תעשייתית)?|עירית|עיריית)\s+/u;

/**
 * A name as matching compares it: no parenthetical, no council prefix,
 * hyphens and maqaf as spaces, no niqqud or cantillation, no geresh or
 * gershayim (the seed writes ג'דיידה as גדיידה, so ג'ת and גת meet here and
 * the override table tells them apart), doubled vav and yod single.
 */
const matchKeyOf = (name) =>
  name
    .replace(/\s*\([^)]*\)\s*$/u, '')
    .trim()
    .replace(COUNCIL_PREFIX, '')
    .replace(/[-־–]/gu, ' ')
    .replace(/[֑-ֽֿ-ׇ]/gu, '')
    .replace(/['"`׳״’]/gu, '')
    .replace(/וו/gu, 'ו')
    .replace(/יי/gu, 'י')
    .replace(/קריית/gu, 'קרית')
    .replace(/\s+/gu, ' ')
    .trim();

/** Attempts at a query the endpoint answers with a server error or a rate limit. */
const ATTEMPTS = 4;
const pause = (seconds) => new Promise((resolve) => setTimeout(resolve, seconds * 1000));

const query = async (sparql, attempt = 1) => {
  const response = await fetch(SPARQL, {
    method: 'POST',
    headers: {
      Accept: 'application/sparql-results+json',
      'Content-Type': 'application/x-www-form-urlencoded',
      'User-Agent': AGENT,
    },
    body: new URLSearchParams({ query: sparql }),
  });
  const retryable = response.status === 429 || response.status >= 500;
  if (retryable && attempt < ATTEMPTS) {
    // The endpoint's own Retry-After when it sends one, else doubling waits.
    await pause(Number(response.headers.get('retry-after')) || 2 ** attempt);
    return query(sparql, attempt + 1);
  }
  if (!response.ok) throw new Error(`Wikidata answered ${response.status}`);
  return (await response.json()).results.bindings;
};

const qidOf = (uri) => uri.slice(uri.lastIndexOf('/') + 1);

const pointOf = (wkt) => {
  const match = wkt.match(/^Point\(([-\d.]+) ([-\d.]+)\)$/);
  if (!match) throw new Error(`not a point: ${wkt}`);
  return { lat: Number(match[2]), lng: Number(match[1]) };
};

/** Items, keyed by QID, from rows carrying item, label, alias, type, coord, country, rev. */
const itemsOf = (rows) =>
  rows.reduce((items, row) => {
    const qid = qidOf(row.item.value);
    const item = items.get(qid) ?? {
      qid,
      labels: new Set(),
      aliases: new Set(),
      types: new Set(),
      coords: new Set(),
      countries: new Set(),
      rev: Number(row.rev.value),
      past: false,
    };
    if (row.label) item.labels.add(row.label.value);
    if (row.alias) item.aliases.add(row.alias.value);
    if (row.type) item.types.add(qidOf(row.type.value));
    if (row.coord) item.coords.add(row.coord.value);
    if (row.country) item.countries.add(qidOf(row.country.value));
    if (row.past?.value === 'true') item.past = true;
    return items.set(qid, item);
  }, new Map());

const CLASS_VALUES = [...CLASS_OF.keys()].map((qid) => `wd:${qid}`).join(' ');

/** Classes that mark a place as a ruin or a memory: an item carrying one is no candidate unless it is also a city or an authority (Lod and Ashkelon are both). */
const PAST = ['Q839954', 'Q15661340', 'Q755017', 'Q12232785', 'Q22674925']; // archaeological site, ancient city, tell, depopulated Palestinian village, former settlement
const PAST_VALUES = PAST.map((qid) => `wd:${qid}`).join(' ');

/** Every item of a matchable class inside the seed's geography, with its Hebrew names. */
const candidatesQuery = () => `SELECT ?item ?type ?label ?alias ?coord ?country ?rev ?past WHERE {
  VALUES ?type { ${CLASS_VALUES} }
  SERVICE wikibase:box {
    ?item wdt:P625 ?coord .
    bd:serviceParam wikibase:cornerSouthWest "Point(${GEOGRAPHY.west} ${GEOGRAPHY.south})"^^geo:wktLiteral .
    bd:serviceParam wikibase:cornerNorthEast "Point(${GEOGRAPHY.east} ${GEOGRAPHY.north})"^^geo:wktLiteral .
  }
  ?item wdt:P31 ?type .
  BIND(EXISTS { VALUES ?pastClass { ${PAST_VALUES} } ?item wdt:P31 ?pastClass . } AS ?past)
  ?item rdfs:label ?label . FILTER(LANG(?label) = "he")
  OPTIONAL { ?item skos:altLabel ?alias . FILTER(LANG(?alias) = "he") }
  OPTIONAL { ?item wdt:P17 ?country }
  ?item schema:version ?rev .
}`;

/** The named items, wherever they are: the overrides. */
const itemsQuery = (qids) => `SELECT ?item ?type ?coord ?country ?rev WHERE {
  VALUES ?item { ${qids.map((qid) => `wd:${qid}`).join(' ')} }
  OPTIONAL { ?item wdt:P31 ?type }
  OPTIONAL { ?item wdt:P625 ?coord }
  OPTIONAL { ?item wdt:P17 ?country }
  ?item schema:version ?rev .
}`;

/** Every best-rank coordinate statement of the named items, with its precision in degrees. */
const precisionQuery = (qids) => `SELECT ?item ?coord ?precision WHERE {
  VALUES ?item { ${qids.map((qid) => `wd:${qid}`).join(' ')} }
  ?item p:P625 ?statement .
  ?statement ps:P625 ?coord ; a wikibase:BestRank .
  OPTIONAL { ?statement psv:P625/wikibase:geoPrecision ?precision }
}`;

const EARTH_RADIUS_KM = 6371;
const radians = (degrees) => (degrees * Math.PI) / 180;

/** Great-circle distance in km. */
const distanceKm = (a, b) => {
  const s =
    Math.sin(radians(b.lat - a.lat) / 2) ** 2 +
    Math.cos(radians(a.lat)) * Math.cos(radians(b.lat)) * Math.sin(radians(b.lng - a.lng) / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(s));
};

const rankOf = (item) =>
  Math.min(...[...item.types].map((type) => CLASS_OF.get(type)?.rank ?? Infinity));

const kindOf = (item) =>
  [...item.types].some((type) => CLASS_OF.get(type)?.kind === 'regional') ? 'regional' : 'town';

const inGeography = ({ lat, lng }) =>
  lat >= GEOGRAPHY.south &&
  lat <= GEOGRAPHY.north &&
  lng >= GEOGRAPHY.west &&
  lng <= GEOGRAPHY.east;

/**
 * The one item a key names: by label before alias, at the best class rank,
 * then an item in Israel before one that is not. Anything but exactly one
 * is a failure the override table resolves.
 */
const matchOf = (key, byLabel, byAlias) => {
  const home = (item) =>
    item.countries.size === 0 || [...item.countries].some((c) => HOME_COUNTRIES.has(c));
  const narrow = (items) => {
    const living = (item) => !item.past || rankOf(item) < GENERIC_RANK;
    const ranked = items
      .filter(home)
      .filter(living)
      .filter((item) => rankOf(item) < Infinity);
    if (ranked.length === 0) return [];
    const best = Math.min(...ranked.map(rankOf));
    const top = ranked.filter((item) => rankOf(item) === best);
    const israeli = top.filter((item) => item.countries.has(ISRAEL));
    return israeli.length > 0 ? israeli : top;
  };
  const target = matchKeyOf(key);
  for (const index of [byLabel, byAlias]) {
    const found = narrow(index.get(target) ?? []);
    if (found.length > 0) return found;
  }
  return [];
};

const indexBy = (items, namesOf) =>
  [...items.values()].reduce((index, item) => {
    for (const name of namesOf(item)) {
      const key = matchKeyOf(name);
      const listed = index.get(key) ?? [];
      if (!listed.includes(item)) index.set(key, [...listed, item]);
    }
    return index;
  }, new Map());

/** Each item's population statements (P1082) at best rank, or its jurisdiction's (P1001), with the date they count. */
const populationQuery = (qids) => `SELECT ?item ?population ?at WHERE {
  VALUES ?item { ${qids.map((qid) => `wd:${qid}`).join(' ')} }
  { ?item p:P1082 ?statement . } UNION { ?item wdt:P1001 ?jurisdiction . ?jurisdiction p:P1082 ?statement . }
  ?statement ps:P1082 ?population ; a wikibase:BestRank .
  OPTIONAL { ?statement pq:P585 ?at }
}`;

/** The latest count per item: the newest dated statement, an undated one only when none is dated. */
const populationsOf = (rows) =>
  rows.reduce((latest, row) => {
    const qid = qidOf(row.item.value);
    const next = { count: Math.round(Number(row.population.value)), at: row.at?.value ?? '' };
    const held = latest.get(qid);
    const newer = !held || next.at > held.at || (next.at === held.at && next.count > held.count);
    return newer ? latest.set(qid, next) : latest;
  }, new Map());

/** A string as a single-quoted TS literal, as the constants are written. */
const literal = (text) => `'${text.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;

const render = (entries, retrieved) => `/**
 * GENERATED by packages/shared/scripts/municipality-geo.mjs from Wikidata
 * (CC0) on ${retrieved}; do not hand-edit (docs/SITE_BENTO_LIVE.md §3.1).
 * One display point per key of MUNICIPALITIES: the authority item's
 * coordinate location (P625), a representative point rather than a
 * centroid. \`kind\` says whether the point is a town or a council's seat;
 * \`population\` is the item's latest count (P1082), null where it states
 * none; \`qid\` and \`rev\` name the item and the revision it was read at.
 * Keys the override table leaves unplaced are listed in
 * MUNICIPALITY_UNPLACED with the reason.
 */

export type MunicipalityKind = 'town' | 'regional' | 'industrial';

export interface MunicipalityPoint {
  readonly lat: number;
  readonly lng: number;
  readonly kind: MunicipalityKind;
  readonly population: number | null;
  readonly qid: string;
  readonly rev: number;
}

/** The seed's geography, the plausibility bound every point was checked against. */
export const MUNICIPALITY_GEOGRAPHY = { south: ${GEOGRAPHY.south}, west: ${GEOGRAPHY.west}, north: ${GEOGRAPHY.north}, east: ${GEOGRAPHY.east} } as const;

export const MUNICIPALITY_POINTS: Readonly<Record<string, MunicipalityPoint>> = {
${entries.placed
  .map(
    ([key, point]) =>
      `  ${literal(key)}: { lat: ${point.lat}, lng: ${point.lng}, kind: '${point.kind}', population: ${point.population}, qid: '${point.qid}', rev: ${point.rev} },`
  )
  .join('\n')}
};

export const MUNICIPALITY_UNPLACED: Readonly<Record<string, string>> = {
${entries.unplaced.map(([key, reason]) => `  ${literal(key)}: ${literal(reason)},`).join('\n')}
};
`;

const main = async () => {
  const keys = keysOf(readFileSync(new URL('index.ts', CONSTANTS), 'utf8'));
  const overrides = JSON.parse(readFileSync(new URL('municipality-qids.json', HERE), 'utf8'));
  const unknown = Object.keys(overrides).filter((key) => key !== '$comment' && !keys.includes(key));
  if (unknown.length > 0)
    throw new Error(`overrides name keys MUNICIPALITIES does not: ${unknown.join(', ')}`);

  const candidates = itemsOf(await query(candidatesQuery()));
  const named = [
    ...new Set(Object.values(overrides).flatMap((entry) => (entry.qid ? [entry.qid] : []))),
  ];
  const pinned = itemsOf(await query(itemsQuery(named)));
  const byLabel = indexBy(candidates, (item) => item.labels);
  const byAlias = indexBy(candidates, (item) => item.aliases);

  // An item may state its place more than once, at different precisions.
  const several = [
    ...new Set(
      [...candidates.values(), ...pinned.values()]
        .filter((item) => item.coords.size > 1)
        .map((item) => item.qid)
    ),
  ];
  const statements = (several.length > 0 ? await query(precisionQuery(several)) : []).reduce(
    (byItem, row) => {
      const qid = qidOf(row.item.value);
      const statement = {
        point: pointOf(row.coord.value),
        precision: row.precision ? Number(row.precision.value) : Infinity,
      };
      return byItem.set(qid, [...(byItem.get(qid) ?? []), statement]);
    },
    new Map()
  );
  /** An item's points, the most precise first (an unstated precision last). */
  const pointsOf = (item) =>
    item.coords.size === 1
      ? [pointOf([...item.coords][0])]
      : [...(statements.get(item.qid) ?? [])]
          .sort(
            (a, b) =>
              a.precision - b.precision || a.point.lat - b.point.lat || a.point.lng - b.point.lng
          )
          .map((statement) => statement.point);

  const failures = [];
  const placed = [];
  const unplaced = [];
  const others = new Map();
  for (const key of [...keys].sort((a, b) => a.localeCompare(b, 'he'))) {
    const override = overrides[key] ?? {};
    if (override.none) {
      unplaced.push([key, override.reason]);
      continue;
    }
    const found = override.qid
      ? [pinned.get(override.qid)].filter(Boolean)
      : matchOf(key, byLabel, byAlias);
    if (found.length !== 1) {
      failures.push(
        `${key}: ${found.length === 0 ? 'no item' : `${found.length} items (${found.map((item) => item.qid).join(', ')})`}`
      );
      continue;
    }
    const [item] = found;
    const points = pointsOf(item);
    if (points.length === 0) {
      failures.push(`${key}: ${item.qid} has no coordinate`);
      continue;
    }
    const [point] = points;
    if (!Number.isFinite(point.lat) || !Number.isFinite(point.lng) || !inGeography(point)) {
      failures.push(
        `${key}: ${item.qid} at ${point.lat},${point.lng} is outside the seed's geography`
      );
      continue;
    }
    placed.push([
      key,
      { ...point, kind: override.kind ?? kindOf(item), qid: item.qid, rev: item.rev },
    ]);
    if (points.length > 1) others.set(key, points.slice(1));
  }
  // Several statements are one place when every one of them lies nearer the
  // chosen point than any other authority's: whichever a source used, a
  // position there resolves to the same authority. Otherwise the item is
  // ambiguous and the run fails.
  for (const [key, alternatives] of others) {
    const [, here] = placed.find(([placedKey]) => placedKey === key);
    for (const alternative of alternatives) {
      const [rival, rivalPoint] = placed
        .filter(([other]) => other !== key)
        .reduce((best, entry) =>
          distanceKm(alternative, entry[1]) < distanceKm(alternative, best[1]) ? entry : best
        );
      if (distanceKm(alternative, rivalPoint) <= distanceKm(alternative, here)) {
        failures.push(`${key}: a stated coordinate lies nearer ${rival} than its chosen point`);
      }
    }
  }
  if (failures.length > 0) {
    throw new Error(
      `${failures.length} keys did not resolve; nothing written:\n  ${failures.join('\n  ')}`
    );
  }
  const populations = populationsOf(
    await query(populationQuery(placed.map(([, point]) => point.qid)))
  );
  const counted = placed.map(([key, point]) => [
    key,
    { ...point, population: populations.get(point.qid)?.count ?? null },
  ]);
  const retrieved = new Date().toISOString().slice(0, 10);
  writeFileSync(OUT, render({ placed: counted, unplaced }, retrieved));
  console.log(`${placed.length} placed, ${unplaced.length} not placed -> ${OUT.pathname}`);
};

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
