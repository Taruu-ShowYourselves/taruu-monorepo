import { MONEY_COPY } from '@sync/civic/press/Money.copy';
import type { Locale } from '@/lib/i18n';
import styles from './TrustLines.module.css';

/** The store's two promises, fulfilment and payment, as the store and a product print them. */
export function TrustLines({ locale }: { readonly locale: Locale }) {
  const { trustFulfilment, trustPayment } = MONEY_COPY[locale].store;
  return (
    <ul className={styles.trust}>
      <li>{trustFulfilment}</li>
      <li>{trustPayment}</li>
    </ul>
  );
}
