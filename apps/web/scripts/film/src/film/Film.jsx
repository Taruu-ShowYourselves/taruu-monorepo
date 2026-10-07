// @ts-check
/**
 * The film: the cut (timeline.js) laid out as sequences, the narration and the
 * paper flashes riding on it. Muted by design: no audio track is mounted.
 */
import { AbsoluteFill, Sequence } from 'remotion';
import { COPY } from './copy';
import { Caption } from './parts/Caption';
import { FlashCut } from './parts/FlashCut';
import { TitleCard } from './parts/TitleCard';
import { SceneBallot } from './scenes/SceneBallot';
import { SceneBrand } from './scenes/SceneBrand';
import { SceneDesk } from './scenes/SceneDesk';
import { SceneOutro } from './scenes/SceneOutro';
import { SceneRoster } from './scenes/SceneRoster';
import { SceneSearch } from './scenes/SceneSearch';
import { CAPTION_CUES, FLASH_INTO, SHOTS } from './timeline';
import { PAPER } from './tokens';

/** @type {Record<string, (p: { duration: number }) => import('react').ReactNode>} */
const SCENES = {
  brand: SceneBrand,
  search: SceneSearch,
  desk: SceneDesk,
  vote: ({ duration }) => <TitleCard duration={duration} words={COPY.cards.vote} />,
  ballot: SceneBallot,
  mandate: ({ duration }) => <TitleCard duration={duration} words={COPY.cards.mandate} />,
  roster: SceneRoster,
  outro: SceneOutro,
};

export const Film = () => (
  <AbsoluteFill style={{ backgroundColor: PAPER }}>
    {Object.entries(SHOTS).map(([id, s]) => {
      const Scene = SCENES[id];
      return (
        <Sequence key={id} name={id} from={s.from} durationInFrames={s.duration}>
          <Scene duration={s.duration} />
        </Sequence>
      );
    })}
    {CAPTION_CUES.map(([id, from, to]) => (
      <Sequence key={`caption-${id}`} name={`caption ${id}`} from={SHOTS[id].from + from} durationInFrames={to - from}>
        <Caption text={COPY.captions[id]} duration={to - from} />
      </Sequence>
    ))}
    {FLASH_INTO.map((id) => (
      <Sequence key={`flash-${id}`} name={`flash ${id}`} from={SHOTS[id].from - 5} durationInFrames={10}>
        <FlashCut duration={10} />
      </Sequence>
    ))}
  </AbsoluteFill>
);
