import { WHATSAPP_FOUNDERS_LINK } from '@sync/shared';
import { BENTO_COPY } from '@sync/civic/press/Bento.copy';
import { PlateField } from '@/components/press/bento/HeroField';
import { Sheet } from '@/components/press/bento/Sheet';
import { Notch, Tile } from '@/components/press/bento/Tile';
import { Cta, Lede, Tag, Title, TitleSm } from '@/components/press/bento/type';
import { ACT_NOW_COPY } from '@/components/press/sections/ActNow';
import { localePrefix, type Locale } from '@/lib/i18n';
import { JoinSlotRow } from './JoinSlotRow';
import sheet from './ExploreSheets.module.css';

/**
 * S8 - הצטרפו למהדורה, as a `notch` band (docs/SITE_BENTO.md §5): the
 * plates with the ask cut into them, then one primary door (the founders'
 * group, the screen's spot), the sign-up door, and the tertiary slot row
 * (the gated create-a-vote tile, the store teaser, the app). Every word is
 * the closing band's.
 */
export function JoinDesk({ locale }: { readonly locale: Locale }) {
  const t = ACT_NOW_COPY[locale];
  const b = BENTO_COPY[locale];

  return (
    <Sheet composition="notch" label={`${t.headlineExplore} ${t.headlineExploreRed}`} id="act-now">
      <Tile area="slab" kind="media" mark={1}>
        <PlateField plates={b.plates} galleryLabel={b.galleryAria} galleryMark={2} />
        <Notch corner="bottom-start" mark={3}>
          <Tag dot>{t.kickerExplore}</Tag>
          <Title id="act-now-headline">
            {t.headlineExplore} <span className={sheet.accent}>{t.headlineExploreRed}</span>
          </Title>
        </Notch>
      </Tile>

      <Tile area="a" kind="spot" mark={4} className={sheet.door}>
        <TitleSm>{t.exploreFoundersTitle}</TitleSm>
        <Lede>{t.exploreFoundersNote}</Lede>
        <Cta href={WHATSAPP_FOUNDERS_LINK} tone="secondary" external onward>
          {t.exploreFoundersCta}
        </Cta>
      </Tile>

      <Tile area="b" kind="paper" mark={5} className={sheet.door}>
        <TitleSm>{t.exploreSignupTitle}</TitleSm>
        <Lede>{t.exploreSignupNote}</Lede>
        <Cta href={`${localePrefix(locale)}/sign-up`} onward>
          {t.exploreSignupCta}
        </Cta>
      </Tile>

      <Tile area="c" kind="paper" mark={6}>
        <JoinSlotRow locale={locale} />
      </Tile>
    </Sheet>
  );
}
