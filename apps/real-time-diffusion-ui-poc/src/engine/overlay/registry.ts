/**
 * The overlay engine's registry (docs/RTD_ENGINES.md §10): every root laid
 * in viewport space (docs/REAL_TIME_DIFFUSION_UI.md §13.6), once, in the
 * order it stacks - the document under all of them, each root over the ones
 * before it. A root's policy says what it does to the page under it: a
 * `fixed` root leaves the page live; a `modal` root takes it while it stands.
 * How a root stands: `composed` while its composer returns a root, `nav`
 * while the sections under the viewport reveal the nav dock (§13.6). Pure.
 */

import type { Locale } from '@sync/civic/i18n/config';
import type { StyleLabel } from '@sync/civic/living-consensus/service-url';
import type { Theme } from '../../components';
import type { BoxElement } from '../../layout';
import { CONTROL_ID, styleControl } from '../../pages/control';
import { DOCK_ID, navDock } from '../../pages/dock';
import type { FrameSize } from '../../pages/rules';
import type { Look } from '../../tokens';

export type OverlayPolicy = 'fixed' | 'modal';
export type OverlayStands = 'composed' | 'nav';

/** What an overlay's composer reads. */
export interface OverlayContext {
  readonly t: Theme;
  readonly frame: FrameSize;
  readonly locale: Locale;
  readonly look: Look;
  /** The renderer's catalogue of looks; empty until it answers. */
  readonly catalogue: readonly StyleLabel[];
  /** The style control's chips shown, or folded behind its toggle. */
  readonly controlOpen: boolean;
}

export interface Overlay {
  readonly id: string;
  readonly policy: OverlayPolicy;
  readonly stands: OverlayStands;
  readonly compose: (ctx: OverlayContext) => BoxElement | null;
}

export const OVERLAYS: readonly Overlay[] = [
  {
    id: DOCK_ID,
    policy: 'fixed',
    stands: 'nav',
    compose: ({ t, frame, locale }) => navDock(t, frame, { locale }),
  },
  {
    id: CONTROL_ID,
    policy: 'fixed',
    stands: 'composed',
    compose: ({ t, frame, locale, look, catalogue, controlOpen }) =>
      catalogue.length === 0
        ? null
        : styleControl(t, frame, { locale, look, open: controlOpen, styles: catalogue }),
  },
];

const BY_ID: ReadonlyMap<string, Overlay> = new Map(
  OVERLAYS.map((overlay) => [overlay.id, overlay])
);

export const overlayOf = (id: string): Overlay | undefined => BY_ID.get(id);

/** The document's stack: under every overlay. */
export const DOCUMENT_STACK = 0;

/** Where a frame stacks: the document at the bottom, each overlay by its place in the registry. */
export const stackOf = (section: string | undefined): number => {
  if (section === undefined) return DOCUMENT_STACK;
  const at = OVERLAYS.findIndex(({ id }) => id === section);
  return at < 0 ? DOCUMENT_STACK : at + 1;
};
