// Small DOM/string helpers and chord-shape generation (templates → voicings, barre shapes).
import { TEMPLATES, canon } from './constants.js';

export let $, uid, esc, clone, NOTE, OPEN_PCS, QUAL, _, SHAPES, pcOf;

export function normName(s) {
  s = String(s || '').trim();
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : '';
}

export function fromTemplate(name) {
  const t = TEMPLATES[name] || TEMPLATES[canon(name)];
  if (!t) return null;
  return normBase({
    id: uid(),
    name,
    base: t.base,
    tone: '',
    frets: t.f.split('').map(c => c === 'x' ? -1 : +c),
    fingers: t.g.split('').map(c => +c),
    barre: t.barre ? {
      fret: t.barre[0],
      from: t.barre[1],
      to: t.barre[2]
    } : null
  });
}
/* barre-shape voicings for chords not in the open-chord list: root on string 6 (E shape) or 5 (A shape) */

export function buildVoicing(name, abs, barre) {
  const live = abs.filter(f => f > 0);
  const max = live.length ? Math.max(...live) : 0,
    min = live.length ? Math.min(...live) : 0;
  const base = max <= 5 ? 1 : min;
  if (max - base > 4) return null;
  const frets = abs.map(f => f < 0 ? -1 : f === 0 ? 0 : f - base + 1);
  let b = null;
  if (barre && barre.fret > 0) {
    let ok = true;
    for (let i = barre.from; i <= barre.to; i++) if (abs[i] < barre.fret) ok = false;
    if (ok && barre.to > barre.from) b = {
      fret: barre.fret - base + 1,
      from: barre.from,
      to: barre.to
    };
  }
  const fingers = [0, 0, 0, 0, 0, 0];
  if (b) for (let i = b.from; i <= b.to; i++) if (frets[i] === b.fret) fingers[i] = 1;
  let next = b ? 2 : 1;
  frets.map((f, i) => ({
    f,
    i
  })).filter(x => x.f > 0 && !fingers[x.i]).sort((a, z) => a.f - z.f || a.i - z.i).forEach(x => {
    fingers[x.i] = Math.min(4, next++);
  });
  return {
    id: uid(),
    name,
    base,
    tone: '',
    frets,
    fingers,
    barre: b
  };
}

export function generateVoicing(name) {
  const m = /^([A-G])([#b]?)(.*?)(?:\/([A-G])([#b]?))?$/.exec(name);
  if (!m) return null;
  const q = QUAL[m[3]];
  if (!q) return null;
  const pc = pcOf(m[1], m[2]);
  const cands = [];
  SHAPES.forEach(sh => {
    const off = sh.q[q];
    if (!off) return;
    let r = (pc - sh.open + 12) % 12;
    const lo = Math.min(...off.filter(o => o != null));
    if (r + lo < 0) r += 12;
    cands.push({
      r,
      off
    });
  });
  if (!cands.length) return null;
  cands.sort((x, y) => x.r - y.r);
  const shape = ({
    r,
    off
  }) => {
    const abs = off.map(o => o == null ? -1 : r + o);
    const first = off.findIndex(o => o != null);
    let last = 5;
    while (last > 0 && off[last] == null) last--;
    const barre = r > 0 && off[first] === 0 && off[last] === 0 && off.slice(first, last + 1).every(o => o != null) ? {
      fret: r,
      from: first,
      to: last
    } : null;
    return {
      abs,
      barre
    };
  };
  const withBass = ({
    abs,
    barre
  }, bass) => {
    const L = abs.findIndex(f => f >= 0);
    const live = abs.filter(f => f > 0);
    const lo = live.length ? Math.min(...live) : 0,
      hi = live.length ? Math.max(...live) : 0;
    const order = [];
    for (let st = L; st >= 0; st--) order.push(st);
    for (let st = L + 1; st <= Math.min(3, L + 2); st++) order.push(st);
    for (const st of order) {
      const f0 = (bass - OPEN_PCS[st] + 12) % 12;
      const f = [f0, f0 + 12].find(x => x === 0 || x > 0 && x >= lo - 1 && x <= hi + 1);
      if (f == null) continue;
      const nabs = abs.map((x, i) => i < st ? -1 : i === st ? f : x);
      let nb = barre ? Object.assign({}, barre) : null;
      if (nb && st >= nb.from && st <= nb.to && f !== nb.fret) nb = null;
      if (nb && nb.from < st) nb.from = st;
      return {
        abs: nabs,
        barre: nb
      };
    }
    return null;
  };
  if (m[4]) {
    const bass = pcOf(m[4], m[5]);
    for (const c of cands) {
      const got = withBass(shape(c), bass);
      if (got) {
        const v = buildVoicing(name, got.abs, got.barre);
        if (v) return v;
      }
    }
  }
  const {
    abs,
    barre
  } = shape(cands[0]);
  return buildVoicing(name, abs, barre);
}
// a shape that fits within the first 5 frets is drawn from the nut (Bm, Bm7, F#m…), never as "2fr"

// a shape that fits within the first 5 frets is drawn from the nut (Bm, Bm7, F#m…), never as "2fr"
export function normBase(v) {
  if (!v || !(v.base > 1)) return v;
  const sh = v.base - 1;
  const live = v.frets.filter(f => f > 0);
  if (!live.length || Math.max(...live) + sh > 5) return v;
  v.frets = v.frets.map(f => f > 0 ? f + sh : f);
  if (v.barre) v.barre = Object.assign({}, v.barre, {
    fret: v.barre.fret + sh
  });
  v.base = 1;
  return v;
}
/* ---------- key change, capo move, easy shapes ---------- */

/** Runs once at start-up, in the same order the original single file ran its top-level code. */
export function init() {
  $ = (s, r) => (r || document).querySelector(s);
  uid = () => Math.random().toString(36).slice(2, 10);
  esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[c]);
  clone = o => JSON.parse(JSON.stringify(o));
  NOTE = {
    C: 0,
    D: 2,
    E: 4,
    F: 5,
    G: 7,
    A: 9,
    B: 11
  };
  OPEN_PCS = [4, 9, 2, 7, 11, 4];
  QUAL = {
    '': 'maj',
    'M': 'maj',
    'maj': 'maj',
    'm': 'm',
    'min': 'm',
    '-': 'm',
    '7': '7',
    'm7': 'm7',
    'min7': 'm7',
    '-7': 'm7',
    'M7': 'maj7',
    'maj7': 'maj7',
    'Maj7': 'maj7',
    '△7': 'maj7',
    'Δ7': 'maj7',
    'sus': 'sus4',
    'sus4': 'sus4',
    'sus2': 'sus2',
    '7sus4': '7sus4',
    '7sus': '7sus4',
    'm7b5': 'm7b5',
    'm7-5': 'm7b5',
    'ø': 'm7b5',
    'ø7': 'm7b5',
    'dim': 'dim7',
    'dim7': 'dim7',
    '°': 'dim7',
    '°7': 'dim7',
    'aug': 'aug',
    '+': 'aug',
    '6': '6',
    'm6': 'm6',
    '9': '9'
  };
  _ = null;
  SHAPES = [{
    open: 4,
    q: {
      maj: [0, 2, 2, 1, 0, 0],
      m: [0, 2, 2, 0, 0, 0],
      '7': [0, 2, 0, 1, 0, 0],
      m7: [0, 2, 0, 0, 0, 0],
      maj7: [0, _, 1, 1, 0, _],
      sus4: [0, 2, 2, 2, 0, 0],
      '7sus4': [0, 2, 0, 2, 0, 0],
      m7b5: [0, _, 0, 0, -1, _],
      dim7: [0, _, -1, 0, -1, _]
    }
  }, {
    open: 9,
    q: {
      maj: [_, 0, 2, 2, 2, 0],
      m: [_, 0, 2, 2, 1, 0],
      '7': [_, 0, 2, 0, 2, 0],
      m7: [_, 0, 2, 0, 1, 0],
      maj7: [_, 0, 2, 1, 2, 0],
      sus4: [_, 0, 2, 2, 3, 0],
      sus2: [_, 0, 2, 2, 0, 0],
      '7sus4': [_, 0, 2, 0, 3, 0],
      m7b5: [_, 0, 1, 0, 1, _],
      dim7: [_, 0, 1, -1, 1, _],
      aug: [_, 0, 3, 2, 2, 1],
      '6': [_, 0, 2, 2, 2, 2],
      m6: [_, 0, 2, 2, 1, 2],
      '9': [_, 0, -1, 0, 0, 0]
    }
  }];
  pcOf = (l, acc) => (NOTE[l] + (acc === '#' ? 1 : acc === 'b' ? -1 : 0) + 12) % 12;
}
