// Section name dropdown (copy a section into an empty line).
import { S } from '../app/state.js';
import { snapshot, undo } from '../app/store.js';
import { toast } from '../app/ui.js';
import { SECTION_COLORS, autoColor } from '../core/constants.js';
import { clone, esc } from '../core/helpers.js';
import { changed } from './mutations.js';
import { pagesEl } from './sheet-events.js';
import { rowById, rowIndex } from '../model/queries.js';
import { emptyRow } from '../music/transpose.js';

export let secRange, SEC_NAMES;

export function closeSecPicker() {
  if (S.secPop) {
    S.secPop.remove();
    S.secPop = null;
    document.removeEventListener('mousedown', secOutside, true);
  }
}

export function secOutside(e) {
  if (S.secPop && !S.secPop.contains(e.target) && !e.target.closest('.sr-pick')) closeSecPicker();
}

export function openSecPicker(btn, rowId) {
  closeSecPicker();
  const row = rowById(rowId);
  if (!row) return;
  const seen = new Set(),
    list = [];
  S.song.rows.forEach((r, i) => {
    if (r.label && !seen.has(r.label) && r.id !== rowId) {
      seen.add(r.label);
      list.push({
        label: r.label,
        color: r.color,
        at: i
      });
    }
  });
  const names = SEC_NAMES.filter(n => !seen.has(n));
  const pop = document.createElement('div');
  pop.className = 'sec-pop';
  pop.setAttribute('role', 'menu');
  pop.innerHTML = (list.length ? `<p>${row.measures.some(m => m.chords.length || m.top) ? '앞에서 만든 섹션 이름 (이 줄 내용은 그대로)' : '앞에서 만든 섹션 가져오기 · 코드·스트로크까지'}</p>` + list.map((x, k) => `<button type="button" role="menuitem" data-k="${k}"><i style="background:${esc(x.color || '#222222')}"></i>${esc(x.label)}<span>${secRange(x.at)}줄</span></button>`).join('') : '') + `<p>이름만 붙이기</p><div class="sec-names">${names.map(n => `<button type="button" role="menuitem" data-name="${esc(n)}">${esc(n)}</button>`).join('')}</div>` + (row.label ? `<p>'${esc(row.label)}' 이름 색</p><div class="sec-colors">${SECTION_COLORS.map(c => `<button type="button" role="menuitem" data-color="${c.k}" class="${row.color === c.k ? 'on' : ''}" style="background:${c.k}" aria-label="이름 색 ${c.name}" title="${c.name}"></button>`).join('')}</div>` : '') + `<button type="button" role="menuitem" data-k="name">✎ 직접 적기</button>` + (row.label ? `<button type="button" role="menuitem" data-k="none">섹션 없음</button>` : '');
  document.body.appendChild(pop);
  const rc = btn.getBoundingClientRect();
  pop.style.left = Math.max(8, Math.min(rc.left, window.innerWidth - pop.offsetWidth - 8)) + 'px';
  pop.style.top = rc.bottom + 4 + window.scrollY + 'px';
  S.secPop = pop;
  pop.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    closeSecPicker();
    if (b.dataset.color) {
      snapshot();
      row.color = b.dataset.color;
      changed({
        panel: true
      });
      return;
    }
    if (b.dataset.name) {
      snapshot();
      row.label = b.dataset.name;
      row.color = autoColor(row.label);
      changed({
        panel: true
      });
      return;
    }
    if (b.dataset.k === 'none') {
      snapshot();
      row.label = '';
      changed({
        panel: true
      });
      return;
    }
    if (b.dataset.k === 'name') {
      const el = document.querySelector(`[data-label="${rowId}"]`);
      if (el) {
        el.contentEditable = 'true';
        el.focus();
        const s = window.getSelection();
        s.selectAllChildren(el);
        s.collapseToEnd();
      }
      return;
    }
    applySection(rowId, list[+b.dataset.k].at);
  });
  setTimeout(() => document.addEventListener('mousedown', secOutside, true), 0);
}

export function applySection(rowId, srcAt) {
  const i = rowIndex(rowId);
  if (i < 0) return;
  const n = secRange(srcAt);
  if (i >= srcAt && i < srcAt + n) {
    toast('같은 섹션 안에서는 가져올 수 없어요. 새 줄에서 골라 주세요.');
    return;
  }
  const target = S.song.rows[i];
  const filled = target.measures.some(m => m.chords.length || m.top || m.tops && m.tops.some(Boolean));
  if (filled) {
    // the line already has its own chords/strokes: keep them, only put the name on
    snapshot();
    target.label = S.song.rows[srcAt].label;
    target.color = S.song.rows[srcAt].color;
    S.sel = {
      row: target.id,
      mi: 0
    };
    S.selEnd = null;
    S.half = 0;
    changed({
      panel: true
    });
    toast('이미 코드가 있는 줄이라 이름만 바꿨어요. 내용을 가져오려면 빈 줄에서 골라 주세요.');
    return;
  }
  snapshot();
  const src = S.song.rows.slice(srcAt, srcAt + n).map(x => clone(x));
  target.label = src[0].label;
  target.color = src[0].color;
  target.measures = src[0].measures;
  const add = src.slice(1).map(x => {
    const c = emptyRow('');
    c.measures = x.measures;
    return c;
  });
  S.song.rows.splice(i + 1, 0, ...add);
  S.sel = {
    row: target.id,
    mi: 0
  };
  S.selEnd = null;
  S.half = 0;
  changed({
    panel: true
  });
  toast(`'${src[0].label}' ${n}줄을 가져왔어요. 가사는 비워 듀어요.`, '되돌리기', undo);
}

/** Runs once at start-up, in the same order the original single file ran its top-level code. */
export function init() {
  secRange = at => {
    let j = at + 1;
    while (j < S.song.rows.length && !S.song.rows[j].label) j++;
    return j - at;
  };
  S.secPop = null;
  SEC_NAMES = ['인트로', '벌스', '프리코러스', '코러스', '브릿지', '간주', '아웃트로'];
  pagesEl.addEventListener('click', e => {
    const b = e.target.closest('[data-pick]');
    if (!b || b.isContentEditable) return;
    e.preventDefault();
    e.stopPropagation();
    if (S.secPop) {
      closeSecPicker();
      return;
    }
    openSecPicker(b, b.dataset.pick);
  });
  window.addEventListener('resize', closeSecPicker);
  pagesEl.addEventListener('keydown', e => {
    const b = e.target.closest && e.target.closest('[data-pick]');
    if (b && !b.isContentEditable && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      openSecPicker(b, b.dataset.pick);
    }
  });

  /* ---------------- coloured memo ---------------- */
}
