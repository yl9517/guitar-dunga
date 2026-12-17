// Arpeggio root strings, per-chord stroke parts, finger TAB frets, stroke mode conversion.
import { S } from '../app/state.js';
import { clone, esc } from '../core/helpers.js';
import { rowById, rowIndex } from '../model/queries.js';
import { slotN } from './strokes.js';

export let OPEN_PITCH, PC, ARP_RE, REST, tabOff;

export function bassPc(name) {
  const s = name.includes('/') ? name.split('/').pop() : name;
  const m = /^([A-G])([#b]?)/.exec(s);
  if (!m) return null;
  let p = PC[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
  return (p + 12) % 12;
}
// the lowest sounding string that plays the root (or slash bass); string numbers 6 (low E) … 1

// the lowest sounding string that plays the root (or slash bass); string numbers 6 (low E) … 1
export function rootString(v) {
  if (!v) return null;
  const pc = bassPc(v.name);
  let lowest = null;
  for (let i = 0; i < 6; i++) {
    const f = v.frets[i];
    if (f < 0) continue;
    const pitch = OPEN_PITCH[i] + (f === 0 ? 0 : (v.base || 1) - 1 + f);
    if (lowest == null) lowest = 6 - i;
    if (pc != null && pitch % 12 === pc) return 6 - i;
  }
  return lowest;
}
// "6-432, 6-432" under a C becomes "5-432, 5-432"; under D it becomes "4-321, 4-321"

export function fitArp(top, ids) {
  ids = (ids || []).filter(id => S.song.voicings[id]);
  if (!top || !/\d/.test(top) || !ids.length) return top;
  const roots = ids.map(id => rootString(S.song.voicings[id]));
  const n = (top.match(ARP_RE) || []).length;
  if (!n) return top;
  let j = 0;
  return top.replace(ARP_RE, (all, pre, r, up) => {
    const root = roots[Math.min(roots.length - 1, Math.floor(j * roots.length / n))];
    j++;
    if (!root) return all;
    let d = up.split('').map(Number);
    const mx = Math.max(...d);
    if (mx >= root) {
      const sh = mx - (root - 1);
      d = d.map(x => Math.max(1, x - sh));
    }
    return pre + root + '-' + d.join('');
  });
}

export function refit(m) {
  if (!S.opts.autoRoot || !m) return;
  const raw = m.__raw || m;
  raw.top = fitArp(raw.top, raw.chords);
  if (raw.top2) raw.top2 = fitArp(raw.top2, raw.chords);
  if (raw.tops) raw.tops = raw.tops.map((x, j) => x && raw.chords[j] ? fitArp(x, [raw.chords[j]]) : x);
}
// verse 2: the same bar, but its own strum line (top2) and lyric (lyric2)

// {s, i}: the picked note in the 핑거 grid
// the fret shown for a 핑거 note: its own number, or the chord shape's fret on that string
// note.f: null (chord shape), a number, 'x' (mute), or '/2' style (slide into 2); a bare '/' slides into the chord shape's fret
export function tabFret(m, note) {
  const f0 = note.f == null ? '' : String(note.f);
  if (f0 && !/^[\/\\]$/.test(f0)) return f0;
  const pre = f0;
  const n = m.tab && m.tab.n || 8;
  const k = m.chords.length ? Math.min(m.chords.length - 1, Math.floor(note.i * m.chords.length / n)) : -1;
  const v = k >= 0 ? S.song.voicings[m.chords[k]] : null;
  if (!v) return pre + '0';
  const f = v.frets[6 - note.s];
  if (f == null || f < 0) return pre + '×';
  return pre + String(f === 0 ? 0 : f + (v.base || 1) - 1);
}
// a note whose own fret isn't the chord shape's fret on that string (played on purpose) → shown in red

export function tabHTML(m) {
  const n = m.tab.n || 8;
  // where the next chord starts: a faint dashed line
  const L = m.chords.length;
  // drawn as SVG so the numbers sit exactly on their lines in saved pictures too (text centred on the line, white halo hides the line behind it)
  const Y = s => 6 + (s - 1) * 9;
  const lines = [1, 2, 3, 4, 5, 6].map(s => `<line x1="0" x2="100%" y1="${Y(s)}" y2="${Y(s)}" stroke="#9A9488" stroke-width="0.7"/>`).join('');
  const divs = L > 1 ? Array.from({
    length: L - 1
  }, (x, j) => {
    const p = (Math.ceil((j + 1) * n / L) / n * 100).toFixed(2);
    return `<line x1="${p}%" x2="${p}%" y1="0" y2="${Y(6) + 2}" stroke="#B8B0A2" stroke-width="1" stroke-dasharray="2 2"/>`;
  }).join('') : '';
  const nums = m.tab.notes.map(x => `<text x="${((x.i + 0.5) / n * 100).toFixed(2)}%" y="${Y(x.s)}" dy="0.35em" text-anchor="middle" font-family="Barlow, Arial, sans-serif" font-size="9" font-weight="600" fill="${tabOff(m, x) ? '#C62828' : '#222222'}" stroke="#ffffff" stroke-width="3" stroke-linejoin="round" paint-order="stroke">${esc(tabFret(m, x))}</text>`).join('');
  return `<div class="sm-top tabtop"><svg class="tabsvg" width="100%" height="${Y(6) + 6}" aria-hidden="true">${lines}${divs}${nums}</svg></div>`;
}

// in a bar with 2+ chords: which chord a tile tap replaces (-1: the whole bar)
export function rangeBars() {
  if (!S.sel || !S.selEnd) return null;
  const a = rowIndex(S.sel.row) * 4 + S.sel.mi,
    b = rowIndex(S.selEnd.row) * 4 + S.selEnd.mi;
  if (a < 0 || b < 0 || a === b) return null;
  const out = [];
  for (let k = Math.min(a, b); k <= Math.max(a, b); k++) {
    const r = S.song.rows[k >> 2];
    if (r && r.measures[k & 3]) out.push({
      r,
      mi: k & 3,
      m: r.measures[k & 3]
    });
  }
  return out;
}
// copy the anchor bar's stroke to every other bar in the range

// copy the anchor bar's stroke to every other bar in the range
export function syncRange() {
  const list = rangeBars();
  if (!list) return;
  const src = rowById(S.sel.row).measures[S.sel.mi];
  list.forEach(({
    m
  }) => {
    if (m === src) return;
    m.top = src.top;
    if (src.topColors) m.topColors = src.topColors.slice();else delete m.topColors;
    if (src.tops && m.chords.length === src.chords.length) {
      m.tops = src.tops.slice();
      if (src.topsColors) m.topsColors = clone(src.topsColors);else delete m.topsColors;
    } else {
      delete m.tops;
      delete m.topsColors;
    }
  });
} // -1: stroke for the whole bar; k: stroke above the k-th chord of the bar
// the k-th chord's own stroke, seen as if it were the bar's (top/topColors -> tops[k]/topsColors[k])
// the bar's whole stroke; writing one replaces any per-chord strokes in that bar

// -1: stroke for the whole bar; k: stroke above the k-th chord of the bar
// the k-th chord's own stroke, seen as if it were the bar's (top/topColors -> tops[k]/topsColors[k])
// the bar's whole stroke; writing one replaces any per-chord strokes in that bar
export function whole(m) {
  return new Proxy(m, {
    get(t, p) {
      return p === '__raw' ? t : t[p];
    },
    set(t, p, v) {
      t[p] = v;
      if (p === 'top' && v && t.tops) {
        delete t.tops;
        delete t.topsColors;
      }
      return true;
    },
    deleteProperty(t, p) {
      delete t[p];
      return true;
    }
  });
}
// switching 마디 전체 <-> 코드별 carries the written strokes over, in every bar with 2+ chords

// switching 마디 전체 <-> 코드별 carries the written strokes over, in every bar with 2+ chords
export function convertStrokes(mode) {
  let n = 0;
  S.song.rows.forEach(r => r.measures.forEach(m => {
    const k = m.chords.length;
    if (k < 2) return;
    if (mode === 'bar' && m.tops && m.tops.some(Boolean)) {
      const parts = [],
        cols = [];
      m.chords.forEach((c, j) => {
        const p = m.tops[j] || '';
        if (!p) return;
        const pc = (m.topsColors && m.topsColors[j] || []).slice();
        const len = Array.from(p).length;
        while (pc.length < len) pc.push('');
        if (parts.length) cols.push('');
        parts.push(p);
        cols.push(...pc.slice(0, len).map(x => x || ''));
      });
      m.top = parts.join(' ');
      if (cols.some(Boolean)) m.topColors = cols;else delete m.topColors;
      delete m.tops;
      delete m.topsColors;
      n++;
    } else if (mode === 'chord' && m.top && !(m.tops && m.tops.some(Boolean))) {
      const chars = Array.from(m.top),
        cs = m.topColors || [];
      const marks = [];
      chars.forEach((ch, i) => {
        if (!/[\s|]/.test(ch)) marks.push({
          ch: ch === '·' ? '-' : ch,
          c: cs[i] || ''
        });
      });
      const tops = [],
        tcs = [];
      if (marks.every(x => /[↓↑x\-]/.test(x.ch))) {
        const total = Math.max(marks.length, slotN(m));
        while (marks.length < total) marks.push({
          ch: '-',
          c: ''
        });
        for (let j = 0; j < k; j++) {
          const seg = marks.slice(Math.round(j * total / k), Math.round((j + 1) * total / k));
          let s = seg.map(x => x.ch).join('').replace(/-+$/, '');
          tops.push(s);
          const cc = seg.slice(0, Array.from(s).length).map(x => x.c);
          tcs.push(cc.some(Boolean) ? cc : null);
        }
      } else {
        const toks = m.top.split(/\s*,\s*|\s+/).filter(Boolean);
        for (let j = 0; j < k; j++) {
          tops.push(toks.slice(Math.round(j * toks.length / k), Math.round((j + 1) * toks.length / k)).join(' '));
          tcs.push(null);
        }
      }
      m.tops = tops;
      if (tcs.some(Boolean)) m.topsColors = tcs;else delete m.topsColors;
      m.top = '';
      delete m.topColors;
      n++;
    }
  }));
  return n;
}

export function part(m, k) {
  const arr = (key, fill) => {
    if (!Array.isArray(m[key])) m[key] = [];
    while (m[key].length < m.chords.length) m[key].push(fill);
    return m[key];
  };
  const tidy = () => {
    if (m.tops && !m.tops.some(Boolean)) {
      delete m.tops;
      delete m.topsColors;
    }
  };
  return new Proxy(m, {
    get(t, p) {
      if (p === '__raw') return t;
      if (p === 'top') return t.tops && t.tops[k] || '';
      if (p === 'topColors') return t.topsColors && t.topsColors[k] || undefined;
      if (p === 'n') return t.tN && t.tN[k] || undefined;
      return t[p];
    },
    set(t, p, v) {
      if (p === 'top') {
        arr('tops', '')[k] = v;
        if (v && t.top) {
          t.top = '';
          delete t.topColors;
        }
        tidy();
      } else if (p === 'topColors') {
        arr('topsColors', null)[k] = v;
      } else if (p === 'n') {
        arr('tN', 0)[k] = v;
      } else t[p] = v;
      return true;
    },
    deleteProperty(t, p) {
      if (p === 'top') {
        if (t.tops) t.tops[k] = '';
        tidy();
      } else if (p === 'topColors') {
        if (t.topsColors) t.topsColors[k] = null;
      } else if (p === 'n') {
        if (t.tN) t.tN[k] = 0;
      } else delete t[p];
      return true;
    }
  });
}

/* ---------------- selection & stamping ---------------- */

/** Runs once at start-up, in the same order the original single file ran its top-level code. */
export function init() {
  OPEN_PITCH = [40, 45, 50, 55, 59, 64];
  PC = {
    C: 0,
    D: 2,
    E: 4,
    F: 5,
    G: 7,
    A: 9,
    B: 11
  };
  ARP_RE = /(^|[\s,(])([1-6])-([1-6]+)/g;
  S.editVerse = 1;
  REST = '_rest';
  S.strokeAt = -1;
  S.fingerSel = null;
  tabOff = (m, x) => {
    if (x.f == null || x.f === 'x') return false;
    const num = String(x.f).replace(/^[\/\\]/, '');
    return num !== '' && num !== tabFret(m, Object.assign({}, x, {
      f: null
    }));
  };
  S.selEnd = null;
  S.rangeMode = false;
  S.chordAt = -1;
}
