import Link from 'next/link';

/**
 * The 404 as a press correction notice. Static and dependency-free on
 * purpose: it prints for any bad URL in either edition (the root variant has
 * no locale segment to read), so it carries both languages and no chrome
 * that would need data.
 */
export function NotFoundDesk() {
  return (
    <main
      style={{
        minHeight: '100svh',
        display: 'grid',
        placeItems: 'center',
        padding: '2rem',
        background: 'var(--np-paper, #FDFDFC)',
        color: 'var(--np-ink, #191816)',
        fontFamily: 'var(--np-font-body, sans-serif)',
      }}
    >
      <div style={{ textAlign: 'center', maxWidth: '32rem', display: 'grid', gap: '1rem' }}>
        <p
          style={{
            margin: 0,
            fontSize: '0.7rem',
            fontWeight: 800,
            letterSpacing: '0.14em',
            color: 'var(--np-red, #C33A2F)',
          }}
        >
          404 · תיקון מערכת
        </p>
        <h1
          lang="he"
          dir="rtl"
          style={{ margin: 0, fontSize: 'clamp(1.6rem, 4vw, 2.4rem)', fontWeight: 800, lineHeight: 1.2 }}
        >
          העמוד הזה לא ירד לדפוס.
        </h1>
        <p lang="he" dir="rtl" style={{ margin: 0, lineHeight: 1.6 }}>
          הכתובת שהגעתם אליה לא קיימת במהדורה. ייתכן שהקישור ישן, או שהעמוד עבר.
        </p>
        <p lang="en" dir="ltr" style={{ margin: 0, fontSize: '0.85rem', opacity: 0.75 }}>
          This page did not make the edition. The address may be old, or the page has moved.
        </p>
        <p style={{ margin: '0.5rem 0 0' }}>
          <Link
            href="/"
            style={{
              display: 'inline-block',
              padding: '0.7rem 1.4rem',
              background: 'var(--np-red, #C33A2F)',
              color: '#fff',
              fontWeight: 800,
              textDecoration: 'none',
            }}
          >
            לעמוד הראשי ←
          </Link>
        </p>
      </div>
    </main>
  );
}
