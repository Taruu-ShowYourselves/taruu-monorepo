import { BENTO_COPY } from '@sync/civic/press/Bento.copy';
import { fieldSrcOf } from '@/components/press/bento/field-src';
import { RisoField } from '@/components/press/bento/RisoField';
import { Sheet } from '@/components/press/bento/Sheet';
import { Notch, Tile } from '@/components/press/bento/Tile';
import { Figure } from '@/components/press/bento/parts';
import { BigFigure, Cta, Kicker, Tag, Title } from '@/components/press/bento/type';
import kit from '@/components/press/bento/Bento.module.css';
import type { Locale } from '@/lib/i18n';
import { BagsList } from './BagsList';
import { formatIls } from './format';
import sheet from './ExploreSheets.module.css';
import { localePrefix } from '@/lib/i18n';

interface MoneyDeskCopy {
  kicker: string;
  headline: string;
  headlineRed: string;
  ledgerLabel: string;
  ledgerLink: string;
  totalPending: string;
  bagsKicker: string;
  marketLink: string;
  economicsLink: string;
}

const COPY: Record<Locale, MoneyDeskCopy> = {
  he: {
    kicker: 'הקרן האזרחית · THE MONEY DESK',
    headline: 'הכסף,',
    headlineRed: 'גלוי.',
    ledgerLabel: 'סה״כ בקרן האזרחית',
    ledgerLink: 'לשקיפות מלאה',
    totalPending: 'בהכנה',
    bagsKicker: 'BAGS מובילים · TOP 5',
    marketLink: 'לשוק המלא',
    economicsLink: 'איך הכלכלה עובדת',
  },
  en: {
    kicker: 'The civic fund · THE MONEY DESK',
    headline: 'The money,',
    headlineRed: 'in the open.',
    ledgerLabel: 'Total in the civic fund',
    ledgerLink: 'Full transparency',
    totalPending: 'pending',
    bagsKicker: 'Leading BAGS · TOP 5',
    marketLink: 'The full market',
    economicsLink: 'How the economics work',
  },
};

interface MoneyDeskProps {
  locale: Locale;
  /** Total ILS in the civic fund; null = unavailable (prints `-`, never 0). */
  totalRaisedIls: number | null;
}

/**
 * S6 - הכסף, גלוי, as a `split` band (docs/SITE_BENTO.md §5): the
 * decision's plate with the desk's name cut into it, the fund's total on
 * ink beside it, the five leading BAGS under the plate (the page's one
 * client fetch, with its own loading, empty and error lines), and the ways
 * on to the market and the economics.
 */
export function MoneyDesk({ locale, totalRaisedIls }: MoneyDeskProps) {
  const t = COPY[locale];
  const plate = BENTO_COPY[locale].rail;
  return (
    <Sheet composition="split" label={`${t.headline} ${t.headlineRed}`} id="money-desk">
      <Tile area="slab" kind="media" mark={1}>
        <RisoField src={fieldSrcOf(plate.src, plate.alt)} alt={plate.alt} className={kit.field} />
        <Notch corner="bottom-start" mark={2}>
          <Tag dot>{t.kicker}</Tag>
          <Title id="money-desk-headline">
            {t.headline} <span className={sheet.accent}>{t.headlineRed}</span>
          </Title>
        </Notch>
      </Tile>

      <Tile area="a" kind="ink" mark={3} className={sheet.ledger}>
        <Kicker>{t.ledgerLabel}</Kicker>
        <BigFigure className={sheet.ledgerFigure}>
          {totalRaisedIls === null ? (
            <Figure value={null} locale={locale} withheld={t.totalPending} />
          ) : (
            formatIls(totalRaisedIls)
          )}
        </BigFigure>
        <Cta href={`${localePrefix(locale)}/treasury`} tone="secondary" onward>
          {t.ledgerLink}
        </Cta>
      </Tile>

      <Tile area="text" kind="paper" mark={4}>
        <Kicker>{t.bagsKicker}</Kicker>
        <BagsList locale={locale} />
      </Tile>

      <Tile area="b" kind="paper" mark={5} className={sheet.links}>
        <Cta href={`${localePrefix(locale)}/coin`} tone="secondary" onward>
          {t.marketLink}
        </Cta>
        <Cta href={`${localePrefix(locale)}/economics`} tone="secondary" onward>
          {t.economicsLink}
        </Cta>
      </Tile>
    </Sheet>
  );
}
