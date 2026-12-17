// One shared, mutable app state object. Every top-level `let` of the old single file lives here
// (song, songs, sel, typing, history, …); app/store.js and each module's init() set the initial values.
export const S = {};

// Handy in the browser console while developing: __S.song, __S.sel, …
if (import.meta.env && import.meta.env.DEV) window.__S = S;
