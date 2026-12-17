// Typing chords / strokes directly on the sheet.
import { S } from '../app/state.js';
import { snapshot } from '../app/store.js';
import { $ } from '../core/helpers.js';
import { resolveToken, selMeasure, tokenOf } from '../model/queries.js';
import { refit, syncRange } from '../music/arpeggio.js';
import { renderSheet } from '../render/sheet.js';
import { scheduleSave } from '../storage/persistence.js';

/* ---------------- inline typing ---------------- */
export function startTyping(field, init) {
  if (!S.sel) return;
  const m = selMeasure();
  S.typing = {
    field,
    text: init != null ? init : field === 'ch' ? m.chords.map(tokenOf).join(' ') : m.top,
    caret: null
  };
  S.typeSnap = false;
  renderSheet();
}

export function commitTyping() {
  if (!S.typing || !S.sel) {
    S.typing = null;
    return;
  }
  const m = selMeasure();
  const ic = $('#in-ch'),
    it = $('#in-top');
  if (S.typing.field === 'ch' && ic) {
    const toks = ic.value.split(/[\s,|]+/).filter(Boolean).slice(0, 4);
    const before = JSON.stringify(m.chords);
    if (!S.typeSnap) snapshot();
    const ids = toks.map(resolveToken).filter(Boolean).map(v => v.id);
    if (JSON.stringify(ids) !== before) {
      m.chords = ids;
      refit(m);
      scheduleSave();
    } else if (!S.typeSnap) {
      S.history.pop();
      $('#undo').disabled = !S.history.length;
    }
  }
  if (S.typing.field === 'top' && it && m.top !== it.value) {
    if (!S.typeSnap) snapshot();
    m.top = it.value;
    syncRange();
    scheduleSave();
  }
  S.typing = null;
}

/* ---------------- sheet rendering ---------------- */
// one printed line: a single 4-bar row, or (8-bar mode) two rows side by side
// a unit is one bar row plus the rows merged under it (same chords, only their lyrics shown)

export function init() {}
