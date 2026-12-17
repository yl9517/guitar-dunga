// Chord diagram SVG.
import { S } from '../app/state.js';
import { TONES } from '../core/constants.js';
import { esc } from '../core/helpers.js';

export let SMALL, INLINE, TILE, BIG;

/* ---------------- chord diagram (SVG) ---------------- */
// horizontal: strings run left→right like TAB, 6th string at the bottom, nut on the left
export function diagramH(v, o) {
  const base = v.base || 1,
    hasBase = base > 1;
  const sp = o.sx,
    fw = o.fy,
    dot = o.dot,
    mark = o.mark;
  const NF = Math.max(o.minFrets || 5, ...v.frets, v.barre ? v.barre.fret : 0);
  const left = mark + 6,
    top = (hasBase ? o.labSize + 1 : 0) + dot / 2 + 3;
  const W = left + NF * fw + dot / 2 + 3,
    H = top + 5 * sp + dot / 2 + 3;
  const X = f => left + f * fw,
    CX = f => left + (f - 0.5) * fw,
    Y = i => top + (5 - i) * sp;
  const ink = '#1A1A1A';
  let s = '';
  for (let i = 0; i < 6; i++) s += `<line x1="${X(0)}" y1="${Y(i)}" x2="${X(NF)}" y2="${Y(i)}" stroke="#444444" stroke-width="1"/>`;
  for (let f = 0; f <= NF; f++) s += `<line x1="${X(f)}" y1="${Y(5)}" x2="${X(f)}" y2="${Y(0)}" stroke="#444444" stroke-width="1"/>`;
  if (!hasBase) s += `<rect x="${X(0) - 3.5}" y="${Y(5) - 0.5}" width="4" height="${Y(0) - Y(5) + 1}" fill="${ink}"/>`;else s += `<text x="${CX(1)}" y="${top - dot / 2 - 1.5}" text-anchor="middle" font-family="Barlow, Arial, sans-serif" font-weight="700" font-size="${o.labSize}" fill="#C62828">${base}fr</text>`;
  v.frets.forEach((f, i) => {
    const cx = mark / 2 + 1,
      cy = Y(i),
      r = mark / 2 - 1;
    if (f === 0) s += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${ink}" stroke-width="1.3"/>`;
    if (f === -1) s += `<path d="M${cx - r} ${cy - r}L${cx + r} ${cy + r}M${cx + r} ${cy - r}L${cx - r} ${cy + r}" stroke="${ink}" stroke-width="1.3"/>`;
  });
  const b = v.barre;
  const tone = TONES[v.tone] || TONES[''];
  if (b) {
    const y1 = Y(b.to) - dot / 2,
      h = Y(b.from) - Y(b.to) + dot;
    s += `<rect x="${CX(b.fret) - dot / 2}" y="${y1}" width="${dot}" height="${h}" rx="${dot / 2}" fill="${ink}"/>`;
    if (o.fingers) s += `<text x="${CX(b.fret)}" y="${y1 + h / 2 + o.fs * 0.36}" text-anchor="middle" font-family="Barlow, Arial, sans-serif" font-weight="700" font-size="${o.fs}" fill="${tone.dot}">1</text>`;
  }
  v.frets.forEach((f, i) => {
    if (f <= 0) return;
    if (b && f === b.fret && i >= b.from && i <= b.to) return;
    s += `<circle cx="${CX(f)}" cy="${Y(i)}" r="${dot / 2}" fill="${ink}"/>`;
    if (o.fingers && v.fingers[i]) s += `<text x="${CX(f)}" y="${Y(i) + o.fs * 0.36}" text-anchor="middle" font-family="Barlow, Arial, sans-serif" font-weight="700" font-size="${o.fs}" fill="${tone.dot}">${v.fingers[i]}</text>`;
  });
  if (o.interactive) {
    if (S.barrePending) s += `<circle cx="${CX(S.barrePending.f)}" cy="${Y(S.barrePending.s)}" r="${dot / 2 + 3}" fill="none" stroke="#2F6FEB" stroke-width="2" stroke-dasharray="3 2"/>`;
    for (let i = 0; i < 6; i++) {
      s += `<rect class="hit" data-s="${i}" data-f="0" x="0" y="${Y(i) - sp / 2}" width="${left - 1}" height="${sp}" fill="transparent"><title>${6 - i}번 줄 개방/뮤트</title></rect>`;
      for (let f = 1; f <= 5; f++) s += `<rect class="hit" data-s="${i}" data-f="${f}" x="${X(f - 1)}" y="${Y(i) - sp / 2}" width="${fw}" height="${sp}" fill="transparent"><title>${6 - i}번 줄 ${base + f - 1}프렛</title></rect>`;
    }
  }
  const k = o.scale || 1;
  return `<svg viewBox="0 0 ${W} ${H}" width="${(W * k).toFixed(1)}" height="${(H * k).toFixed(1)}" role="img" aria-label="${esc(v.name)} 운지" xmlns="http://www.w3.org/2000/svg">${s}</svg>`;
}

export function diagram(v, o) {
  if (S.song && S.song.diagramDir === 'h') return diagramH(v, o);
  const base = v.base || 1,
    hasBase = base > 1;
  const sx = o.sx,
    fy = o.fy,
    dot = o.dot,
    mark = o.mark;
  const NF = Math.max(o.minFrets || 5, ...v.frets, v.barre ? v.barre.fret : 0);
  const labW = hasBase ? o.labSize * (base >= 10 ? 1.95 : 1.45) + 2 : 0;
  const padL = dot / 2 + 4 + labW,
    padR = dot / 2 + 4,
    top = mark + 6;
  const W = padL + padR + 5 * sx,
    H = top + NF * fy + dot / 2 + 2;
  const X = i => padL + i * sx,
    Y = f => top + f * fy,
    CY = f => top + (f - 0.5) * fy;
  const ink = '#1A1A1A';
  let s = '';
  for (let f = 0; f <= NF; f++) s += `<line x1="${X(0)}" y1="${Y(f)}" x2="${X(5)}" y2="${Y(f)}" stroke="#444444" stroke-width="1"/>`;
  for (let i = 0; i < 6; i++) s += `<line x1="${X(i)}" y1="${Y(0)}" x2="${X(i)}" y2="${Y(NF)}" stroke="#444444" stroke-width="1"/>`;
  if (!hasBase) s += `<rect x="${X(0) - 0.5}" y="${Y(0) - 3.5}" width="${X(5) - X(0) + 1}" height="4" fill="${ink}"/>`;else s += `<text x="${X(0) - dot / 2 - 2}" y="${CY(1) + o.labSize * 0.36}" text-anchor="end" font-family="Barlow, Arial, sans-serif" font-weight="700" font-size="${o.labSize}" fill="#C62828">${base}fr</text>`;
  v.frets.forEach((f, i) => {
    const cx = X(i),
      cy = mark / 2 + 1;
    if (f === 0) s += `<circle cx="${cx}" cy="${cy}" r="${mark / 2 - 1}" fill="none" stroke="${ink}" stroke-width="1.3"/>`;
    if (f === -1) {
      const r = mark / 2 - 1;
      s += `<path d="M${cx - r} ${cy - r}L${cx + r} ${cy + r}M${cx + r} ${cy - r}L${cx - r} ${cy + r}" stroke="${ink}" stroke-width="1.3"/>`;
    }
  });
  const b = v.barre;
  const tone = TONES[v.tone] || TONES[''];
  if (b) {
    const x1 = X(b.from) - dot / 2,
      w = X(b.to) - X(b.from) + dot;
    s += `<rect x="${x1}" y="${CY(b.fret) - dot / 2}" width="${w}" height="${dot}" rx="${dot / 2}" fill="${ink}"/>`;
    if (o.fingers) s += `<text x="${x1 + w / 2}" y="${CY(b.fret) + o.fs * 0.36}" text-anchor="middle" font-family="Barlow, Arial, sans-serif" font-weight="700" font-size="${o.fs}" fill="${tone.dot}">1</text>`;
  }
  v.frets.forEach((f, i) => {
    if (f <= 0) return;
    if (b && f === b.fret && i >= b.from && i <= b.to) return;
    s += `<circle cx="${X(i)}" cy="${CY(f)}" r="${dot / 2}" fill="${ink}"/>`;
    if (o.fingers && v.fingers[i]) s += `<text x="${X(i)}" y="${CY(f) + o.fs * 0.36}" text-anchor="middle" font-family="Barlow, Arial, sans-serif" font-weight="700" font-size="${o.fs}" fill="${tone.dot}">${v.fingers[i]}</text>`;
  });
  if (o.interactive) {
    if (S.barrePending) s += `<circle cx="${X(S.barrePending.s)}" cy="${CY(S.barrePending.f)}" r="${dot / 2 + 3}" fill="none" stroke="#2F6FEB" stroke-width="2" stroke-dasharray="3 2"/>`;
    for (let i = 0; i < 6; i++) {
      s += `<rect class="hit" data-s="${i}" data-f="0" x="${X(i) - sx / 2}" y="0" width="${sx}" height="${top - 1}" fill="transparent"><title>${6 - i}번 줄 개방/뮤트</title></rect>`;
      for (let f = 1; f <= 5; f++) s += `<rect class="hit" data-s="${i}" data-f="${f}" x="${X(i) - sx / 2}" y="${Y(f - 1)}" width="${sx}" height="${fy}" fill="transparent"><title>${6 - i}번 줄 ${base + f - 1}프렛</title></rect>`;
    }
  }
  const k = o.scale || 1;
  return `<svg viewBox="0 0 ${W} ${H}" width="${(W * k).toFixed(1)}" height="${(H * k).toFixed(1)}" role="img" aria-label="${esc(v.name)} 운지" xmlns="http://www.w3.org/2000/svg">${s}</svg>`;
}

export function toneChip(v, size) {
  const t = TONES[v.tone] || TONES[''];
  return `<span class="cname" style="background:${t.bg};color:${t.fg}${size ? ';font-size:' + size + 'px' : ''}">${esc(v.name)}</span>`;
}

/* ---------------- song queries ---------------- */

/** Runs once at start-up, in the same order the original single file ran its top-level code. */
export function init() {
  SMALL = {
    sx: 13,
    fy: 13,
    dot: 10,
    mark: 9,
    lab: 22,
    labSize: 11,
    fingers: false,
    fs: 0
  };
  INLINE = {
    sx: 8,
    fy: 9,
    dot: 7,
    mark: 6,
    lab: 16,
    labSize: 9,
    fingers: false,
    fs: 0,
    minFrets: 4
  };
  TILE = {
    sx: 10,
    fy: 10,
    dot: 8,
    mark: 7,
    lab: 17,
    labSize: 9,
    fingers: false,
    fs: 0
  };
  BIG = {
    sx: 36,
    fy: 38,
    dot: 27,
    mark: 18,
    lab: 40,
    labSize: 17,
    fingers: true,
    fs: 15,
    interactive: true
  };
}
