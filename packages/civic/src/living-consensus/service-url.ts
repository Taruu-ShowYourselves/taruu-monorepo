/**
 * The diffusion service's addresses, derived from the one address a client is
 * given: its WebSocket. The style catalogue (`/styles`) sits beside the socket
 * on the same origin, over HTTP.
 */

/** The service's style catalogue endpoint, from its WebSocket URL; null when the URL does not parse. */
export function stylesUrlOf(wsUrl: string): string | null {
  try {
    const url = new URL(wsUrl);
    url.protocol = url.protocol === 'wss:' ? 'https:' : 'http:';
    url.pathname = url.pathname.replace(/\/ws\/?$/, '') + '/styles';
    url.search = '';
    return url.toString();
  } catch {
    return null;
  }
}

/** A catalogue row a client shows: the style's id and its label per locale. */
export interface StyleLabel {
  readonly id: string;
  readonly label: { readonly he: string; readonly en: string };
}

/** The labelled rows of a catalogue response; anything else in it is left alone. */
export function styleLabelsOf(json: unknown): StyleLabel[] {
  const styles = (json as { styles?: unknown } | null)?.styles;
  if (!Array.isArray(styles)) return [];
  return styles.flatMap((row: unknown) => {
    const { id, label } = (row ?? {}) as { id?: unknown; label?: unknown };
    const { he, en } = (label ?? {}) as { he?: unknown; en?: unknown };
    return typeof id === 'string' && typeof he === 'string' && typeof en === 'string'
      ? [{ id, label: { he, en } }]
      : [];
  });
}
