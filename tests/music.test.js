// Pure music logic: the parts that broke most often while the editor grew.
import { beforeAll, describe, expect, it } from 'vitest';
import { init as initConstants } from '../src/core/constants.js';
import { init as initHelpers, buildVoicing, fromTemplate, generateVoicing, normBase } from '../src/core/helpers.js';
import { init as initTranspose, shiftShape, trName } from '../src/music/transpose.js';
import { init as initStrokes, beatLabels, slotsToTop, strokeSlots, strokeType } from '../src/music/strokes.js';

beforeAll(() => {
  // modules keep their constants in init(), run in the app's start-up order
  initConstants();
  initHelpers();
  initTranspose();
  initStrokes();
});

describe('key change (trName)', () => {
  it('moves the root and the slash bass by semitones', () => {
    expect(trName('G', 2)).toBe('A');
    expect(trName('Em7', 1)).toBe('Fm7');
    expect(trName('C/E', -1)).toBe('B/D#');
  });
  it('keeps flats when the chord was written with flats', () => {
    expect(trName('Bb', 2)).toBe('C');
    expect(trName('Eb', -1)).toBe('D');
    expect(trName('Ab', 1)).toBe('A');
    expect(trName('Bb', 1)).toBe('B');
    expect(trName('Db', 1)).toBe('D');
    expect(trName('Gb', -1)).toBe('F');
    expect(trName('Eb', 1)).toBe('E');
    expect(trName('Bbm', 3)).toBe('Dbm');
  });
  it('wraps around the octave', () => {
    expect(trName('B', 1)).toBe('C');
    expect(trName('C', -1)).toBe('B');
    expect(trName('A', 12)).toBe('A');
  });
});

describe('chord shapes', () => {
  it('builds the open G from the template', () => {
    const v = fromTemplate('G');
    expect(v.base).toBe(1);
    expect(v.frets).toEqual([3, 2, 0, 0, 0, 3]);
  });
  it('draws Bm / Bm7 from the nut, not as "2fr" (normBase)', () => {
    for (const name of ['Bm', 'Bm7']) {
      const v = fromTemplate(name);
      expect(v.base).toBe(1);
      expect(Math.max(...v.frets)).toBeLessThanOrEqual(5);
    }
  });
  it('keeps high shapes as they are', () => {
    const v = { base: 7, frets: [1, 3, 3, 2, 1, 1], fingers: [1, 3, 4, 2, 1, 1], barre: { fret: 1, from: 0, to: 5 } };
    expect(normBase(v).base).toBe(7);
  });
  it('generates a barre chord for names without a template', () => {
    const v = generateVoicing('C#m7');
    expect(v).toBeTruthy();
    expect(v.frets.filter((f) => f > 0).length).toBeGreaterThan(0);
  });
  it('returns null when a shape spans more than five frets', () => {
    expect(buildVoicing('X', [1, -1, -1, -1, -1, 9], null)).toBeNull();
  });
  it('moves a hand-made shape up the neck (shiftShape)', () => {
    const a = fromTemplate('A');
    const b = shiftShape(a, 2, 'B');
    expect(b).toBeTruthy();
    const abs = (v) => v.frets.map((f) => (f <= 0 ? f : f + v.base - 1));
    expect(abs(b)).toEqual(abs(a).map((f) => (f < 0 ? -1 : f + 2)));
  });
});

describe('strokes', () => {
  it('reads stroke marks into cells and back', () => {
    expect(strokeSlots('↓-↓↑', 8)).toEqual(['↓', '-', '↓', '↑', '-', '-', '-', '-']);
    expect(slotsToTop(['↓', '-', '↓', '↑', '-', '-', '-', '-'])).toBe('↓-↓↑');
  });
  it('grows the cell count when the marks need more cells', () => {
    expect(strokeSlots('↓↓↓↓↓↓↓↓↓↓', 8)).toHaveLength(12);
  });
  it('is not a stroke when it is an arpeggio', () => {
    expect(strokeSlots('5-321', 8)).toBeNull();
  });
  it('turns typed d/u into arrows', () => {
    expect(strokeType('dudu')).toBe('↓↑↓↑');
    expect(strokeType('5-321')).toBe('5-321');
  });
  it('labels beats by cell count', () => {
    expect(beatLabels(8)).toEqual(['1', '&', '2', '&', '3', '&', '4', '&']);
    expect(beatLabels(6)).toEqual(['1', '·', '·', '2', '·', '·']);
    expect(beatLabels(5)).toEqual(['1', '2', '3', '4', '5']);
  });
});
