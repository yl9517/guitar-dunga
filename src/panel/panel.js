// Bottom edit panel: 코드 / 주법 tabs, 곡 정보 tab (HTML builders).
import { S } from '../app/state.js';
import { SECTION_COLORS, TEMPLATES, TONES, TONE_ORDER } from '../core/constants.js';
import { $, esc, fromTemplate, generateVoicing } from '../core/helpers.js';
import { rowN } from '../lyrics/lyric-editor.js';
import { palette, rowById, rowIndex, selMeasure, useCount } from '../model/queries.js';
import { rangeBars, rootString, tabFret, tabOff } from '../music/arpeggio.js';
import { beatLabels, beatStep, slotN, strokeSlots } from '../music/strokes.js';
import { keyInfo } from '../music/transpose.js';
import { BIG, TILE, diagram, toneChip } from '../render/diagram.js';
import { PAINT, fitZoom, topColorAt } from '../render/sheet.js';

export let moreOpen;

/* ---------------- side panel ---------------- */
export function setTab(t) {
  S.tab = t;
  document.querySelectorAll('.tab').forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === t)));
  $('#pn').setAttribute('aria-labelledby', 'tab-' + t);
  renderPanel();
}

export function renderPanel() {
  const pn = $('#pn');
  if (!S.song) {
    pn.innerHTML = '<p class="hint">악보를 불러오는 중이에요.</p>';
    return;
  }
  const a = document.activeElement;
  const keep = a && a.closest && a.closest('#pn') && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA') ? {
    id: a.id,
    start: a.selectionStart
  } : null;
  // keep where you were: the chord tiles' sideways scroll, the button rows, and the panel's own scroll
  const keepX = ['.pal', '.chips.ctx-pills', '.slots', '.pchars'].map(s => {
    const el = pn.querySelector(s);
    return [s, el ? el.scrollLeft : 0];
  });
  const keepY = pn.scrollTop,
    keepPanelY = pn.parentElement ? pn.parentElement.scrollTop : 0;
  pn.innerHTML = S.tab === 'edit' ? editPanel() : songPanel();
  keepX.forEach(([s, x]) => {
    const el = pn.querySelector(s);
    if (el && x) el.scrollLeft = x;
  });
  pn.scrollTop = keepY;
  if (pn.parentElement) pn.parentElement.scrollTop = keepPanelY;
  if (keep && keep.id) {
    const el = document.getElementById(keep.id);
    if (el) {
      el.focus();
      try {
        el.setSelectionRange(keep.start, keep.start);
      } catch (e) {/* ignore */}
    }
  }
  $('#chord-names').innerHTML = Object.keys(TEMPLATES).map(n => `<option value="${esc(n)}"></option>`).join('');
}

// the ⋯ line menu (add / move / delete line)
export function setPtab(t) {
  S.ptab = t;
  try {
    localStorage.setItem('chordmaker.ptab', t);
  } catch (e) {/* ignore */}
}
// panel fold / expand — wired once (these used to be re-added on every panel render, so taps cancelled out)

export function sizeSheet() {
  document.documentElement.style.setProperty('--sheet-big', Math.max(360, Math.round(window.innerHeight * 0.82)) + 'px');
}

export function setFold(on) {
  const p = $('#panel');
  p.classList.toggle('folded', on);
  if (on) {
    p.classList.remove('expanded');
    $('#grab').setAttribute('aria-expanded', 'false');
  }
  document.body.classList.toggle('sheet-folded', on);
  $('#fold').setAttribute('aria-expanded', String(!on));
  $('#fold').setAttribute('aria-label', on ? '편집란 펴기' : '편집란 접기');
  $('#fold').title = on ? '편집란 펴기' : '편집란 접기';
  requestAnimationFrame(fitZoom);
}

export function editPanel() {
  const r = S.sel && rowById(S.sel.row);
  const m = selMeasure();
  let ctx = `<div class="ctx none">악보에서 마디를 눌러 고르세요</div>`;
  if (r) {
    const ri = rowIndex(r.id);
    let start = ri;
    while (start > 0 && !S.song.rows[start].label) start--;
    const sec = S.song.rows[start];
    ctx = `<div class="ctx">
        <button class="ibtn" type="button" data-act="nav-prev" aria-label="이전 마디"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6"></path></svg></button>
        <div class="ctx-t"><b><i class="sdot" style="background:${esc(sec.color || '#222222')}"></i>${esc(sec.label || '섹션 없음')}</b><span>${ri - start + 1}번째 줄 · ${S.sel.mi + 1}마디${S.opts.perBar > 1 ? ` · ${S.half + 1}/${S.opts.perBar}` : ''}</span></div>
        <button class="ibtn" type="button" data-act="nav-next" aria-label="다음 마디"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6"></path></svg></button>
        <button class="ibtn" type="button" data-act="${S.ptab === 'stroke' ? 'clear-stroke' : 'clear'}" aria-label="${S.ptab === 'stroke' ? '이 마디 스트로크 지우기' : '이 마디 코드 비우기'}" title="${S.ptab === 'stroke' ? '스트로크 지우기' : '코드 비우기'} (⌫)" ${rangeBars() || (S.ptab === 'stroke' ? m && (m.top || m.tops && m.tops.some(Boolean)) : m && m.chords.length) ? '' : 'disabled'}><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m7 21-4-4L14 6l6 6-8 9H7z"></path><path d="M11 9l6 6M21 21H11"></path></svg></button>
        <button class="ibtn${S.rowMenu ? ' on' : ''}" type="button" data-act="row-menu" aria-label="줄 메뉴" title="줄 추가 · 이동 · 삭제" aria-expanded="${S.rowMenu}"><svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.8"></circle><circle cx="12" cy="12" r="1.8"></circle><circle cx="19" cy="12" r="1.8"></circle></svg></button>
      </div>`;
  }
  const inBar = new Set(m ? m.chords : []);
  const pal = palette();
  const tiles = pal.map((v, i) => `<div class="tile${inBar.has(v.id) ? ' inbar' : ''}${S.vSel === v.id ? ' editing' : ''}">
        <button type="button" class="tile-main" data-act="stamp" data-vid="${v.id}" aria-label="${esc(v.name)} ${TONES[v.tone].name} 넣기">
          ${i < 9 ? `<span class="num" aria-hidden="true">${i + 1}</span>` : ''}${toneChip(v, 15)}${diagram(v, TILE)}
        </button>
        <button type="button" class="tile-del" data-act="v-del-now" data-vid="${v.id}" aria-label="${esc(v.name)} 운지 삭제" title="운지 삭제">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"></path></svg>
        </button>
        <button type="button" class="tile-edit" data-act="edit-v" data-vid="${v.id}" aria-label="${esc(v.name)} 운지 고치기" title="운지 고치기">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16v4z"></path></svg>
        </button>
      </div>`).join('');
  const palHTML = `
      <section class="sec">
        <div class="sec-h"><h3>코드</h3>
          <div class="perbar" role="group" aria-label="한 마디에 넣을 코드 수"><span>마디당</span>${[1, 2, 3, 4].map(k => `<button type="button" data-act="per-bar" data-n="${k}" aria-pressed="${S.opts.perBar === k}">${k}</button>`).join('')}</div>
        </div>
        ${m && m.chords.length > 1 ? `<div class="chips" role="group" aria-label="바꿀 코드"><span class="lbl">바꿀 코드</span><button class="chip${S.chordAt < 0 ? ' on' : ''}" type="button" data-act="chord-at" data-k="-1">마디 전체</button>${m.chords.map((id, j) => `<button class="chip${S.chordAt === j ? ' on' : ''}" type="button" data-act="chord-at" data-k="${j}">${j + 1}. ${esc(S.song.voicings[id] ? S.song.voicings[id].name : '쉼')}</button>`).join('')}</div>` : ''}
        <div class="pal">${tiles || '<div class="pal-empty">이 곡에 나오는 코드를 아래에 적어 주세요. 운지는 자동으로 채워져요.</div>'}</div>
        <div class="chips"><button class="chip" type="button" data-act="stamp-rest" ${r ? '' : 'disabled'} title="0">쉼 (빈 자리)</button><button class="chip" type="button" data-act="nav-next" ${r ? '' : 'disabled'}>마디 건너뛰기 →</button><span class="hint">쉼 = 마디 안 빈 자리 (키 0) · 건너뛰기 = 스페이스바</span></div>
        <div class="add"><input class="inp mono" id="pal-add" placeholder="＋ 코드 추가  예: Am G F C" autocomplete="off" autocapitalize="off" aria-label="코드 추가"><button class="btn" type="button" data-act="pal-add">추가</button></div>
      </section>`;
  let vedit = '';
  if (S.vSel && S.song.voicings[S.vSel]) {
    const v = S.song.voicings[S.vSel];
    const uses = useCount(v.id);
    const toneSw = TONE_ORDER.map(k => `<button type="button" class="sw" data-act="v-tone" data-tone="${k}" aria-pressed="${v.tone === k}"><span class="dot" style="background:${TONES[k].sw}"></span>${TONES[k].name}</button>`).join('');
    const modeHint = S.fingerMode === 'dot' ? '칸을 누르면 점이 찍히고, 다시 누르면 지워져요. 맨 위 칸은 개방(○)과 뮤트(×)를 바꿔요.' : S.fingerMode === 'finger' ? '점을 누를 때마다 손가락 번호가 1 → 2 → 3 → 4 → 없음으로 바뀌어요.' : S.barrePending ? '같은 프렛에서 바레가 끝나는 줄을 눌러요.' : '바레 시작 줄의 프렛을 누르고, 끝 줄을 한 번 더 눌러요. 바레 위를 누르면 지워져요.';
    vedit = `
        <div class="sec vedit">
          <div class="sec-h"><h3>${esc(v.name)} 운지 고치기</h3><button class="mini" type="button" data-act="v-close">닫기</button></div>
          <div class="line"><input class="inp mono" id="v-name" value="${esc(v.name)}" autocomplete="off" aria-label="코드 이름"></div>
          <div class="swatches" role="group" aria-label="색">${toneSw}</div>
          <div class="line" style="justify-content:space-between">
            <span class="lbl">시작 프렛</span>
            <span class="stepper"><button class="mini" type="button" data-act="base-" aria-label="시작 프렛 내리기">−</button><output>${v.base > 1 ? v.base + 'fr' : '1fr (개방)'}</output><button class="mini" type="button" data-act="base+" aria-label="시작 프렛 올리기">+</button></span>
          </div>
          <div class="seg" role="group" aria-label="편집 모드">
            <button type="button" data-act="mode" data-mode="dot" aria-pressed="${S.fingerMode === 'dot'}">점 찍기</button>
            <button type="button" data-act="mode" data-mode="finger" aria-pressed="${S.fingerMode === 'finger'}">손가락 번호</button>
            <button type="button" data-act="mode" data-mode="barre" aria-pressed="${S.fingerMode === 'barre'}">바레</button>
          </div>
          <div class="vcard">${diagram(v, BIG)}</div>
          <p class="hint">${modeHint}</p>
          <div class="line">
            <button class="mini" type="button" data-act="v-dup">＋ 같은 코드 다른 운지</button>
            <button class="mini" type="button" data-act="v-tpl">${fromTemplate(v.name) || generateVoicing(v.name) ? '기본 운지로' : '모두 지우기'}</button>
            <button class="mini danger" type="button" data-act="v-del" title="${uses ? `마디 ${uses}곳에서도 빠져요` : '운지 삭제'}"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="vertical-align:-2px;margin-right:3px"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"></path></svg>삭제</button>
          </div>
        </div>`;
  }
  const slots = strokeSlots(m ? m.top : '', slotN(m));
  const beats = beatLabels(slots ? slots.length : 8);
  const bstep = beatStep(slots ? slots.length : 8);
  const slotHTML = slots ? `<div class="slots" role="group" aria-label="스트로크 칸" style="--n:${slots.length}">${slots.map((c, i) => `<button type="button" class="slot${c === '-' ? ' rest' : ''}${i % bstep ? '' : ' beat'}" data-act="slot" data-i="${i}" ${m ? '' : 'disabled'} aria-label="${beats[i]} 박: ${c === '↓' ? '다운' : c === '↑' ? '업' : c === 'x' ? '뮤트' : '쉼'}"><span class="sv">${c === '-' ? '·' : c}</span><span class="sb">${beats[i]}</span></button>`).join('')}</div>` : `<div class="arp-note">아르페지오 <b>${esc(m.top)}</b><button class="btn" type="button" data-act="preset" data-v="">스트로크로 바꾸기</button></div>`;
  // 주법 tab shows one kind at a time: stroke cells, or the arpeggio box
  const kind = ['arp', 'finger'].includes(S.opts.playKind) ? S.opts.playKind : 'stroke';
  // 핑거: 6 strings × beat cells; a dot = pluck that string then; the number comes from the chord shape unless set
  const tabN = m && m.tab ? m.tab.n || 8 : 8;
  const tnotes = m && m.tab ? m.tab.notes : [];
  const fbeats = beatLabels(tabN);
  const selNote = S.fingerSel ? tnotes.find(q => q.s === S.fingerSel.s && q.i === S.fingerSel.i) : null;
  // 2+ chords in the bar: name each chord's columns and tint every other chord's cells
  const fchHead = m && m.chords.length > 1 ? '<span class="fl"></span>' + m.chords.map((id, k) => {
    let c = 0;
    for (let i = 0; i < tabN; i++) if (Math.floor(i * m.chords.length / tabN) === k) c++;
    return c ? `<span class="fch${k % 2 ? ' alt' : ''}" style="grid-column: span ${c}">${esc(S.song.voicings[id] ? S.song.voicings[id].name : '쉼')}</span>` : '';
  }).join('') : '';
  const fingerBox = m ? `<div class="fgrid" style="--n:${tabN}">${fchHead}${[1, 2, 3, 4, 5, 6].map(s => `<span class="fl">${s}</span>${Array.from({
    length: tabN
  }, (x, i) => {
    const nt = tnotes.find(q => q.s === s && q.i === i);
    const on = selNote && S.fingerSel.s === s && S.fingerSel.i === i;
    return `<button type="button" class="tc${m.chords.length > 1 && Math.floor(i * m.chords.length / tabN) % 2 ? ' alt' : ''}${nt ? ' has' : ''}${nt && tabOff(m, nt) ? ' own' : ''}${on ? ' sel' : ''}" data-act="tab-cell" data-s="${s}" data-i="${i}" aria-label="${s}번 줄 ${fbeats[i]}박${nt ? ' ' + tabFret(m, nt) + '프렛' : ''}">${nt ? esc(tabFret(m, nt)) : ''}</button>`;
  }).join('')}`).join('')}<span class="fl"></span>${fbeats.map(b => `<span class="fb">${b}</span>`).join('')}</div>
      ${selNote ? `<div class="fedit"><span>${S.fingerSel.s}번 줄 프렛</span><input class="inp mono" id="tab-fret" inputmode="text" maxlength="3" autocomplete="off" value="${selNote.f != null ? selNote.f : ''}" placeholder="자동 ${esc(tabFret(m, Object.assign({}, selNote, {
    f: null
  })))}"><button class="mini" type="button" data-act="tab-slide" title="슬라이드 (/2 = 2프렛으로 미끄러져 들어감)">/</button><button class="mini" type="button" data-act="tab-x" title="뮤트 (줄을 눌러 소리 죽이기)">x</button><button class="mini" type="button" data-act="tab-auto">자동</button><button class="mini danger" type="button" data-act="tab-del">빼기</button></div>` : ''}
      <div class="slot-n"><button type="button" class="mini" data-act="tab-dec" aria-label="칸 줄이기" ${tabN > 1 ? '' : 'disabled'}>−</button><span>${tabN}칸</span><button type="button" class="mini" data-act="tab-inc" aria-label="칸 늘리기" ${tabN < 16 ? '' : 'disabled'}>＋</button></div>` : '';
  const rootsTxt = m && m.chords.length ? m.chords.map(id => {
    const v = S.song.voicings[id];
    const st = v ? rootString(v) : null;
    return v ? `<b>${esc(v.name)}</b> ${st ? st + '번 줄' : '—'}` : '';
  }).filter(Boolean).join(' · ') : '';
  const arpBox = `<div class="arp-box">
        <input class="inp mono" id="m-top" value="${esc(m ? m.top : '')}" placeholder="예: 5-321" autocomplete="off" autocapitalize="off" ${m ? '' : 'disabled'} aria-label="아르페지오">
        <p class="hint">숫자는 줄 번호예요. 5-321 = 5번 줄 치고 3·2·1번 줄. Enter로 다음 ${S.opts.strokeMode === 'chord' ? '코드' : '마디'}.${rootsTxt ? ' 근음: ' + rootsTxt : ''}</p>
        <div class="line"><label class="chk"><input type="checkbox" id="opt-root" ${S.opts.autoRoot ? 'checked' : ''}> 코드가 바뀌면 근음 줄 자동 맞춤</label>${r ? '<button class="mini" type="button" data-act="refit-row">이 줄 근음에 맞추기</button>' : ''}</div>
      </div>`;
  const strokeHTML = `
      <section class="sec">
        <div class="sec-h"><div class="perbar" role="group" aria-label="주법 종류"><button type="button" data-act="play-kind" data-v="stroke" aria-pressed="${kind === 'stroke'}" style="width:auto;padding:0 10px">스트로크</button><button type="button" data-act="play-kind" data-v="arp" aria-pressed="${kind === 'arp'}" style="width:auto;padding:0 10px">아르페지오</button><button type="button" data-act="play-kind" data-v="finger" aria-pressed="${kind === 'finger'}" style="width:auto;padding:0 10px">핑거</button></div>
          <div class="perbar" role="group" aria-label="스트로크 넣는 방식"><button type="button" data-act="stroke-mode" data-v="bar" aria-pressed="${S.opts.strokeMode !== 'chord'}" style="width:auto;padding:0 9px">마디 전체</button><button type="button" data-act="stroke-mode" data-v="chord" aria-pressed="${S.opts.strokeMode === 'chord'}" style="width:auto;padding:0 9px">코드별</button></div>
        </div>
        ${m && m.chords.length > 1 && S.strokeAt >= 0 ? `<div class="chips" role="group" aria-label="스트로크 넣을 코드">${m.chords.map((id, j) => `<button class="chip${S.strokeAt === j ? ' on' : ''}" type="button" data-act="stroke-at" data-k="${j}" aria-pressed="${S.strokeAt === j}">${esc(S.song.voicings[id] ? S.song.voicings[id].name : '쉼')} 위</button>`).join('')}<span class="hint">Tab으로 다음 코드</span></div>` : `<span class="hint">${S.opts.strokeMode === 'chord' ? '코드가 2개 이상인 마디는 코드마다 따로 들어가요.' : kind === 'stroke' ? '칸을 누를 때마다 ↓ → ↑ → x → 쉼' : kind === 'finger' ? '퐅길 줄과 박자가 만나는 칸을 누르세요. 숫자는 코드 운지에서 자동, 찍힌 점을 다시 눌러 바꿔요' : ''}</span>`}
        ${kind === 'stroke' ? slotHTML : kind === 'arp' ? arpBox : fingerBox}
        ${kind === 'stroke' && slots ? `<div class="slot-n" role="group" aria-label="스트로크 칸 수"><button type="button" class="mini" data-act="slot-dec" aria-label="칸 줄이기" ${m && slots.length > 1 ? '' : 'disabled'}>−</button><span>${slots.length}칸</span><button type="button" class="mini" data-act="slot-inc" aria-label="칸 늘리기" ${m && slots.length < 16 ? '' : 'disabled'}>＋</button></div>` : ''}
        <div class="chips">
          <button class="chip" type="button" data-act="stroke-copy" ${m && m.top ? '' : 'disabled'} title="⌘/Ctrl+C">복사</button>
          <button class="chip" type="button" data-act="stroke-paste" ${m && S.strokeClip ? '' : 'disabled'} title="⌘/Ctrl+V">붙여넣기${S.strokeClip ? ' · ' + esc(S.strokeClip.top.length > 10 ? S.strokeClip.top.slice(0, 10) + '…' : S.strokeClip.top) : ''}</button>
          <button class="chip" type="button" data-act="stroke-paste-row" ${m && S.strokeClip ? '' : 'disabled'}>이 줄 4마디에 붙여넣기</button>
          <button class="chip${S.pasteMode ? ' on' : ''}" type="button" data-act="paste-mode" aria-pressed="${S.pasteMode}" ${S.strokeClip ? '' : 'disabled'}>${S.pasteMode ? '탭해서 붙이는 중 · 끄기' : '탭해서 붙이기'}</button>
        </div>
        ${m && m.top ? `<details class="more paintbox" data-more="paint"${moreOpen.has('paint') ? ' open' : ''}><summary>색 칠하기</summary><div class="paint">
          <div class="sec-h"><span class="lbl">색 칠하기</span>
            <div class="pcolors" role="group" aria-label="칠할 색">${PAINT.filter(p => !p.hide).map(p => `<button type="button" class="pc" data-act="paint-color" data-c="${p.k}" aria-pressed="${S.paintColor === p.k}" style="--c:${p.c}" aria-label="${p.name}" title="${p.name}"></button>`).join('')}</div>
          </div>
          <div class="pchars">${Array.from(m.top).map((ch, i) => ch === ' ' ? '<span class="psp"></span>' : `<button type="button" class="pch" data-act="paint-ch" data-i="${i}" style="color:${topColorAt(m, i)}" aria-label="${i + 1}번째 기호 색 바꾸기">${esc(ch)}</button>`).join('')}</div>
          <div class="chips"><button class="chip" type="button" data-act="paint-all">전부 이 색으로</button><button class="chip ghost" type="button" data-act="paint-clear">색 원래대로</button></div>
          <p class="hint">색을 고르고 기호를 누르면 그 기호만 색이 바뀌어요. 같은 색으로 한 번 더 누르면 원래 색으로 돌아가요.</p>
        </div></details>` : ''}
      </section>`;
  const arpHTML = `
      <details class="more" data-more="arp"${moreOpen.has('arp') ? ' open' : ''}>
        <summary>글로 직접 적기</summary>
        <div class="more-in">
          <span class="lbl">이 마디 스트로크 글로 적기</span>
          <input class="inp mono" id="m-top" value="${esc(m ? m.top : '')}" placeholder="dudu 또는 5-321" autocomplete="off" autocapitalize="off" ${m ? '' : 'disabled'} aria-label="스트로크 글로 적기">
          <p class="hint">d는 ↓, u는 ↑로 바뀌어요. 숫자는 아르페지오 줄 번호예요.</p>
          <label class="chk"><input type="checkbox" id="opt-root" ${S.opts.autoRoot ? 'checked' : ''}> 코드가 바뀌면 근음 줄 자동 맞춤</label>
          ${m && m.chords.length ? `<p class="hint">근음: ${m.chords.map(id => {
    const v = S.song.voicings[id];
    const st = v ? rootString(v) : null;
    return v ? `<b>${esc(v.name)}</b> ${st ? st + '번 줄' : '—'}` : '';
  }).join(' · ')}</p>` : ''}
          ${r ? `<button class="btn" type="button" data-act="refit-row">이 줄 근음에 맞추기</button>` : ''}
        </div>
      </details>`;
  const secColorHTML = r ? (() => {
    let i = rowIndex(r.id);
    while (i > 0 && !S.song.rows[i].label) i--;
    const sr = S.song.rows[i];
    return sr.label ? `<div class="line"><span class="lbl">'${esc(sr.label)}' 이름 색</span><span class="dots" role="group" aria-label="섹션 이름 색">${SECTION_COLORS.map(c => `<button type="button" class="cdot" data-act="row-color" data-color="${c.k}" style="background:${c.k}" aria-pressed="${sr.color === c.k}" aria-label="섹션 이름 색 ${c.name}"></button>`).join('')}</span></div>` : '';
  })() : '';
  let clipHTML = '';
  if (r) {
    let s0 = rowIndex(r.id);
    while (s0 > 0 && !S.song.rows[s0].label) s0--;
    const sl = S.song.rows[s0] && S.song.rows[s0].label;
    clipHTML = `<div class="chips rowclip">
        <button class="chip" type="button" data-act="row-copy">이 줄(4마디) 복사</button>
        <button class="chip" type="button" data-act="sec-copy">${sl ? `'${esc(sl)}' 섹션 통째로 복사` : '섹션 통째로 복사'}</button>
        <button class="chip${S.rowClip ? ' on' : ''}" type="button" data-act="row-paste" ${S.rowClip ? '' : 'disabled'}>이 줄에 붙여넣기 (가사 빼고)${S.rowClip ? ` · ${S.rowClip.length}줄` : ''}</button>
        <button class="chip" type="button" data-act="bar-copy">${rangeBars() ? `고른 ${rangeBars().length}마디 복사` : '이 마디 복사'}</button>
        <button class="chip${S.barClip ? ' on' : ''}" type="button" data-act="bar-paste" ${S.barClip ? '' : 'disabled'}>여기부터 마디 붙여넣기${S.barClip ? ` · ${S.barClip.length}마디` : ''}</button>
      </div>`;
  }
  const rowTab = r ? `
      <section class="sec">
        <div class="sec-h"><h3>이 줄</h3><span class="hint">Shift+⌫ 줄 삭제</span></div>
        <div class="line">
          <button class="mini" type="button" data-act="row-add">＋ 아래에 새 줄</button>
          <button class="mini" type="button" data-act="row-up">↑ 위로</button>
          <button class="mini" type="button" data-act="row-down">↓ 아래로</button>
          <button class="mini danger" type="button" data-act="row-del">줄 삭제</button>
        </div>
      </section>
      <section class="sec">
        <div class="sec-h"><h3>복사 · 붙여넣기</h3><span class="hint">코드·스트로크만, 가사는 그대로</span></div>
        ${clipHTML}
      </section>
      <section class="sec">
        <div class="sec-h"><h3>섹션 · 가사</h3></div>
        ${secColorHTML}
        <div class="line"><span class="lbl">이 줄 가사 칸</span>${[1, 2, 4].map(n => `<button type="button" class="mini${rowN(r) === n ? ' on' : ''}" data-act="row-lyn" data-n="${n}" aria-pressed="${rowN(r) === n}">${n === 1 ? '한 줄' : n === 2 ? '2칸' : '마디마다'}</button>`).join('')}</div>
        <div class="line"><button class="btn" type="button" data-act="open-lyrics">가사 편집 열기</button></div>
        <p class="hint">섹션 이름과 가사는 악보에서 바로 눌러 적어도 돼요.</p>
      </section>` : '<p class="hint" style="padding:12px">악보에서 마디를 눌러 고르세요.</p>';
  const tabsHTML = `<div class="ptabs" role="tablist" aria-label="편집할 것">${[['chord', '코드'], ['stroke', '주법']].map(([k, t]) => `<button type="button" role="tab" data-act="ptab" data-t="${k}" aria-selected="${S.ptab === k}">${t}</button>`).join('')}</div>`;
  const advHTML = `<label class="chk adv"><input type="checkbox" id="opt-advance" ${S.opts.advance ? 'checked' : ''}> 코드를 넣으면 다음 마디로 넘어가기</label>`;
  const body = S.ptab === 'stroke' ? `${strokeHTML}${kind === 'stroke' ? `<div class="sec mores">${arpHTML}</div>` : ''}` : `${palHTML}${vedit}${advHTML}`;
  const rowMenuHTML = S.rowMenu && r ? `<div class="chips rowmenu" role="group" aria-label="줄 메뉴">
      <button class="chip" type="button" data-act="row-add">＋ 아래에 새 줄</button>
      <button class="chip" type="button" data-act="row-up">↑ 위로</button>
      <button class="chip" type="button" data-act="row-down">↓ 아래로</button>
      <button class="chip danger" type="button" data-act="row-del">줄 삭제</button>
    </div>` : '';
  const rlist = rangeBars();
  const pills = r ? `<div class="chips ctx-pills">
      <button class="chip${S.rangeMode || rlist ? ' on' : ''}" type="button" data-act="${rlist ? 'range-clear' : 'range-mode'}" title="PC: Shift+클릭">${rlist ? `${rlist.length}마디 고름 · 해제` : S.rangeMode ? '끝 마디를 누르세요 · 취소' : '여러 마디 고르기'}</button>
      <button class="chip" type="button" data-act="bar-copy">${rlist ? `${rlist.length}마디 복사` : '마디 복사'}</button>
      <button class="chip" type="button" data-act="row-copy">줄 복사</button>
      ${S.barClip ? `<button class="chip on" type="button" data-act="bar-paste">마디 붙여넣기 · ${S.barClip.length}</button>` : ''}
      ${S.rowClip ? `<button class="chip on" type="button" data-act="row-paste">줄 붙여넣기 · ${S.rowClip.length}</button>` : ''}
      ${S.opts.perBar > 1 ? `<button class="chip warn" type="button" data-act="per-bar" data-n="1">마디당 ${S.opts.perBar}개씩 넣는 중 · 끄기</button>` : ''}
      ${rlist ? '<span class="hint">코드 타일·스트로크·⌫가 고른 마디 모두에 들어가요</span>' : ''}
    </div>` : '';
  return `<div class="pn-head">${tabsHTML}${ctx}${rowMenuHTML}${pills}</div>${body}`;
}

export function songPanel() {
  const delLabel = S.armed === 'song' ? '정말 삭제' : '이 악보 삭제';
  const link = S.song.link && /^https?:\/\//i.test(S.song.link) ? `<a href="${esc(S.song.link)}" target="_blank" rel="noopener" class="btn">원곡 열기 ↗</a>` : '';
  return `
      <div class="sec">
        <div class="field"><label for="s-title">곡 제목</label><input class="inp" id="s-title" data-sf="title" value="${esc(S.song.title)}"></div>
        <div class="field"><label for="s-artist">아티스트</label><input class="inp" id="s-artist" data-sf="artist" value="${esc(S.song.artist)}"></div>
        <div class="line">
          <div class="field" style="flex:1 1 120px"><label for="s-capo">카포</label><input class="inp" id="s-capo" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="2" autocomplete="off" value="${esc((String(S.song.capo || '').match(/\d+/) || [''])[0])}" placeholder="숫자만 · 비우면 카포 없음"></div>
          <div class="field" style="flex:1 1 120px"><label for="s-tempo">템포 · 박자</label><input class="inp" id="s-tempo" data-sf="tempo" value="${esc(S.song.tempo)}" placeholder="♩ = 120"></div>
        </div>
        <div class="field"><label for="s-made">Made by</label><input class="inp" id="s-made" data-sf="madeBy" value="${esc(S.song.madeBy)}" placeholder="이름이나 닉네임"></div>
        <div class="field"><label for="s-link">원곡 링크 (유튜브 등)</label><input class="inp" id="s-link" data-sf="link" value="${esc(S.song.link)}" placeholder="https://youtu.be/…" inputmode="url"></div>
        ${link ? `<div class="line">${link}</div>` : ''}
      </div>
      <div class="sec">
        <h3>키 · 카포 · 운지</h3>
        ${(() => {
    const k = keyInfo();
    const s = k.shift;
    const sTxt = s === 0 ? '원키' : s > 0 ? '+' + s : '−' + -s;
    return `<div class="field"><span class="lbl">키 바꾸기 <small>(소리가 반음씩 높아지거나 낮아져요)</small></span>
          <div class="keybox"><span class="kshift${s ? ' on' : ''}">${sTxt}</span>${k.now ? `<span>지금 <b>${esc(k.now)}</b></span><span>원키 <b>${esc(k.orig)}</b></span>` : '<span class="hint">코드를 넣으면 키가 보여요</span>'}</div>
          <div class="line"><button class="mini" type="button" data-act="tr-down">− 반음</button><button class="mini" type="button" data-act="tr-orig" ${s ? '' : 'disabled'}>원키로</button><button class="mini" type="button" data-act="tr-up">＋ 반음</button></div>
          <p class="hint">키는 첫 코드와 카포로 어림잡아요. 처음 적은 상태가 원키예요.</p>
        </div>`;
  })()}
        <div class="field"><span class="lbl">카포로 옮기기 <small>(소리는 그대로, 코드 모양만 바뀌어요)</small></span>
          <div class="line"><button class="mini" type="button" data-act="capo-down">카포 − 1</button><span class="capo-now">${esc(S.song.capo || 'No Capo')}</span><button class="mini" type="button" data-act="capo-up">카포 ＋ 1</button></div>
          <p class="hint">예: 카포 없이 A#인 곡 → 카포 ＋1을 3번 누르면 카포 3에 G 모양으로 칠 수 있어요.</p>
        </div>
        <div class="field">
          <label class="chk"><input type="checkbox" id="opt-easy" ${S.song.easy ? 'checked' : ''}> 바레 코드를 쉬운 운지로</label>
          <p class="hint">F, Bm, B, F#m, C#m, Gm, Cm, Bb 같은 바레 코드를 4줄짜리 작은 모양으로 바꿔요. 끄면 원래 운지로 돌아와요.${(() => {
    const n = Object.values(S.song.voicings).filter(v => v.barre && S.song.palette.includes(v.id)).length;
    return n ? ` 지금 바레 코드 ${n}개.` : '';
  })()}</p>
        </div>
      </div>
      <div class="sec">
        <h3>악보 모양</h3>
        <div class="field"><span class="lbl">운지표 위치</span>
          <div class="seg" role="group" aria-label="운지표 위치">
            <button type="button" data-act="dg-pos" data-pos="right" aria-pressed="${S.song.diagramPos === 'right'}">오른쪽</button>
            <button type="button" data-act="dg-pos" data-pos="bottom" aria-pressed="${S.song.diagramPos === 'bottom'}">맨 아래</button>
            <button type="button" data-act="dg-pos" data-pos="inline" aria-pressed="${S.song.diagramPos === 'inline'}">처음 나올 때</button>
          </div>
          <p class="hint">"처음 나올 때"는 각 코드가 처음 등장하는 마디 바로 밑에 작게 그려요.</p>
        </div>
        <div class="field"><span class="lbl">가사</span>
          <div class="seg" role="group" aria-label="가사 나누기">
            <button type="button" data-act="lyric-mode" data-v="line" aria-pressed="${!S.song.lyricMode}">4마디에 한 줄</button>
            <button type="button" data-act="lyric-mode" data-v="half" aria-pressed="${S.song.lyricMode === 'half'}">2마디에 한 줄</button>
            <button type="button" data-act="lyric-mode" data-v="bar" aria-pressed="${S.song.lyricMode === 'bar'}">마디마다 한 줄</button>
          </div>
          <div class="line"><button class="mini danger" type="button" data-act="lyrics-clear">가사 초기화</button></div>
          <p class="hint">"마디마다 한 줄"이면 가사 4줄이 악보 한 줄이 돼요. 바꾸면 적어 둔 가사는 자리에 맞게 합치거나 나눠 옮겨져요.</p>
        </div>
        <div class="field"><span class="lbl">한 줄에 마디</span>
          <div class="seg seg2" role="group" aria-label="한 줄에 마디 수">
            <button type="button" data-act="bars-line" data-n="4" aria-pressed="${S.song.barsPerLine !== 8}">4마디</button>
            <button type="button" data-act="bars-line" data-n="8" aria-pressed="${S.song.barsPerLine === 8}">8마디</button>
          </div>
          <p class="hint">8마디는 이어지는 두 줄을 나란히 붙여요. 섹션이 바뀌는 곳에서는 새 줄로 시작해요.</p>
        </div>
        <div class="field">
          <label class="chk"><input type="checkbox" id="opt-merge" ${S.song.mergeRepeats ? 'checked' : ''}> 같은 코드 줄 합치기</label>
          <p class="hint">이어지는 줄의 코드와 스트로크가 똑같으면 코드 줄은 한 번만 쓰고, 가사만 아래로 쌓아요. 합쳐진 줄에서 코드를 고치면 묶인 줄 모두 같이 바뀌어요.</p>
        </div>
        <div class="field"><span class="lbl">운지표 방향</span>
          <div class="seg seg2" role="group" aria-label="운지표 방향">
            <button type="button" data-act="dg-dir" data-dir="v" aria-pressed="${S.song.diagramDir !== 'h'}">세로 · 6번 줄 왼쪽</button>
            <button type="button" data-act="dg-dir" data-dir="h" aria-pressed="${S.song.diagramDir === 'h'}">가로 · 6번 줄 아래</button>
          </div>
        </div>
        <div class="toggles"><label><input type="checkbox" id="opt-order" ${S.song.showOrder ? 'checked' : ''}> 맨 위에 메모 칸 보이기</label></div>
        <p class="hint">메모는 악보 맨 위 칸을 눌러서 적어요. 글자색과 ↓↑ 기호도 거기서 넣어요.</p>
      </div>
      <div class="sec">
        <h3>악보 관리</h3>
        <div class="line"><button class="mini" type="button" data-act="song-dup">이 악보 복제</button>
        <button class="mini danger${S.armed === 'song' ? ' armed' : ''}" type="button" data-act="song-del">${delLabel}</button></div>
      </div>`;
}

/* ---------------- mutations ---------------- */

/** Runs once at start-up, in the same order the original single file ran its top-level code. */
export function init() {
  moreOpen = new Set();
  S.ptab = (() => {
    try {
      const t = localStorage.getItem('chordmaker.ptab');
      return ['chord', 'stroke'].includes(t) ? t : 'chord';
    } catch (e) {
      return 'chord';
    }
  })();
  S.rowMenu = false;
  // panel fold / expand — wired once (these used to be re-added on every panel render, so taps cancelled out)
  $('#pn').addEventListener('toggle', e => {
    const d = e.target;
    if (d.dataset && d.dataset.more) {
      if (d.open) moreOpen.add(d.dataset.more);else moreOpen.delete(d.dataset.more);
    }
  }, true);
  sizeSheet();
  window.addEventListener('resize', sizeSheet);
  $('#fold').addEventListener('click', e => {
    e.stopPropagation();
    setFold(!$('#panel').classList.contains('folded'));
  });
  document.querySelector('.tabs').addEventListener('click', e => {
    if (!$('#panel').classList.contains('folded')) return;
    if (e.target.closest('#fold') || e.target.closest('#grab')) return;
    setFold(false);
  });
  $('#grab').addEventListener('click', e => {
    e.stopPropagation();
    setFold(false);
    sizeSheet();
    const p = $('#panel');
    const on = !p.classList.contains('expanded');
    p.classList.toggle('expanded', on);
    $('#grab').setAttribute('aria-expanded', String(on));
    $('#grab').setAttribute('aria-label', on ? '편집란 작게 보기' : '편집란 크게 보기');
  });
}
