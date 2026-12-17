// Selecting bars, ranges, stamping chords, rows: copy/paste/delete.
import { S } from '../app/state.js';
import { snapshot, undo } from '../app/store.js';
import { toast } from '../app/ui.js';
import { $, clone } from '../core/helpers.js';
import { changed } from './mutations.js';
import { rowById, rowIndex, selMeasure } from '../model/queries.js';
import { rangeBars, refit } from '../music/arpeggio.js';
import { emptyRow } from '../music/transpose.js';
import { renderPanel } from '../panel/panel.js';
import { renderSheet } from '../render/sheet.js';
import { scheduleSave } from '../storage/persistence.js';

/* ---------------- selection & stamping ---------------- */
export function select(rowId, mi, keepHalf) {
  if (!S.sel || S.sel.row !== rowId || S.sel.mi !== mi) {
    S.strokeAt = S.opts.strokeMode === 'chord' ? 0 : -1;
    S.chordAt = -1;
    S.fingerSel = null;
  }
  S.selEnd = null;
  S.sel = rowId ? {
    row: rowId,
    mi
  } : null;
  if (!keepHalf) S.half = 0;
  S.typing = null;
  renderSheet();
  renderPanel();
  const el = $('.sm.sel');
  if (el) el.scrollIntoView({
    block: 'nearest',
    inline: 'nearest'
  });
}

export function moveSel(dr, dm, grow) {
  if (!S.sel) {
    if (S.song.rows[0]) select(S.song.rows[0].id, 0);
    return;
  }
  let ri = rowIndex(S.sel.row) + dr,
    mi = S.sel.mi + dm;
  if (mi > 3) {
    mi = 0;
    ri++;
  }
  if (mi < 0) {
    mi = 3;
    ri--;
  }
  if (ri < 0) {
    ri = 0;
    mi = 0;
  }
  const dir = (dr || dm) < 0 ? -1 : 1;
  while (ri >= 0 && ri < S.song.rows.length && S.hiddenRows.has(S.song.rows[ri].id)) ri += dir;
  if (ri < 0) {
    ri = 0;
    mi = 0;
  }
  if (ri >= S.song.rows.length) {
    if (!grow) {
      ri = S.song.rows.length - 1;
      mi = 3;
      while (ri > 0 && S.hiddenRows.has(S.song.rows[ri].id)) ri--;
    } else S.song.rows.push(emptyRow(''));
  }
  select(S.song.rows[ri].id, mi);
}

export function stamp(vid, append) {
  const m = selMeasure();
  if (!m) {
    toast('먼저 악보에서 마디를 눌러 고르세요');
    return;
  }
  if (!append && S.chordAt >= 0 && m.chords.length > 1 && S.chordAt < m.chords.length) {
    snapshot();
    m.chords[S.chordAt] = vid;
    refit(m);
    if (S.chordAt + 1 < m.chords.length) S.chordAt++;
    changed({
      panel: true
    });
    return;
  }
  const list = rangeBars();
  if (!append && list && (S.opts.perBar || 1) === 1) {
    snapshot();
    list.forEach(x => {
      x.m.chords = [vid];
      refit(x.m);
    });
    changed({
      panel: true
    });
    toast(`고른 ${list.length}마디에 넣었어요.`);
    return;
  }
  if (append) {
    if (m.chords.length >= 4) {
      toast('한 마디에는 코드를 4개까지 넣을 수 있어요');
      return;
    }
    snapshot();
    m.chords.push(vid);
    refit(m);
    S.half = m.chords.length;
    changed({
      panel: true
    });
    return;
  }
  snapshot();
  const n = Math.max(1, Math.min(4, S.opts.perBar || 1));
  if (n > 1) {
    m.chords = S.half === 0 ? [vid] : m.chords.slice(0, S.half).concat(vid);
    S.half++;
    if (S.half < n) {
      refit(m);
      changed({
        panel: true
      });
      return;
    }
    S.half = 0;
  } else {
    m.chords = [vid];
  }
  refit(m);
  scheduleSave();
  if (S.opts.advance) moveSel(0, 1, true);else {
    renderSheet();
    renderPanel();
  }
}

export function deleteSelRow() {
  if (S.sel) deleteRow(S.sel.row);
}
// stroke only (chords stay): the chosen bar, or every bar in the range

// stroke only (chords stay): the chosen bar, or every bar in the range
export function clearStroke() {
  const list = rangeBars();
  const targets = list ? list.map(x => x.m) : S.sel ? [rowById(S.sel.row).measures[S.sel.mi]] : [];
  if (!targets.some(m => m.top || m.tab || m.tops && m.tops.some(Boolean))) {
    toast('지울 스트로크가 없어요');
    return;
  }
  snapshot();
  targets.forEach(m => {
    m.top = '';
    delete m.topColors;
    delete m.tops;
    delete m.topsColors;
    delete m.tab;
  });
  S.fingerSel = null;
  changed({
    panel: true
  });
  toast(list ? `${list.length}마디 스트로크를 지웠어요. 코드는 그대로예요.` : '스트로크를 지웠어요. 코드는 그대로예요.', '되돌리기', undo);
}
// copy a line (4 bars) or a whole section, paste it under any line — chords, strokes, lyrics, section name

export function copyRows(section) {
  const r = S.sel && rowById(S.sel.row);
  if (!r) return;
  let i = rowIndex(r.id),
    j = i;
  if (section) {
    while (i > 0 && !S.song.rows[i].label) i--;
    j = i;
    while (j + 1 < S.song.rows.length && !S.song.rows[j + 1].label) j++;
  } else while (j + 1 < S.song.rows.length && S.hiddenRows.has(S.song.rows[j + 1].id)) j++;
  S.rowClip = S.song.rows.slice(i, j + 1).map(x => clone(x));
  renderPanel();
  toast(`${S.rowClip.length}줄을 복사했어요. 붙일 줄을 고르고 "이 줄에 붙여넣기"를 누르세요.`);
}

export function pasteRows() {
  if (!S.rowClip || !S.sel) return;
  snapshot();
  // overwrite from the chosen line down: chords + strokes only; that line's lyrics and section name stay
  const at = rowIndex(S.sel.row);
  S.rowClip.forEach((src, k) => {
    while (at + k >= S.song.rows.length) S.song.rows.push(emptyRow(''));
    S.song.rows[at + k].measures = src.measures.map(m => clone(m));
  });
  S.sel = {
    row: S.song.rows[at].id,
    mi: 0
  };
  S.half = 0;
  changed({
    panel: true
  });
  toast(`${S.rowClip.length}줄에 코드·스트로크를 붙여넣었어요. 가사는 그대로예요.`, '되돌리기', undo);
}
// copy any bars (the chosen range, or one bar) and paste them from the chosen bar on, across lines

export function copyBars() {
  const list = rangeBars() || (S.sel ? [{
    m: rowById(S.sel.row).measures[S.sel.mi]
  }] : null);
  if (!list) return;
  S.barClip = list.map(x => clone(x.m));
  renderPanel();
  toast(`${S.barClip.length}마디를 복사했어요. 붙일 첫 마디를 고르고 "여기부터 마디 붙여넣기"를 누르세요.`);
}

export function pasteBars() {
  if (!S.barClip || !S.sel) return;
  snapshot();
  let k = rowIndex(S.sel.row) * 4 + S.sel.mi;
  S.barClip.forEach(src => {
    while (k >> 2 >= S.song.rows.length) S.song.rows.push(emptyRow(''));
    S.song.rows[k >> 2].measures[k & 3] = clone(src);
    k++;
  });
  S.selEnd = null;
  changed({
    panel: true
  });
  toast(`${S.barClip.length}마디를 붙여넣었어요. 가사는 그대로예요.`, '되돌리기', undo);
}

export function deleteRow(id) {
  const r = rowById(id);
  if (!r) return;
  snapshot();
  const i = rowIndex(r.id);
  S.song.rows.splice(i, 1);
  if (!S.song.rows.length) S.song.rows.push(emptyRow('인트로'));
  const nr = S.song.rows[Math.min(i, S.song.rows.length - 1)];
  S.sel = {
    row: nr.id,
    mi: S.sel ? Math.min(S.sel.mi, 3) : 0
  };
  S.half = 0;
  changed({
    panel: true
  });
  toast('줄을 지웠어요', '되돌리기', undo);
}

export function clearMeasure() {
  const list = rangeBars();
  if (list) {
    snapshot();
    list.forEach(x => {
      x.m.chords = [];
    });
    S.half = 0;
    changed({
      panel: true
    });
    toast(`${list.length}마디를 비웠어요.`, '되돌리기', undo);
    return;
  }
  const m = selMeasure();
  if (!m || !m.chords.length) return;
  snapshot();
  m.chords = [];
  S.half = 0;
  changed({
    panel: true
  });
  toast('코드를 비웠어요.', '되돌리기', undo);
}

/* ---------------- inline typing ---------------- */

/** Runs once at start-up, in the same order the original single file ran its top-level code. */
export function init() {
  S.rowClip = null;
  S.barClip = null;
}
