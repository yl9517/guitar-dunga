// Shell UI: toasts, help dialog, add-line button, header buttons, practice mode.
import { S } from './state.js';
import { redo, snapshot, undo } from './store.js';
import { $ } from '../core/helpers.js';
import { select } from '../editor/selection.js';
import { commitTyping } from '../editor/typing.js';
import { emptyRow } from '../music/transpose.js';
import { fitZoom } from '../render/sheet.js';
import { scheduleSave } from '../storage/persistence.js';

/* ---------------- global ---------------- */
export function addRowEnd() {
  if (S.typing) commitTyping();
  snapshot();
  const nr = emptyRow(S.song.rows.length ? '' : '인트로');
  S.song.rows.push(nr);
  select(nr.id, 0);
  scheduleSave();
  $('#desk').focus({
    preventScroll: true
  });
}

export function openHelp() {
  S.helpReturn = document.activeElement;
  $('#help').hidden = false;
  $('#help .modal-card').focus({
    preventScroll: true
  });
  try {
    localStorage.setItem('chordmaker.seenHelp', '1');
  } catch (e) {/* ignore */}
}

export function closeHelp() {
  $('#help').hidden = true;
  if (S.helpReturn && S.helpReturn.focus) S.helpReturn.focus({
    preventScroll: true
  });else $('#desk').focus({
    preventScroll: true
  });
}

export function toast(msg, actLabel, act) {
  let t = $('.toast');
  if (!t) {
    t = document.createElement('div');
    t.className = 'toast';
    t.setAttribute('role', 'status');
    document.body.appendChild(t);
  }
  t.textContent = msg;
  t.hidden = false;
  if (actLabel) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'toast-act';
    b.textContent = actLabel;
    b.addEventListener('click', () => {
      t.hidden = true;
      act();
    });
    t.appendChild(b);
  }
  clearTimeout(S.toastTimer);
  S.toastTimer = setTimeout(() => {
    t.hidden = true;
  }, actLabel ? 5000 : 3000);
}
// the status line is hidden; only problems (and export progress) still reach you, as a toast

// the status line is hidden; only problems (and export progress) still reach you, as a toast
export function setStatus(s) {
  $('#status').textContent = s;
  if (/못했|않아요|가득|만드는 중|장 저장 중|저장했어요/.test(s)) toast(s);
}

/* ---------------- persistence ---------------- */

/** Runs once at start-up, in the same order the original single file ran its top-level code. */
export function init() {
  $('#add-row').addEventListener('click', addRowEnd);
  S.helpReturn = null;
  $('#help-open').addEventListener('click', openHelp);
  $('#help').addEventListener('click', e => {
    if (e.target.closest('[data-close]')) closeHelp();
  });
  $('#help').addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      closeHelp();
    }
  });
  $('#undo').addEventListener('click', undo);
  {
    // "다시 실행" next to undo; follows its visibility
    const u = $('#undo');
    const rb = document.createElement('button');
    rb.type = 'button';
    rb.id = 'redo';
    rb.className = u.className;
    rb.disabled = true;
    rb.hidden = u.hidden;
    rb.title = '다시 실행 (⌘/Ctrl+Shift+Z)';
    rb.setAttribute('aria-label', '다시 실행');
    const sv = u.querySelector('svg');
    if (sv) {
      rb.innerHTML = sv.outerHTML;
      rb.querySelector('svg').style.transform = 'scaleX(-1)';
    } else rb.textContent = '↻';
    u.after(rb);
    rb.addEventListener('click', redo);
    new MutationObserver(() => {
      rb.hidden = u.hidden;
    }).observe(u, {
      attributes: true,
      attributeFilter: ['hidden']
    });
  }
  window.addEventListener('resize', fitZoom);
  S.toastTimer = null;
}
