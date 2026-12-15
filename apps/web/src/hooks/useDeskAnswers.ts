'use client';

/**
 * The visitor's own answers on the desk, kept on this device only (a
 * per-viewer convenience: the record keeps the counted ballot). Storage can
 * be missing or refuse; the desk then holds the answers for the visit.
 */
import { useCallback, useEffect, useState } from 'react';

const KEY = 'taruu:desk:answers';

type Answers = Readonly<Record<string, string>>;

const isAnswers = (value: unknown): value is Record<string, string> =>
  typeof value === 'object' &&
  value !== null &&
  Object.values(value).every((entry) => typeof entry === 'string');

const read = (): Answers => {
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(KEY) ?? '{}');
    return isAnswers(parsed) ? parsed : {};
  } catch {
    return {};
  }
};

const write = (answers: Answers): void => {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(answers));
  } catch {
    /* storage refused: the answers live for this visit */
  }
};

export function useDeskAnswers(): {
  readonly answers: Answers;
  readonly answer: (ballotId: string, optionId: string) => void;
} {
  const [answers, setAnswers] = useState<Answers>({});

  useEffect(() => {
    setAnswers(read());
  }, []);

  const answer = useCallback((ballotId: string, optionId: string) => {
    setAnswers((current) => {
      const next = { ...current, [ballotId]: optionId };
      write(next);
      return next;
    });
  }, []);

  return { answers, answer };
}
