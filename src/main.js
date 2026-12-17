// Entry point: styles, then every module's init() in the original order.
import './styles/base.css';
import './styles/topbar.css';
import './styles/workbench.css';
import './styles/home.css';
import './styles/sheet.css';
import './styles/features.css';
import './platform/vendor.js';
import { init as init0 } from './core/constants.js';
import { init as init1 } from './core/helpers.js';
import { init as init2 } from './music/transpose.js';
import { init as init3 } from './app/store.js';
import { init as init4 } from './render/diagram.js';
import { init as init5 } from './model/queries.js';
import { init as init6 } from './music/strokes.js';
import { init as init7 } from './music/arpeggio.js';
import { init as init8 } from './editor/selection.js';
import { init as init9 } from './editor/typing.js';
import { init as init10 } from './render/sheet.js';
import { init as init11 } from './panel/panel.js';
import { init as init12 } from './editor/mutations.js';
import { init as init13 } from './editor/sheet-events.js';
import { init as init14 } from './editor/section-picker.js';
import { init as init15 } from './editor/rich-text.js';
import { init as init16 } from './editor/keyboard.js';
import { init as init17 } from './panel/panel-events.js';
import { init as init18 } from './app/ui.js';
import { init as init19 } from './storage/persistence.js';
import { init as init20 } from './lyrics/lyric-editor.js';
import { init as init21 } from './app/library.js';
import { init as init22 } from './export/export.js';
import { init as init23 } from './app/boot.js';

init0(); // core/constants
init1(); // core/helpers
init2(); // music/transpose
init3(); // app/store
init4(); // render/diagram
init5(); // model/queries
init6(); // music/strokes
init7(); // music/arpeggio
init8(); // editor/selection
init9(); // editor/typing
init10(); // render/sheet
init11(); // panel/panel
init12(); // editor/mutations
init13(); // editor/sheet-events
init14(); // editor/section-picker
init15(); // editor/rich-text
init16(); // editor/keyboard
init17(); // panel/panel-events
init18(); // app/ui
init19(); // storage/persistence
init20(); // lyrics/lyric-editor
init21(); // app/library
init22(); // export/export
init23(); // app/boot
