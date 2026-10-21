'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { isComposePath } from '@sync/civic/press/home-running-order';

/**
 * Cross-site GA4 auto-instrumentation (the base gtag tag is already in the
 * root layout). Tracks: bot_check (Cloudflare signal), cta_click,
 * support_click, file_download, outbound_click, nav_click, scroll_depth,
 * section_view.
 */
export function AnalyticsEvents() {
  const pathname = usePathname();

  // Manual page_view on every route change. send_page_view is false in the
  // base config, so this is the single source of page_view. Double rAF lets
  // Next apply the new <title> before we read it - otherwise page_title lands
  // as (not set) in GA4.
  useEffect(() => {
    const g = (window as unknown as { gtag?: (...a: unknown[]) => void }).gtag;
    if (!g || isComposePath(pathname ?? '')) return;
    const id = requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        g('event', 'page_view', {
          page_path: pathname,
          page_location: window.location.href,
          page_title: document.title,
        });
      })
    );
    return () => cancelAnimationFrame(id);
  }, [pathname]);

  useEffect(() => {
    const w = window as unknown as { gtag?: (...a: unknown[]) => void };
    // The home composer is an editor's tool (docs/HOME_COMPOSER.md); what is
    // done there is never recorded as readership.
    const track = (name: string, params?: Record<string, unknown>) => {
      if (isComposePath(window.location.pathname)) return;
      try {
        w.gtag?.('event', name, params || {});
      } catch {
        /* noop */
      }
    };

    try {
      const m = document.cookie.match(/(?:^|; )__cfbot=([^;]+)/);
      let score: number | null = null;
      let verified = false;
      if (m) {
        const [s, v] = decodeURIComponent(m[1]).split(':');
        score = parseInt(s, 10);
        verified = v === '1';
      }
      const valid = score != null && !Number.isNaN(score);
      track('bot_check', {
        cf_bot_score: valid ? score : null,
        is_bot: valid ? (score as number) < 30 : null,
        verified_bot: verified,
      });
    } catch {
      /* noop */
    }

    const onClick = (e: MouseEvent) => {
      const t = e.target as HTMLElement | null;
      const a = t?.closest?.('a,button,[data-ga]') as HTMLElement | null;
      // A control that carries what the resident composes or forwards (a
      // share link holds the whole message) is never recorded.
      if (!a || a.closest('[data-no-analytics]')) return;
      // The label is the nearest `data-ga`: a ballot names itself, so an
      // option's text - a resident's stance - is never sent as a label.
      const ga = a.closest('[data-ga]')?.getAttribute('data-ga');
      const href = a.getAttribute('href') || '';
      const text = (a.textContent || '').trim().slice(0, 80);
      if (ga) {
        track('cta_click', { cta_label: ga, location: window.location.pathname });
        return;
      }
      if (href) {
        if (/patreon|ko-fi|paypal/i.test(href))
          track('support_click', { platform: href.replace(/^https?:\/\//, '').split('/')[0] });
        if (/\.(pdf|zip|csv|tex|gif)$/i.test(href))
          track('file_download', { file_name: href.split('/').pop() });
        const ext = /^https?:\/\//.test(href) && !href.includes(window.location.host);
        if (ext) track('outbound_click', { link_url: href, link_text: text });
        else if (a.tagName === 'A') track('nav_click', { nav_label: text || href });
      } else if (a.tagName === 'BUTTON') {
        track('cta_click', { cta_label: text, location: window.location.pathname });
      }
    };

    const hit: Record<number, boolean> = {};
    const onScroll = () => {
      const h = document.documentElement;
      const p = (h.scrollTop / ((h.scrollHeight - h.clientHeight) || 1)) * 100;
      [25, 50, 75, 100].forEach((m) => {
        if (p >= m && !hit[m]) {
          hit[m] = true;
          track('scroll_depth', { percent: m });
        }
      });
    };

    let io: IntersectionObserver | undefined;
    if ('IntersectionObserver' in window) {
      const seen: Record<string, boolean> = {};
      io = new IntersectionObserver(
        (entries) => {
          entries.forEach((en) => {
            if (en.isIntersecting) {
              const id = en.target.id || en.target.getAttribute('data-section');
              if (id && !seen[id]) {
                seen[id] = true;
                track('section_view', { section_id: id });
              }
            }
          });
        },
        { threshold: 0.4 }
      );
      document.querySelectorAll('section[id],[data-section]').forEach((el) => io!.observe(el));
    }

    document.addEventListener('click', onClick, true);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      document.removeEventListener('click', onClick, true);
      window.removeEventListener('scroll', onScroll);
      io?.disconnect();
    };
  }, []);

  return null;
}
