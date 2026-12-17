// Coloured memo and lyric text (colour toolbar).
import { S } from '../app/state.js';
import { lyricText } from '../app/store.js';
import { esc } from '../core/helpers.js';
import { pagesEl } from './sheet-events.js';
import { rowById } from '../model/queries.js';
import { scheduleSave } from '../storage/persistence.js';

export let MEMO_COLORS, isRich, memoBar;

// keep only text, line breaks and colour spans
export function cleanMemo(root) {
  const walk = n => {
    if (n.nodeType === 3) return esc(n.nodeValue.replace(/ /g, ' '));
    if (n.nodeType !== 1) return '';
    const tag = n.tagName;
    if (tag === 'BR') return '<br>';
    let inner = [...n.childNodes].map(walk).join('');
    const col = (n.style && n.style.color || tag === 'FONT' && n.getAttribute('color') || '').trim();
    if (col && /^(#[0-9a-f]{3,8}|rgba?\([\d.,\s%]+\))$/i.test(col)) inner = `<span style="color:${col}">${inner}</span>`;
    if ((tag === 'DIV' || tag === 'P') && n.previousSibling) inner = '<br>' + inner;
    return inner;
  };
  return [...root.childNodes].map(walk).join('').replace(/(<br>)+$/, '');
}
// lyrics can be coloured too (여/남 파트): the coloured version is kept beside the plain text as <key>H

// lyrics can be coloured too (여/남 파트): the coloured version is kept beside the plain text as <key>H
export function setRichH(r, k, el) {
  const h = cleanMemo(el);
  if (/<span style/.test(h)) r[k + 'H'] = h;else delete r[k + 'H'];
}

export function lyHTML(r, k) {
  const plain = String(r[k] || '');
  const h = r[k + 'H'];
  if (h) {
    const t = document.createElement('template');
    t.innerHTML = h;
    // only if it still says the same thing (the lyric editor changes the plain text only)
    if (t.content.textContent.replace(/\s/g, '') === plain.replace(/\s/g, '')) return cleanMemo(t.content);
  }
  return esc(plain);
}

export function saveRich(el) {
  if (el.classList.contains('memo')) {
    S.song.memo = el.innerText.replace(/ /g, ' ').replace(/\n+$/, '');
    S.song.memoHtml = cleanMemo(el);
  } else {
    const r = rowById(el.dataset.lyric || el.dataset.lyx);
    if (!r) return;
    const k = el.dataset.lyric ? 'lyric' : el.dataset.k;
    const v = lyricText(el);
    if (v || k === 'lyric') r[k] = v;else delete r[k];
    setRichH(r, k, el);
  }
  scheduleSave();
}

export function memoOut() {
  if (S.song.memoHtml == null) return esc(S.song.memo || '');
  const t = document.createElement('template');
  t.innerHTML = S.song.memoHtml;
  return cleanMemo(t.content);
}

export function placeMemoBar(el) {
  const r = el.getBoundingClientRect();
  memoBar.hidden = false;
  memoBar.style.left = Math.max(8, Math.min(r.left, window.innerWidth - memoBar.offsetWidth - 8)) + 'px';
  memoBar.style.top = r.bottom + 6 + 'px';
}

/** Runs once at start-up, in the same order the original single file ran its top-level code. */
export function init() {
  MEMO_COLORS = [['#222222', '검정'], ['#C62828', '빨강'], ['#1D4ED8', '파랑'], ['#15803D', '초록'], ['#E0A800', '노랑'], ['#8A8A8A', '회색']];
  S.barTarget = null;
  isRich = el => !!(el && el.classList && (el.classList.contains('memo') || el.classList.contains('sr-lyric') && (el.dataset.lyric || el.dataset.lyx)));
  memoBar = document.createElement('div');
  memoBar.className = 'memo-bar';
  memoBar.hidden = true;
  memoBar.setAttribute('role', 'toolbar');
  memoBar.setAttribute('aria-label', '메모 글자색');
  memoBar.innerHTML = MEMO_COLORS.map(([c, n]) => `<button type="button" data-mc="${c}" style="--c:${c}" title="${n}" aria-label="글자색 ${n}"></button>`).join('') + '<span class="sep"></span>' + ['↓', '↑', 'x'].map(s => `<button type="button" class="sym" data-ms="${s}" aria-label="${s} 넣기">${s}</button>`).join('');
  document.body.appendChild(memoBar);
  memoBar.addEventListener('mousedown', e => e.preventDefault());
  memoBar.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    const el = S.barTarget && document.body.contains(S.barTarget) ? S.barTarget : document.querySelector('.seq.memo');
    if (!el) return;
    if (document.activeElement !== el) el.focus();
    if (b.dataset.mc) {
      document.execCommand('styleWithCSS', false, true);
      document.execCommand('foreColor', false, b.dataset.mc);
    } else document.execCommand('insertText', false, b.dataset.ms);
    saveRich(el);
  });
  pagesEl.addEventListener('focusin', e => {
    if (!isRich(e.target)) return;
    S.barTarget = e.target;
    memoBar.classList.toggle('lyric-mode', !e.target.classList.contains('memo'));
    placeMemoBar(e.target);
  });
  pagesEl.addEventListener('focusout', e => {
    if (!isRich(e.target)) return;
    setTimeout(() => {
      if (!isRich(document.activeElement)) memoBar.hidden = true;
    }, 150);
  });
  window.addEventListener('scroll', () => {
    const a = document.activeElement;
    if (!memoBar.hidden && isRich(a)) placeMemoBar(a);
  }, true);

  /* ---------------- keyboard on the sheet ---------------- */
}
