// PDF / JPG / PNG export.
import { S } from '../app/state.js';
import { setStatus, toast } from '../app/ui.js';
import { $ } from '../core/helpers.js';
import { commitTyping } from '../editor/typing.js';
import { renderSheet } from '../render/sheet.js';

export let toBlob;

/* ---------------- export: PDF / JPG / PNG ---------------- */
export async function renderPageCanvases() {
  if (document.activeElement) document.activeElement.blur();
  if (S.typing) commitTyping();
  const keepSel = S.sel;
  S.sel = null;
  renderSheet();
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;left:-10000px;top:0;width:794px;';
  document.body.appendChild(host);
  try {
    const out = [];
    for (const pg of document.querySelectorAll('#pages .page')) {
      const c = pg.cloneNode(true);
      c.style.boxShadow = 'none';
      c.querySelectorAll('.sr-lyric.v2').forEach(e => {
        if (!e.textContent.trim()) e.remove();
      });
      c.querySelectorAll('.sm-top.v2').forEach(e => {
        if (!e.textContent.trim()) e.innerHTML = '';
      });
      c.querySelectorAll('.sr-lyric').forEach(e => {
        if (!e.textContent.trim()) {
          e.textContent = '';
          e.classList.add('blank-row');
        }
      });
      c.querySelectorAll('[contenteditable]').forEach(e => e.removeAttribute('contenteditable'));
      c.querySelectorAll('.ch.rest, .sr-pick').forEach(e => e.remove());
      c.querySelectorAll('.pickable').forEach(e => e.classList.remove('pickable'));
      // stroke marks: never clip in the picture (the canvas measures text a little wider than the screen)
      c.querySelectorAll('.sm-top, .sm-top .tp').forEach(e => {
        e.style.overflow = 'visible';
        e.style.letterSpacing = '0.12em';
        e.style.lineHeight = '15px';
      });
      c.querySelectorAll('.memo').forEach(e => {
        if (!e.textContent.trim()) e.remove();
      });
      c.querySelectorAll('.ed:empty').forEach(e => e.remove());
      c.querySelectorAll('.sh-info').forEach(e => {
        if (!e.querySelector('.seq')) e.replaceWith(Object.assign(document.createElement('div'), {
          className: 'sh-rule'
        }));
      });
      host.innerHTML = '';
      host.appendChild(c);
      out.push(await window.html2canvas(c, {
        scale: 2,
        backgroundColor: '#ffffff',
        logging: false
      }));
    }
    return out;
  } finally {
    host.remove();
    S.sel = keepSel;
    renderSheet();
  }
}

export async function exportAs(kind) {
  if (S.exporting) return;
  const label = kind === 'pdf' ? 'PDF' : kind.split('-')[0].toUpperCase() + ' 이미지';
  if (!window.html2canvas || kind === 'pdf' && !window.jspdf) {
    toast('저장 도구를 불러오는 중이에요. 잠시 후 다시 눌러 주세요.');
    return;
  }
  if (!S.downloads) {
    toast('이 화면에서는 파일 저장을 쓸 수 없어요.');
    return;
  }
  S.exporting = true;
  $('#save-btn').disabled = true;
  setStatus(label + ' 만드는 중…');
  const name = (S.song.title || '코드 악보').replace(/[\\/:*?"<>|]/g, '').trim() || '코드 악보';
  try {
    const canvases = await renderPageCanvases();
    if (/-each$/.test(kind)) {
      const ext = kind.split('-')[0];
      for (let i = 0; i < canvases.length; i++) {
        const pb = await toBlob(canvases[i], ext === 'jpg' ? 'image/jpeg' : 'image/png', 0.92);
        setStatus(`${i + 1} / ${canvases.length}장 저장 중…`);
        await S.downloads.save({
          filename: `${name} (${i + 1}).${ext}`,
          data: pb
        });
      }
      setStatus(`${label} ${canvases.length}장을 저장했어요`);
      return;
    }
    let blob;
    if (kind === 'pdf') {
      const pdf = new window.jspdf.jsPDF({
        orientation: 'p',
        unit: 'mm',
        format: 'a4'
      });
      canvases.forEach((cv, i) => {
        if (i > 0) pdf.addPage();
        pdf.addImage(cv.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, 210, 297);
      });
      blob = pdf.output('blob');
    } else {
      let cv = canvases[0];
      if (canvases.length > 1) {
        const gap = 24;
        cv = document.createElement('canvas');
        cv.width = canvases[0].width;
        cv.height = canvases.reduce((h, c) => h + c.height, 0) + gap * (canvases.length - 1);
        const ctx = cv.getContext('2d');
        ctx.fillStyle = '#E6E2DA';
        ctx.fillRect(0, 0, cv.width, cv.height);
        let y = 0;
        canvases.forEach(c => {
          ctx.drawImage(c, 0, y);
          y += c.height + gap;
        });
      }
      blob = await toBlob(cv, kind === 'jpg' ? 'image/jpeg' : 'image/png', 0.92);
    }
    await S.downloads.save({
      filename: name + '.' + kind,
      data: blob
    });
    setStatus(label + '를 저장했어요');
  } catch (e) {
    const code = e && e.code;
    if (code === 'declined') setStatus('저장을 취소했어요');else if (code === 'rate_limited') toast('저장 창이 이미 열려 있어요.');else if (code === 'too_large') toast('파일이 너무 커요. PDF로 저장해 보세요.');else {
      setStatus(label + '를 만들지 못했어요');
      toast(label + '를 만들지 못했어요. 한 번 더 눌러 주세요.');
    }
  } finally {
    S.exporting = false;
    $('#save-btn').disabled = false;
  }
}

export function toggleSaveMenu(open) {
  const m = $('#save-menu'),
    b = $('#save-btn');
  const show = open == null ? m.hidden : open;
  if (show) {
    const n = document.querySelectorAll('#pages .page').length;
    m.querySelectorAll('[data-multi]').forEach(x => {
      x.hidden = n < 2;
      x.querySelector('span').textContent = `${n}장을 파일 ${n}개로 저장해요`;
    });
    [['jpg', 'JPG'], ['png', 'PNG']].forEach(([k, t]) => {
      const x = m.querySelector(`[data-save="${k}"] b`);
      if (x) x.textContent = n > 1 ? `${t} 한 장으로` : `${t} 이미지`;
    });
  }
  m.hidden = !show;
  b.setAttribute('aria-expanded', String(show));
  if (show) {
    const f = m.querySelector('button');
    if (f) f.focus();
  }
}

/** Runs once at start-up, in the same order the original single file ran its top-level code. */
export function init() {
  toBlob = (cv, type, q) => new Promise((res, rej) => cv.toBlob(b => b ? res(b) : rej(new Error('blob')), type, q));
  S.exporting = false;
  $('#save-btn').addEventListener('click', e => {
    e.stopPropagation();
    toggleSaveMenu();
  });
  $('#save-menu').addEventListener('click', e => {
    const b = e.target.closest('[data-save]');
    if (!b) return;
    toggleSaveMenu(false);
    exportAs(b.dataset.save);
  });
  $('#save-menu').addEventListener('keydown', e => {
    const items = [...$('#save-menu').querySelectorAll('button')].filter(x => !x.hidden);
    const i = items.indexOf(document.activeElement);
    if (e.key === 'Escape') {
      e.preventDefault();
      toggleSaveMenu(false);
      $('#save-btn').focus();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      items[(i + 1) % items.length].focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      items[(i - 1 + items.length) % items.length].focus();
    }
  });
  document.addEventListener('click', e => {
    if (!e.target.closest('#export-pdf')) {
      const m = $('#save-menu');
      if (m && !m.hidden) toggleSaveMenu(false);
    }
  });

  /* ---------------- boot ---------------- */
}
