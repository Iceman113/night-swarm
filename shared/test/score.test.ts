import { describe, expect, it } from 'vitest';
import { computeScore, validateScoreSubmission } from '../src';

describe('AC4 – score formula', () => {
  it('normal: kills × 10 + whole seconds survived', () => {
    expect(computeScore(12, 95)).toBe(215);
  });

  it('edge: partial seconds are floored', () => {
    expect(computeScore(3, 59.99)).toBe(89);
  });

  it('edge: dying instantly scores 0', () => {
    expect(computeScore(0, 0.4)).toBe(0);
  });
});

describe('AC5 – score submission validation', () => {
  const valid = { score: 215, kills: 12, durationSeconds: 95, level: 4 };

  it('normal: a consistent submission is accepted', () => {
    expect(validateScoreSubmission(valid)).toEqual({ ok: true, value: valid });
  });

  it('edge: the maximum run length (1800 s) is accepted', () => {
    const body = { score: 1800, kills: 0, durationSeconds: 1800, level: 1 };
    expect(validateScoreSubmission(body).ok).toBe(true);
  });

  it('edge: exactly 5 kills per second is accepted', () => {
    const body = { score: 510, kills: 50, durationSeconds: 10, level: 3 };
    expect(validateScoreSubmission(body).ok).toBe(true);
  });

  it.each([
    ['score does not match the formula', { ...valid, score: 999 }],
    ['negative kills', { ...valid, kills: -1, score: 85 }],
    ['fractional score', { ...valid, score: 215.5 }],
    ['string number', { ...valid, kills: '12' }],
    ['missing field', { score: 215, kills: 12, level: 4 }],
    ['duration over 1800 s', { score: 1801, kills: 0, durationSeconds: 1801, level: 1 }],
    ['more than 5 kills per second', { score: 520, kills: 51, durationSeconds: 10, level: 3 }],
    ['level 0', { ...valid, level: 0 }],
    ['not an object', [1, 2, 3]],
    ['null body', null],
  ])('invalid: rejects %s', (_label, body) => {
    const result = validateScoreSubmission(body);
    expect(result.ok).toBe(false);
  });
});
