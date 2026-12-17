// App state initial values, editor options, undo/redo history.
import { S } from './state.js';
import { toast } from './ui.js';
import { $ } from '../core/helpers.js';
import { rowById } from '../model/queries.js';
import { renderPanel } from '../panel/panel.js';
import { renderSheet } from '../render/sheet.js';
import { refreshPicker, scheduleSave } from '../storage/persistence.js';

export let lyricText;

export function saveOpts() {
  try {
    localStorage.setItem('chordmaker.opts', JSON.stringify(S.opts));
  } catch (e) {/* ignore */}
}

export function snapshot() {
  if (!S.song) return;
  S.history.push(JSON.stringify(S.song));
  if (S.history.length > 100) S.history.shift();
  $('#undo').disabled = false;
  S.future = [];
  updRedo();
}

export function updRedo() {
  const rb = $('#redo');
  if (rb) rb.disabled = !S.future.length;
}

export function redo() {
  if (!S.future.length || !S.song) return;
  S.typing = null;
  S.history.push(JSON.stringify(S.song));
  $('#undo').disabled = false;
  S.song = JSON.parse(S.future.pop());
  updRedo();
  if (S.sel && !rowById(S.sel.row)) S.sel = null;
  if (S.vSel && !S.song.voicings[S.vSel]) S.vSel = null;
  S.selEnd = null;
  renderSheet();
  renderPanel();
  refreshPicker();
  scheduleSave();
}

export function undo() {
  if (!S.history.length) return;
  S.typing = null;
  S.future.push(JSON.stringify(S.song));
  if (S.future.length > 100) S.future.shift();
  S.song = JSON.parse(S.history.pop());
  updRedo();
  S.selEnd = null;
  $('#undo').disabled = !S.history.length;
  if (S.sel && !rowById(S.sel.row)) S.sel = null;
  if (S.vSel && !S.song.voicings[S.vSel]) S.vSel = null;
  renderSheet();
  renderPanel();
  refreshPicker();
  scheduleSave();
  toast('되돌렸어요');
}

/* ---------------- chord diagram (SVG) ---------------- */
// horizontal: strings run left→right like TAB, 6th string at the bottom, nut on the left

/** Runs once at start-up, in the same order the original single file ran its top-level code. */
export function init() {
  S.db = null;
  S.downloads = null;
  S.songs = [];
  S.song = null;
  S.sel = null;
  S.typing = null;
  S.half = 0;
  S.opts = {
    advance: true,
    perBar: 1,
    autoRoot: true
  };
  S.tab = 'edit';
  S.vSel = null;
  S.fingerMode = 'dot';
  S.barrePending = null;
  S.armed = null;
  S.history = [];
  S.ceBefore = null;
  S.pendingLyric = null;
  lyricText = el => el.innerText.replace(/\u00a0/g, ' ').split('\n').map(l => l.trim()).filter(Boolean).join('\n');
  S.typeSnap = false;
  try {
    const o = JSON.parse(localStorage.getItem('chordmaker.opts') || 'null');
    if (o) {
      if (o.half && !o.perBar) o.perBar = 2;
      delete o.half;
      S.opts = Object.assign(S.opts, o);
    }
  } catch (e) {/* ignore */}
  S.future = [];
}
