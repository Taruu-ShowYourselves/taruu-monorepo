import { describe, expect, it } from 'vitest';
import { KNESSET_PRINT_RUN, printRun } from './printRun';

const topics = Array.from({ length: KNESSET_PRINT_RUN + 3 }, (_, index) => ({
  id: index,
  heat: index % 5,
}));

describe('printRun', () => {
  it('sets the hottest first and cuts to the print run', () => {
    const run = printRun(topics, ({ heat }) => heat);
    expect(run).toHaveLength(KNESSET_PRINT_RUN);
    expect(run.map(({ heat }) => heat)).toEqual(
      [...run.map(({ heat }) => heat)].sort((a, b) => b - a)
    );
  });

  it('cuts shorter where a surface holds fewer, never longer', () => {
    expect(printRun(topics, ({ heat }) => heat, 4)).toHaveLength(4);
    expect(printRun(topics, ({ heat }) => heat, 99)).toHaveLength(KNESSET_PRINT_RUN);
  });

  it('leaves its input as it was', () => {
    const before = topics.map(({ id }) => id);
    printRun(topics, ({ heat }) => heat);
    expect(topics.map(({ id }) => id)).toEqual(before);
  });
});
