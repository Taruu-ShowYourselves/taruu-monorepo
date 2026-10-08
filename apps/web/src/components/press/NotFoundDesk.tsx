import { MONEY_COPY } from '@sync/civic/press/Money.copy';
import { NoticeDesk } from './NoticeDesk';

/**
 * The 404 as a press correction notice (docs/SITE_BENTO.md §5). It prints
 * for any bad URL in either edition, and a not-found page reads no params,
 * so the notice carries both languages.
 */
export function NotFoundDesk() {
  return (
    <NoticeDesk
      page="not-found"
      notice={{ he: MONEY_COPY.he.notFound, en: MONEY_COPY.en.notFound }}
      code="404"
    />
  );
}
