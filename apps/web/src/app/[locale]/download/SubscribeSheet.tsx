import { COLOPHON_COPY } from '@sync/civic/press/Colophon.copy';
import { Sheet } from '@/components/press/bento/Sheet';
import { Tile } from '@/components/press/bento/Tile';
import { Title } from '@/components/press/bento/type';
import { SubscribeForm } from '@/components/press/sections/SubscribeForm';
import type { Locale } from '@/lib/i18n';
import { hasLaunched } from '@/lib/launch';
import explain from '@/components/press/explain/Explain.module.css';
import { SUBSCRIBE_ID } from './subscribe';
import styles from './SubscribeSheet.module.css';

/**
 * The email sign-up, on the download page (`subscribe.ts`): the colophon's
 * former ask in one ink tile, its line ("don't miss the first vote", the
 * next one once the vote is open) beside the form. The tile is a night
 * region, so the form's Uxy tokens draw for ink.
 */
export function SubscribeSheet({ locale }: { readonly locale: Locale }) {
  const t = COLOPHON_COPY[locale];
  const red = hasLaunched(Date.now()) ? t.subHeadRedLive : t.subHeadRed;
  return (
    <Sheet composition="solo" label={`${t.subHead} ${red}`} id={SUBSCRIBE_ID}>
      <Tile area="main" kind="ink" mark={1}>
        <div className={styles.ask} data-theme="dark">
          <Title className={styles.line}>
            {t.subHead} <span className={explain.accent}>{red}</span>
          </Title>
          <div className={styles.form}>
            <SubscribeForm locale={locale} />
          </div>
        </div>
      </Tile>
    </Sheet>
  );
}
