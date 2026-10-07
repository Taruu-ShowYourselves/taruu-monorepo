// @ts-check
import { Composition } from 'remotion';
import { Film } from './film/Film';
import { FILM } from './film/timeline';

export const Root = () => (
  <Composition
    id="TaruuFilm"
    component={Film}
    durationInFrames={FILM.total}
    fps={FILM.fps}
    width={FILM.width}
    height={FILM.height}
  />
);
