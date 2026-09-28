/** `linebreak` 1.1 (UAX #14) ships no typings; this is its whole surface. */
declare module 'linebreak' {
  export interface Break {
    /** The index the next line starts at. */
    readonly position: number;
    /** A hard break (newline), not an opportunity. */
    readonly required: boolean;
  }
  export default class LineBreaker {
    constructor(text: string);
    nextBreak(): Break | null;
  }
}
