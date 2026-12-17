# Architecture

## 큰 그림

```
 사용자 입력 ──▶ editor/* · panel/panel-events ──▶ song 데이터 수정 (S.song)
                         │                          │
                         │            snapshot() ◀──┘ (되돌리기 기록, app/store)
                         ▼
                  changed() ──▶ render/sheet (악보 다시 그림)
                         │──▶ panel/panel (편집란 다시 그림)
                         └──▶ storage/persistence (0.7초 뒤 자동 저장)
```

- **데이터는 하나**: 지금 여는 곡은 `S.song`. 화면은 항상 이걸 보고 처음부터 다시 그려요(DOM을 직접 고치지 않음).
- **수정의 규칙**: 바꾸기 전에 `snapshot()`, 바꾼 뒤 `changed({ panel: true })`. 이 두 줄만 지키면 되돌리기·저장·화면 갱신이 따라와요.
- **화면 = 함수**: `lineHTML()`(악보 한 줄), `editPanel()`(편집란), `renderLyList()`(가사 창)는 상태를 받아 HTML 문자열을 돌려줘요. 바깥에서 온 글자는 반드시 `esc()`를 거쳐요.

## 폴더별 역할

| 폴더 | 하는 일 | DOM을 만지나 |
|---|---|---|
| `core/` | 코드 운지 템플릿, 운지 생성(`fromTemplate`, `generateVoicing`, `buildVoicing`, `normBase`), 작은 도우미 | 아니요(`$`만 예외) |
| `music/` | 키 바꾸기·카포·쉬운 운지, 스트로크 칸, 아르페지오 근음, 코드별 주법, 핑거 TAB 프렛 | 아니요 |
| `model/` | 곡 데이터 읽기(`rowById`, `palette`, `resolveToken` …) | 아니요 |
| `render/` | 악보를 A4 페이지로 배치·글자 맞춤, 운지표 SVG | 예 |
| `editor/` | 악보 위에서의 선택·입력·키보드·섹션 드롭다운·글자색 | 예 |
| `panel/` | 아래 편집란(코드/주법 탭, 곡 정보 탭)과 그 이벤트 | 예 |
| `lyrics/` | 가사 편집 창(칸 나누기·합치기·색) | 예 |
| `storage/` | 곡 저장/불러오기, 홈 목록용 요약(`metaOf`) | 아니요 |
| `export/` | PDF·JPG·PNG (html2canvas + jsPDF) | 예 |
| `platform/` | claude.ai 아티팩트인지 일반 웹인지 숨김 | — |
| `app/` | 공유 상태 `S`, 되돌리기, 시작, 홈, 토스트·도움말·연습 모드 | 예 |

`music/`·`core/`·`model/`은 DOM 없이 테스트할 수 있어요(`tests/`).

## 데이터 모델 (저장되는 모양)

```js
song = {
  id, title, artist, capo: '3 Capo', tempo, madeBy, link, memo, memoHtml,
  keyShift,            // 원키에서 몇 반음 바꿨는지 (없으면 원키)
  lyricMode,           // 가사 기본 칸: undefined(4마디 1칸) | 'half' | 'bar'
  easy, fav, done,     // 쉬운 운지 / 즐겨찾기 / 완성
  diagramPos, diagramDir, barsPerLine, mergeRepeats, showOrder,
  voicings: { [id]: { id, name, base, tone, frets[6], fingers[6], barre, orig? } },
  palette: [voicingId],
  rows: [{
    id, label, color,
    lyric, lyricB, lyricC, lyricD,   // 가사 칸 1~4
    lyricH, lyricBH, …,              // 칸별 글자색 HTML (글자가 같을 때만 씀)
    lyN,                             // 이 줄만 다른 칸 수
    measures: [ x4 {
      chords: [voicingId | '_rest'],
      top, topColors, n,             // 마디 전체 스트로크/아르페지오, 기호별 색, 칸 수
      tops, topsColors, tN,          // 코드별 주법 (코드마다 하나)
      tab: { n, notes: [{ s, i, f }] }  // 핑거 TAB: 줄, 칸, 프렛(null=운지에서 자동, 'x', '/2')
    }]
  }]
}
```

## 알아 두면 좋은 함정

- **`whole(m)` / `part(m, k)` (music/arpeggio)**: 편집란은 언제나 `m.top`을 읽고 써요. "코드별" 모드에서는 `part()` Proxy가 그걸 `m.tops[k]`로 돌려 보내요. `selMeasure()`가 상황에 맞는 Proxy를 줘요.
- **`init()` 순서**: 각 모듈의 최상위 실행 코드는 `init()` 안에 있고 `main.js`가 원래 순서대로 불러요. 새 모듈을 넣으면 `main.js`에 순서를 맞춰 추가하세요.
- **CSS 덮어쓰기**: `styles/features.css`는 기능을 하나씩 붙이며 쌓인 규칙이라 위 파일들의 규칙을 덮어써요(`!important` 몇 개 포함).
- **남은 옛 코드**: 2절(`editVerse`, `top2`, `lyric2`), 숨겨진 "한번에 넣기"(`parseText`, `songToText`)가 아직 있어요. 로드맵 1번에서 지워요.

## 로드맵

1. **죽은 코드 정리** — 2절, 한번에 넣기, `v-del-legacy`, 쓰지 않는 CSS.
2. **데이터 모델 통일 + 스키마 버전** — 마디 위 표기를 `play: { kind: 'stroke'|'arp'|'finger', parts: [...] }` 하나로, 가사를 `cells: [{ text, color }]` 하나로. 옛 데이터는 `migrate(song)` 한 곳에서 변환.
3. **중복 제거** — 가사 칸 재배치(4곳), "다음 칸으로 이동"(3곳)을 함수 하나로.
4. **상태를 기능별로** — `S` 하나 대신 selection / lyricsDraft / practice 같은 작은 store로.
5. **TypeScript** — `music/`·`core/`·`model/`부터 타입을 붙이고, 그 다음 화면 코드.
6. **렌더링 최적화** — 바뀐 줄만 다시 그리기, 되돌리기 기록을 전체 JSON 대신 변경분으로.
