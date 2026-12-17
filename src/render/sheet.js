// Sheet layout: lines, bars, lyrics, pagination, auto-fit of text.
import { S } from '../app/state.js';
import { snapshot } from '../app/store.js';
import { toast } from '../app/ui.js';
import { TONES } from '../core/constants.js';
import { $, clone, esc } from '../core/helpers.js';
import { lyHTML, memoOut } from '../editor/rich-text.js';
import { moveSel } from '../editor/selection.js';
import { LYK, rowLyrics, rowN } from '../lyrics/lyric-editor.js';
import { palette, rowById, rowIndex, selMeasure } from '../model/queries.js';
import { REST, part, rangeBars, refit, tabHTML, whole } from '../music/arpeggio.js';
import { renderPanel } from '../panel/panel.js';
import { INLINE, SMALL, diagram, toneChip } from './diagram.js';
import { scheduleSave } from '../storage/persistence.js';

export let sameBars, ASIDE_STEPS, PAINT, PAINT_C;

export function buildUnits() {
  const units = [];
  S.song.rows.forEach(r => {
    const u = units[units.length - 1];
    if (S.song.mergeRepeats && u && !r.label && sameBars(u.main, r)) u.rows.push(r);else units.push({
      main: r,
      rows: [r]
    });
  });
  S.hiddenRows = new Set();
  units.forEach(u => u.rows.slice(1).forEach(r => S.hiddenRows.add(r.id)));
  S.lastUnits = units.filter(u => u.rows.length > 1).map(u => u.rows.map(r => r.id));
  return units;
}
// an edit to the shown bar row is copied to the rows merged under it

// an edit to the shown bar row is copied to the rows merged under it
export function syncMerged() {
  if (!S.song.mergeRepeats) return;
  S.lastUnits.forEach(ids => {
    const main = rowById(ids[0]);
    if (!main) return;
    const at = rowIndex(ids[0]);
    if (!ids.every((id, k) => S.song.rows[at + k] && S.song.rows[at + k].id === id)) return;
    ids.slice(1).forEach(id => {
      const r = rowById(id);
      if (r && !r.label) r.measures = main.measures.map(m => clone(m));
    });
  });
}

export function mergeableCount() {
  let n = 0;
  for (let i = 1; i < S.song.rows.length; i++) if (!S.song.rows[i].label && sameBars(S.song.rows[i - 1], S.song.rows[i])) n++;
  return n;
}

export function lineHTML(units) {
  const rs = units.map(u => u.main);
  const r0 = rs[0];
  const nb = S.song.barsPerLine === 8 ? 8 : 4;
  const selRow = S.sel && units.some(u => u.rows.some(r => r.id === S.sel.row));
  const rl = rangeBars();
  const rangeKeys = rl ? new Set(rl.map(x => x.r.id + ':' + x.mi)) : null;
  const has2 = false;
  const hasTab = rs.some(r => r.measures.some(m => m.tab && m.tab.notes && m.tab.notes.length));
  const hasTop = has2 || hasTab || rs.some(r => r.measures.some(m => m.top || m.tops && m.tops.some(Boolean)));
  let bi = 0;
  const barCell = (r, m, mi) => {
    const isSel = S.sel && S.sel.row === r.id && S.sel.mi === mi;
    const arp = /\d/.test(m.top) ? ' arp' : '';
    const t = isSel && S.typing;
    const typingTop = t && S.typing.field === 'top';
    const inTop = typingTop ? `<input class="in-top${/\d/.test(S.typing.text) ? ' arp' : ''}${S.editVerse === 2 ? ' v2' : ''}" id="in-top"${S.strokeAt >= 0 && m.chords.length > 1 ? ` style="margin-left:${(Math.min(S.strokeAt, m.chords.length - 1) / m.chords.length * 100).toFixed(2)}%;width:${(100 / m.chords.length).toFixed(2)}%"` : ''} value="${esc(S.typing.text)}" autocomplete="off" spellcheck="false" placeholder="↓-↓↑-↑↓↑" aria-label="스트로크">` : '';
    const nCh = m.chords.length;
    const split = nCh > 1 && m.tops && m.tops.some(Boolean);
    const top1 = m.tab && m.tab.notes && m.tab.notes.length ? tabHTML(m) : typingTop && S.editVerse !== 2 ? inTop : split ? `<div class="sm-top split">${m.chords.map((c, j) => {
      const pm = part(m, j);
      return `<span class="tp${/\d/.test(pm.top) ? ' arp' : ''}${isSel && S.strokeAt === j ? ' on' : ''}" style="left:${j ? j / nCh * 100 + '%' : '0'};width:${100 / nCh}%">${topHTML(pm)}</span>`;
    }).join('')}</div>` : !m.top && m.tops && m.tops.some(Boolean) ? (() => {
      const pm = part(m, m.tops.findIndex(Boolean));
      return `<div class="sm-top${/\d/.test(pm.top) ? ' arp' : ''}">${topHTML(pm)}</div>`;
    })() : `<div class="sm-top${arp}">${topHTML(m)}</div>`;
    const top2 = '';
    const top = top1 + top2;
    let inner;
    if (t && S.typing.field === 'ch') {
      inner = `<input class="in-ch" id="in-ch" value="${esc(S.typing.text)}" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Am G" aria-label="${mi + 1}마디 코드">`;
    } else {
      const n = m.chords.length;
      inner = m.chords.map((vid, j) => {
        const v = S.song.voicings[vid];
        if (!v) return vid === REST ? `<span class="ch rest${n >= 2 ? ' n' + n : ''}${isSel && S.chordAt === j ? ' pick' : ''}" data-j="${j}" style="left:${n > 1 && j > 0 ? j / n * 100 + '%' : '2px'}" title="쉼 (빈 자리)">쉼</span>` : '';
        const tn = TONES[v.tone] || TONES[''];
        const left = n > 1 && j > 0 ? j / n * 100 + '%' : '2px';
        return `<span class="ch${n >= 2 ? ' n' + n : ''}${isSel && S.chordAt === j && n > 1 ? ' pick' : ''}" data-j="${j}" style="left:${left};background:${tn.bg};color:${tn.fg}">${esc(v.name)}</span>`;
      }).join('');
    }
    const filling = isSel && S.opts.perBar > 1 && S.half > 0 && S.half < S.opts.perBar;
    const cls = 'sm' + (isSel ? ' sel' : '') + (rangeKeys && !isSel && rangeKeys.has(r.id + ':' + mi) ? ' insel' : '') + (filling ? ' filling' : '');
    return `<div class="${cls}" data-row="${r.id}" data-mi="${mi}"${filling ? ` style="--fill-at:${(S.half / S.opts.perBar * 100).toFixed(1)}%"` : ''}>${top}<div class="sm-ch">${inner}</div></div>`;
  };
  const bars = rs.map(r => `<div class="sr-half">${r.measures.map((m, mi) => barCell(r, m, mi)).join('')}</div>`).join('');
  let dgs = '';
  if (S.song.diagramPos === 'inline') {
    const cells = [];
    rs.forEach(r => r.measures.forEach((m, mi) => {
      const b = bi++;
      cells.push(m.chords.filter((vid, j) => S.song.voicings[vid] && S.firstSeen[vid] === r.id + ':' + mi && m.chords.indexOf(vid) === j).map(vid => {
        const v = S.song.voicings[vid];
        return `<div class="dg idg" data-vid="${vid}" data-bi="${b}" title="눌러서 운지 편집">${toneChip(v, 13)}${diagram(v, INLINE)}</div>`;
      }).join(''));
    }));
    if (cells.some(Boolean)) dgs = `<div class="sr-dgs">${cells.join('')}</div>`;
  }
  const lyricDiv = r => rowN(r) > 1 ? `<div class="sr-lypair" style="--n:${rowN(r)}">${rowLyrics(r, rowN(r)).map((t, c) => c === 0 ? `<div class="sr-lyric${t ? '' : ' blank-row'}" contenteditable="true" spellcheck="false" data-lyric="${r.id}" aria-label="가사 1">${lyHTML(r, 'lyric')}</div>` : `<div class="sr-lyric${t ? '' : ' blank-row'}" contenteditable="true" spellcheck="false" data-lyx="${r.id}" data-k="${LYK[c]}" aria-label="가사 ${c + 1}">${lyHTML(r, LYK[c])}</div>`).join('')}</div>` : lyricOne(r);
  const lyricOne = r => `<div class="sr-lyric${r.lyric ? '' : ' blank-row'}" contenteditable="true" spellcheck="false" data-lyric="${r.id}" aria-label="가사">${lyHTML(r, 'lyric')}</div>`;
  const lyrics = units.map(u => `<div class="sr-lycol${u.rows.length > 1 ? ' stacked' : ''}">${u.rows.map(lyricDiv).join('')}</div>`).join('');
  return `<div class="sr${hasTop ? '' : ' no-top'}${hasTab ? ' has-tab' : ''}${selRow ? ' sel-row' : ''}${nb === 8 ? ' w8' : ''}" data-rowid="${r0.id}">
      <div class="sr-label pickable" spellcheck="false" data-label="${r0.id}" data-pick="${r0.id}" role="button" tabindex="0" aria-label="섹션 고르기${r0.label ? ': ' + esc(r0.label) : ''}" style="color:${esc(r0.color || '#222222')}">${esc(r0.label)}</div>
      <div class="sr-main"><div class="sr-bars">${bars}</div>
      <div class="sr-lyrics">${lyrics}</div>${dgs}</div>
    </div>`;
}

export function firstPage(dense) {
  const el = document.createElement('div');
  el.className = 'page' + (dense ? ' dense' : '');
  const meta = [S.song.capo, S.song.tempo].filter(Boolean).join(' · ');
  const pal = palette();
  const right = S.song.diagramPos === 'right';
  el.innerHTML = `
      <header class="sh-head">
        <div class="sh-title">
          <h1 class="ed" contenteditable="true" spellcheck="false" data-field="title" data-ph="곡 제목">${esc(S.song.title)}</h1>
          <span class="artist ed" contenteditable="true" spellcheck="false" data-field="artist" data-ph="아티스트">${esc(S.song.artist)}</span>
        </div>
        <div class="sh-meta"><b>${esc(meta)}</b>${S.song.madeBy ? `<span>Made by ${esc(S.song.madeBy)}</span>` : ''}</div>
      </header>
      ${S.song.showOrder ? `<div class="sh-info"><div class="sh-order"><span class="seq ed memo" contenteditable="true" spellcheck="false" data-field="memo" data-ph="구성, 주법 설명 등을 자유롭게 적어요 (예: 빨간 ↓ = 팝뮤트)" aria-label="메모">${memoOut()}</span></div></div>` : '<div class="sh-rule"></div>'}
      <div class="sh-body${right ? '' : ' full'}"><div class="sh-rows"></div>${right ? '<aside class="sh-chords" aria-label="운지표"></aside>' : ''}</div>
      <div class="sh-foot"></div>`;
  return {
    el,
    rows: el.querySelector('.sh-rows'),
    foot: el.querySelector('.sh-foot')
  };
}

export function nextPage(dense) {
  const el = document.createElement('div');
  el.className = 'page' + (dense ? ' dense' : '');
  el.innerHTML = `<div class="sh-run"><span class="t">${esc(S.song.title)}</span><span class="a">${esc(S.song.artist)}</span></div>
      <div class="sh-body full"><div class="sh-rows"></div></div><div class="sh-foot"></div>`;
  return {
    el,
    rows: el.querySelector('.sh-rows'),
    foot: el.querySelector('.sh-foot')
  };
}

export function layout(dense) {
  const host = $('#pages');
  host.innerHTML = '';
  const pages = [firstPage(dense)];
  host.appendChild(pages[0].el);
  let page = pages[0];
  S.firstSeen = {};
  S.song.rows.forEach(r => r.measures.forEach((m, mi) => m.chords.forEach(vid => {
    if (!S.firstSeen[vid]) S.firstSeen[vid] = r.id + ':' + mi;
  })));
  const place = html => {
    const tmp = document.createElement('div');
    tmp.innerHTML = html;
    const el = tmp.firstElementChild;
    page.rows.appendChild(el);
    el.querySelectorAll('.sm-ch').forEach(fitBar);
    el.querySelectorAll('.sm-top:not(.split):not(.tabtop), .sm-top.split .tp').forEach(fitTop);
    el.querySelectorAll('.sr-lyric').forEach(fitLyric);
    const dgs = el.querySelector('.sr-dgs');
    if (dgs) {
      // one line only: start each diagram under its bar, push right to avoid overlap,
      // then pull back left into empty space if the line runs past the right edge
      const bars = el.querySelectorAll('.sm');
      const items = [...dgs.querySelectorAll('.idg')];
      const W = dgs.clientWidth,
        x0 = dgs.offsetLeft,
        GAP = 8;
      let ws = items.map(g => g.offsetWidth);
      const total = ws.reduce((t, w) => t + w, 0) + GAP * (items.length - 1);
      if (total > W) {
        const k = (W - GAP * (items.length - 1)) / (total - GAP * (items.length - 1));
        items.forEach(g => {
          const sv = g.querySelector('svg');
          sv.setAttribute('width', (+sv.getAttribute('width') * k).toFixed(1));
          sv.setAttribute('height', (+sv.getAttribute('height') * k).toFixed(1));
        });
        ws = items.map(g => g.offsetWidth);
      }
      const hs = items.map(g => g.offsetHeight);
      const L = [];
      let right = -GAP;
      items.forEach((g, i) => {
        const bar = bars[+g.dataset.bi];
        const want = bar ? bar.offsetLeft - x0 + 2 : 0;
        L[i] = Math.max(want, right + GAP);
        right = L[i] + ws[i];
      });
      let max = W;
      for (let i = items.length - 1; i >= 0; i--) {
        if (L[i] + ws[i] > max) L[i] = max - ws[i];
        max = L[i] - GAP;
      }
      if (L[0] < 0) {
        let x = 0;
        items.forEach((g, i) => {
          L[i] = x;
          x += ws[i] + GAP;
        });
      }
      const H = Math.max(...hs);
      dgs.style.height = H + 'px';
      items.forEach((g, i) => {
        g.style.position = 'absolute';
        g.style.left = L[i] + 'px';
        g.style.top = (H - hs[i]) / 2 + 'px';
      });
    }
    if (page.rows.scrollHeight > page.rows.clientHeight + 1 && page.rows.children.length > 1) {
      page.rows.removeChild(el);
      page = nextPage(dense);
      pages.push(page);
      host.appendChild(page.el);
      page.rows.appendChild(el);
    }
  };
  const units = buildUnits();
  if (S.song.barsPerLine === 8) {
    for (let i = 0; i < units.length;) {
      const g = [units[i]];
      if (units[i + 1] && !units[i + 1].main.label) g.push(units[i + 1]);
      place(lineHTML(g));
      i += g.length;
    }
  } else units.forEach(u => place(lineHTML([u])));
  if (S.song.diagramPos === 'bottom') {
    const pal = palette();
    if (pal.length) place(`<div class="sh-dgbot" aria-label="운지표">${pal.map(v => `<div class="dg" data-vid="${v.id}" title="눌러서 운지 편집">${toneChip(v, 16)}${diagram(v, SMALL)}</div>`).join('')}</div>`);
  }
  if (pages.length > 1) pages.forEach((p, i) => {
    p.foot.textContent = i + 1 + ' / ' + pages.length;
  });
  fitAside(pages[0].el);
  return pages.length;
}
// right-hand chord column: shrink (then go to 2 or 3 columns) until every diagram fits — never clip

export function fitAside(pageEl) {
  const aside = pageEl.querySelector('.sh-chords');
  if (!aside) return;
  const pal = palette();
  for (const [s, cols] of ASIDE_STEPS) {
    aside.className = 'sh-chords' + (cols > 1 ? ' cols' + cols : '');
    aside.style.gap = Math.round(10 * s) + 'px ' + (cols > 1 ? '2px' : '0');
    const nameSize = cols === 1 ? Math.max(12, Math.round(16 * s)) : cols === 2 ? 12 : 11;
    aside.innerHTML = pal.map(v => `<div class="dg" data-vid="${v.id}" title="눌러서 운지 편집">${toneChip(v, nameSize)}${diagram(v, Object.assign({}, SMALL, {
      scale: s
    }))}</div>`).join('');
    aside.querySelectorAll('.dg .cname').forEach(c => {
      const w = c.parentElement.clientWidth;
      let f = nameSize;
      while (c.offsetWidth > w && f > 7) {
        f -= 0.5;
        c.style.fontSize = f + 'px';
        c.style.letterSpacing = '-0.03em';
      }
    });
    if (aside.scrollHeight <= aside.clientHeight + 1 && aside.scrollWidth <= aside.clientWidth + 1) return;
  }
}
// per-symbol colours for the marks above a bar (m.topColors[i] is a key of PAINT)

// {top, topColors} copied from a bar
export function copyStroke() {
  const m = selMeasure();
  if (!m || !m.top) {
    toast('복사할 스트로크가 없어요');
    return;
  }
  S.strokeClip = {
    top: m.top,
    topColors: m.topColors ? m.topColors.slice() : null
  };
  renderPanel();
  toast('스트로크를 복사했어요. 다른 마디를 고르고 붙여넣으세요.');
}

// while on, tapping a bar on the sheet pastes the copied stroke into it
export function setPasteMode(on) {
  S.pasteMode = !!on && !!S.strokeClip;
  document.body.classList.toggle('paste-mode', S.pasteMode);
  renderPanel();
  if (S.pasteMode) toast('악보에서 마디를 누르는 대로 바로 붙어요. 다 됐으면 다시 누르거나 Esc.');
}

export function pasteStroke(wholeRow, stay) {
  const r = S.sel && rowById(S.sel.row);
  if (!r || !S.strokeClip) return;
  snapshot();
  const targets = (wholeRow ? r.measures : [r.measures[S.sel.mi]]).map(x => !wholeRow && S.strokeAt >= 0 && x.chords.length > 1 ? part(x, Math.min(S.strokeAt, x.chords.length - 1)) : whole(x));
  targets.forEach(m => {
    m.top = S.strokeClip.top;
    if (S.strokeClip.topColors) m.topColors = S.strokeClip.topColors.slice();else delete m.topColors;
    refit(m);
  });
  scheduleSave();
  if (!wholeRow && !stay && S.opts.advance) moveSel(0, 1, true);else {
    renderSheet();
    renderPanel();
  }
}

export function topColorAt(m, i) {
  const key = (m.topColors || [])[i];
  return PAINT_C[key] || (/\d/.test(m.top) ? '#555555' : '#222222');
}

export function topHTML(m) {
  const cs = m.topColors || [];
  if (!cs.some(Boolean)) return esc(m.top);
  return Array.from(m.top).map((ch, i) => PAINT_C[cs[i]] ? `<span style="color:${PAINT_C[cs[i]]}">${esc(ch)}</span>` : esc(ch)).join('');
}
// a lyric never wraps to a second line: shrink it until every line fits the width

// a lyric never wraps to a second line: shrink it until every line fits the width
export function fitLyric(el) {
  if (!el.textContent.trim() || el.clientWidth === 0) return;
  if (el.scrollWidth <= el.clientWidth + 1) return;
  let fs = parseFloat(getComputedStyle(el).fontSize);
  el.style.letterSpacing = '-0.02em';
  for (let k = 0; k < 14 && el.scrollWidth > el.clientWidth + 1 && fs > 8; k++) {
    fs = Math.max(8, Math.floor(fs * Math.min(0.96, el.clientWidth / el.scrollWidth) * 10) / 10);
    el.style.fontSize = fs + 'px';
  }
}
// stroke / arpeggio marks above a bar: shrink until the whole text fits inside that bar

// stroke / arpeggio marks above a bar: shrink until the whole text fits inside that bar
export function fitTop(top) {
  if (!top.textContent.trim() || top.clientWidth === 0) return;
  if (top.scrollWidth <= top.clientWidth) return;
  top.style.letterSpacing = '-0.02em';
  let fs = parseFloat(getComputedStyle(top).fontSize);
  for (let k = 0; k < 14 && top.scrollWidth > top.clientWidth && fs > 7; k++) {
    fs = Math.max(7, Math.floor(fs * Math.min(0.95, top.clientWidth / top.scrollWidth) * 10) / 10);
    top.style.fontSize = fs + 'px';
  }
  if (top.scrollWidth > top.clientWidth) top.style.letterSpacing = '-0.06em';
}
// chord names never cross a bar line: even slots → packed in a row (smaller) → two stacked lines

// chord names never cross a bar line: even slots → packed in a row (smaller) → two stacked lines
export function fitBar(cell) {
  const spans = [...cell.querySelectorAll('.ch')];
  if (!spans.length) return;
  const n = spans.length,
    W = cell.clientWidth - 4,
    GAP = 4;
  const slot = i => cell.clientWidth / n - (i === 0 ? 3 : 1) - (i === n - 1 ? 2 : 0);
  if (!spans.some((sp, i) => sp.offsetWidth > slot(i))) return;
  spans.forEach(sp => {
    sp.style.paddingLeft = '1px';
    sp.style.paddingRight = '1px';
    sp.style.letterSpacing = '-0.02em';
  });
  const setFs = fs => spans.forEach(sp => {
    sp.style.fontSize = fs + 'px';
  });
  const rowW = list => list.reduce((t, sp) => t + sp.offsetWidth, 0) + GAP * (list.length - 1);
  const lay = (list, bottom) => {
    let x = 2;
    list.forEach(sp => {
      sp.style.left = x + 'px';
      sp.style.bottom = bottom + 'px';
      x += sp.offsetWidth + GAP;
    });
  };
  let fs = parseFloat(getComputedStyle(spans[0]).fontSize);
  // packed single line
  for (let k = 0; k < 14 && rowW(spans) > W && fs > 11; k++) {
    fs = Math.max(11, Math.floor(fs * Math.min(0.96, W / rowW(spans)) * 10) / 10);
    setFs(fs);
  }
  if (rowW(spans) <= W) {
    lay(spans, 2);
    return;
  }
  // two stacked lines inside the bar
  const cut = Math.ceil(n / 2),
    top = spans.slice(0, cut),
    bot = spans.slice(cut);
  fs = Math.min(fs, 11.5);
  setFs(fs);
  spans.forEach(sp => {
    sp.style.lineHeight = '1.05';
  });
  const widest = () => Math.max(rowW(top), bot.length ? rowW(bot) : 0);
  for (let k = 0; k < 14 && widest() > W && fs > 6; k++) {
    fs = Math.max(6, Math.floor(fs * Math.min(0.96, W / widest()) * 10) / 10);
    setFs(fs);
  }
  lay(top, 12.5);
  lay(bot, 1);
}

export function renderSheet() {
  if (!S.song || $('#bench').hidden) return;
  syncMerged();
  $('#doc-title').textContent = S.song.title || '제목 없는 곡';
  const a = document.activeElement;
  if (a && a.isContentEditable && a.closest('#pages')) return;
  S.rendering = true;
  const n = layout(false);
  if (n > 1) layout(true);
  fitZoom();
  S.rendering = false;
  if (S.pendingLyric) {
    const el = document.querySelector(`[data-lyric="${S.pendingLyric}"]`);
    S.pendingLyric = null;
    if (el) {
      el.focus();
      S.ceBefore = S.ceBefore || null;
    }
  }
  if (S.typing) {
    const inp = S.typing.field === 'top' ? $('#in-top') : $('#in-ch');
    if (inp) {
      inp.focus({
        preventScroll: true
      });
      const c = S.typing.caret == null ? inp.value.length : Math.min(S.typing.caret, inp.value.length);
      try {
        inp.setSelectionRange(c, c);
      } catch (e) {/* ignore */}
    }
  }
}

export function queueSheet() {
  if (S.renderQueued) return;
  S.renderQueued = true;
  requestAnimationFrame(() => {
    S.renderQueued = false;
    renderSheet();
  });
}

export function fitZoom() {
  const desk = $('#desk'),
    zoom = $('#zoom'),
    pages = $('#pages');
  const avail = desk.clientWidth - 32;
  S.scale = Math.min(1, Math.max(0.3, avail / 794));
  pages.style.transform = S.scale < 1 ? `scale(${S.scale})` : '';
  zoom.style.width = 794 * S.scale + 'px';
  zoom.style.height = pages.offsetHeight * S.scale + 'px';
}

/* ---------------- side panel ---------------- */

/** Runs once at start-up, in the same order the original single file ran its top-level code. */
export function init() {
  sameBars = (a, b) => a.measures.length === b.measures.length && a.measures.some(m => m.chords.length) && a.measures.every((m, i) => m.top === b.measures[i].top && (m.n || 8) === (b.measures[i].n || 8) && JSON.stringify(m.tops || []) === JSON.stringify(b.measures[i].tops || []) && JSON.stringify(m.tab || null) === JSON.stringify(b.measures[i].tab || null) && m.chords.join() === b.measures[i].chords.join());
  S.hiddenRows = new Set();
  S.lastUnits = [];
  ASIDE_STEPS = [[1, 1], [0.9, 1], [0.8, 1], [0.6, 2], [0.55, 2], [0.5, 2], [0.45, 2], [0.42, 3], [0.36, 3], [0.3, 3]];
  PAINT = [{
    k: '',
    name: '검정',
    c: '#222222'
  }, {
    k: 'r',
    name: '빨강',
    c: '#C62828'
  }, {
    k: 'b',
    name: '파랑',
    c: '#1D4ED8'
  }, {
    k: 'g',
    name: '초록',
    c: '#15803D'
  }, {
    k: 'y',
    name: '노랑',
    c: '#E0A800'
  }, {
    k: 'gy',
    name: '회색',
    c: '#8A8A8A'
  }, {
    k: 'o',
    name: '주황',
    c: '#C2410C',
    hide: true
  }, {
    k: 'k',
    name: '검정',
    c: '#222222',
    hide: true
  }];
  PAINT_C = Object.fromEntries(PAINT.filter(p => p.k).map(p => [p.k, p.c]));
  S.paintColor = 'b';
  S.strokeClip = null;
  S.pasteMode = false;
  S.firstSeen = {};
  S.renderQueued = false;
  S.rendering = false;
  S.scale = 1;
}
