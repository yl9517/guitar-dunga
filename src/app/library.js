// Home: song library, search, favourites, done/wip.
import { S } from './state.js';
import { setStatus, toast } from './ui.js';
import { $, clone, esc, uid } from '../core/helpers.js';
import { newSong } from '../music/transpose.js';
import { renderPanel } from '../panel/panel.js';
import { renderSheet } from '../render/sheet.js';
import { fetchSong, flush, lsRead, lsWrite, metaOf, openSong, scheduleSave, setMeta } from '../storage/persistence.js';

export let toggleFav;

export function setHash(h) {
  if (location.hash === '#' + h) return;
  try {
    window.history.replaceState(null, '', '#' + h);
  } catch (e) {
    try {
      location.hash = h;
    } catch (e2) {/* ignore */}
  }
}

export async function showHome() {
  await flush();
  S.view = 'home';
  $('#bench').hidden = true;
  $('#home').hidden = false;
  $('#undo').hidden = true;
  $('#export-pdf').hidden = true;
  $('#go-home').hidden = true;
  $('#bulk-open').hidden = true;
  $('#doc').hidden = true;
  $('.brand').hidden = false;
  $('#new-song').hidden = false;
  setHash('library');
  renderHome();
  setStatus(S.db ? '' : '이 브라우저에만 저장돼요');
}

export async function showEditor(id) {
  if (!(S.song && S.song.id === id)) {
    if (S.song) await flush();
    const s = await fetchSong(id);
    if (!s) {
      toast('악보를 찾지 못했어요');
      showHome();
      return;
    }
    S.view = 'edit';
    $('#home').hidden = true;
    $('#bench').hidden = false;
    openSong(s);
  } else {
    S.view = 'edit';
    $('#home').hidden = true;
    $('#bench').hidden = false;
    renderSheet();
    renderPanel();
  }
  $('#undo').hidden = false;
  $('#export-pdf').hidden = false;
  $('#go-home').hidden = false;
  $('#bulk-open').hidden = false;
  $('#doc').hidden = false;
  $('.brand').hidden = true;
  $('#new-song').hidden = true;
  setHash(id);
  setStatus('저장됨');
  window.scrollTo(0, 0);
}

export async function createSong() {
  await flush();
  const s = newSong();
  setMeta(metaOf(s, Date.now()));
  S.view = 'edit';
  $('#home').hidden = true;
  $('#bench').hidden = false;
  $('#undo').hidden = false;
  $('#export-pdf').hidden = false;
  $('#go-home').hidden = false;
  $('#bulk-open').hidden = false;
  $('#doc').hidden = false;
  $('.brand').hidden = true;
  $('#new-song').hidden = true;
  openSong(s);
  setHash(s.id);
  scheduleSave();
  setTimeout(() => {
    const i = $('#pal-add');
    if (i) i.focus();
  }, 0);
  toast('새 악보예요. 아래 코드 탭에 이 곡 코드를 적고, 가사는 위쪽 "가사" 버튼으로 붙여넣으세요.');
}

export function ago(ts) {
  if (!ts) return '';
  const d = (Date.now() - ts) / 1000;
  if (d < 60) return '방금 전';
  if (d < 3600) return Math.floor(d / 60) + '분 전';
  if (d < 86400) return Math.floor(d / 3600) + '시간 전';
  if (d < 86400 * 7) return Math.floor(d / 86400) + '일 전';
  const t = new Date(ts);
  return t.getFullYear() + '. ' + (t.getMonth() + 1) + '. ' + t.getDate() + '.';
}

export function renderHome() {
  const q = ($('#home-q').value || '').trim().toLowerCase();
  const list = S.songs.slice().sort((a, b) => Number(!!a.done) - Number(!!b.done) || Number(!!b.fav) - Number(!!a.fav) || (b.updatedAt || 0) - (a.updatedAt || 0)).filter(m => {
    if (!q) return true;
    const hay = (m.title + ' ' + m.artist + ' ' + (m.chords || []).join(' ') + ' ' + (m.find || '')).toLowerCase();
    return q.split(/\s+/).filter(Boolean).every(w => hay.includes(w) || hay.replace(/\s+/g, '').includes(w));
  }).filter(m => !S.favOnly || m.fav);
  $('#home-count').textContent = (S.songs.length ? `악보 ${S.songs.length}개` : '') + (S.db ? '' : (S.songs.length ? ' · ' : '') + '이 브라우저에만 저장돼요');
  const cards = list.map(m => {
    const prev = (m.preview || []).filter(r => r.m.some(Boolean));
    const sheet = prev.length ? prev.map(r => `<div class="mrow"><span class="ml">${esc(r.l)}</span><div class="mbars">${r.m.map(c => `<span>${esc(c)}</span>`).join('')}</div></div>`).join('') : '<p class="empty">아직 코드가 없어요</p>';
    const del = S.homeArmed === m.id;
    return `<article class="card${m.fav ? ' is-fav' : ''}">
        <button type="button" class="card-fav${m.fav ? ' on' : ''}" data-hact="fav" data-id="${esc(m.id)}" aria-pressed="${!!m.fav}" aria-label="${m.fav ? '즐겨찾기 해제' : '즐겨찾기'}" title="${m.fav ? '즐겨찾기 해제' : '즐겨찾기'}">${m.fav ? '★' : '☆'}</button>
        <button type="button" class="card-open" data-open="${esc(m.id)}" aria-label="${esc(m.title)} 열기">
          <div class="card-sheet" aria-hidden="true">${sheet}</div>
          <div class="card-meta"><h2>${m.done ? '' : '<span class="tag-wip">편집중</span>'}${esc(m.title)}</h2><span class="ar">${esc(m.artist || '아티스트 없음')}</span>
            <span class="tm">${m.rows || 0}줄 · 코드 ${(m.chords || []).length}개 · ${esc(ago(m.updatedAt))}</span></div>
        </button>
        <div class="card-acts">
          <button class="mini" type="button" data-hact="done" data-id="${esc(m.id)}">${m.done ? '편집중으로' : '완성'}</button>
          <button class="mini" type="button" data-hact="dup" data-id="${esc(m.id)}">복제</button>
          <button class="mini danger${del ? ' armed' : ''}" type="button" data-hact="del" data-id="${esc(m.id)}">${del ? '정말 삭제' : '삭제'}</button>
        </div>
      </article>`;
  }).join('');
  const newCard = q || S.favOnly ? '' : `<article class="card new"><button type="button" class="card-open" data-hact="new"><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"></path></svg>새 악보 만들기</button></article>`;
  $('#cards').innerHTML = (list.length ? cards : `<p class="home-empty">${S.favOnly && !q ? '즐겨찾기한 악보가 없어요. 카드의 ☆를 눌러 추가하세요.' : q ? '찾는 악보가 없어요.' : '아직 악보가 없어요. 첫 악보를 만들어 보세요.'}</p>`) + newCard;
}

// fav (★) and done (완성) both live in the song itself; saving keeps its place in time
export async function toggleFlag(id, key) {
  const meta = S.songs.find(x => x.id === id);
  const s = S.song && S.song.id === id ? S.song : await fetchSong(id);
  if (!s) return;
  s[key] = !s[key];
  if (meta) meta[key] = s[key];
  if (key === 'done') toast(s.done ? '완성으로 표시했어요. 되돌리려면 홈 카드의 "편집중으로"를 눌러요.' : '편집중으로 돌렸어요. 홈 맨 위에 보여요.');
  const body = {
    title: s.title || '제목 없는 곡',
    artist: s.artist || '',
    updatedAt: meta && meta.updatedAt || Date.now(),
    song: clone(s)
  };
  if (S.db) {
    try {
      await S.db.doc('songs/' + id).set(body);
    } catch (e) {
      s[key] = !s[key];
      if (meta) meta[key] = s[key];
      toast('저장하지 못했어요. 다시 눌러 주세요.');
    }
  } else {
    const map = lsRead();
    map[id] = body;
    lsWrite(map);
  }
  if (S.view === 'home') renderHome();
  refreshFavBtn();
}

export function refreshFavBtn() {
  const d = $('#doc-done');
  // only the "완성하기" action shows here; once done it disappears (홈 카드에서 편집중으로 되돌릴 수 있어요)
  if (d && S.song) {
    d.textContent = '완성하기';
    d.hidden = !!S.song.done;
    d.title = '다 만들었으면 눌러 주세요';
  }
  const b = $('#doc-fav');
  if (!b || !S.song) return;
  b.textContent = S.song.fav ? '★' : '☆';
  b.classList.toggle('on', !!S.song.fav);
  b.setAttribute('aria-pressed', String(!!S.song.fav));
  b.title = S.song.fav ? '즐겨찾기 해제' : '즐겨찾기';
}

export async function duplicateSong() {
  await flush();
  const s = clone(S.song);
  s.id = 's' + uid();
  s.title = S.song.title + ' (복사본)';
  s.done = false;
  setMeta(metaOf(s, Date.now()));
  openSong(s);
  setHash(s.id);
  scheduleSave();
  toast('복사본을 만들었어요.');
}

export async function deleteSong() {
  const id = S.song.id;
  clearTimeout(S.saveTimer);
  if (S.db) {
    try {
      await S.db.doc('songs/' + id).delete();
    } catch (e) {
      setStatus('삭제하지 못했어요');
      return;
    }
  } else {
    const map = lsRead();
    delete map[id];
    lsWrite(map);
  }
  S.songs = S.songs.filter(s => s.id !== id);
  S.song = null;
  await showHome();
  toast('악보를 삭제했어요.');
}

/* ---------------- export: PDF / JPG / PNG ---------------- */

/** Runs once at start-up, in the same order the original single file ran its top-level code. */
export function init() {
  S.view = 'home';
  S.homeArmed = null;
  $('#cards').addEventListener('click', async e => {
    const open = e.target.closest('[data-open]');
    if (open) {
      S.homeArmed = null;
      showEditor(open.dataset.open);
      return;
    }
    const b = e.target.closest('[data-hact]');
    if (!b) return;
    const act = b.dataset.hact,
      id = b.dataset.id;
    if (act !== 'del') S.homeArmed = null;
    if (act === 'fav') {
      toggleFav(id);
      return;
    }
    if (act === 'done') {
      toggleFlag(id, 'done');
      return;
    }
    if (act === 'new') {
      createSong();
      return;
    }
    if (act === 'dup') {
      const s = await fetchSong(id);
      if (!s) return;
      s.id = 's' + uid();
      s.title = (s.title || '제목 없는 곡') + ' (복사본)';
      s.done = false;
      const now = Date.now();
      const body = {
        title: s.title,
        artist: s.artist || '',
        updatedAt: now,
        song: s
      };
      if (S.db) {
        try {
          await S.db.doc('songs/' + s.id).set(body);
        } catch (er) {
          toast('복제하지 못했어요');
          return;
        }
      } else {
        const map = lsRead();
        map[s.id] = body;
        lsWrite(map);
      }
      setMeta(metaOf(s, now));
      renderHome();
      toast('복사본을 만들었어요.');
      return;
    }
    if (act === 'del') {
      if (S.homeArmed !== id) {
        S.homeArmed = id;
        renderHome();
        return;
      }
      S.homeArmed = null;
      if (S.db) {
        try {
          await S.db.doc('songs/' + id).delete();
        } catch (er) {
          toast('삭제하지 못했어요');
          return;
        }
      } else {
        const map = lsRead();
        delete map[id];
        lsWrite(map);
      }
      S.songs = S.songs.filter(m => m.id !== id);
      if (S.song && S.song.id === id) S.song = null;
      renderHome();
      toast('악보를 삭제했어요.');
    }
  });
  $('#home-q').addEventListener('input', renderHome);
  document.addEventListener('keydown', e => {
    if (S.view !== 'home' || e.key !== '/' || e.metaKey || e.ctrlKey) return;
    const a = document.activeElement;
    if (a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.isContentEditable)) return;
    e.preventDefault();
    $('#home-q').focus();
  });
  $('#home-q').addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      e.target.value = '';
      renderHome();
    }
  });
  // favourites: kept in each song (so they follow the song everywhere); starred songs sort first
  S.favOnly = false;
  toggleFav = id => toggleFlag(id, 'fav');
  {
    const hb = document.createElement('button');
    hb.type = 'button';
    hb.id = 'home-fav';
    hb.className = 'btn';
    hb.setAttribute('aria-pressed', 'false');
    hb.textContent = '☆ 즐겨찾기만';
    $('#home-q').after(hb);
    hb.addEventListener('click', () => {
      S.favOnly = !S.favOnly;
      hb.setAttribute('aria-pressed', String(S.favOnly));
      hb.classList.toggle('on', S.favOnly);
      hb.textContent = (S.favOnly ? '★' : '☆') + ' 즐겨찾기만';
      renderHome();
    });
    const dt = $('#doc-title');
    if (dt) {
      const db2 = document.createElement('button');
      db2.type = 'button';
      db2.id = 'doc-fav';
      db2.className = 'doc-fav';
      db2.textContent = '☆';
      db2.setAttribute('aria-label', '이 악보 즐겨찾기');
      dt.after(db2);
      db2.addEventListener('click', e => {
        e.stopPropagation();
        if (S.song) toggleFav(S.song.id);
      });
      const dn = document.createElement('button');
      dn.type = 'button';
      dn.id = 'doc-done';
      dn.className = 'doc-done';
      dn.textContent = '완성하기';
      db2.after(dn);
      dn.addEventListener('click', e => {
        e.stopPropagation();
        if (S.song) toggleFlag(S.song.id, 'done');
      });
    }
  }
  $('#home-new').addEventListener('click', createSong);
  $('#new-song').addEventListener('click', createSong);
  $('#go-home').addEventListener('click', showHome);
  $('.brand').addEventListener('click', showHome);
  window.addEventListener('hashchange', () => {
    const h = location.hash.slice(1);
    if (!h || h === 'library') {
      if (S.view !== 'home') showHome();
    } else if (!(S.view === 'edit' && S.song && S.song.id === h) && S.songs.some(m => m.id === h)) showEditor(h);
  });
}
