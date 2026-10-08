/**
 * The authority registry (docs/SITE_BENTO_LIVE.md §3.1): every authority the
 * site names, with the spellings residents type, its kind and one display
 * point. The points are generated from Wikidata
 * (municipality-geo.data.ts, by packages/shared/scripts/municipality-geo.mjs);
 * the aliases are curated here. Self-contained: no geocoding API at runtime.
 */

import { MUNICIPALITY_POINTS, type MunicipalityKind } from './municipality-geo.data';

export type { MunicipalityKind } from './municipality-geo.data';
export { MUNICIPALITY_GEOGRAPHY, MUNICIPALITY_UNPLACED } from './municipality-geo.data';

export interface MunicipalityGeo {
  /** Canonical municipality name - matches votes.municipality_id. */
  name: string;
  lat: number;
  lng: number;
  /** A town, or a regional or industrial council whose point is its seat. */
  kind: MunicipalityKind;
  /** Residents by the latest count; null where the source states none. */
  population: number | null;
  /** Alternative spellings users may type. */
  aliases: string[];
}

/** The spellings residents type for an authority, keyed by its canonical name. */
const ALIASES: Readonly<Record<string, readonly string[]>> = {
  'תל אביב-יפו': ['תל אביב', 'ת"א', 'תא', 'יפו', 'tel aviv'],
  ירושלים: ['jerusalem', 'ירושלים המערבית'],
  חיפה: ['haifa'],
  'ראשון לציון': ['ראשלצ', 'ראשל"צ', 'rishon'],
  'פתח תקווה': ['פ"ת', 'פת', 'petah tikva'],
  אשדוד: ['ashdod'],
  נתניה: ['netanya'],
  'באר שבע': ['ב"ש', 'בש', 'beer sheva'],
  חולון: ['holon'],
  'בני ברק': ['ב"ב', 'bnei brak'],
  'רמת גן': ['ר"ג', 'רג', 'ramat gan'],
  אשקלון: ['ashkelon'],
  רחובות: ['rehovot'],
  'בת ים': ['bat yam'],
  הרצליה: ['herzliya'],
  'כפר סבא': ['כפ"ס', 'kfar saba'],
  חדרה: ['hadera'],
  'מודיעין-מכבים-רעות': ['מודיעין', 'modiin'],
  לוד: ['lod'],
  רעננה: ['raanana'],
  'קריית טבעון': ['קרית טבעון', 'טבעון', 'kiryat tivon'],
  שדרות: ['sderot'],
  עכו: ['akko', 'acre'],
  נהריה: ['nahariya'],
  עפולה: ['afula'],
  נצרת: ['nazareth'],
  'קרית אתא': ['קריית אתא', 'kiryat ata'],
  'קרית מוצקין': ['קריית מוצקין', 'kiryat motzkin'],
  'קרית ביאליק': ['קריית ביאליק', 'kiryat bialik'],
  'קרית ים': ['קריית ים', 'kiryat yam'],
  'יקנעם עילית': ['יקנעם', 'yokneam'],
  'מגדל העמק': ['migdal haemek'],
  טבריה: ['tiberias'],
  כרמיאל: ['karmiel'],
  'מעלות-תרשיחא': ['מעלות', 'maalot'],
  'בית שאן': ['beit shean'],
  'עמק יזרעאל': ['מועצה אזורית עמק יזרעאל', 'יזרעאל', 'emek yizrael'],
  זבולון: ['מועצה אזורית זבולון', 'zvulun'],
  מגידו: ['מועצה אזורית מגידו', 'megiddo'],
  משגב: ['מועצה אזורית משגב', 'misgav'],
  'הגליל התחתון': ['מועצה אזורית הגליל התחתון', 'גליל תחתון', 'lower galilee'],
  'עמק חפר': ['מועצה אזורית עמק חפר', 'emek hefer'],
  'מטה יהודה': ['מועצה אזורית מטה יהודה', 'mate yehuda'],
  הגלבוע: ['מועצה אזורית הגלבוע', 'גלבוע', 'gilboa'],
  'חוף הכרמל': ['מועצה אזורית חוף הכרמל', 'hof hacarmel'],
  'דרום השרון': ['מועצה אזורית דרום השרון', 'drom hasharon'],
  'מטה אשר': ['מועצה אזורית מטה אשר', 'mate asher'],
  'שער הנגב': ['מועצה אזורית שער הנגב', 'shaar hanegev'],
  'הגליל העליון': ['מועצה אזורית הגליל העליון', 'גליל עליון', 'upper galilee'],
  'עמק הירדן': ['מועצה אזורית עמק הירדן', 'emek hayarden'],
  'עמק המעיינות': ['מועצה אזורית עמק המעיינות', 'עמק בית שאן', 'emek hamaayanot'],
  גולן: ['מועצה אזורית גולן', 'רמת הגולן', 'golan'],
  אשכול: ['מועצה אזורית אשכול', 'eshkol'],
  גזר: ['מועצה אזורית גזר', 'gezer'],
};

/**
 * Every placed authority, the largest first: the order the locality desk
 * offers towns at a tap. An unstated population sorts last.
 */
export const MUNICIPALITY_GEO: MunicipalityGeo[] = Object.entries(MUNICIPALITY_POINTS)
  .map(([name, point]) => ({
    name,
    lat: point.lat,
    lng: point.lng,
    kind: point.kind,
    population: point.population,
    aliases: [...(ALIASES[name] ?? [])],
  }))
  .sort(
    (a, b) => (b.population ?? -1) - (a.population ?? -1) || a.name.localeCompare(b.name, 'he')
  );

/** Max distance (km) for GPS nearest-centroid match before we give up. */
export const GEO_MATCH_MAX_KM = 25;

/** Haversine distance in km. */
export function distanceKm(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const R = 6371;
  const dLat = ((bLat - aLat) * Math.PI) / 180;
  const dLng = ((bLng - aLng) * Math.PI) / 180;
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((aLat * Math.PI) / 180) * Math.cos((bLat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

/**
 * Whether a position may resolve to this authority. A regional or industrial
 * council's point is its seat, not where its residents live, and can sit
 * beside a town it would then capture (שער הנגב's seat is 0.7 km from
 * שדרות): councils stay on the map and in text matching, never answer a
 * position.
 */
export const answersPosition = (muni: MunicipalityGeo): boolean => muni.kind === 'town';

/**
 * GPS coords → the nearest town within GEO_MATCH_MAX_KM, else null. A
 * suggestion the reader confirms, never proof of residence.
 */
export function municipalityFromCoords(lat: number, lng: number): MunicipalityGeo | null {
  let best: MunicipalityGeo | null = null;
  let bestDist = Infinity;
  for (const muni of MUNICIPALITY_GEO) {
    if (!answersPosition(muni)) continue;
    const d = distanceKm(lat, lng, muni.lat, muni.lng);
    if (d < bestDist) {
      bestDist = d;
      best = muni;
    }
  }
  return bestDist <= GEO_MATCH_MAX_KM ? best : null;
}

/**
 * A name as typed matching compares it: lower case, no quote marks, geresh,
 * gershayim or niqqud, hyphens and maqaf as spaces, single spaces.
 */
const normalize = (s: string) =>
  s
    .trim()
    .toLowerCase()
    .replace(/['"\u05F3\u05F4\u05B0-\u05BC]/g, '')
    .replace(/[-\u05BE]/g, ' ')
    .replace(/\s+/g, ' ');

/**
 * Free-text town name → municipality: an exact name, then an exact alias,
 * then a prefix only when exactly one authority carries it.
 */
export function municipalityFromText(input: string): MunicipalityGeo | null {
  const q = normalize(input);
  if (q.length < 2) return null;

  const named = MUNICIPALITY_GEO.find((muni) => normalize(muni.name) === q);
  if (named) return named;
  const aliased = MUNICIPALITY_GEO.find((muni) => muni.aliases.some((a) => normalize(a) === q));
  if (aliased) return aliased;
  const prefixed = MUNICIPALITY_GEO.filter(
    (muni) =>
      normalize(muni.name).startsWith(q) || muni.aliases.some((a) => normalize(a).startsWith(q))
  );
  return prefixed.length === 1 ? (prefixed[0] ?? null) : null;
}
