// Key change (반음 ±, 원키), capo moves and easy (non-barre) shapes.
import { S } from '../app/state.js';
import { autoColor } from '../core/constants.js';
import { buildVoicing, fromTemplate, generateVoicing, normBase, pcOf, uid } from '../core/helpers.js';
import { refit } from './arpeggio.js';

export let SHARP_N, FLAT_N, EASY;

export function trName(name, d) {
  const mm = /^([A-G])([#b]?)(.*?)(?:\/([A-G])([#b]?))?$/.exec(name);
  if (!mm) return name;
  const fl = mm[2] === 'b' || mm[5] === 'b';
  const nt = (l, a) => (fl ? FLAT_N : SHARP_N)[(pcOf(l, a) + d + 120) % 12];
  return nt(mm[1], mm[2]) + mm[3] + (mm[4] ? '/' + nt(mm[4], mm[5]) : '');
}
// move a hand-made shape up/down the neck by d semitones (null if it no longer fits a diagram)

// move a hand-made shape up/down the neck by d semitones (null if it no longer fits a diagram)
export function shiftShape(v, d, name) {
  const b0 = (v.base || 1) - 1;
  const abs = v.frets.map(f => f < 0 ? -1 : f === 0 ? 0 : f + b0);
  let k = d;
  if (abs.some(f => f >= 0 && f + k < 0)) k += 12;
  let nabs = abs.map(f => f < 0 ? -1 : f + k);
  if (Math.max(...nabs) > 15) {
    nabs = nabs.map(f => f < 0 ? -1 : f - 12);
    k -= 12;
  }
  if (nabs.some(f => f < -1)) return null;
  const barre = v.barre ? {
    fret: v.barre.fret + b0 + k,
    from: v.barre.from,
    to: v.barre.to
  } : null;
  return buildVoicing(name, nabs, barre);
}
// like karaoke: the key you hear now, the original key, and how many semitones apart (카포로 옮기기 doesn't change what you hear)

// like karaoke: the key you hear now, the original key, and how many semitones apart (카포로 옮기기 doesn't change what you hear)
export function keyInfo() {
  let first = null;
  for (const r of S.song.rows) {
    for (const m of r.measures) {
      for (const id of m.chords) {
        if (S.song.voicings[id]) {
          first = S.song.voicings[id];
          break;
        }
      }
      if (first) break;
    }
    if (first) break;
  }
  const shift = S.song.keyShift || 0;
  if (!first) return {
    now: '',
    orig: '',
    shift
  };
  const mm = /^([A-G])([#b]?)(m(?!aj))?/.exec(first.name);
  if (!mm) return {
    now: '',
    orig: '',
    shift
  };
  const capo = +(String(S.song.capo || '').match(/\d+/) || ['0'])[0];
  const pc = (pcOf(mm[1], mm[2]) + capo) % 12,
    mi = mm[3] ? 'm' : '';
  return {
    now: SHARP_N[pc] + mi,
    orig: SHARP_N[(pc - shift + 120) % 12] + mi,
    shift
  };
}

export function transposeSong(d) {
  Object.values(S.song.voicings).forEach(v => {
    if (v.orig) {
      Object.assign(v, v.orig);
      delete v.orig;
    }
    const nn = trName(v.name, d);
    let nv = null;
    if (!v.tone) nv = fromTemplate(nn) || generateVoicing(nn); // main shape: the usual one for the new chord
    if (!nv) nv = shiftShape(v, d, nn); // 2nd/3rd shapes: keep your shape, moved
    if (!nv) nv = fromTemplate(nn) || generateVoicing(nn) || blankVoicing(nn);
    Object.assign(v, {
      name: nn,
      base: nv.base,
      frets: nv.frets,
      fingers: nv.fingers,
      barre: nv.barre
    });
    delete v.blank;
    normBase(v);
  });
  const sh = x => {
    let y = x + d;
    if (y < 0) y += 12;
    if (y > 15) y -= 12;
    return y;
  };
  S.song.rows.forEach(r => r.measures.forEach(m => {
    if (m.tab) m.tab.notes.forEach(q => {
      if (typeof q.f === 'number') q.f = sh(q.f);else if (typeof q.f === 'string' && /^[\/\\]\d+$/.test(q.f)) q.f = q.f[0] + sh(+q.f.slice(1));
    });
    refit(m);
  }));
  if (S.song.easy) applyEasy(true);
}
// easy shapes for barre chords (small 4-string forms); the original shape is kept to switch back

export function applyEasy(on) {
  Object.values(S.song.voicings).forEach(v => {
    if (on) {
      const s = EASY[v.name];
      if (!s || !v.barre || v.orig) return;
      const nv = buildVoicing(v.name, s.split('').map(c => c === 'x' ? -1 : +c), null);
      if (!nv) return;
      v.orig = {
        base: v.base,
        frets: v.frets.slice(),
        fingers: v.fingers.slice(),
        barre: v.barre
      };
      Object.assign(v, {
        base: nv.base,
        frets: nv.frets,
        fingers: nv.fingers,
        barre: null
      });
    } else if (v.orig) {
      Object.assign(v, v.orig);
      delete v.orig;
    }
  });
}

export function blankVoicing(name) {
  return {
    id: uid(),
    name,
    base: 1,
    tone: '',
    frets: [0, 0, 0, 0, 0, 0],
    fingers: [0, 0, 0, 0, 0, 0],
    barre: null,
    blank: true
  };
}

export function emptyRow(label) {
  return {
    id: uid(),
    label: label || '',
    color: autoColor(label || ''),
    lyric: '',
    measures: [0, 1, 2, 3].map(() => ({
      top: '',
      chords: []
    }))
  };
}

export function newSong() {
  return {
    id: 's' + uid(),
    title: '제목 없는 곡',
    artist: '',
    capo: 'No Capo',
    tempo: '',
    madeBy: '',
    link: '',
    rows: [emptyRow('인트로')],
    voicings: {},
    palette: [],
    diagramPos: 'right',
    diagramDir: 'v',
    showOrder: true
  };
}

/* ---------------- state ---------------- */

/** Runs once at start-up, in the same order the original single file ran its top-level code. */
export function init() {
  SHARP_N = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  FLAT_N = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
  EASY = {
    F: 'xx3211',
    Fm: 'xx3111',
    Bm: 'xx4432',
    B: 'xx4442',
    Bb: 'xx3331',
    'A#': 'xx3331',
    'F#m': 'xx4222',
    Gbm: 'xx4222',
    'C#m': 'xx2120',
    Dbm: 'xx2120',
    Gm: 'xx0333',
    Cm: 'xx5543'
  };
}
