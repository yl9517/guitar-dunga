// Pointer/keyboard/input events on the sheet.
import { S } from '../app/state.js';
import { lyricText, updRedo } from '../app/store.js';
import { toast } from '../app/ui.js';
import { autoColor } from '../core/constants.js';
import { $ } from '../core/helpers.js';
import { openVoicing } from './mutations.js';
import { cleanMemo, setRichH } from './rich-text.js';
import { deleteRow, moveSel } from './selection.js';
import { commitTyping, startTyping } from './typing.js';
import { LYK } from '../lyrics/lyric-editor.js';
import { rowById, rowIndex } from '../model/queries.js';
import { strokeType } from '../music/strokes.js';
import { renderPanel, setPtab } from '../panel/panel.js';
import { pasteStroke, renderSheet } from '../render/sheet.js';
import { refreshPicker, scheduleSave } from '../storage/persistence.js';

export let COARSE, pagesEl;

/** Runs once at start-up, in the same order the original single file ran its top-level code. */
export function init() {
  COARSE = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
  pagesEl = $('#pages');
  pagesEl.addEventListener('mousedown', e => {
    if (document.body.classList.contains('practice')) return;
    const t = e.target;
    if (t.closest('input')) return;
    const a = document.activeElement;
    const dg = t.closest('.dg');
    const sm = t.closest('.sm');
    if (!dg && !sm) return;
    e.preventDefault();
    if (a && a.isContentEditable) a.blur();
    if (S.typing) commitTyping();
    if (dg) {
      openVoicing(dg.dataset.vid);
      return;
    }
    const onTop = !!t.closest('.sm-top');
    if ((e.shiftKey || S.rangeMode) && S.sel) {
      S.selEnd = {
        row: sm.dataset.row,
        mi: +sm.dataset.mi
      };
      if (S.selEnd.row === S.sel.row && S.selEnd.mi === S.sel.mi) S.selEnd = null;
      S.typing = null;
      renderSheet();
      renderPanel();
      $('#desk').focus({
        preventScroll: true
      });
      return;
    }
    S.selEnd = null;
    const same = S.sel && S.sel.row === sm.dataset.row && S.sel.mi === +sm.dataset.mi;
    S.sel = {
      row: sm.dataset.row,
      mi: +sm.dataset.mi
    };
    if (!same) {
      S.half = 0;
      S.strokeAt = S.opts.strokeMode === 'chord' ? 0 : -1;
    }
    {
      const chEl = t.closest('.ch');
      const rawm = rowById(S.sel.row).measures[S.sel.mi];
      if (chEl && rawm.chords.length > 1 && chEl.dataset.j != null) {
        S.chordAt = +chEl.dataset.j;
        setPtab('chord');
      } else if (!same) S.chordAt = -1;
    }
    if (S.pasteMode && S.strokeClip) {
      S.typing = null;
      pasteStroke(false, true);
      $('#desk').focus({
        preventScroll: true
      });
      return;
    }
    if (onTop && !COARSE) {
      const raw = rowById(S.sel.row).measures[S.sel.mi];
      if (raw.chords.length > 1 && S.opts.strokeMode === 'chord') {
        const rc = sm.getBoundingClientRect();
        S.strokeAt = Math.min(raw.chords.length - 1, Math.max(0, Math.floor((e.clientX - rc.left) / rc.width * raw.chords.length)));
      }
      startTyping('top');
      renderPanel();
    } else if (same && e.detail >= 2) {
      startTyping('ch');
    } else {
      S.typing = null;
      renderSheet();
      renderPanel();
      $('#desk').focus({
        preventScroll: true
      });
    }
  });
  pagesEl.addEventListener('dblclick', e => {
    if (e.target.closest('.sm-ch') && S.sel && !S.typing) startTyping('ch');
  });
  pagesEl.addEventListener('focusin', e => {
    if (e.target.isContentEditable) S.ceBefore = JSON.stringify(S.song);
  });
  pagesEl.addEventListener('input', e => {
    const t = e.target;
    if (t.id === 'in-top') {
      const conv = strokeType(t.value);
      if (conv !== t.value) {
        const p = t.selectionStart;
        t.value = conv;
        try {
          t.setSelectionRange(p, p);
        } catch (er) {/* ignore */}
      }
      t.classList.toggle('arp', /\d/.test(t.value));
      return;
    }
    if (t.id === 'in-ch') return;
    if (t.dataset.lyric) {
      const r = rowById(t.dataset.lyric);
      if (r) {
        r.lyric = lyricText(t);
        setRichH(r, 'lyric', t);
      }
      scheduleSave();
    } else if (t.dataset.lyx) {
      const r = rowById(t.dataset.lyx);
      const key = t.dataset.k;
      if (r && LYK.includes(key)) {
        const v = lyricText(t);
        if (v) r[key] = v;else delete r[key];
        setRichH(r, key, t);
      }
      scheduleSave();
    } else if (t.dataset.lyric2) {
      const r = rowById(t.dataset.lyric2);
      if (r) {
        const v = lyricText(t);
        if (v) r.lyric2 = v;else delete r.lyric2;
      }
      scheduleSave();
    } else if (t.dataset.label) {
      const r = rowById(t.dataset.label);
      if (r) r.label = t.textContent.trim();
      scheduleSave();
    } else if (t.dataset.field === 'memo') {
      S.song.memo = t.innerText.replace(/ /g, ' ').replace(/\n+$/, '');
      S.song.memoHtml = cleanMemo(t);
      scheduleSave();
    } else if (t.dataset.field) {
      S.song[t.dataset.field] = t.textContent;
      scheduleSave();
      refreshPicker();
    }
  });
  pagesEl.addEventListener('keydown', e => {
    const t = e.target;
    if (t.id === 'in-ch' || t.id === 'in-top') {
      if (e.isComposing) return;
      if (e.key === 'Tab' || e.key === 'Enter') {
        e.preventDefault();
        const field = S.typing.field;
        commitTyping();
        const dir = e.shiftKey ? -1 : 1;
        const raw = rowById(S.sel.row).measures[S.sel.mi];
        if (field === 'top' && S.strokeAt >= 0 && raw.chords.length > 1 && S.strokeAt + dir >= 0 && S.strokeAt + dir < raw.chords.length) S.strokeAt += dir;else {
          moveSel(0, dir, true);
          if (field === 'top' && S.opts.strokeMode === 'chord') {
            const nm = rowById(S.sel.row).measures[S.sel.mi];
            S.strokeAt = dir < 0 && nm.chords.length > 1 ? nm.chords.length - 1 : 0;
          }
        }
        startTyping(field);
        renderPanel();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        commitTyping();
        renderSheet();
        renderPanel();
        $('#desk').focus({
          preventScroll: true
        });
      }
      return;
    }
    if (e.key === 'Enter' && !e.isComposing && (t.dataset.lyric || t.dataset.lyx || t.dataset.field === 'memo')) {
      e.preventDefault();
      e.stopPropagation();
      document.execCommand('insertLineBreak');
      return;
    }
    if ((e.key === 'Enter' || e.key === 'Escape') && t.isContentEditable) {
      e.preventDefault();
      e.stopPropagation();
      t.blur();
    }
  });
  pagesEl.addEventListener('focusout', e => {
    const t = e.target;
    if (t.id === 'in-ch' || t.id === 'in-top') {
      setTimeout(() => {
        if (S.rendering || !S.typing) return;
        const a = document.activeElement;
        if (a && (a.id === 'in-ch' || a.id === 'in-top')) return;
        commitTyping();
        renderSheet();
        renderPanel();
      }, 0);
      return;
    }
    if (t.isContentEditable) {
      if (t.dataset.label) {
        const r = rowById(t.dataset.label);
        if (r && r.label) r.color = autoColor(r.label);
      }
      if (t.dataset.lyric) {
        const r = rowById(t.dataset.lyric);
        if (r) r.lyric = lyricText(t);
        if (r && !r.lyric && !r.label && S.ceBefore) {
          let was = '';
          try {
            const old = JSON.parse(S.ceBefore).rows.find(x => x.id === r.id);
            was = old ? old.lyric : '';
          } catch (er) {
            was = '';
          }
          if (was) {
            const id = r.id;
            setTimeout(() => toast('가사가 빈 줄이에요', '줄 삭제', () => deleteRow(id)), 0);
          }
        }
        if (r && r.autoLine) {
          if (!r.lyric.trim() && S.pendingLyric !== r.id) S.song.rows.splice(rowIndex(r.id), 1);else if (r.lyric.trim()) delete r.autoLine;
        }
      }
      if (S.ceBefore && S.ceBefore !== JSON.stringify(S.song)) {
        S.history.push(S.ceBefore);
        $('#undo').disabled = false;
        S.future = [];
        updRedo();
        scheduleSave();
      }
      S.ceBefore = null;
      setTimeout(() => {
        renderSheet();
      }, 0);
    }
  });
  pagesEl.addEventListener('paste', e => {
    if (!e.target.isContentEditable) return;
    e.preventDefault();
    const text = (e.clipboardData && e.clipboardData.getData('text/plain') || '').replace(/\s*\n\s*/g, ' ');
    document.execCommand('insertText', false, text);
  });

  /* ---------------- section picker: ▾ beside a line's section name ---------------- */
  // pick a section written earlier (인트로, 프리코러스…): this line and new lines under it get its chords + strokes; lyrics stay as they are
}
