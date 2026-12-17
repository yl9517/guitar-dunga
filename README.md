# guitar-dunga 🎸

기타 코드 악보 편집기. 유튜브 보고 받아 적은 코드를 **한 장짜리 TAB 스타일 악보**로 만들고 PDF·이미지로 저장해요.

- 코드: 마디마다 최대 4개, 쉼(빈 자리), 운지 직접 고치기, 같은 코드 다른 운지(`C'`)
- 주법: 스트로크(↓↑x 칸), 아르페지오(`5-321`), 핑거 TAB(6줄 격자, 슬라이드 `/2`, 뮤트 `x`), 마디 전체 / 코드별
- 가사: 줄마다 1칸 / 2칸 / 마디마다, 붙여넣기, 글자색(혼성 파트 구분)
- 키 바꾸기(원키 표시), 카포로 옮기기, 바레 코드 쉬운 운지
- 연습 모드(자동 스크롤), 즐겨찾기, 편집중/완성, 검색
- 저장: PDF, JPG/PNG(한 장으로 / 장마다)

## 실행

```bash
npm install
npm run dev       # http://localhost:5173
npm test          # 순수 로직 테스트 (vitest)
npm run build     # dist/ 에 정적 사이트
```

`npm run build` 결과물은 아무 정적 호스팅(GitHub Pages 등)에 올리면 돼요. `.github/workflows/deploy.yml`이 main에 푸시될 때 GitHub Pages로 배포해요 (저장소 Settings → Pages → Source를 **GitHub Actions**로 한 번 바꿔 주세요).

### 어디서 돌아가느냐에 따라

| | 일반 웹페이지 (이 레포) | claude.ai 아티팩트 |
|---|---|---|
| 악보 저장 | 이 브라우저의 localStorage | 아티팩트 공유 DB |
| 파일 저장 | 바로 다운로드 (여러 장도 한 번에) | 파일마다 확인 창 |

차이는 `src/platform/runtime.js` 한 곳에서만 처리해요. 나머지 코드는 어디서 돌아가는지 몰라요.

## 구조

자세한 건 [ARCHITECTURE.md](./ARCHITECTURE.md). 한눈에:

```
src/
  main.js              시작점: CSS + 모듈 init()을 정해진 순서로 실행
  app/        state · store(되돌리기) · ui(토스트·도움말·연습 모드) · library(홈) · boot
  core/       constants(코드 운지 템플릿 등) · helpers($, esc, 운지 생성)
  model/      queries — 곡 데이터 읽기 도우미
  music/      transpose(키·카포·쉬운 운지) · strokes · arpeggio(근음·코드별 주법·핑거 TAB)
  render/     sheet(악보 배치·페이지 나누기) · diagram(운지표 SVG)
  editor/     selection · typing · sheet-events · keyboard · section-picker · rich-text · mutations
  panel/      panel(편집란 HTML) · panel-events(편집란 클릭/입력)
  lyrics/     lyric-editor(가사 편집 창, 텍스트 형식)
  storage/    persistence(저장·불러오기)
  export/     export(PDF·이미지)
  platform/   runtime(claude.ai ↔ 일반 웹) · vendor(html2canvas, jsPDF)
  styles/     base · topbar · workbench · home · sheet · features
tests/        music.test.js
tools/        split-from-artifact.mjs (아래 참고)
```

## 이 레포가 만들어진 과정

처음엔 claude.ai 아티팩트 한 파일(HTML+CSS+JS 3,800줄)로 만들었어요. `tools/split-from-artifact.mjs`가 그 파일을 Babel로 분석해서 **동작은 그대로 두고** 역할별 모듈로 나눴어요:

- 파일 안 섹션 주석(`/* ---- sheet rendering ---- */` 등)을 기준으로 모듈을 나눔
- 최상위 `let` 상태 58개 → `app/state.js`의 `S` 하나로 (`song` → `S.song`)
- 다른 모듈에서 쓰는 함수·상수 → 자동 `import`
- 최상위 실행 코드 → 모듈별 `init()`, `main.js`가 원래 파일 순서대로 호출

그래서 지금은 "원래 코드를 역할별 파일로 옮긴 1단계"예요. 다음 단계는 ARCHITECTURE.md의 **로드맵**에 있어요.
