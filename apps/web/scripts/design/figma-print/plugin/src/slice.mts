/**
 * Time slicing (docs/FIGMA_PRINT.md §3.3): the main thread is the editor's,
 * so a unit hands it back once it has worked `sliceMs`, and the canvas draws
 * between slices.
 */

export interface Slicer {
  /** Yields to the editor when the current slice has run out. */
  tick(): Promise<void>;
}

const yieldToEditor = (): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, 0);
  });

export function createSlicer(sliceMs: number): Slicer {
  let since = Date.now();
  return {
    async tick() {
      if (Date.now() - since < sliceMs) return;
      await yieldToEditor();
      since = Date.now();
    },
  };
}
