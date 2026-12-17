// Click/input/change handlers of the edit panel.
import { deleteSong, duplicateSong } from '../app/library.js';
import { S } from '../app/state.js';
import { saveOpts, snapshot, undo } from '../app/store.js';
import { toast } from '../app/ui.js';
import { TONES } from '../core/constants.js';
import { $, clone, fromTemplate, generateVoicing, normName, uid } from '../core/helpers.js';
import { addToPalette, changed, deleteVoicing, editVoicing, openVoicing } from '../editor/mutations.js';
import { clearMeasure, clearStroke, copyBars, copyRows, deleteSelRow, moveSel, pasteBars, pasteRows, stamp } from '../editor/selection.js';
import { LYK, lyN, openBulk, rowLyrics, rowN, setRowN } from '../lyrics/lyric-editor.js';
import { addVoicingAfter, nextTone, rowById, rowIndex, selMeasure, useCount } from '../model/queries.js';
import { REST, convertStrokes, fitArp, rangeBars, refit, syncRange, tabFret, tabOff } from '../music/arpeggio.js';
import { SLOT_CYCLE, slotN, slotsToTop, strokeSlots, strokeType } from '../music/strokes.js';
import { applyEasy, emptyRow, transposeSong } from '../music/transpose.js';
import { renderPanel, setPtab, setTab } from './panel.js';
import { buildUnits, copyStroke, pasteStroke, renderSheet, setPasteMode } from '../render/sheet.js';
import { refreshPicker, scheduleSave } from '../storage/persistence.js';

export let pn;

export function refreshSlots() {
  const m = selMeasure();
  const a = m && strokeSlots(m.top, slotN(m));
  document.querySelectorAll('.slot').forEach(el => {
    const c = a ? a[+el.dataset.i] : '-';
    el.classList.toggle('rest', c === '-');
    el.querySelector('.sv').textContent = c === '-' ? '·' : c;
  });
}

/** Runs once at start-up, in the same order the original single file ran its top-level code. */
export function init() {
  /* ---------------- panel events ---------------- */
  document.querySelector('.tabs').addEventListener('click', e => {
    const b = e.target.closest('.tab');
    if (b) {
      S.armed = null;
      setTab(b.dataset.tab);
    }
  });
  pn = $('#pn');
  pn.addEventListener('click', e => {
    const hit = e.target.closest('.hit');
    if (hit) {
      editVoicing(+hit.dataset.s, +hit.dataset.f);
      return;
    }
    const b = e.target.closest('[data-act]');
    if (!b || b.disabled) return;
    const act = b.dataset.act;
    if (act !== 'v-del' && act !== 'song-del' && act !== 'row-del') S.armed = null;
    const r = S.sel && rowById(S.sel.row),
      m = selMeasure();
    const v = S.vSel && S.song.voicings[S.vSel];
    switch (act) {
      case 'stamp':
        stamp(b.dataset.vid, e.shiftKey);
        $('#desk').focus({
          preventScroll: true
        });
        break;
      case 'nav-prev':
        moveSel(0, -1);
        break;
      case 'merge-on':
        snapshot();
        S.song.mergeRepeats = true;
        buildUnits();
        if (S.sel && S.hiddenRows.has(S.sel.row)) {
          let i = rowIndex(S.sel.row);
          while (i > 0 && S.hiddenRows.has(S.song.rows[i].id)) i--;
          S.sel = {
            row: S.song.rows[i].id,
            mi: S.sel.mi
          };
        }
        changed({
          panel: true
        });
        toast('같은 코드 줄을 합쳤어요. 곡 정보 · 모양에서 끌 수 있어요.');
        break;
      case 'nav-next':
        moveSel(0, 1, true);
        break;
      case 'paint-color':
        S.paintColor = b.dataset.c;
        renderPanel();
        break;
      case 'stroke-copy':
        copyStroke();
        break;
      case 'stroke-paste':
        pasteStroke(false);
        if (rangeBars()) {
          syncRange();
          changed({
            panel: true
          });
        }
        break;
      case 'range-mode':
        S.rangeMode = !S.rangeMode;
        if (!S.rangeMode) S.selEnd = null;
        renderSheet();
        renderPanel();
        if (S.rangeMode) toast('끝 마디를 눌러 범위를 정해요. PC에서는 Shift+클릭도 돼요.');
        break;
      case 'range-clear':
        S.selEnd = null;
        S.rangeMode = false;
        renderSheet();
        renderPanel();
        break;
      case 'chord-at':
        S.chordAt = +b.dataset.k;
        renderSheet();
        renderPanel();
        break;
      case 'bar-copy':
        copyBars();
        break;
      case 'bar-paste':
        pasteBars();
        break;
      case 'stroke-paste-row':
        pasteStroke(true);
        break;
      case 'paste-mode':
        setPasteMode(!S.pasteMode);
        break;
      case 'stamp-rest':
        stamp(REST, e.shiftKey);
        $('#desk').focus({
          preventScroll: true
        });
        break;
      case 'stroke-at':
        S.strokeAt = +b.dataset.k;
        renderSheet();
        renderPanel();
        break;
      case 'stroke-mode':
        {
          const v = b.dataset.v === 'chord' ? 'chord' : 'bar';
          {
            snapshot();
            const n = convertStrokes(v);
            if (!n) {
              S.history.pop();
              $('#undo').disabled = !S.history.length;
            } else {
              scheduleSave();
              toast(`코드가 여러 개인 마디 ${n}곳의 스트로크를 ${v === 'chord' ? '코드별로 나눠' : '마디 전체로 합쳐'}어요.`, '되돌리기', undo);
            }
          }
          S.opts.strokeMode = v;
          saveOpts();
          S.strokeAt = v === 'chord' ? 0 : -1;
          renderSheet();
          renderPanel();
          break;
        }
      case 'paint-ch':
        {
          if (!m) break;
          const i = +b.dataset.i;
          snapshot();
          const cs = (m.topColors || []).slice(0, Array.from(m.top).length);
          cs[i] = cs[i] === S.paintColor ? '' : S.paintColor;
          for (let j = 0; j < cs.length; j++) if (cs[j] == null) cs[j] = '';
          if (cs.some(Boolean)) m.topColors = cs;else delete m.topColors;
          syncRange();
          changed({
            panel: true
          });
          break;
        }
      case 'paint-all':
        if (!m || !m.top) break;
        snapshot();
        if (S.paintColor) m.topColors = Array.from(m.top).map(() => S.paintColor);else delete m.topColors;
        syncRange();
        changed({
          panel: true
        });
        break;
      case 'paint-clear':
        if (!m) break;
        snapshot();
        delete m.topColors;
        syncRange();
        changed({
          panel: true
        });
        break;
      case 'per-bar':
        S.opts.perBar = +b.dataset.n;
        S.half = 0;
        saveOpts();
        renderSheet();
        renderPanel();
        break;
      case 'edit-v':
        openVoicing(b.dataset.vid);
        break;
      case 'pal-add':
        addToPalette($('#pal-add').value);
        break;
      case 'clear':
        clearMeasure();
        break;
      case 'v-close':
        S.vSel = null;
        S.barrePending = null;
        renderPanel();
        break;
      case 'v-tone':
        snapshot();
        v.tone = b.dataset.tone;
        changed({
          panel: true
        });
        break;
      case 'base-':
      case 'base+':
        snapshot();
        v.base = Math.min(15, Math.max(1, v.base + (act === 'base+' ? 1 : -1)));
        delete v.blank;
        changed({
          panel: true
        });
        break;
      case 'mode':
        S.fingerMode = b.dataset.mode;
        S.barrePending = null;
        renderPanel();
        break;
      case 'v-tpl':
        {
          snapshot();
          const t = fromTemplate(v.name) || generateVoicing(v.name);
          if (t) Object.assign(v, {
            base: t.base,
            frets: t.frets,
            fingers: t.fingers,
            barre: t.barre
          });else Object.assign(v, {
            base: 1,
            frets: [0, 0, 0, 0, 0, 0],
            fingers: [0, 0, 0, 0, 0, 0],
            barre: null
          });
          delete v.blank;
          S.barrePending = null;
          changed({
            panel: true
          });
          break;
        }
      case 'v-dup':
        {
          snapshot();
          const nv = clone(v);
          nv.id = uid();
          nv.tone = nextTone(v.name);
          delete nv.blank;
          addVoicingAfter(nv, v.id);
          S.vSel = nv.id;
          changed({
            panel: true
          });
          toast(`${nv.name} ${TONES[nv.tone].name} 운지를 팔레트에 추가했어요. 점을 찍어 바꿔 보세요.`);
          break;
        }
      case 'v-del':
        deleteVoicing(S.vSel);
        break;
      case 'v-del-now':
        deleteVoicing(b.dataset.vid);
        break;
      case 'v-del-legacy':
        if (S.armed !== 'v') {
          S.armed = 'v';
          renderPanel();
          break;
        }
        S.armed = null;
        snapshot();
        {
          const dead = S.vSel,
            n = useCount(dead);
          S.song.rows.forEach(row => row.measures.forEach(x => {
            if (x.chords.includes(dead)) {
              x.chords = x.chords.filter(id => id !== dead);
              refit(x);
            }
          }));
          if (n) setTimeout(() => toast(`운지를 지우고 마디 ${n}곳에서도 뺐어요.`, '되돌리기', undo), 0);
        }
        delete S.song.voicings[S.vSel];
        S.song.palette = S.song.palette.filter(id => id !== S.vSel);
        S.vSel = null;
        changed({
          panel: true
        });
        break;
      case 'slot':
        {
          if (!m) break;
          const a = strokeSlots(m.top, slotN(m));
          if (!a) break;
          const i = +b.dataset.i;
          snapshot();
          a[i] = SLOT_CYCLE[a[i]] || '↓';
          m.top = slotsToTop(a);
          syncRange();
          changed({
            panel: true
          });
          requestAnimationFrame(() => {
            const nb = document.querySelector(`.slot[data-i="${i}"]`);
            if (nb) nb.focus({
              preventScroll: true
            });
          });
          break;
        }
      case 'preset':
        if (!m) break;
        snapshot();
        m.top = b.dataset.v;
        delete m.topColors;
        refit(m);
        syncRange();
        changed({
          panel: true
        });
        break;
      case 'refit-row':
        {
          if (!r) break;
          const before = JSON.stringify(r.measures.map(x => x.top));
          snapshot();
          r.measures.forEach(x => {
            x.top = fitArp(x.top, x.chords);
          });
          if (JSON.stringify(r.measures.map(x => x.top)) === before) {
            S.history.pop();
            $('#undo').disabled = !S.history.length;
            toast('이미 근음에 맞춰져 있어요');
          }
          changed({
            panel: true
          });
          break;
        }
      case 'row-color':
        {
          let i = rowIndex(r.id);
          while (i > 0 && !S.song.rows[i].label) i--;
          snapshot();
          S.song.rows[i].color = b.dataset.color;
          changed({
            panel: true
          });
          break;
        }
      case 'row-up':
      case 'row-down':
        {
          const i = rowIndex(r.id),
            j = i + (act === 'row-up' ? -1 : 1);
          if (j < 0 || j >= S.song.rows.length) break;
          snapshot();
          S.song.rows.splice(i, 1);
          S.song.rows.splice(j, 0, r);
          changed({
            panel: true
          });
          break;
        }
      case 'ptab':
        setPtab(b.dataset.t);
        renderPanel();
        break;
      case 'clear-stroke':
        clearStroke();
        break;
      case 'tab-cell':
        {
          if (!m) break;
          const s = +b.dataset.s,
            i = +b.dataset.i;
          const tb = m.tab || {
            n: 8,
            notes: []
          };
          const nt = tb.notes.find(q => q.s === s && q.i === i);
          if (nt) {
            S.fingerSel = {
              s,
              i
            };
            renderPanel();
            requestAnimationFrame(() => {
              const f = $('#tab-fret');
              if (f) f.focus();
            });
            break;
          }
          snapshot();
          tb.notes.push({
            s,
            i,
            f: null
          });
          m.tab = tb;
          S.fingerSel = {
            s,
            i
          };
          changed({
            panel: true
          });
          break;
        }
      case 'tab-slide':
        {
          if (!m || !m.tab || !S.fingerSel) break;
          const nt = m.tab.notes.find(q => q.s === S.fingerSel.s && q.i === S.fingerSel.i);
          if (!nt) break;
          snapshot();
          const cur = nt.f == null ? '' : String(nt.f);
          if (/^[\/\\]/.test(cur)) {
            const rest = cur.slice(1);
            nt.f = rest === '' ? null : /^\d+$/.test(rest) ? +rest : rest;
          } else nt.f = '/' + (cur === 'x' ? '' : cur);
          changed({
            panel: true
          });
          break;
        }
      case 'tab-auto':
      case 'tab-del':
      case 'tab-x':
        {
          if (!m || !m.tab || !S.fingerSel) break;
          const at = m.tab.notes.findIndex(q => q.s === S.fingerSel.s && q.i === S.fingerSel.i);
          if (at < 0) break;
          snapshot();
          if (act === 'tab-auto') m.tab.notes[at].f = null;else if (act === 'tab-x') m.tab.notes[at].f = 'x';else {
            m.tab.notes.splice(at, 1);
            S.fingerSel = null;
            if (!m.tab.notes.length) delete m.tab;
          }
          changed({
            panel: true
          });
          break;
        }
      case 'tab-inc':
      case 'tab-dec':
        {
          if (!m) break;
          const tb = m.tab || {
            n: 8,
            notes: []
          };
          const nn = Math.max(1, Math.min(16, (tb.n || 8) + (act === 'tab-inc' ? 1 : -1)));
          snapshot();
          tb.n = nn;
          tb.notes = tb.notes.filter(q => q.i < nn);
          if (tb.notes.length || nn !== 8) m.tab = tb;else delete m.tab;
          changed({
            panel: true
          });
          break;
        }
      case 'play-kind':
        S.opts.playKind = ['arp', 'finger'].includes(b.dataset.v) ? b.dataset.v : 'stroke';
        saveOpts();
        renderPanel();
        if (S.opts.playKind === 'arp') requestAnimationFrame(() => {
          const i = $('#m-top');
          if (i) i.focus();
        });
        break;
      case 'row-menu':
        S.rowMenu = !S.rowMenu;
        renderPanel();
        break;
      case 'slot-inc':
      case 'slot-dec':
        {
          if (!m) break;
          const cur = strokeSlots(m.top, slotN(m));
          if (!cur) break;
          const nn = Math.max(1, Math.min(16, cur.length + (act === 'slot-inc' ? 1 : -1)));
          if (nn === cur.length) break;
          snapshot();
          if (nn === 8) delete m.n;else m.n = nn;
          m.top = slotsToTop(cur.slice(0, nn));
          if (m.topColors) {
            const cs = m.topColors.slice(0, Array.from(m.top).length);
            if (cs.some(Boolean)) m.topColors = cs;else delete m.topColors;
          }
          if (rangeBars()) {
            const src = rowById(S.sel.row).measures[S.sel.mi];
            rangeBars().forEach(x => {
              if (x.m !== src) {
                if (nn === 8) delete x.m.n;else x.m.n = nn;
              }
            });
            syncRange();
          }
          changed({
            panel: true
          });
          break;
        }
      case 'row-lyn':
        {
          if (!r) break;
          const nb = +b.dataset.n;
          if (rowN(r) === nb) break;
          snapshot();
          setRowN(r, nb);
          changed({
            panel: true
          });
          break;
        }
      case 'open-lyrics':
        openBulk('lyric');
        break;
      case 'row-copy':
        copyRows(false);
        break;
      case 'sec-copy':
        copyRows(true);
        break;
      case 'row-paste':
        pasteRows();
        break;
      case 'row-dup':
        {
          snapshot();
          const c = clone(r);
          c.id = uid();
          c.label = '';
          S.song.rows.splice(rowIndex(r.id) + 1, 0, c);
          S.sel = {
            row: c.id,
            mi: 0
          };
          changed({
            panel: true
          });
          break;
        }
      case 'row-add':
        {
          snapshot();
          const nr = emptyRow('');
          S.song.rows.splice(rowIndex(r.id) + 1, 0, nr);
          S.sel = {
            row: nr.id,
            mi: 0
          };
          changed({
            panel: true
          });
          break;
        }
      case 'row-del':
        deleteSelRow();
        break;
      case 'dg-pos':
        snapshot();
        S.song.diagramPos = b.dataset.pos;
        changed({
          panel: true
        });
        break;
      case 'dg-dir':
        snapshot();
        S.song.diagramDir = b.dataset.dir;
        changed({
          panel: true
        });
        break;
      case 'tr-up':
      case 'tr-down':
        {
          snapshot();
          transposeSong(act === 'tr-up' ? 1 : -1);
          S.song.keyShift = (S.song.keyShift || 0) + (act === 'tr-up' ? 1 : -1);
          if (!S.song.keyShift) delete S.song.keyShift;
          changed({
            panel: true
          });
          toast(act === 'tr-up' ? '반음 올렸어요.' : '반음 내렸어요.', '되돌리기', undo);
          break;
        }
      case 'tr-orig':
        {
          const s = S.song.keyShift || 0;
          if (!s) break;
          snapshot();
          transposeSong(-s);
          delete S.song.keyShift;
          changed({
            panel: true
          });
          toast('원키로 돌렸어요.', '되돌리기', undo);
          break;
        }
      case 'capo-up':
      case 'capo-down':
        {
          const cn = +(String(S.song.capo || '').match(/\d+/) || ['0'])[0];
          const nc = cn + (act === 'capo-up' ? 1 : -1);
          if (nc < 0 || nc > 12) {
            toast(nc < 0 ? '이미 카포가 없어요' : '카포는 12까지예요');
            break;
          }
          snapshot();
          transposeSong(act === 'capo-up' ? -1 : 1);
          S.song.capo = nc > 0 ? `${nc} Capo` : 'No Capo';
          changed({
            panel: true
          });
          toast(`${S.song.capo}로 옮겼어요. 소리는 그대로예요.`, '되돌리기', undo);
          break;
        }
      case 'lyrics-clear':
        {
          if (!S.song.rows.some(row => LYK.some(k => row[k]) || row.lyric2)) {
            toast('지울 가사가 없어요');
            break;
          }
          snapshot();
          S.song.rows.forEach(row => {
            row.lyric = '';
            LYK.slice(1).forEach(k => delete row[k]);
            delete row.lyric2;
          });
          changed({
            panel: true
          });
          toast('가사를 모두 지웠어요.', '되돌리기', undo);
          break;
        }
      case 'lyric-mode':
        {
          const v = ['half', 'bar'].includes(b.dataset.v) ? b.dataset.v : 'line';
          if ((S.song.lyricMode || 'line') === v) break;
          snapshot();
          const N = lyN(),
            M = v === 'bar' ? 4 : v === 'half' ? 2 : 1;
          S.song.rows.forEach(row => {
            if (row.lyN) return; // lines with their own cell count keep it
            const slots = ['', '', '', ''];
            rowLyrics(row, N).forEach((t, i) => {
              slots[i * 4 / N] = t;
            });
            LYK.forEach(k => {
              if (k !== 'lyric') delete row[k];
            });
            for (let j = 0; j < M; j++) {
              const t = slots.slice(j * 4 / M, (j + 1) * 4 / M).filter(Boolean).join(' ');
              if (j === 0) row.lyric = t;else if (t) row[LYK[j]] = t;
            }
          });
          if (v === 'line') delete S.song.lyricMode;else S.song.lyricMode = v;
          changed({
            panel: true
          });
          break;
        }
      case 'bars-line':
        snapshot();
        S.song.barsPerLine = +b.dataset.n;
        changed({
          panel: true
        });
        break;
      case 'song-dup':
        duplicateSong();
        break;
      case 'song-del':
        if (S.armed !== 'song') {
          S.armed = 'song';
          renderPanel();
          break;
        }
        S.armed = null;
        deleteSong();
        break;
    }
  });
  pn.addEventListener('keydown', e => {
    // arpeggio box: Enter / Tab goes to the next chord (코드별) or bar and keeps typing there
    if (e.target.id === 'm-top' && S.opts.playKind === 'arp' && (e.key === 'Enter' || e.key === 'Tab') && !e.isComposing && S.sel) {
      e.preventDefault();
      const dir = e.shiftKey ? -1 : 1;
      const raw = rowById(S.sel.row).measures[S.sel.mi];
      if (S.opts.strokeMode === 'chord' && S.strokeAt >= 0 && raw.chords.length > 1 && S.strokeAt + dir >= 0 && S.strokeAt + dir < raw.chords.length) {
        S.strokeAt += dir;
        renderSheet();
        renderPanel();
      } else {
        moveSel(0, dir, true);
        if (S.opts.strokeMode === 'chord') {
          const nm = rowById(S.sel.row).measures[S.sel.mi];
          S.strokeAt = dir < 0 && nm.chords.length > 1 ? nm.chords.length - 1 : 0;
          renderSheet();
          renderPanel();
        }
      }
      requestAnimationFrame(() => {
        const i = $('#m-top');
        if (i) {
          i.focus();
          i.select();
        }
      });
      return;
    }
    if (e.target.id === 'pal-add' && e.key === 'Enter' && !e.isComposing) {
      e.preventDefault();
      addToPalette(e.target.value);
    }
  });
  S.panelSnap = false;
  S.slotTimer = null;
  pn.addEventListener('focusin', () => {
    S.panelSnap = false;
  });
  pn.addEventListener('input', e => {
    const t = e.target;
    if (t.id === 'pal-add') {
      const v = t.value.trim();
      if (v.length >= 2 && !/\s/.test(v)) t.setAttribute('list', 'chord-names');else t.removeAttribute('list');
      return;
    }
    if (t.id === 'tab-fret') {
      const m = selMeasure();
      if (!m || !m.tab || !S.fingerSel) return;
      const nt = m.tab.notes.find(q => q.s === S.fingerSel.s && q.i === S.fingerSel.i);
      if (!nt) return;
      let d = t.value.trim();
      if (/^[xX×]/.test(d)) d = 'x';else {
        const mm = /^([\/\\]?)\D*(\d{0,2})/.exec(d);
        d = mm ? mm[1] + mm[2] : '';
      }
      if (d !== t.value) t.value = d;
      if (!S.panelSnap) {
        snapshot();
        S.panelSnap = true;
      }
      nt.f = d === '' ? null : d === 'x' ? 'x' : /^\d+$/.test(d) ? +d : d;
      changed();
      const cell = document.querySelector(`.tc[data-s="${nt.s}"][data-i="${nt.i}"]`);
      if (cell) {
        cell.textContent = tabFret(m, nt);
        cell.classList.toggle('own', tabOff(m, nt));
      }
      return;
    }
    if (t.id === 's-capo') {
      // digits only; the sheet shows "3 Capo" or "No Capo"
      const d = t.value.replace(/\D/g, '').slice(0, 2);
      if (d !== t.value) t.value = d;
      if (!S.panelSnap) {
        snapshot();
        S.panelSnap = true;
      }
      S.song.capo = d && +d > 0 ? `${+d} Capo` : 'No Capo';
      changed();
      return;
    }
    if (t.id === 'm-top') {
      const m = selMeasure();
      if (!m) return;
      if (!S.panelSnap) {
        snapshot();
        S.panelSnap = true;
      }
      const conv = strokeType(t.value);
      if (conv !== t.value) {
        const p = t.selectionStart;
        t.value = conv;
        try {
          t.setSelectionRange(p, p);
        } catch (er) {/* ignore */}
      }
      m.top = conv;
      syncRange();
      changed();
      clearTimeout(S.slotTimer);
      S.slotTimer = setTimeout(refreshSlots, 120);
      return;
    }
    if (t.id === 'v-name') {
      const v = S.song.voicings[S.vSel];
      const n = normName(t.value);
      if (n) {
        if (!S.panelSnap) {
          snapshot();
          S.panelSnap = true;
        }
        v.name = n;
        changed();
      }
      return;
    }
    if (t.dataset.sf) {
      if (!S.panelSnap) {
        snapshot();
        S.panelSnap = true;
      }
      S.song[t.dataset.sf] = t.value;
      if (t.dataset.sf === 'memo') delete S.song.memoHtml;
      changed();
      if (t.dataset.sf === 'title') refreshPicker();
    }
  });
  pn.addEventListener('change', e => {
    const t = e.target;
    if (t.id === 'opt-advance') {
      S.opts.advance = t.checked;
      saveOpts();
    } else if (t.id === 'opt-root') {
      S.opts.autoRoot = t.checked;
      saveOpts();
    } else if (t.id === 'opt-easy') {
      snapshot();
      S.song.easy = t.checked;
      applyEasy(t.checked);
      if (!t.checked) delete S.song.easy;
      changed({
        panel: true
      });
    } else if (t.id === 'opt-order') {
      snapshot();
      S.song.showOrder = t.checked;
      changed();
    } else if (t.id === 'opt-merge') {
      snapshot();
      S.song.mergeRepeats = t.checked;
      if (S.sel && S.song.mergeRepeats) {
        buildUnits();
        if (S.hiddenRows.has(S.sel.row)) {
          let i = rowIndex(S.sel.row);
          while (i > 0 && S.hiddenRows.has(S.song.rows[i].id)) i--;
          S.sel = {
            row: S.song.rows[i].id,
            mi: S.sel.mi
          };
        }
      }
      changed({
        panel: true
      });
    } else if (t.id === 'v-name' || t.dataset.sf === 'link') renderPanel();
  });

  /* ---------------- global ---------------- */
}
