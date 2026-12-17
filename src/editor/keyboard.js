// Global keyboard shortcuts.
import { S } from '../app/state.js';
import { redo, undo } from '../app/store.js';
import { openHelp } from '../app/ui.js';
import { $ } from '../core/helpers.js';
import { clearMeasure, clearStroke, deleteSelRow, moveSel, select, stamp } from './selection.js';
import { startTyping } from './typing.js';
import { palette } from '../model/queries.js';
import { REST } from '../music/arpeggio.js';
import { renderPanel } from '../panel/panel.js';
import { copyStroke, pasteStroke, renderSheet, setPasteMode } from '../render/sheet.js';

/** Runs once at start-up, in the same order the original single file ran its top-level code. */
export function init() {
  /* ---------------- keyboard on the sheet ---------------- */
  document.addEventListener('keydown', e => {
    if ((e.metaKey || e.ctrlKey) && (e.shiftKey && e.key.toLowerCase() === 'z' || !e.shiftKey && e.key.toLowerCase() === 'y')) {
      const a = document.activeElement;
      if (a && (a.isContentEditable || a.tagName === 'INPUT' || a.tagName === 'TEXTAREA')) return;
      e.preventDefault();
      redo();
      return;
    }
    if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === 'z') {
      const a = document.activeElement;
      if (a && (a.isContentEditable || a.tagName === 'INPUT' || a.tagName === 'TEXTAREA')) return;
      e.preventDefault();
      undo();
      return;
    }
    if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && (e.key.toLowerCase() === 'c' || e.key.toLowerCase() === 'v') && S.view === 'edit' && S.sel) {
      const a = document.activeElement;
      const typingNow = a && (a.isContentEditable || a.tagName === 'INPUT' || a.tagName === 'TEXTAREA');
      if (!typingNow && !window.getSelection().toString()) {
        e.preventDefault();
        if (e.key.toLowerCase() === 'c') copyStroke();else pasteStroke(false);
        return;
      }
    }
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (!$('#help').hidden || !$('#bulk').hidden) return;
    if (e.key === 'Escape' && (S.selEnd || S.rangeMode)) {
      e.preventDefault();
      S.selEnd = null;
      S.rangeMode = false;
      renderSheet();
      renderPanel();
      return;
    }
    if (e.key === 'Escape' && S.pasteMode) {
      e.preventDefault();
      setPasteMode(false);
      return;
    }
    const a = document.activeElement;
    if (a && (a.isContentEditable || a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT')) return;
    if (e.key === '?') {
      e.preventDefault();
      openHelp();
      return;
    }
    if (!S.song || S.view !== 'edit') return;
    const isBtn = a && a.tagName === 'BUTTON';
    const k = e.key;
    if (!S.sel) {
      if (/^Arrow/.test(k)) {
        e.preventDefault();
        moveSel(0, 0);
      }
      return;
    }
    if (k === 'ArrowRight' || k === 'Tab' && !e.shiftKey && !isBtn) {
      e.preventDefault();
      moveSel(0, 1, k === 'Tab');
    } else if (k === 'ArrowLeft' || k === 'Tab' && e.shiftKey && !isBtn) {
      e.preventDefault();
      moveSel(0, -1);
    } else if (k === 'ArrowDown') {
      e.preventDefault();
      moveSel(1, 0);
    } else if (k === 'ArrowUp') {
      e.preventDefault();
      moveSel(-1, 0);
    } else if (/^Digit[1-9]$/.test(e.code) || /^[1-9]$/.test(k)) {
      const idx = /^Digit/.test(e.code) ? +e.code.slice(5) : +k;
      const v = palette()[idx - 1];
      if (v) {
        e.preventDefault();
        stamp(v.id, e.shiftKey);
      }
    } else if ((k === 'Backspace' || k === 'Delete') && e.shiftKey) {
      e.preventDefault();
      deleteSelRow();
    } else if (k === 'Backspace' || k === 'Delete') {
      e.preventDefault();
      if (S.ptab === 'stroke') clearStroke();else clearMeasure();
    } else if (k === ' ' && !isBtn) {
      e.preventDefault();
      moveSel(0, 1, true);
    } else if (e.code === 'Digit0' || k === '0') {
      e.preventDefault();
      stamp(REST, e.shiftKey);
    } else if (k === 'Enter' && !isBtn) {
      e.preventDefault();
      startTyping('ch');
    } else if (/^[a-gA-G]$/.test(k)) {
      e.preventDefault();
      startTyping('ch', k.toUpperCase());
    } else if (k === 'Escape') {
      select(null);
    }
  });

  /* ---------------- panel events ---------------- */
}
