// Lyric editor dialog (cells per line, colours) and text import/export format.
import { S } from '../app/state.js';
import { snapshot } from '../app/store.js';
import { toast } from '../app/ui.js';
import { $, esc, normName } from '../core/helpers.js';
import { changed } from '../editor/mutations.js';
import { MEMO_COLORS } from '../editor/rich-text.js';
import { commitTyping } from '../editor/typing.js';
import { resolveToken, rowById, rowIndex, tokenOf } from '../model/queries.js';
import { refit } from '../music/arpeggio.js';
import { strokeType } from '../music/strokes.js';
import { emptyRow } from '../music/transpose.js';
import { fitZoom, renderSheet, sameBars } from '../render/sheet.js';

export let CHORD_RE, isChord, BULK_HELP, LYK, lyN, rowLyrics, rowN, lyTotal, rowStart, rowOf;

export function stripPipes(x) {
  return x.trim().replace(/^\|/, '').replace(/\|$/, '');
}

export function parseText(text) {
  const rows = [];
  let label = '',
    tops = null,
    last = null,
    chordSrc = null;
  rows.repeated = false;
  const mk = () => {
    const r = emptyRow(label);
    label = '';
    r.measures.forEach(m => {
      m.toks = [];
    });
    if (tops) {
      tops.slice(0, 4).forEach((t, i) => {
        r.measures[i].top = t;
      });
      tops = null;
    }
    rows.push(r);
    return r;
  };
  const pushBars = bars => {
    let first = null;
    for (let i = 0; i < bars.length; i += 4) {
      const r = mk();
      bars.slice(i, i + 4).forEach((toks, j) => {
        r.measures[j].toks = toks;
      });
      if (!first) first = r;
    }
    last = first;
    chordSrc = first;
  };
  String(text || '').replace(/\r/g, '').split('\n').forEach(raw => {
    const line = raw.trim();
    if (!line) return;
    let mm;
    if (mm = /^\[([^\]]+)\]$/.exec(line)) {
      label = mm[1].trim();
      last = null;
      chordSrc = null;
      return;
    }
    if (line[0] === '>') {
      tops = stripPipes(line.slice(1)).split('|').map(x => strokeType(x.trim()));
      return;
    }
    if (line.includes('|')) {
      pushBars(stripPipes(line).split('|').map(seg => seg.trim().split(/\s+/).filter(Boolean).map(x => x === '_' ? '_' : normName(x)).filter(x => x === '_' || isChord(x))));
      return;
    }
    if (last && !last.lyric) last.lyric = line;else if (chordSrc && !label) {
      const r = mk();
      r.lyric = line;
      r.measures = chordSrc.measures.map(m => ({
        top: m.top,
        chords: [],
        toks: m.toks.slice()
      }));
      rows.repeated = true;
      last = r;
    } else {
      const r = mk();
      r.lyric = line;
      last = r;
      chordSrc = null;
    }
  });
  return rows;
}

export function songToText() {
  const out = [];
  const lyr = r => {
    const a = rowLyrics(r, rowN(r));
    while (a.length > 1 && !a[a.length - 1]) a.pop();
    return a.join(' // ');
  };
  S.song.rows.forEach((r, i) => {
    if (S.song.mergeRepeats && i > 0 && !r.label && sameBars(S.song.rows[i - 1], r)) {
      out.push(lyr(r));
      return;
    }
    if (r.label) {
      if (out.length) out.push('');
      out.push('[' + r.label + ']');
    }
    const tt = m => m.top || (m.tops || []).filter(Boolean).join(' ');
    let lastTop = -1;
    r.measures.forEach((m, i) => {
      if (tt(m)) lastTop = i;
    });
    if (lastTop >= 0) out.push('> ' + r.measures.slice(0, lastTop + 1).map(tt).join(' | '));
    out.push('| ' + r.measures.map(m => m.chords.map(tokenOf).join(' ')).join(' | ') + ' |');
    if (lyr(r).replace(/[\s/]/g, '')) out.push(lyr(r));
  });
  return out.join('\n');
}

export function bulkStart() {
  const r = S.sel && rowById(S.sel.row);
  return r ? rowIndex(r.id) : 0;
}

export function bulkSummary() {
  const t = $('#bulk-text').value;
  const el = $('#bulk-sum');
  if (S.bulkMode === 'all') {
    const rows = parseText(t);
    const names = new Set();
    let lyr = 0;
    rows.forEach(r => {
      if (r.lyric) lyr++;
      r.measures.forEach(m => m.toks.forEach(x => names.add(x)));
    });
    el.textContent = rows.length ? `적용하면 악보가 ${rows.length}줄로 바뀌어요 · 코드 ${names.size}종류 · 가사 ${lyr}줄` : '적을 내용이 없어요';
  } else {
    let changedN = 0;
    S.lyNs.forEach((N, i) => {
      const r = S.song.rows[i],
        cs = S.lyFlat.slice(rowStart(i), rowStart(i) + N);
      if (!r) {
        if (cs.some(x => x && x.trim())) changedN++;
        return;
      }
      if (rowN(r) !== N || cs.some((x, c) => x !== rowLyrics(r, N)[c])) changedN++;
    });
    el.textContent = changedN ? `${changedN}줄을 고쳤어요. 저장하면 악보에 반영돼요.` : '고칠 칸을 눌러 바로 수정하세요.';
  }
}
// lyric editor: cells in reading order — one per sheet row, or 2 / 4 per row when lyrics follow the bars

export function setRowN(row, b) {
  const a = rowN(row),
    t = rowLyrics(row, a);
  const slots = ['', '', '', ''];
  t.forEach((x, i) => {
    slots[i * 4 / a] = x;
  });
  LYK.forEach(k => {
    if (k !== 'lyric') delete row[k];
  });
  for (let j = 0; j < b; j++) {
    const s = slots.slice(j * 4 / b, (j + 1) * 4 / b).filter(Boolean).join(' ');
    if (j === 0) row.lyric = s;else if (s) row[LYK[j]] = s;
  }
  if (b === lyN()) delete row.lyN;else row.lyN = b;
}

// regroup one line's cells into bN cells, keeping its words in place (other lines don't move)
export function lyRegroup(i, bN) {
  const a = S.lyNs[i],
    s0 = rowStart(i);
  const slots = ['', '', '', ''];
  S.lyFlat.slice(s0, s0 + a).forEach((x, j) => {
    slots[j * 4 / a] = x;
  });
  const nt = Array.from({
    length: bN
  }, (x, j) => slots.slice(j * 4 / bN, (j + 1) * 4 / bN).filter(y => y && y.trim()).join(' '));
  const c0 = S.lyClr[s0] || '';
  S.lyFlat.splice(s0, a, ...nt);
  S.lyClr.splice(s0, a, ...nt.map(() => c0));
  S.lyNs[i] = bN;
} // lyClr: each cell's colour ('' = black, 'mixed' = coloured on the sheet in parts)

// lyClr: each cell's colour ('' = black, 'mixed' = coloured on the sheet in parts)
export function wholeColor(r, k) {
  const h = r && r[k + 'H'];
  if (!h) return '';
  const t = document.createElement('template');
  t.innerHTML = h;
  const all = t.content.textContent.replace(/\s/g, '');
  if (all !== String(r[k] || '').replace(/\s/g, '')) return '';
  const spans = [...t.content.querySelectorAll('span[style]')].filter(s => s.style.color);
  const cols = new Set(spans.map(s => s.style.color));
  const inSpan = spans.filter(s => !s.parentElement || !s.parentElement.closest('span[style]')).reduce((n, s) => n + s.textContent.replace(/\s/g, '').length, 0);
  return cols.size === 1 && inSpan === all.length ? spans[0].style.color : spans.length ? 'mixed' : '';
}

export function lyList() {
  let ly = $('#bulk-ly');
  if (!ly) {
    ly = document.createElement('div');
    ly.id = 'bulk-ly';
    ly.setAttribute('aria-label', '줄별 가사');
    $('#bulk-text').after(ly);
    ly.addEventListener('input', e => {
      const t = e.target;
      if (!t.classList.contains('ly-in')) return;
      S.lyFlat[+t.dataset.k] = t.value;
      lySize(t);
      bulkSummary();
    });
    ly.addEventListener('mousedown', e => {
      if (e.target.closest('[data-lc]')) e.preventDefault();
    });
    ly.addEventListener('focusin', e => {
      const t = e.target;
      if (!t.classList.contains('ly-in')) return;
      S.lyAt = +t.dataset.k;
      ly.querySelectorAll('[data-lc]').forEach(x => x.classList.toggle('on', (S.lyClr[S.lyAt] || '#222222') === x.dataset.lc));
      ly.querySelectorAll('.ly-row.cur').forEach(x => x.classList.remove('cur'));
      t.closest('.ly-row').classList.add('cur');
    });
    ly.addEventListener('keydown', e => {
      const t = e.target;
      if (!t.classList.contains('ly-in') || e.isComposing) return;
      const k = +t.dataset.k,
        {
          i,
          c
        } = rowOf(k);
      const go = (j, atStart) => {
        e.preventDefault();
        if (j < 0) return;
        if (j >= S.lyFlat.length) {
          lyPad(j + 1);
          renderLyList(j);
        } else lyFocus(j, atStart ? 0 : null);
      };
      const pos = t.selectionStart,
        end = t.selectionEnd;
      if (e.key === 'Enter' && !e.shiftKey && !e.metaKey && !e.ctrlKey) {
        if (pos === end && pos > 0 && pos < t.value.length) {
          // Enter in the middle splits the cell there; everything after moves down one cell
          e.preventDefault();
          S.lyFlat[k] = t.value.slice(0, pos).replace(/\s+$/, '');
          S.lyFlat.splice(k + 1, 0, t.value.slice(pos).replace(/^\s+/, ''));
          S.lyClr.splice(k + 1, 0, S.lyClr[k] || '');
          lyPad(S.lyFlat.length);
          renderLyList(k + 1, 0);
          bulkSummary();
        } else go(k + 1, true);
      } else if (e.key === 'Backspace' && pos === 0 && end === 0 && k > 0) {
        // ⌫ at the very start joins this cell onto the one before; everything after moves up one cell
        e.preventDefault();
        const prev = (S.lyFlat[k - 1] || '').replace(/\s+$/, ''),
          cur = (S.lyFlat[k] || '').trim();
        S.lyFlat[k - 1] = prev && cur ? prev + ' ' + cur : prev || cur;
        S.lyFlat.splice(k, 1);
        S.lyFlat.push('');
        S.lyClr.splice(k, 1);
        S.lyClr.push('');
        renderLyList(k - 1, prev.length + (prev && cur ? 1 : 0));
        bulkSummary();
      } else if (e.key === 'ArrowDown' && pos === end && end === t.value.length && i + 1 < S.lyNs.length) go(rowStart(i + 1) + Math.min(c, S.lyNs[i + 1] - 1), true);else if (e.key === 'ArrowUp' && pos === 0 && end === 0 && i > 0) go(rowStart(i - 1) + Math.min(c, S.lyNs[i - 1] - 1));
    });
    ly.addEventListener('paste', e => {
      const t = e.target;
      if (!t.classList.contains('ly-in')) return;
      const txt = e.clipboardData && e.clipboardData.getData('text') || '';
      if (!txt.includes('\n')) return;
      e.preventDefault();
      const lines = txt.replace(/\r/g, '').replace(/\n+$/, '').split('\n').map(x => x.trim());
      const k = +t.dataset.k;
      lyPad(k + lines.length);
      lines.forEach((ln, j) => {
        S.lyFlat[k + j] = ln;
      });
      renderLyList(k + lines.length - 1);
      bulkSummary();
      toast(`가사 ${lines.length}줄을 차례로 채웠어요.`);
    });
    ly.addEventListener('click', e => {
      if (e.target.closest('#ly-clear')) {
        S.lyFlat = S.lyFlat.map(() => '');
        renderLyList(0);
        bulkSummary();
        toast('칸을 모두 비웠어요. "가사 저장"을 눌러야 악보에 반영돼요.');
        return;
      }
      const la = e.target.closest('[data-lyall]');
      if (la) {
        // every line at once (전체 칸)
        const nN = +la.dataset.lyall,
          ri = rowOf(S.lyAt).i;
        for (let i = 0; i < S.lyNs.length; i++) if (S.lyNs[i] !== nN) lyRegroup(i, nN);
        S.lyAllN = nN;
        renderLyList(rowStart(ri));
        bulkSummary();
        return;
      }
      const lc = e.target.closest('[data-lc]');
      if (lc) {
        // colour the whole cell you're in (여/남 파트)
        lyPad(0);
        S.lyClr[S.lyAt] = lc.dataset.lc === '#222222' ? '' : lc.dataset.lc;
        renderLyList(S.lyAt);
        bulkSummary();
        return;
      }
      const cy = e.target.closest('[data-lycycle]');
      if (cy) {
        // this line only: 1 → 2 → 4 cells; its words are regrouped, other lines don't move
        const i = +cy.dataset.lycycle,
          a = S.lyNs[i],
          bN = a === 1 ? 2 : a === 2 ? 4 : 1,
          s0 = rowStart(i);
        const slots = ['', '', '', ''];
        S.lyFlat.slice(s0, s0 + a).forEach((x, j) => {
          slots[j * 4 / a] = x;
        });
        const nt = Array.from({
          length: bN
        }, (x, j) => slots.slice(j * 4 / bN, (j + 1) * 4 / bN).filter(y => y && y.trim()).join(' '));
        const c0 = S.lyClr[s0] || '';
        S.lyFlat.splice(s0, a, ...nt);
        S.lyClr.splice(s0, a, ...nt.map(() => c0));
        S.lyNs[i] = bN;
        renderLyList(s0);
        bulkSummary();
        return;
      }
      const b = e.target.closest('[data-ly]');
      if (!b) return;
      const i = +b.dataset.i;
      const k = rowOf(S.lyAt).i === i ? S.lyAt : rowStart(i);
      if (b.dataset.ly === 'down') {
        S.lyFlat.splice(k, 0, '');
        S.lyClr.splice(k, 0, '');
        lyPad(S.lyFlat.length);
      } else {
        // ↑ = this cell joins the one before it (nothing is thrown away), the rest move up one
        const t = (S.lyFlat[k] || '').trim();
        if (t && k > 0) S.lyFlat[k - 1] = [S.lyFlat[k - 1], t].filter(x => x && x.trim()).join(' ');
        S.lyFlat.splice(k, 1);
        S.lyFlat.push('');
        S.lyClr.splice(k, 1);
        S.lyClr.push('');
      }
      renderLyList(k);
      bulkSummary();
    });
  }
  return ly;
}

export function lyPad(n) {
  while (S.lyNs.length < S.song.rows.length || lyTotal() < Math.max(n || 0, S.lyFlat.length)) S.lyNs.push(lyN());
  while (S.lyFlat.length < lyTotal()) S.lyFlat.push('');
  while (S.lyClr.length < S.lyFlat.length) S.lyClr.push('');
}

export function lySize(t) {
  t.style.height = 'auto';
  t.style.height = t.scrollHeight + 'px';
}

export function lyFocus(k, caret) {
  const t = $(`#bulk-ly .ly-in[data-k="${k}"]`);
  if (!t) return;
  t.focus({
    preventScroll: false
  });
  const p = caret == null ? t.value.length : caret;
  try {
    t.setSelectionRange(p, p);
  } catch (er) {/* ignore */}
  t.scrollIntoView({
    block: 'nearest'
  });
}

export function renderLyList(focusK, caret) {
  const ly = lyList();
  lyPad(0);
  const barCh = m => m ? m.chords.map(id => S.song.voicings[id] ? S.song.voicings[id].name : '').filter(Boolean).join(' ') : '';
  const curC = S.lyClr[S.lyAt] || '';
  const allSame = S.lyNs.length && S.lyNs.every(x => x === S.lyNs[0]) ? S.lyNs[0] : 0;
  let html = `<div class="ly-all" role="group" aria-label="전체 가사 칸"><span>전체</span>${[1, 2, 4].map(n => `<button type="button" data-lyall="${n}" class="${allSame === n ? 'on' : ''}">${n === 1 ? '4마디에 한 줄' : n === 2 ? '2마디에 한 줄' : '마디마다'}</button>`).join('')}<span class="ly-all-h">줄마다는 줄 번호 버튼</span></div>` + `<div class="ly-colors" role="group" aria-label="고른 칸 글자색"><span>고른 칸 색</span>${MEMO_COLORS.map(([c, n]) => `<button type="button" data-lc="${c}" style="--c:${c}" class="${(curC || '#222222') === c ? 'on' : ''}" title="${n}" aria-label="글자색 ${n}"></button>`).join('')}</div>`;
  for (let i = 0; i < S.lyNs.length; i++) {
    const N = S.lyNs[i],
      s0 = rowStart(i);
    const r = S.song.rows[i];
    const head = r && r.label ? `<div class="ly-head" style="color:${esc(r.color || '#222222')}">${esc(r.label)}</div>` : '';
    const ch = r ? r.measures.map(m => barCh(m) || '·').join(' | ') : '새 줄';
    const cells = Array.from({
      length: N
    }, (x, c) => {
      const k = s0 + c;
      const ph = N === 1 ? '가사 없음' : N === 2 ? c ? '뒤 2마디' : '앞 2마디' : r && barCh(r.measures[c]) || `${c + 1}마디`;
      return `<textarea class="ly-in${N > 1 ? ' sm' : ''}" rows="1" data-k="${k}"${S.lyClr[k] && S.lyClr[k] !== 'mixed' ? ` style="color:${esc(S.lyClr[k])}"` : ''}${S.lyClr[k] === 'mixed' ? ' title="악보에서 여러 색으로 칠한 칸"' : ''} placeholder="${esc(ph)}" spellcheck="false" aria-label="${i + 1}번째 줄${N > 1 ? ' ' + (c + 1) + '번째 칸' : ''} 가사">${esc(S.lyFlat[k])}</textarea>`;
    }).join('');
    html += `${head}<div class="ly-row"><button type="button" class="ly-nb" data-lycycle="${i}" title="이 줄 가사 칸 수 바꾸기 (1→2→4칸)" aria-label="${i + 1}번째 줄, 가사 칸 ${N}개. 눌러서 바꾸기"><b>${i + 1}</b>${N}칸</button>${N < 4 ? `<span class="ly-ch" title="${esc(ch)}">${esc(ch)}</span>` : ''}<div class="ly-cells" style="--n:${N}">${cells}</div>
        <button type="button" class="ly-b" data-ly="down" data-i="${i}" title="이 줄부터 가사를 한 칸씩 아래로 밀기" aria-label="${i + 1}번째 줄부터 아래로 밀기">↓</button>
        <button type="button" class="ly-b" data-ly="up" data-i="${i}" title="이 칸 가사를 앞 칸에 붙이고 아래 가사를 한 칸씩 올리기" aria-label="${i + 1}번째 줄 빼고 위로 당기기">↑</button></div>`;
  }
  ly.innerHTML = html;
  ly.querySelectorAll('.ly-in').forEach(lySize);
  if (focusK != null) requestAnimationFrame(() => lyFocus(focusK, caret));
}

export function setBulkMode(mode) {
  S.bulkMode = mode;
  document.querySelectorAll('[data-bmode]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.bmode === mode)));
  const ta = $('#bulk-text'),
    ly = lyList();
  if (mode === 'all') {
    S.bulkOrig = songToText();
    ta.value = S.bulkOrig;
    ta.placeholder = '[인트로]\n| Am | G | F | C |';
    ta.style.display = '';
    ly.style.display = 'none';
  } else {
    ta.style.display = 'none';
    ly.style.display = '';
    S.lyNs = S.song.rows.map(rowN);
    S.lyFlat = S.song.rows.flatMap(r => rowLyrics(r, rowN(r)));
    S.lyAt = rowStart(bulkStart());
    S.lyClr = S.song.rows.flatMap(r => LYK.slice(0, rowN(r)).map(k => wholeColor(r, k)));
    S.lyAllN = 0;
  }
  $('#bulk-help').innerHTML = BULK_HELP[mode];
  // lyric editor: only the lyrics — no help column, no status line; "가사 초기화" sits bottom-left by 취소 / 가사 저장
  const lyricMode = mode === 'lyric';
  $('#bulk-help').style.display = lyricMode ? 'none' : '';
  $('#bulk-sum').style.display = lyricMode ? 'none' : '';
  const grid = $('#bulk .bulk-grid');
  if (grid) grid.style.gridTemplateColumns = lyricMode ? 'minmax(0, 1fr)' : '';
  let lc = $('#ly-clear-foot');
  if (!lc) {
    lc = document.createElement('button');
    lc.type = 'button';
    lc.id = 'ly-clear-foot';
    lc.className = 'btn ly-clear-foot';
    lc.textContent = '가사 초기화';
    const foot = $('#bulk .modal-foot');
    foot.insertBefore(lc, foot.firstChild);
    lc.addEventListener('click', () => {
      S.lyFlat = S.lyFlat.map(() => '');
      S.lyClr = S.lyClr.map(() => '');
      renderLyList(0);
      bulkSummary();
      toast('칸을 모두 비웠어요. "가사 저장"을 눌러야 악보에 반영돼요.');
    });
  }
  lc.style.display = lyricMode ? '' : 'none';
  $('#bulk-apply').textContent = mode === 'all' ? '악보에 적용' : '가사 저장';
  if (mode === 'all') {
    bulkSummary();
    ta.focus();
    ta.setSelectionRange(0, 0);
    ta.scrollTop = 0;
  } else {
    renderLyList(rowStart(bulkStart()));
    bulkSummary();
  }
}

export function openBulk(mode) {
  if (!S.song) return;
  if (S.typing) commitTyping();
  S.bulkReturn = document.activeElement;
  $('#bulk').hidden = false;
  const sg = $('#bulk .seg');
  if (sg) sg.style.display = 'none';
  $('#bulk-title').textContent = mode === 'lyric' ? '가사 편집' : '한번에 넣기 · 코드와 가사를 글로';
  setBulkMode(mode || 'all');
}

export function closeBulk() {
  $('#bulk').hidden = true;
  if (S.bulkReturn && S.bulkReturn.focus) S.bulkReturn.focus({
    preventScroll: true
  });else $('#desk').focus({
    preventScroll: true
  });
}

export function applyBulk() {
  const t = $('#bulk-text').value;
  if (S.bulkMode === 'all') {
    if (t === S.bulkOrig) {
      closeBulk();
      return;
    }
    const rows = parseText(t);
    if (!rows.length) {
      toast('적을 내용이 없어요');
      return;
    }
    snapshot();
    rows.forEach(r => r.measures.forEach(m => {
      m.chords = m.toks.map(resolveToken).filter(Boolean).map(v => v.id);
      delete m.toks;
      refit(m);
    }));
    rows.forEach(r => {
      const parts = (r.lyric || '').split(' // ');
      if (parts.length > 1) parts.slice(0, 4).forEach((p, j) => {
        if (j === 0) r.lyric = p.trim();else if (p.trim()) r[LYK[j]] = p.trim();
      });
    });
    S.song.rows = rows;
    S.sel = {
      row: rows[0].id,
      mi: 0
    };
    S.half = 0;
    closeBulk();
    changed({
      panel: true
    });
    toast('악보에 반영했어요. 마음에 안 들면 되돌리기를 누르세요.');
  } else {
    const clean = x => String(x || '').split('\n').map(s => s.trim()).join('\n').replace(/^\n+|\n+$/g, '');
    const cellsOf = i => S.lyFlat.slice(rowStart(i), rowStart(i) + S.lyNs[i]);
    let n = S.lyNs.length;
    while (n > S.song.rows.length && cellsOf(n - 1).every(x => !clean(x))) n--;
    const diff = Array.from({
      length: n
    }, (x, i) => i).some(i => {
      const r = S.song.rows[i];
      if (!r) return true;
      return rowN(r) !== S.lyNs[i] || cellsOf(i).some((x, c) => clean(x) !== rowLyrics(r, S.lyNs[i])[c]) || cellsOf(i).some((x, c) => (S.lyClr[rowStart(i) + c] || '') !== wholeColor(r, LYK[c]));
    });
    if (!diff && !(S.lyAllN && S.lyAllN !== lyN())) {
      closeBulk();
      return;
    }
    snapshot();
    // "전체" also becomes the song's default for new lines
    if (S.lyAllN) {
      if (S.lyAllN === 1) delete S.song.lyricMode;else S.song.lyricMode = S.lyAllN === 4 ? 'bar' : 'half';
    }
    for (let i = 0; i < n; i++) {
      while (i >= S.song.rows.length) S.song.rows.push(emptyRow(''));
      const r = S.song.rows[i],
        N = S.lyNs[i],
        cs = cellsOf(i);
      LYK.forEach((key, c) => {
        const v = clean(cs[c]);
        if (c === 0) r.lyric = v;else if (c < N && v) r[key] = v;else delete r[key];
      });
      if (N === lyN()) delete r.lyN;else r.lyN = N;
      LYK.forEach((key, c) => {
        if (c >= N) {
          delete r[key + 'H'];
          return;
        }
        const col = S.lyClr[rowStart(i) + c] || '';
        if (col === 'mixed') return; // coloured in parts on the sheet: kept as long as the words still match
        const v = r[key] || '';
        if (col && v) r[key + 'H'] = `<span style="color:${col}">${esc(v).replace(/\n/g, '<br>')}</span>`;else delete r[key + 'H'];
      });
    }
    closeBulk();
    changed({
      panel: true
    });
    toast('가사를 저장했어요. 마음에 안 들면 되돌리기를 누르세요.');
  }
}

/** Runs once at start-up, in the same order the original single file ran its top-level code. */
export function init() {
  CHORD_RE = /^[A-G][#b]?(?:maj|min|dim|aug|sus|add|m|M|\+|°|ø|\d|#|b|\(|\))*(?:\/[A-G][#b]?)?'*$/;
  isChord = t => CHORD_RE.test(t);
  S.bulkMode = 'all';
  S.bulkReturn = null;
  S.bulkOrig = '';
  BULK_HELP = {
    all: `<pre>[벌스1]
> d-du-udu
| Am | G | F C | C |
이 밤이 지나면 새로운 아침이 올 거야</pre>
      <dl>
        <dt>[ ]</dt><dd>섹션 이름. 다음 줄부터 그 섹션이에요</dd>
        <dt>|</dt><dd>마디 나누기. 한 칸에 <b>F C</b>처럼 여러 개(최대 4개)</dd>
        <dt>&gt;</dt><dd>바로 아래 마디들의 스트로크. <b>d</b>=↓ <b>u</b>=↑, 마디마다 <b>|</b>로 나눠요</dd>
        <dt>C'</dt><dd>같은 코드의 두 번째 운지</dd>
        <dt>그 외</dt><dd>가사. 바로 위 코드 줄 밑에 붙고, 여러 줄이면 줄마다 같은 코드 줄이 생겨요</dd>
      </dl>
      <p>규칙은 이 다섯 가지뿐이에요. 마디(<b>|</b>)가 있는 줄은 4마디가 넘으면 다음 줄로 이어져요.</p>`,
    lyric: `<dl>
        <dt>붙여넣기</dt><dd>인터넷 가사를 그대로 붙여넣으면 한 줄씩 칸에 차례로 들어가요</dd>
        <dt>칸 수</dt><dd>줄 번호 버튼(<b>1칸/2칸/4칸</b>)을 누르면 그 줄만 바뀌어요. 4칸 = 마디마다</dd>
        <dt>Enter</dt><dd>글자 중간에서 누르면 거기서 칸을 나눠요. 끝에서 누르면 다음 칸으로</dd>
        <dt>⌫</dt><dd>칸 맨 앞에서 누르면 앞 칸과 합쳐져요</dd>
        <dt>↓ ↑</dt><dd>밀렸을 때: ↓ 빈 칸 끼우기, ↑ 앞 칸에 붙이기</dd>
      </dl>
      <p>나누고 합치면 뒤 가사는 한 칸씩 따라 움직여요. 저장을 눌러야 악보에 반영돼요.</p>`
  };
  LYK = ['lyric', 'lyricB', 'lyricC', 'lyricD'];
  lyN = () => S.song.lyricMode === 'bar' ? 4 : S.song.lyricMode === 'half' ? 2 : 1;
  rowLyrics = (r, N) => LYK.slice(0, N).map(k => r && r[k] || '');
  rowN = r => r && [1, 2, 4].includes(r.lyN) ? r.lyN : lyN();
  S.lyFlat = [];
  S.lyNs = [];
  S.lyAt = 0;
  S.lyClr = [];
  S.lyAllN = 0;
  lyTotal = () => S.lyNs.reduce((a, b) => a + b, 0);
  rowStart = i => {
    let s = 0;
    for (let j = 0; j < i; j++) s += S.lyNs[j] || 1;
    return s;
  };
  rowOf = k => {
    let s = 0;
    for (let i = 0; i < S.lyNs.length; i++) {
      if (k < s + S.lyNs[i]) return {
        i,
        c: k - s
      };
      s += S.lyNs[i];
    }
    return {
      i: Math.max(0, S.lyNs.length - 1),
      c: 0
    };
  };
  $('#bulk-open').addEventListener('click', () => openBulk('all'));
  {
    // separate "가사" button beside "한번에 넣기"; it follows that button's visibility
    const bo = $('#bulk-open');
    const lb = document.createElement('button');
    lb.type = 'button';
    lb.id = 'lyric-open';
    lb.className = bo.className;
    lb.textContent = '가사';
    lb.title = '가사 편집';
    lb.hidden = bo.hidden;
    bo.before(lb);
    lb.addEventListener('click', () => openBulk('lyric'));
    new MutationObserver(() => {
      lb.hidden = bo.hidden;
    }).observe(bo, {
      attributes: true,
      attributeFilter: ['hidden']
    });
    // 연습 모드: sheet only, big, optional auto-scroll; tap the sheet to play/pause
    const pb = document.createElement('button');
    pb.type = 'button';
    pb.id = 'practice-open';
    pb.className = bo.className;
    pb.textContent = '연습';
    pb.title = '연습 모드';
    pb.hidden = bo.hidden;
    lb.after(pb);
    new MutationObserver(() => {
      pb.hidden = bo.hidden;
    }).observe(bo, {
      attributes: true,
      attributeFilter: ['hidden']
    });
    const bar = document.createElement('div');
    bar.id = 'practice-bar';
    bar.className = 'practice-bar';
    bar.hidden = true;
    bar.setAttribute('role', 'toolbar');
    bar.setAttribute('aria-label', '연습 모드');
    bar.innerHTML = '<button type="button" data-pr="play">▶ 자동 스크롤</button><button type="button" data-pr="slower" aria-label="느리게">−</button><span id="pr-speed">3</span><button type="button" data-pr="faster" aria-label="빠르게">＋</button><button type="button" data-pr="top">맨 위로</button><button type="button" data-pr="exit" class="pr-exit">연습 끝내기</button>';
    document.body.appendChild(bar);
    let prSpeed = 3,
      prOn = false,
      prLast = 0,
      wake = null;
    try {
      prSpeed = Math.min(10, Math.max(1, +localStorage.getItem('chordmaker.prSpeed') || 3));
    } catch (e) {/* ignore */}
    $('#pr-speed').textContent = prSpeed;
    const scroller = () => {
      const d = $('#desk');
      return d && d.scrollHeight > d.clientHeight + 4 ? d : document.scrollingElement || document.documentElement;
    };
    const step = ts => {
      if (!prOn) return;
      const el = scroller();
      const dt = prLast ? Math.min(80, ts - prLast) : 16;
      prLast = ts;
      el.scrollTop += prSpeed * 7 * dt / 1000;
      if (el.scrollTop + el.clientHeight >= el.scrollHeight - 1) {
        setPlay(false);
        return;
      }
      requestAnimationFrame(step);
    };
    function setPlay(on) {
      prOn = on;
      prLast = 0;
      bar.querySelector('[data-pr="play"]').textContent = on ? '❚❚ 멈추기' : '▶ 자동 스크롤';
      if (on) requestAnimationFrame(step);
    }
    async function enterPractice() {
      if (S.typing) commitTyping();
      document.body.classList.add('practice');
      bar.hidden = false;
      renderSheet();
      requestAnimationFrame(fitZoom);
      try {
        if (navigator.wakeLock) wake = await navigator.wakeLock.request('screen');
      } catch (e) {
        wake = null;
      }
    }
    function exitPractice() {
      setPlay(false);
      document.body.classList.remove('practice');
      bar.hidden = true;
      requestAnimationFrame(fitZoom);
      try {
        if (wake) wake.release();
      } catch (e) {/* ignore */}
      wake = null;
    }
    pb.addEventListener('click', enterPractice);
    bar.addEventListener('click', e => {
      const b = e.target.closest('[data-pr]');
      if (!b) return;
      const k = b.dataset.pr;
      if (k === 'play') setPlay(!prOn);else if (k === 'slower' || k === 'faster') {
        prSpeed = Math.min(10, Math.max(1, prSpeed + (k === 'faster' ? 1 : -1)));
        $('#pr-speed').textContent = prSpeed;
        try {
          localStorage.setItem('chordmaker.prSpeed', prSpeed);
        } catch (er) {/* ignore */}
      } else if (k === 'top') {
        scroller().scrollTop = 0;
      } else if (k === 'exit') exitPractice();
    });
    $('#desk').addEventListener('click', () => {
      if (document.body.classList.contains('practice')) setPlay(!prOn);
    });
    document.addEventListener('keydown', e => {
      if (!document.body.classList.contains('practice')) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        exitPractice();
      } else if (e.key === ' ') {
        e.preventDefault();
        e.stopImmediatePropagation();
        setPlay(!prOn);
      }
    }, true);
  }
  $('#bulk').addEventListener('click', e => {
    if (e.target.closest('[data-bclose]')) {
      closeBulk();
      return;
    }
    const m = e.target.closest('[data-bmode]');
    if (m && m.dataset.bmode !== S.bulkMode) setBulkMode(m.dataset.bmode);
  });
  $('#bulk-apply').addEventListener('click', applyBulk);
  S.bulkTimer = null;
  $('#bulk-text').addEventListener('input', () => {
    clearTimeout(S.bulkTimer);
    S.bulkTimer = setTimeout(bulkSummary, 150);
  });
  $('#bulk').addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      closeBulk();
    } else if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      applyBulk();
    }
  });

  /* ---------------- views: library ↔ editor ---------------- */
}
