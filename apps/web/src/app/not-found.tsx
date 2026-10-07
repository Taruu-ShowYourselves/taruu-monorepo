import { BentoStage } from '@/components/press/bento/BentoStage';
import { NotFoundDesk } from '@/components/press/NotFoundDesk';

/**
 * Root 404 - a bad first path segment never enters the locale layout
 * (dynamicParams is false there), so this variant prints its own document
 * shell, and its own stage: the bento print needs the stage's parameters
 * (docs/SITE_BENTO.md §3). Next's default here was an unbranded white page.
 */
export default function RootNotFound() {
  return (
    <html lang="he" dir="rtl">
      <body style={{ margin: 0, background: 'var(--np-desk)' }}>
        <BentoStage>
          <NotFoundDesk />
        </BentoStage>
      </body>
    </html>
  );
}
