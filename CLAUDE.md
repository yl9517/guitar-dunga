# guitar-dunga — notes for Claude / new contributors

Guitar chord-sheet editor (Vite, plain ES modules). Read ARCHITECTURE.md first.

- Run: `npm run dev`; test: `npm test`; build: `npm run build`.
- Shared mutable state lives on `S` (`src/app/state.js`). In dev, `window.__S` is the same object.
- Changing song data: call `snapshot()` before, `changed({ panel: true })` after (undo + redraw + autosave).
- HTML is built as strings: every value that came from the user or the song goes through `esc()`.
- Each module's top-level side effects are in `init()`; `src/main.js` calls them in a fixed order — keep it when adding modules.
- Platform differences (claude.ai artifact vs normal web page) only in `src/platform/runtime.js`.
- UI text is Korean, short and plain. Keep it that way.
- Before saying a UI change works, run it in a browser (Playwright is fine) — not only `npm run build`.
