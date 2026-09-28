/**
 * The live style control (docs/REAL_TIME_DIFFUSION_UI.md §13.2, §13.6): the
 * site's fixed "עיצוב חי" control as an overlay root - laid out at the
 * viewport's size, anchored at its bottom inline end, its chips the looks the
 * service's catalogue labels. Pure: the look, the fold and the catalogue in,
 * an element tree out.
 */

import type { StyleLabel } from '@sync/civic/living-consensus/service-url';
import { LIVE_STYLE_COPY } from '@sync/civic/press/LiveStyle.copy';
import {
  choice,
  column,
  filled,
  framed,
  row,
  runsOf,
  text,
  type Locale,
  type Theme,
} from '../components';
import type { BoxElement, Element } from '../layout';
import { isLook, type Look } from '../tokens';
import type { FrameSize } from './home';

export const CONTROL_ID = 'style-control';
export const TOGGLE_ID = 'style-toggle';
export const chipId = (look: Look): string => `look:${look}`;

export interface ControlInput {
  readonly locale: Locale;
  readonly look: Look;
  /** The chips shown, or folded behind the toggle. */
  readonly open: boolean;
  /** The service's catalogue: which looks exist and what they are called. */
  readonly styles: readonly StyleLabel[];
}

/** The site's carets on the toggle: folded, unfolded. */
const CARET = { folded: '▾', unfolded: '▴' } as const;

const chip = (t: Theme, label: string, look: Look, pressed: boolean): BoxElement => {
  const inner = choice(t, label, {
    id: chipId(look),
    target: { kind: 'acts', act: 'look', look },
    role: 'meta',
  });
  const style = { padding: { vertical: t.space(1), horizontal: t.space(2) } };
  return pressed ? filled('ink', style, [inner]) : framed(t, 'hair', style, [inner]);
};

/** The control's tree for a viewport; null when the catalogue has not landed (the site shows none then). */
export function styleControl(t: Theme, viewport: FrameSize, input: ControlInput): BoxElement {
  const copy = LIVE_STYLE_COPY[input.locale];
  const labelled = input.styles.flatMap(({ id, label }) =>
    isLook(id) ? [{ look: id, label: label[input.locale] }] : []
  );
  const current = labelled.find(({ look }) => look === input.look)?.label ?? copy.off;
  const bold = t.font('base', 'meta');
  const toggleLabel = input.locale === 'en' ? copy.toggle.toUpperCase() : copy.toggle;
  const toggle = row(
    { align: 'center', gap: t.space(2) },
    [
      text(runsOf(toggleLabel, bold, 'red'), { lineHeight: t.lineHeight(bold) }),
      text(runsOf(`${current} ${input.open ? CARET.unfolded : CARET.folded}`, bold), {
        lineHeight: t.lineHeight(bold),
      }),
    ],
    { id: TOGGLE_ID, meta: { role: 'choice', target: { kind: 'acts', act: 'fold' } } }
  );
  const chips: Element[] = input.open
    ? [
        row({ wrap: true, align: 'center', gap: t.space(2) }, [
          chip(t, copy.off, 'plain', input.look === 'plain'),
          ...labelled.map(({ look, label }) => chip(t, label, look, input.look === look)),
        ]),
      ]
    : [];
  const status = copy.status[input.look === 'plain' ? 'off' : 'streaming'];
  const statusLine: Element[] =
    status === '' ? [] : [text(runsOf(status, bold, 'red'), { lineHeight: t.lineHeight(bold) })];
  const control = framed(
    t,
    'rule',
    {
      flow: 'row',
      wrap: true,
      align: 'center',
      gap: t.space(2),
      padding: { vertical: t.space(2), horizontal: t.space(3) },
      maxWidth: viewport.width - t.space(8),
    },
    [toggle, ...chips, ...statusLine],
    { id: CONTROL_ID }
  );
  return column(
    {
      width: viewport.width,
      height: viewport.height,
      justify: 'end',
      align: 'end',
      padding: t.space(4),
    },
    [control],
    { id: 'overlay:control' }
  );
}
