// Where the app is running.
// - Inside a claude.ai artifact: `window.claude.use()` gives a shared database and a download
//   helper that asks the viewer to confirm each file.
// - As a normal web page (npm run dev / any static host): no database (songs go to localStorage)
//   and files download straight away through the browser.
// The rest of the app only sees `{ db, downloads }` and never checks which one it got.

export async function connectPlatform() {
  const use = window.claude && typeof window.claude.use === 'function' ? window.claude.use.bind(window.claude) : null;
  let db = null;
  let downloads = null;
  if (use) {
    try {
      [db, downloads] = await Promise.all([use('db'), use('downloads')]);
    } catch (e) {
      db = null;
      downloads = null;
    }
  }
  return { db, downloads: downloads || browserDownloads };
}

/** Same shape as the artifact `downloads` capability: save({ filename, data }) → { status }. */
export const browserDownloads = {
  async save({ filename, data }) {
    const blob = data instanceof Blob ? data : new Blob([data]);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    return { status: 'saved' };
  }
};
