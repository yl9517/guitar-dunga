// Song mutations shared by panel and sheet (palette, voicings).
import { S } from '../app/state.js';
import { snapshot, undo } from '../app/store.js';
import { toast } from '../app/ui.js';
import { $ } from '../core/helpers.js';
import { resolveToken, useCount } from '../model/queries.js';
import { refit } from '../music/arpeggio.js';
import { applyEasy } from '../music/transpose.js';
import { renderPanel, setPtab, setTab } from '../panel/panel.js';
import { queueSheet } from '../render/sheet.js';
import { scheduleSave } from '../storage/persistence.js';

/* ---------------- mutations ---------------- */
export function changed(o) {
  o = o || {};
  if (o.sheet !== false) queueSheet();
  if (o.panel) renderPanel();
  scheduleSave();
}

export function addToPalette(text) {
  const toks = String(text || '').split(/[\s,|]+/).filter(Boolean);
  if (!toks.length) return;
  snapshot();
  let added = 0;
  toks.forEach(t => {
    const before = S.song.palette.length;
    resolveToken(t);
    if (S.song.palette.length > before) added++;
  });
  if (S.song.easy) applyEasy(true);
  if (!added) {
    S.history.pop();
    $('#undo').disabled = !S.history.length;
    toast('이미 팔레트에 있는 코드예요');
  }
  changed({
    panel: true
  });
  const i = $('#pal-add');
  if (i) {
    i.value = '';
    i.focus();
  }
}

export function editVoicing(s, f) {
  const v = S.song.voicings[S.vSel];
  if (!v) return;
  if (S.fingerMode === 'barre' && f !== 0 && !(v.barre && v.barre.fret === f && s >= v.barre.from && s <= v.barre.to) && (!S.barrePending || S.barrePending.f !== f)) {
    S.barrePending = {
      s,
      f
    };
    renderPanel();
    return;
  }
  if (S.fingerMode === 'finger' && f === 0) return;
  snapshot();
  delete v.blank;
  if (S.fingerMode === 'dot') {
    if (f === 0) {
      v.frets[s] = v.frets[s] === 0 ? -1 : 0;
      v.fingers[s] = 0;
    } else if (v.frets[s] === f) {
      v.frets[s] = 0;
      v.fingers[s] = 0;
    } else v.frets[s] = f;
  } else if (S.fingerMode === 'finger') {
    if (v.frets[s] !== f) v.frets[s] = f;
    if (!(v.barre && v.barre.fret === f && s >= v.barre.from && s <= v.barre.to)) v.fingers[s] = ((v.fingers[s] || 0) + 1) % 5;
  } else {
    const b = v.barre;
    if (b && b.fret === f && s >= b.from && s <= b.to) v.barre = null;else {
      const from = Math.min(S.barrePending.s, s),
        to = Math.max(S.barrePending.s, s);
      v.barre = {
        fret: f,
        from,
        to
      };
      for (let i = from; i <= to; i++) if (v.frets[i] < f) {
        v.frets[i] = f;
        v.fingers[i] = 1;
      }
    }
    S.barrePending = null;
  }
  changed({
    panel: true
  });
}
// trash icon: gone in one tap (also pulled out of any bar that used it); the toast offers undo

// trash icon: gone in one tap (also pulled out of any bar that used it); the toast offers undo
export function deleteVoicing(id) {
  const v = S.song.voicings[id];
  if (!v) return;
  snapshot();
  const n = useCount(id);
  S.song.rows.forEach(row => row.measures.forEach(x => {
    if (x.chords.includes(id)) {
      x.chords = x.chords.filter(c => c !== id);
      refit(x);
    }
  }));
  delete S.song.voicings[id];
  S.song.palette = S.song.palette.filter(c => c !== id);
  if (S.vSel === id) {
    S.vSel = null;
    S.barrePending = null;
  }
  S.armed = null;
  S.half = 0;
  changed({
    panel: true
  });
  toast(`${v.name} 운지를 지웠어요${n ? ` · 마디 ${n}곳에서도 뺐어요` : ''}`, '되돌리기', undo);
}

export function openVoicing(vid) {
  S.vSel = S.vSel === vid ? null : vid;
  S.barrePending = null;
  S.armed = null;
  if (S.vSel) setPtab('chord');
  if (S.tab !== 'edit') setTab('edit');else renderPanel();
  if (S.vSel) requestAnimationFrame(() => {
    const e = $('.vedit');
    if (e) e.scrollIntoView({
      block: 'nearest',
      behavior: 'smooth'
    });
  });
}

/* ---------------- sheet events ---------------- */
// touch screens: tapping a bar only selects it (no inline typing box, no tab jump); editing happens in the panel

export function init() {}
