// Start-up: connect storage, load the list, open the right view.
import { showEditor, showHome } from './library.js';
import { S } from './state.js';
import { openHelp, setStatus } from './ui.js';
import { connectPlatform } from '../platform/runtime.js';
import { renderSheet } from '../render/sheet.js';
import { lsRead, metaOf } from '../storage/persistence.js';

/* ---------------- boot ---------------- */
export async function boot() {
  ({ db: S.db, downloads: S.downloads } = await connectPlatform());
  if (S.db) {
    try {
      const snap = await S.db.collection('songs').orderBy('updatedAt', 'desc').limit(300).get();
      S.songs = snap.docs.map(d => {
        const b = d.data();
        return b.song ? metaOf(Object.assign({}, b.song, {
          id: d.id
        }), b.updatedAt) : {
          id: d.id,
          title: b.title,
          artist: b.artist,
          updatedAt: b.updatedAt
        };
      });
    } catch (e) {
      setStatus('악보 목록을 불러오지 못했어요');
    }
  } else {
    const map = lsRead();
    S.songs = Object.entries(map).map(([id, b]) => metaOf(Object.assign({}, b.song, {
      id
    }), b.updatedAt));
  }
  const h = location.hash.slice(1);
  if (h && h !== 'library' && S.songs.some(m => m.id === h)) showEditor(h);else showHome();
}

/** Runs once at start-up, in the same order the original single file ran its top-level code. */
export function init() {
  boot();
  S.seen = false;
  try {
    S.seen = localStorage.getItem('chordmaker.seenHelp') === '1';
  } catch (e) {
    S.seen = false;
  }
  if (!S.seen) setTimeout(openHelp, 400);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => renderSheet());
}
