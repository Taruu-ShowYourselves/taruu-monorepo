import { describe, expect, it, vi } from 'vitest';
import { latestRequest, readLatest } from './latest-request';

/** A read the test resolves or rejects when it chooses. */
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((ok, fail) => {
    resolve = ok;
    reject = fail;
  });
  return { promise, resolve, reject };
}

describe('readLatest', () => {
  it('opens the latest read', async () => {
    const commit = vi.fn();
    const outcome = await readLatest(latestRequest(), async () => 'a', commit);
    expect(outcome).toBe('opened');
    expect(commit).toHaveBeenCalledWith('a');
  });

  it('press A, then B: a late A is superseded - not a failure - and never commits', async () => {
    const requests = latestRequest();
    const commit = vi.fn();
    const a = deferred<string>();
    const b = deferred<string>();
    const first = readLatest(requests, () => a.promise, commit);
    const second = readLatest(requests, () => b.promise, commit);
    b.resolve('b');
    a.resolve('a');
    expect(await second).toBe('opened');
    expect(await first).toBe('superseded');
    expect(commit.mock.calls).toEqual([['b']]);
  });

  it('an overtaken read that fails is superseded too', async () => {
    const requests = latestRequest();
    const a = deferred<string>();
    const first = readLatest(requests, () => a.promise, vi.fn());
    void readLatest(requests, async () => 'b', vi.fn());
    a.reject(new Error('read failed'));
    expect(await first).toBe('superseded');
  });

  it('only a failure of the latest read is a failure', async () => {
    const outcome = await readLatest(
      latestRequest(),
      () => Promise.reject(new Error('read failed')),
      vi.fn()
    );
    expect(outcome).toBe('failed');
  });

  it('a close overtakes a read in flight', async () => {
    const requests = latestRequest();
    const commit = vi.fn();
    const a = deferred<string>();
    const first = readLatest(requests, () => a.promise, commit);
    requests.cancel();
    a.resolve('a');
    expect(await first).toBe('superseded');
    expect(commit).not.toHaveBeenCalled();
  });

  it('settles with whether the read was still the latest', async () => {
    const requests = latestRequest();
    const settled: boolean[] = [];
    const a = deferred<string>();
    const first = readLatest(requests, () => a.promise, vi.fn(), (latest) => settled.push(latest));
    await readLatest(requests, async () => 'b', vi.fn(), (latest) => settled.push(latest));
    a.resolve('a');
    await first;
    expect(settled).toEqual([true, false]);
  });
});
