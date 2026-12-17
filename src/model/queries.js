// Read helpers over the song: rows, palette, voicing variants, chord tokens.
import { S } from '../app/state.js';
import { TONE_ORDER } from '../core/constants.js';
import { clone, fromTemplate, generateVoicing, normName, uid } from '../core/helpers.js';
import { REST, part, whole } from '../music/arpeggio.js';
import { blankVoicing } from '../music/transpose.js';

/* ---------------- song queries ---------------- */
export function rowById(id) {
  return S.song.rows.find(r => r.id === id);
}

export function rowIndex(id) {
  return S.song.rows.findIndex(r => r.id === id);
}

export function selMeasure() {
  const r = S.sel && rowById(S.sel.row);
  const m = r ? r.measures[S.sel.mi] : null;
  if (m && S.strokeAt >= 0 && m.chords.length > 1) return part(m, Math.min(S.strokeAt, m.chords.length - 1));
  return m ? whole(m) : m;
}

export function useCount(vid) {
  let n = 0;
  S.song.rows.forEach(r => r.measures.forEach(m => m.chords.forEach(c => {
    if (c === vid) n++;
  })));
  return n;
}

export function palette() {
  return S.song.palette.map(id => S.song.voicings[id]).filter(Boolean);
}

export function variantsOf(name) {
  return Object.values(S.song.voicings).filter(v => v.name === name).sort((a, b) => TONE_ORDER.indexOf(a.tone) - TONE_ORDER.indexOf(b.tone));
}

export function nextTone(name) {
  const used = variantsOf(name).map(v => v.tone);
  return TONE_ORDER.find(t => !used.includes(t)) ?? 'pink';
}

export function ensurePalette(v) {
  if (!S.song.palette.includes(v.id)) S.song.palette.push(v.id);
}

export function addVoicingAfter(v, afterId) {
  S.song.voicings[v.id] = v;
  const i = S.song.palette.indexOf(afterId);
  if (i >= 0) S.song.palette.splice(i + 1, 0, v.id);else S.song.palette.push(v.id);
}
// "C" -> the plain C; "C'" -> second C fingering, made on demand

// "C" -> the plain C; "C'" -> second C fingering, made on demand
export function resolveToken(tok) {
  if (String(tok).trim() === '_') return {
    id: REST
  };
  const m = /^(.*?)('*)$/.exec(tok.trim());
  const name = normName(m[1]);
  const k = m[2].length;
  if (!name) return null;
  let vs = variantsOf(name);
  if (!vs.length) {
    const v = fromTemplate(name) || generateVoicing(name) || blankVoicing(name);
    S.song.voicings[v.id] = v;
    ensurePalette(v);
    vs = [v];
  }
  while (vs.length <= k) {
    const v = clone(vs[0]);
    v.id = uid();
    v.tone = nextTone(name);
    delete v.blank;
    addVoicingAfter(v, vs[vs.length - 1].id);
    vs = variantsOf(name);
  }
  ensurePalette(vs[k]);
  return vs[k];
}

export function tokenOf(vid) {
  if (vid === REST) return '_';
  const v = S.song.voicings[vid];
  if (!v) return '';
  const k = variantsOf(v.name).findIndex(x => x.id === vid);
  return v.name + "'".repeat(Math.max(0, k));
}

/* ---------------- strokes ---------------- */
// 8 eighth-note slots when the text is plain stroke marks; null when it is free text (arpeggio etc.)

export function init() {}
