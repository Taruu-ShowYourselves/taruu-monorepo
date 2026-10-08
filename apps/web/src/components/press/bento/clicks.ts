/**
 * A plain click: the main button with no modifier. A link the kit opens in
 * place (the town finder, a town's card) keeps its own behaviour for any
 * other click, so a new tab or window still goes where the link says.
 */
export const isPlainClick = (event: {
  readonly button: number;
  readonly metaKey: boolean;
  readonly ctrlKey: boolean;
  readonly shiftKey: boolean;
  readonly altKey: boolean;
}): boolean => event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
