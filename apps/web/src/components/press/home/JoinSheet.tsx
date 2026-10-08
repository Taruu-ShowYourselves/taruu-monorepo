import 'server-only';
import { BENTO_COPY } from '@sync/civic/press/Bento.copy';
import { HOW_TO_JOIN_COPY } from '@sync/civic/press/HowToJoin.copy';
import { homeSectionAttr } from '@sync/civic/press/home-sections';
import { PlateTile } from '@/components/press/bento/PlateTile';
import { Sheet } from '@/components/press/bento/Sheet';
import { Tile } from '@/components/press/bento/Tile';
import { Figure, Hotspot } from '@/components/press/bento/parts';
import {
  Actions,
  BigFigure,
  Cta,
  Kicker,
  Lede,
  Title,
  TitleSm,
} from '@/components/press/bento/type';
import { navHref, type Locale } from '@/lib/i18n';
import { bentoFigures } from '@/server/read/bento-figures';

/** The mosaic's two route rows: each route's plate stands over its card. */
const PLATE_AREAS = ['a', 'b', 'c'] as const;
const CARD_AREAS = ['d', 'e', 'f'] as const;

/**
 * The ask (docs/HOME_SHEETS.md §3.3), a `mosaic`: the question, then each
 * way in as its plate over its card, the card naming the action it opens;
 * beside them, the residents registered so far, counted, and the two doors
 * every route starts from. The count is the opening's read, withheld when it
 * cannot be read.
 */
export async function JoinSheet({ locale }: { readonly locale: Locale }) {
  const t = HOW_TO_JOIN_COPY[locale];
  const b = BENTO_COPY[locale];
  const { registered } = await bentoFigures();
  const routes = t.routes.slice(0, PLATE_AREAS.length);

  return (
    <Sheet composition="mosaic" label={t.headline} data-section={homeSectionAttr('join')}>
      <Tile area="head" kind="bare" mark={1}>
        <Kicker>{t.kicker}</Kicker>
        <Title>{t.headline}</Title>
        <Lede>{t.standfirst}</Lede>
      </Tile>

      {routes.flatMap((route, index) => [
        <PlateTile
          key={`plate-${route.index}`}
          area={PLATE_AREAS[index]}
          plate={{ src: `/press/routes/${route.art}`, alt: '' }}
          mark={2 + index * 2}
        >
          <Hotspot>{route.index}</Hotspot>
        </PlateTile>,
        <Tile
          key={`card-${route.index}`}
          area={CARD_AREAS[index]}
          as="article"
          labelledBy={`join-route-${route.index}`}
          mark={3 + index * 2}
        >
          <TitleSm id={`join-route-${route.index}`}>{route.label}</TitleSm>
          <Lede>{route.body}</Lede>
          <Actions>
            <Cta href={navHref(locale, route.href)} tone="secondary" onward>
              {route.cta}
            </Cta>
          </Actions>
        </Tile>,
      ])}

      <Tile area="tall" kind="ink" mark={2 + routes.length * 2}>
        <Kicker>{b.proofUnit}</Kicker>
        <BigFigure>
          <Figure value={registered} locale={locale} withheld={b.withheld} />
        </BigFigure>
        <Lede>{b.proofLead}</Lede>
        <Actions>
          <Cta href={navHref(locale, 'sign-up')} tone="spot" onward>
            {t.primaryCta}
          </Cta>
          <Cta href={navHref(locale, 'what-is-taruu')} tone="secondary">
            {t.secondaryCta}
          </Cta>
        </Actions>
      </Tile>
    </Sheet>
  );
}
