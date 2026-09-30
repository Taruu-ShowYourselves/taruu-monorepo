import { describe, expect, it } from 'vitest';
import { cubicBezier } from './easing';
import { restPose } from './pose';
import { exitEnd, faceChange, NONE_LEAVING, presences, type FaceBox } from './presence';

const box = (id: string, face: string): FaceBox => ({
  id,
  section: 'locality-desk',
  face,
  body: { x: 0, y: 100, width: 400, height: 200 },
  exit: { opacity: 0, y: -6 },
  enter: { opacity: 0, y: 6 },
  ms: 200,
});
const rest = () => restPose({ back: [240, 238, 232], fore: [25, 24, 22], accent: [224, 48, 30] });
const ease = cubicBezier([0.2, 0, 0, 1]);
const always = () => true;

describe('presence', () => {
  it('starts an underlaid face leaving when its face changes, and nothing for a face that holds, appears or goes', () => {
    const leaving = faceChange({
      leaving: NONE_LEAVING,
      before: [box('story', 'ask'), box('face', 'ask'), box('gone', 'ask')],
      after: [box('story', 'confirm'), box('face', 'ask'), box('new', 'ask')],
      underlaid: always,
      reducedMotion: false,
      now: 1000,
    });
    expect([...leaving.keys()]).toEqual(['story']);
    expect(leaving.get('story')).toEqual({ box: box('story', 'ask'), since: 1000 });
  });

  it('leaves nothing where the painting under the face is not held, or under reduced motion', () => {
    const change = {
      leaving: NONE_LEAVING,
      before: [box('story', 'ask')],
      after: [box('story', 'confirm')],
      now: 1000,
    };
    expect(faceChange({ ...change, underlaid: () => false, reducedMotion: false }).size).toBe(0);
    expect(faceChange({ ...change, underlaid: always, reducedMotion: true }).size).toBe(0);
  });

  it('keeps an old face leaving through a second change, and lets it return when its face comes back', () => {
    const first = faceChange({
      leaving: NONE_LEAVING,
      before: [box('story', 'ask')],
      after: [box('story', 'confirm')],
      underlaid: always,
      reducedMotion: false,
      now: 1000,
    });
    const again = faceChange({
      leaving: first,
      before: [box('story', 'confirm')],
      after: [box('story', 'settled')],
      underlaid: always,
      reducedMotion: false,
      now: 1080,
    });
    expect(again).toBe(first);
    const back = faceChange({
      leaving: first,
      before: [box('story', 'confirm')],
      after: [box('story', 'ask')],
      underlaid: always,
      reducedMotion: false,
      now: 1100,
    });
    expect(back.size).toBe(0);
  });

  it('aims a leaving face at its exit over its span, then ends it and sets it back at once', () => {
    const leaving = faceChange({
      leaving: NONE_LEAVING,
      before: [box('story', 'ask')],
      after: [box('story', 'confirm')],
      underlaid: always,
      reducedMotion: false,
      now: 1000,
    });
    const going = presences(leaving, rest, ease, 1016);
    expect(going.ended).toEqual([]);
    expect(going.leaving).toBe(leaving);
    const [aim] = going.aims;
    expect(aim?.pose.opacity).toBe(0);
    expect(aim?.pose.y).toBe(-6);
    expect(aim?.transition).toMatchObject({ type: 'tween', duration: 200 });
    const end = exitEnd(leaving.get('story')!);
    expect(end).toBe(1200);
    const done = presences(leaving, rest, ease, end);
    expect(done.ended.map(({ box: { id } }) => id)).toEqual(['story']);
    expect(done.leaving.size).toBe(0);
    expect(done.aims[0]).toMatchObject({ pose: rest(), transition: { type: 'instant' } });
  });
});
