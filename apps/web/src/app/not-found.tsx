import { NotFoundDesk } from '@/components/press/NotFoundDesk';

/**
 * Root 404 - a bad first path segment never enters the locale layout
 * (dynamicParams is false there), so this variant prints its own document
 * shell. Next's default here was an unbranded white page.
 */
export default function RootNotFound() {
  return (
    <html lang="he" dir="rtl">
      <body style={{ margin: 0 }}>
        <NotFoundDesk />
      </body>
    </html>
  );
}
