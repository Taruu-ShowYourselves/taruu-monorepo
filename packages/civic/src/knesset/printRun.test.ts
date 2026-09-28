import { describe, expect, it } from 'vitest';
import { KNESSET_PRINT_RUN, knessetHeat, printRun, type Ranked } from './printRun';

interface Topic {
  readonly id: string;
  readonly heat: number;
}

const topics: Topic[] = Array.from({ length: KNESSET_PRINT_RUN + 3 }, (_, index) => ({
  id: `t${String(index).padStart(2, '0')}`,
  heat: index % 5,
}));

const ranked: Ranked<Topic> = { heat: ({ heat }) => heat, id: ({ id }) => id };

describe('printRun', () => {
  it('sets the hottest first and cuts to the print run', () => {
    const run = printRun(topics, ranked);
    expect(run).toHaveLength(KNESSET_PRINT_RUN);
    const heats = run.map(({ heat }) => heat);
    expect(heats).toEqual([...heats].sort((a, b) => b - a));
  });

  it('breaks a tie by id, so every reader sets one order whatever order it read', () => {
    const reversed = [...topics].reverse();
    expect(printRun(reversed, ranked)).toEqual(printRun(topics, ranked));
    const [first, second] = printRun(topics, ranked);
    expect(first.heat).toBe(second.heat);
    expect(first.id < second.id).toBe(true);
  });

  it('cuts shorter where a surface holds fewer, never longer', () => {
    expect(printRun(topics, ranked, 4)).toHaveLength(4);
    expect(printRun(topics, ranked, 99)).toHaveLength(KNESSET_PRINT_RUN);
  });

  it('leaves its input as it was', () => {
    const before = topics.map(({ id }) => id);
    printRun(topics, ranked);
    expect(topics.map(({ id }) => id)).toEqual(before);
  });
});

describe('knessetHeat', () => {
  it("takes the ranker's hotness where it ranked the topic, the source's otherwise", () => {
    expect(knessetHeat({ hotness: 80 }, 3)).toBe(80);
    expect(knessetHeat(undefined, 3)).toBe(3);
  });
});
