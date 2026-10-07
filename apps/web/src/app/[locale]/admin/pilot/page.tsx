import type { Metadata } from 'next';
import { BentoMain } from '@/components/press/bento/BentoChrome';
import { PilotControlDesk } from '@/components/pilot/PilotControlDesk';

export const metadata: Metadata = { title: 'ניהול פיילוט', robots: { index: false, follow: false } };

/** The pilot's control desk: the locale layout's chrome around the desk's own layout (docs/SITE_BENTO.md §5). */
export default function PilotAdminPage() {
  return (
    <BentoMain page="admin-pilot">
      <PilotControlDesk />
    </BentoMain>
  );
}
