import { BENTO_COPY, type BentoPlate } from '@sync/civic/press/Bento.copy';
import type { Locale } from '@/lib/i18n';

/**
 * The plates the government and mandate pages print, by name. The plates and
 * their words are the bento kit's (`BENTO_COPY`); this only says which one a
 * tile takes, so every alt text stays the one the gallery already carries.
 */
export type PlateName = 'knesset' | 'decision' | 'council' | 'square';

const SOURCES: Record<PlateName, string> = {
  knesset: '/press/routes/route-knesset.webp',
  decision: '/images/civic-engraving.png',
  council: '/press/routes/route-local.webp',
  square: '/press/routes/route-vote.webp',
};

export function plateOf(locale: Locale, name: PlateName): BentoPlate {
  const copy = BENTO_COPY[locale];
  const known = [...copy.plates, copy.slab, copy.rail];
  return known.find((plate) => plate.src === SOURCES[name]) ?? copy.slab;
}
