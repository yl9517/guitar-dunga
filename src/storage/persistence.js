// Saving and loading songs (adapter: claude.ai db or localStorage).
import { refreshFavBtn } from '../app/library.js';
import { S } from '../app/state.js';
import { updRedo } from '../app/store.js';
import { setStatus } from '../app/ui.js';
import { TONES } from '../core/constants.js';
import { $, clone, fromTemplate, generateVoicing, normBase } from '../core/helpers.js';
import { commitTyping } from '../editor/typing.js';
import { setTab } from '../panel/panel.js';
import { renderSheet, syncMerged } from '../render/sheet.js';

export let LS_KEY;

export function lsRead() {
  try {
    return JSON.parse(localStorage.getItem(LS_KEY) || '{}');
  } catch (e) {
    return {};
  }
}

export function lsWrite(map) {
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(map));
    return true;
  } catch (e) {
    return false;
  }
}

export function scheduleSave() {
  if (!S.song) return;
  setStatus('저장 중…');
  clearTimeout(S.saveTimer);
  S.saveTimer = setTimeout(persist, 700);
}

export function metaOf(s, updatedAt) {
  const names = [];
  s.rows.forEach(r => r.measures.forEach(m => m.chords.forEach(id => {
    const v = s.voicings && s.voicings[id];
    if (v && !names.includes(v.name)) names.push(v.name);
  })));
  const preview = s.rows.slice(0, 4).map(r => ({
    l: r.label || '',
    m: r.measures.map(m => m.chords.map(id => s.voicings && s.voicings[id] ? s.voicings[id].name : '').join(' '))
  }));
  return {
    id: s.id,
    title: s.title || '제목 없는 곡',
    artist: s.artist || '',
    updatedAt: updatedAt || Date.now(),
    rows: s.rows.length,
    chords: names,
    preview,
    fav: !!s.fav,
    done: !!s.done,
    find: [s.memo || '', ...s.rows.map(r => [r.label, r.lyric, r.lyricB, r.lyricC, r.lyricD].filter(Boolean).join(' '))].join(' ').slice(0, 4000)
  };
}

export function setMeta(m) {
  const i = S.songs.findIndex(x => x.id === m.id);
  if (i >= 0) S.songs[i] = m;else S.songs.unshift(m);
}

export async function persist() {
  if (!S.song) return;
  syncMerged();
  const now = Date.now();
  setMeta(metaOf(S.song, now));
  const body = {
    title: S.song.title || '제목 없는 곡',
    artist: S.song.artist || '',
    updatedAt: now,
    song: clone(S.song)
  };
  if (S.db) {
    try {
      await S.db.doc('songs/' + S.song.id).set(body);
      setStatus('저장됨');
    } catch (e) {
      if (e && e.code === 'invalid_argument') setStatus('보기 전용이라 저장되지 않아요');else if (e && e.code === 'quota_exceeded') setStatus('저장 공간이 가득 찼어요. 안 쓰는 악보를 지워 주세요');else setStatus('저장하지 못했어요. 다음에 고칠 때 다시 시도해요');
    }
  } else {
    const map = lsRead();
    map[S.song.id] = body;
    setStatus(lsWrite(map) ? '이 브라우저에 저장됨' : '이 화면에서는 저장되지 않아요');
  }
}

export function refreshPicker() {
  if (S.song) {
    $('#doc-title').textContent = S.song.title || '제목 없는 곡';
    const m = S.songs.find(x => x.id === S.song.id);
    if (m) {
      m.title = S.song.title;
      m.artist = S.song.artist;
    }
  }
}

export async function flush() {
  if (!S.song) return;
  if (S.typing) commitTyping();
  clearTimeout(S.saveTimer);
  await persist();
}

export function openSong(s) {
  S.song = s;
  if (!S.song.voicings) S.song.voicings = {};
  if (!S.song.diagramPos) S.song.diagramPos = 'right';
  Object.values(S.song.voicings).forEach(v => {
    if (!TONES[v.tone]) v.tone = 'pink';
    normBase(v);
  });
  Object.values(S.song.voicings).forEach(v => {
    if (v.blank) {
      const g = fromTemplate(v.name) || generateVoicing(v.name);
      if (g) {
        Object.assign(v, {
          base: g.base,
          frets: g.frets,
          fingers: g.fingers,
          barre: g.barre
        });
        delete v.blank;
      }
    }
  });
  if (S.song.showOrder == null) S.song.showOrder = true;
  if (S.song.memo == null && S.song.orderText) S.song.memo = S.song.orderText;
  if (!Array.isArray(S.song.palette)) {
    const order = [];
    S.song.rows.forEach(r => r.measures.forEach(m => m.chords.forEach(c => {
      if (!order.includes(c) && S.song.voicings[c]) order.push(c);
    })));
    Object.keys(S.song.voicings).forEach(id => {
      if (!order.includes(id)) order.push(id);
    });
    S.song.palette = order;
  }
  S.song.palette = S.song.palette.filter(id => S.song.voicings[id]);
  Object.keys(S.song.voicings).forEach(id => {
    if (!S.song.palette.includes(id)) S.song.palette.push(id);
  });
  S.sel = S.song.rows[0] ? {
    row: S.song.rows[0].id,
    mi: 0
  } : null;
  S.typing = null;
  S.vSel = null;
  S.armed = null;
  S.barrePending = null;
  S.history = [];
  S.half = 0;
  S.future = [];
  S.selEnd = null;
  S.rangeMode = false;
  S.chordAt = -1;
  updRedo();
  refreshFavBtn();
  $('#undo').disabled = true;
  setTab('edit');
  renderSheet();
}

export async function fetchSong(id) {
  if (S.db) {
    try {
      const snap = await S.db.doc('songs/' + id).get();
      if (snap.exists) return clone(snap.data().song);
    } catch (e) {
      setStatus('악보를 불러오지 못했어요');
    }
    return null;
  }
  const map = lsRead();
  return map[id] ? clone(map[id].song) : null;
}

/* ---------------- bulk text in/out ---------------- */

/** Runs once at start-up, in the same order the original single file ran its top-level code. */
export function init() {
  LS_KEY = 'chordmaker.songs.v1';
  S.saveTimer = null;
}
