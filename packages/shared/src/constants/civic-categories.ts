/**
 * The civic topic taxonomy.
 *
 * Assigned by the discovery pipeline when it classifies a municipal topic and
 * carried onto the public ledger as `votes.category`. This list is the single
 * definition: the ingest endpoint validates against it, the database check
 * constraint mirrors it (a test asserts the two agree), and every surface that
 * groups topics reads its labels from here.
 *
 * A category describes what a topic is about, never a position on it.
 */
export const CIVIC_CATEGORIES = [
  'safety',
  'infrastructure',
  'governance',
  'sanitation',
  'traffic',
  'education',
  'green_space',
  'budget',
  'housing',
  'culture',
  'other',
] as const;

export type CivicCategory = (typeof CIVIC_CATEGORIES)[number];

export const CIVIC_CATEGORY_LABELS: Record<CivicCategory, { he: string; en: string }> = {
  safety: { he: 'ביטחון ובטיחות', en: 'Safety' },
  infrastructure: { he: 'תשתיות', en: 'Infrastructure' },
  governance: { he: 'ממשל ושקיפות', en: 'Governance' },
  sanitation: { he: 'תברואה וניקיון', en: 'Sanitation' },
  traffic: { he: 'תחבורה ותנועה', en: 'Traffic' },
  education: { he: 'חינוך', en: 'Education' },
  green_space: { he: 'שטחים ירוקים', en: 'Green space' },
  budget: { he: 'תקציב', en: 'Budget' },
  housing: { he: 'דיור', en: 'Housing' },
  culture: { he: 'תרבות', en: 'Culture' },
  other: { he: 'אחר', en: 'Other' },
};

export function isCivicCategory(value: unknown): value is CivicCategory {
  return typeof value === 'string' && (CIVIC_CATEGORIES as readonly string[]).includes(value);
}

/**
 * The civic calendar's time zone. Dates on the public ledger are read as the
 * municipalities read them, and a server rendering in UTC must print the same
 * day the reader's browser does.
 */
export const CIVIC_TIME_ZONE = 'Asia/Jerusalem';
