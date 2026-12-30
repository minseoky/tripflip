# CLIENT_API — 클라이언트 셸·공유 렌더 라이브러리 (K0 정본)

K2(전투)·K3(런 화면)·K5(메타 화면)가 쓰는 **공개 API**. 시그니처는 안정적으로 유지한다(깨야 하면 이 문서와 `test/client/*` 를 같이 고친다). 계약 §18 이 씬 인터페이스·순수 모듈(layout/tosscinema/palettecycle/coinrender)의 정본이고, 이 문서는 그 위에 얹은 렌더·위젯·셸 계층이다.
좌표는 모두 **640×360 논리 정수**. 색은 직접 쓰지 말고 `text.js` 의 `C`(trip32 이름 토큰)·`PAL[인덱스]` 를 쓴다.

---
## 1. 씬 만들기

### 1.1 파일·등록
`src/client/main.js` 의 `SCENE_MODULES` 표가 씬 ID → `[모듈 경로, 팩토리 이름, 한글 이름]` 을 가진다. **아직 구현 전인 씬도 파일이 이미 있다**(스텁: `import { stubFactory } from './stub.js'; export const createXxxScene = stubFactory('id','이름')`). 자기 씬 파일을 **통째로 교체**하고 같은 이름의 팩토리(`createBattleScene` …)만 export 하면 된다. 표는 건드리지 않는다.

| 씬 ID | 파일 · 팩토리 | 담당 |
|---|---|---|
| `boot` `title` `login` `hub` `speciesSelect` `settings`(push) `credits`(push) | `scenes/{boot,title,login,hub,speciesselect,settings,credits}.js` | K0 (완성) |
| `battle` | `scenes/battle.js` `createBattleScene` | K2 |
| `runMap` `reward` `shop` `rest` `event` `pouchView`(push) `relicView`(push) `coinDetail`(push) | `scenes/{runmap,reward,shop,rest,event,pouchview,relicview,coindetail}.js` `createRunMapScene`·`createRewardScene`·`createShopScene`·`createRestScene`·`createEventScene`·`createPouchViewScene`·`createRelicViewScene`·`createCoinDetailScene` | K3 |
| `codex`(push) `stats`(push) `result` `daily` | `scenes/{codex,stats,result,daily}.js` `createCodexScene`·`createStatsScene`·`createResultScene`·`createDailyScene` | K5 |

### 1.2 인터페이스(계약 §18.1)
```js
export function createFooScene(ctx) {            // 팩토리: 씬마다 새 인스턴스
  return { enter(ctx, params){}, update(dt){}, render(g){}, onInput(ev){}, exit(){}, onResume(result){} };
}
```
- `update` = 고정 1/60 스텝(틱). `render(g)` 의 `g` 는 640×360 `CanvasRenderingContext2D`. `onResume(result)` = push 했던 씬이 `pop(result)` 되었을 때 아래 씬이 받는다.
- 이동: `ctx.scenes.go(id, params)` / `push(id, params)` / `pop(result)` / `current()` / `stack()` / `depth()` / `has(id)`. push 한 씬이 있으면 아래 씬은 60% 어둡게 **같이 그려진다**(배경이 필요 없으면 `ctx.scenes.depth() <= 1` 일 때만 배경을 그리면 된다 — 설정 씬 참고).
- 런 화면 이동: `import { sceneForRunScreen } from '../nav.js'` → `ctx.scenes.go(sceneForRunScreen(run.screen))` (`map→runMap, battle→battle, reward→reward, shop→shop, rest→rest, event→event, over→result`).
- 입력 이벤트: `{type, x, y, button, pointerType, key, dx, dy, vy}`, `type ∈ pointerdown|pointerup|pointermove|drag|flick|longpress|contextmenu|keydown|keyup|wheel`. `pointerup` 에는 `afterLongPress`·`dragged`, `drag` 에는 `sx, sy`(시작점) 가 붙는다. 키 이름은 소문자 1글자 또는 `Enter` `Escape` `ArrowUp` …

### 1.3 `ctx`
```
ctx = {
  content,            // createContent(raw) — 검증된 콘텐츠(getCoin·coinView·getSpecies·getRelic·getDose·rewardCoinPool…)
  raw,                // data/*.json 원본(coins species relics items enemies bosses events acts achievements constants flavor lore coin_glyphs assets_manifest)
  manifest, ramps,    // data/assets_manifest.json · palette/trip32_ramps.json
  renderer, assets, audio, api, saveSync, scenes, input, tweens,
  fx,                 // FxPlayer(§2.4)
  cycle,              // { clock, stage, reduceFx, cycles } — 팔레트 사이클링 시계(§2.6)
  ui: { toast(msg, {frames, tone:'info'|'good'|'warn', color}) },
  state,              // §3
  debug,              // ?debug=1
  now(),
}
```
- `ctx.renderer`: `shake(px, frames)`·`flash`·`fadeTo/fadeFrom`·`snapshot()`·`setScale`·`toggleFullscreen`·`viewport`(저수준 스프라이트 헬퍼는 gfx 가 대체).
- `ctx.audio`: `playSfx(name, {at, semitones})`, `playBgm(id, {loop, chapter})`, `stopBgm()`, `setVolume`, `mute`. 이름은 `constants.SFX_NAMES`·`BGM_IDS`. **K4 가 구현 중** — 쓰는 쪽은 훅만 호출한다. 표준 UI SFX: `sfx_ui_click` · `sfx_ui_hover` · `sfx_ui_cancel`.
- `ctx.tweens`: `to(obj, props, frames, {ease, delay, onUpdate, onDone})` → `{done, finished, cancel}`, `wait(frames, fn)`, `clear()`. 시간 = update 틱. 씬을 떠날 때 `ctx.tweens.clear()` 를 부르면 다른 씬의 트윈도 지워지므로 **go() 로 떠나는 씬의 exit 에서만** 쓴다(push 위에서는 호출 금지).

---
## 2. 렌더 라이브러리 `src/client/gfx/*.js`

### 2.1 `gfx/sprites.js`
| 함수 | 설명 |
|---|---|
| `drawAsset(g, id, x, y, opts)` | 에셋 한 프레임. `opts`: `frame`(시트 프레임, 가로 우선 격자), `scale`(정수), `flipH`, `alpha`, `anchor`(`'center'`\|`'bottom'`: (x,y) 가 중심/바닥중앙), `w`/`h`(강제 크기 — 엠블럼 압축), `recolor`(`'mauve'`\|`'cyan'`\|`'orange'`\|`'lime'`\|`'magenta'`\|`'violet'`\|`'yellow'`: 램프 위치 비례 치환, 인덱스 PNG 라서 색이 깨지지 않는다), `lut`+`lutKey`(32항목 인덱스 LUT), `tint`(PAL 색 문자열; 단색 실루엣) + `tintAlpha`(기본 1=완전 덮기). 반환 `{x,y,w,h}`. 로드 전이면 `assets.js` 플레이스홀더. |
| `drawPanel(g, id, x, y, w, h, {slice=8, frame=0, alpha})` | 9-slice. `ui_frame_panel/neon/warm/cool/danger/dark/popup/tooltip`, `ui_button`(frame 0 normal·1 hover·2 disabled·3 pressed), `ui_tab`(slice 5, frame 0 inactive·1 active·2 hover), `ui_toast`(frame 0 info·1 good·2 warn), `ui_bar_*`(slice 3; frame 0 바탕·1 채움), `ui_slider_track`, `ui_scroll_*`. |
| `drawNumber(g, value, x, y, {sheet='fx_num_dmg', align, scale, gap, alpha})` | 숫자 폰트(`fx_num_dmg|heal|block|luck`; 글자 `0123456789+-×%`, 폭 6). 반환 `{w,h}`. |
| `drawIcon(g, id, x, y, opts)` | `icon_*`·`relic_*`·`consum_*` 등. 매니페스트에 없는 id 면 아무것도 안 그림(null). id 규칙은 `coinrender.assetIdFor(kind, id)`. |
| `drawBackground(g, 'bg_title'\|'bg_act1'…, clock, {camera:{x,y}, reduceFx, dim, layers, scrollY})` | far(고정·**팔레트 사이클링**: `assets/bg/<id>.json` 의 `cycles`/`wobble`)·mid(0.25)·near(0.5) 패럴랙스. `clock` = `ctx.cycle.clock`. 맵 배경은 `bg_map_act1` 등(mid 세로 타일은 `scrollY`). `reduceFx` 면 사이클·wobble·패럴랙스 정지. |
| `lutCanvas(id, lut, key)` · `silhouette(id, color, frame)` · `recolorLut(name)` · `shiftLut(steps)` | 캐시되는 오프스크린 변형(LRU). `shiftLut(-1)` = 램프 한 칸 어둡게. |
| `spriteIndices(id)` → `{w,h,idx}` | 인덱스 배열(255=투명). 분석용. |
| `assetInfo(id)` → `{w,h,frames,cols,rows,img,loaded}` | `w,h` = 프레임 크기. |
| 순수(테스트됨) | `frameRect`·`nearestIndex`·`rampLut`·`rampShiftLut`·`bgCycleLut`·`wobbleDx`·`numberRuns`·`ringLut`·`IDENTITY_LUT` |
`initGfx({assets, manifest, ramps, bgMeta, cycles})` 는 main.js 가 한 번 부른다.

### 2.2 `gfx/coins.js`
| 함수 | 설명 |
|---|---|
| `drawCoin(g, view, {x, y, frame=0, scale=1, selected, disabled, spinning, clock, alpha, shadow})` | `view` = `content.coinView(inst)`(**`view.up = inst.up`** 을 넣으면 강화 배지 `+` 표시). `(x,y)` = 코인 좌상단(32×32). `frame` 0~12 는 coinrender 표(회전·세움). `clock`(= `ctx.cycle.clock`) 을 주면 에지 코인 무지개 띠가 돈다. `shadow` = 지면 위 높이(px; 0 이면 바닥 그림자) — 생략하면 그림자 없음. 반환 = 실행한 DrawOp. |
| `drawCoin(..., {aura: 'full'\|'subtle'\|'compact', hover, auraClip})` | FX6 등급 오라(`gfx/aura.js`) — 지정한 호출에서만 코인 **뒤**에 그린다. 카드(`drawCoinCard`)는 기본 켜짐(`o.aura === false` 로 끔). 상세 `docs/RARITY_FX.md`. |
| `drawCoinShadow(g, cx, cy, h, alpha)` | `fx_coin_shadow` 8단. `(cx,cy)` = 착지점 중심. |
| `runDrawOps(g, ops, base)` | `coinDrawList` 결과 직접 실행. |
| `coinTipModel(view, {odds, compact})`(순수) · `drawCoinTip(g, view, anchorRect, {odds, compact, prefer})` | 이름·희귀도·코스트·트립 / 앞·뒤·에지 확률(`odds = {pH, pE}` = 행운 반영 현재값, 생략 시 코인 기본) / 면별 효과 텍스트(▲ = 강화) / 태그. `anchorRect` 옆(또는 `prefer:'above'`)에 화면 안으로 배치. |
| `pxEllipse(g, cx, cy, rx, ry, color)` | 픽셀 타원 외곽선. |
색·모양 규칙: 앞면 orange_3, 뒷면 cyan_3, 에지 yellow_3(`icon_face_h/t/e` 아이콘은 ☀☾ 글리프 대신 쓴다 — Galmuri 에 ☾ 가 없음).

### 2.3 `gfx/aliens.js` — `AlienActor`
```js
const a = new AlienActor({ id: 'alien_slime_slot', x: 500, y: 236, scale: 2, flipH: false, seed: 1, reduceFx: false, floating, shadow: true });
a.update();  a.draw(g, { camera: {x} });                 // 매 틱 / 매 프레임
a.hit({ dir: 1, onDone });                                // 피격(흰 플래시 2틱→밀림→복귀, 14틱). reduceFx: 흰 플래시 대신 orange_3 외곽 링
a.attack({ dir: -1, onImpact, onDone });                  // 돌진 8px(18틱), onImpact 는 6틱
a.guard({ onDone });                                      // 방어/버프 도약 12틱
a.summon({ onDone });                                     // 바닥에서 위로 드러남 24틱
a.die({ onDone, onBurst });                               // 사망 분해: 흰 1틱 → 마젠타/시안 분리 → 4×4 블록 흩어짐(36틱). reduceFx: 램프 −1·−2 2단 페이드
a.emote('alert'|'question'|'heart'|'angry'|'sleep'|'sweat'|'star');   // 우상단 이모트 12틱 상승+36틱 유지
a.bounds → {x,y,w,h,cx,cy};  a.busy;  a.dead;  a.alpha;  a.hidden;  a.setPos(x,y);  a.setReduceFx(b);
```
- `(x, y)` = **발 중심 x, 땅 y**(스프라이트 박스 바닥이 아니라, 박스는 `x−32·s … x+32·s`, `y−64·s … y`). 그림자는 실루엣 바닥 bbox 에 맞춰 자동. 적 배치는 `layout.enemyLayout` 의 `cx`, 바닥 `236`.
- idle 은 항상 자동: 보빙(±1px, 75틱)·스쿼시/스트레치(top 띠 ±1)·눈 깜빡임(눈 위치는 **스프라이트에서 자동 검출** — 흰색(31) 4-연결 성분 + 동공)·촉수/안테나 흔들림. 부유형(바닥 행이 좁은 실루엣)은 전체 ±2px. 스프라이트는 **항상 정수 변환만**.
- 순수·테스트: `analyzeSprite(idx,w,h)`·`idleOffsets(t,{floating})`·`hitFrame(t,dir)`·`attackOffset(t)`·`blinkSchedule(seed)`. 분해 규칙은 `gfx/dissolve.js`(`thresholdMap`·`maskAt`·`makeBlocks`·`stepBlock`·`mulberry32`).
- 보스 위성(`sats`)·이중 그림 등은 `AlienActor` 여러 개로 조합한다.

### 2.4 `gfx/fxplayer.js` — `ctx.fx`
| 메서드 | 설명 |
|---|---|
| `play(id, x, y, {scale, recolor, flipH, alpha, ticksPer, loop, until, delay, follow, onDone, static})` | `fx_*` 시트 재생. `(x,y)` = **중심**. 틱/프레임은 `FX_TICKS`(ART §9.3). `loop`(`fx_aura_*`, `fx_coin_trail` 기본 true)는 `until` 틱 뒤 또는 반환 핸들 `.stop()` 으로 끝낸다. `follow()` → `{x,y}` 로 매 틱 위치 갱신. reduceFx 면 ring/shockwave/burst 는 정지 1프레임. |
| `popup(value, x, y, {kind:'dmg'\|'heal'\|'block'\|'luck', rise=14, ticks=31, scale, delay})` | 숫자 팝업(`fx_num_*` 시트). 숫자·`+-×%` 가 아니면 `drawText` 폴백. |
| `text(str, x, y, {color, font='lg', ticks=40, rise=10})` | 문자 팝업('EDGE!', '안전!'). `popText(str,x,y,{frames,rise,color,font})` 은 호환 별칭. |
| `burst(kind, x, y, {count, color, speed})` | 픽셀 파티클 `dot|star|heart|spark|dust`. |
| `shake(px=3, ticks=8)` | 화면 흔들림. **한도 강제**: ≤4px, ≤12틱, 1초 1회, reduceFx 면 무시. 반환 bool. |
| `glitch(ticks=6)` | 가로 블록 글리치. ≤8틱, 간격 ≥1초, **전투당 3회**(`resetCounters()` 를 전투 시작에 호출), reduceFx 무시. |
| `vignette(color\|'rainbow', ticks=12)` | 가장자리 비네트(PAL 색 문자열). reduceFx 무시. |
| `update()` `render(g)` `clear()` `count()` `state()` `resetCounters()` | main 이 호출(씬 렌더 뒤에 `render`). |
색수차는 `AlienActor` 의 피격/사망에서 스프라이트 단위로만 쓴다(화면 전체 색수차 없음 — ART §9.5).

### 2.5 `gfx/widgets.js` — `createUi(ctx)`
```js
const ui = createUi(ctx);                    // enter 에서
const b = ui.button({ x, y, w, h, label, font:'md'|'sm'|'lg', icon, variant:'normal'|'primary'|'danger', hotkey, disabled, onClick });
ui.toggle({ x, y, label, value, onChange(v) });          // 24×24 체크박스 + 라벨
ui.slider({ x, y, w, h:14, value:0..1, step:0.05, onChange(v) });
ui.tabs({ x, y, items:[{id,label}], active, onChange(id, i) });
ui.list({ x, y, w, h, rowH, items, renderRow(g, item, x, y, w, h, {selected,hover,index}), onSelect(item, i) });  // 휠·드래그 스크롤
ui.modal({ title, body, buttons:[{label, variant, onClick}], width, onClose });   // 마지막 버튼 = 취소(Esc)
ui.tipRegion({x,y,w,h}, content, key);       // content = 문자열|문자열[]|(g, anchorRect, 'right'|'above') => void(직접 그림, 예: drawCoinTip)
ui.add(widget) / ui.clear() / ui.clearTips() / ui.focusOn(w) / ui.hasModal() / ui.widgets()
// 씬 위임
update() { ui.update(); }   render(g) { ui.render(g); }   onInput(ev) { return ui.onInput(ev); }
```
- 위젯은 `{x,y,w,h,label,disabled,hidden}` 를 직접 바꿀 수 있다(위치를 바꾸면 `w.hit` 도 갱신: `hitRect(w)`).
- **입력 영역은 항상 ≥ 40×40**(`hitRect`). 호버(120ms)·**터치 길게 누르기(350ms)** → 툴팁. 모달이 열려 있으면 아래 위젯은 입력을 받지 않는다. 키보드: Tab/방향키 포커스 이동, Enter/Space 활성, Esc = 모달 취소, `hotkey`.
- 커스텀 위젯: `ui.add({x,y,w,h, render(g, {hover,pressed,focus}), activate(x,y), key(k), drag(x,y), silent})`.
- `createToasts()` 는 main 이 만든다 — 씬은 `ctx.ui.toast(msg, {tone})`.
- 순수(테스트): `hitRect`·`sliderValue`·`listClamp`·`tabLayout`·`inRect`.

### 2.6 팔레트 사이클링 시계 `ctx.cycle`
`ctx.cycle = { clock, stage, reduceFx, cycles }`. main 이 틱마다 `tickClock(clock, cycles, {ticks:1, stage, reduceFx})` 로 전진시킨다. **전투 씬은 매 틱 `ctx.cycle.stage = gaugeStage(trip, safe)`(0~3)로 속도를 올린다**(배경 사이클·로고 속도 1/1.25/1.5/2배; 전투 씬을 떠날 때 0 으로 복원). `rainbowIndex(cycles, clock, offset)`(palettecycle) 로 무지개 띠 색을 얻는다.

---
## 3. 상태 `ctx.state`
```js
state.save        // 세이브 블롭(계약 §16)       state.settings  // save.settings
state.run         // 진행 중인 런(RunState) 또는 null        state.user // {nick}|null     state.guest
state.setSave(save)            // 전체 교체 + saveSync(2초 디바운스·409 병합) + 설정 적용
state.patchSettings({bgm: .5}) // 설정 일부(알 수 없는 키 → throw). 볼륨·효과 줄이기·화면 배율 즉시 반영
state.commitRun(run)           // state.run = run 후 세이브에 저장(**run.pending 이 null 일 때만**; 저장하면 true). run=null 이면 런 삭제
state.endRun()                 // 결과 화면을 떠날 때: run 과 세이브의 run 을 비움
state.codex({coins, relics, items, enemies, species, events, evPick})   // 도감 합집합 추가(events=방문 이벤트 ID, evPick={ID:선택번호})
state.savedRun() / state.loadSave()
```
- **런 상태는 `dispatchRun` 의 반환 `run` 을 `state.commitRun(run)` 으로 넘기는 것이 전부다.** 전투 중 행동마다 호출해도 되지만 `pending != null` 이면 저장을 건너뛴다.
- 이어하기: `import { resumeRun, hasSavedRun } from '../resume.js'` — `restoreRun` 으로 검증 후 해당 화면 씬으로 이동, 손상 시 폐기+토스트.
- 새 런: `speciesselect.js` 가 `createRun(content, {seed, speciesId, dose, unlocks})` → `commitRun` → `go('runMap')`. 일일 도전은 K5 `daily` 씬이 `daily` 옵션과 함께 같은 방식으로 시작한다(`newSeed()` 는 speciesselect 에서 export).
- 계정 보조: `scenes/account.js` 의 `logout(ctx)`·`resetProgress(ctx)`.

---
## 4. 공용 화면 부품 `scenes/common.js` · `scenes/logo.js`
- `createBackdrop(ctx, {bg='bg_title', dim=.35, seed, motes})` → `{update(), render(g)}` — 사이클링 배경 + 떠다니는 포자(reduceFx 시 정지). 허브류 화면용.
- `drawHeader(g, ctx, title, sub)` 제목 + 무지개 밑줄, `drawAccountTag(g, ctx)` 우상단 닉네임/게스트 표시.
- `createLogo(ctx)` → `{update(), render(g, x, y)}`: 팔레트 사이클링 로고 + 2초마다 6틱 글리치(초당 1회 이하, reduceFx 끔). 타이틀 한 곳에서만 쓴다.

## 5. 디버그·QA
- `?debug=1` → `window.__tf = { ctx, scenes, state, SCENE_MODULES, widgets(), click(label), scene() }`. `widgets()` 는 현재 보이는 위젯 `[{type,label,x,y,w,h,disabled,hit,noPointer,tabs?}]`(`rawWidgets()` = 원본 객체, UI 감사용 — `tools/ui_audit.py`), `click('시작하기')` 는 논리 좌표 pointer 이벤트를 합성한다. 부팅 완료 시 `window.__tfReady = true`.
- 숫자 폰트(`drawNumber`)는 소수점이 없다(`0-9 + - × %`) — "×1.5" 같은 값은 `drawText` 로 그린다.
- 시각 검수 도구: `tools/lab_k0.py`(AlienActor 동작·코인 13프레임·이펙트·위젯 랩), `tools/touch_k0.py`(터치 길게 누르기 툴팁·탭). 타이틀 로고 글리치 강제: `__tf.scenes.current().scene.forceLogoGlitch(n)`.
- 세로 폰은 캔버스가 소수 배율로 줄어 보간 렌더(index.html 의 `#rotate` 안내). 가로 모드 권장.
- 스모크: `tools/smoke_k0.py`(타이틀→게스트→허브→종족 선택→출발). 캡처: `tools/shots_k0.py`. 문법 검사: `node tools/check_client_syntax.mjs`.
- 단위 테스트: `test/client/{gfx_sprites,gfx_aliens,gfx_dissolve,gfx_widgets,gfx_coins,state,nav,logo}.test.js`.

## 6. 규칙(모든 화면)
- 효과 줄이기(`ctx.cycle.reduceFx`): 사이클링·글리치·흔들림·비네트·물결·패럴랙스·피격 플래시 끔(ART §11.2). gfx 라이브러리는 자동 처리하니, 직접 그리는 번쩍임이 있으면 이 플래그를 확인한다.
- 점멸 한도(ART §11.1): 전체 화면 플래시 금지, 글리치 ≥1초 간격·≤8틱, 흔들림 ≤4px/≤12틱.
- 정수 좌표만. 폰트는 `text.js`(`drawText`·`measureText`·`wrapText`·`drawTextScaled`; 폰트 키 `sm` 10px·`md` 12px·`lg` 16px).
- 씬 파일 800줄 이하(넘으면 `src/client/<scene>/*.js` 로 분할).

---
## 7. K5 메타 화면 (`scenes/{result,codex,stats,daily,account}.js` + `src/client/meta/*`)
- `result`: `scenes.go('result', { summary?, run? })` — 인자가 없으면 `state.run`(outcome 있음)을 요약한다. 진입 즉시 `settleRun`(= `applyRunEnd` + 도감 등록)을 `state.setSave` 로 병합하고 런을 비우므로 새로고침해도 이중 정산되지 않는다. 버튼 "로비로"·"한 판 더"(같은 종족·도즈, 일일이면 종족 선택)·"도감 보기".
- `codex`·`stats`·`account` 는 push(`닫기`/Esc = pop), `daily` 는 go(`뒤로` = hub). `account` 는 `main.js` 의 `SCENE_MODULES` 에 한 줄 추가했고 허브의 "로그아웃" 버튼은 "계정"(push)으로 대체했다(로그아웃은 계정 씬 안에서).
- 복구 코드는 서버가 해시만 가지고 있어 로그인 상태 재발급 API 가 없다 → 계정 씬은 안내 모달(로그아웃 후 "비밀번호를 잊었어요"에서 기존 코드로 재설정하면 새 코드 발급)만 제공한다.
- 업적 토스트: `meta/achwatch.js` 의 `installAchievementWatcher(ctx)` 를 main.js 가 부팅 때 한 번 설치 — `state.commitRun` 을 감싸 런 저장마다 `liveAchievements`(진행 중 `summarizeRun` 로 평가, 저장 안 함)를 돌리고 새로 만족한 업적을 토스트+`sfx_achievement` 로 알린다. 영구 기록은 런 종료 시 `applyRunEnd` 가 한다. 어느 씬이든 `commitRun` 만 부르면 된다.
- 순수 모델(`meta/model.js`, 테스트 `test/client/meta.test.js`): `buildCodex`·`completion`·`filterEntries`·`achProgress`·`speciesRates`·`statsSummary`·`scoreRows`·`newRecords`·`countUp`·`codexGains`. QA 주입용 `meta/fake.js`(`fakeSummary`·`fakeRun`).
- 도감 검색: 영문·숫자 직접 타이핑, 한글은 `/` 키 또는 검색 상자 클릭 → `window.prompt`(IME 호환). 미발견 = 단색 실루엣 + `???`, 잠금 항목은 해금 업적 힌트 표시.
- 스모크: `tools/smoke_k5.py`(`K5_VPS=pc,land,port` 로 뷰포트 선택) → `out/k5/*.png`.

---
## 8. K2 전투 화면 (`scenes/battle.js` + `src/client/battle/*`)
- **진입**: `ctx.scenes.go('battle')` — `state.run.screen === 'battle'` 이면 된다(`params` 불필요). 새 전투(턴 1·토스 0)면 도입 연출(적 등장·첫 손패 드로우·보스 이름 배너)을 합성 이벤트(`model.introEvents`)로 재생하고, 이어하기(중간 상태)면 연출 없이 그 상태로 시작한다. 행동은 전부 `dispatchRun(...{type:'battle'})` → `state.commitRun`(단, `battle.pending` 이 있는 동안은 저장하지 않는다 — 계약 §8.5). 승리·패배·포기 뒤 `go(sceneForRunScreen(run.screen))`.
- **구조**: `model.js`(순수: 표시 상태 `makeDisp`·`applyEvent`(§8.12 이벤트 전부)·`splitCashout`·제스처 계산 — 테스트 `battle_model.test.js`) → `director.js`(제너레이터 시퀀서: 이벤트를 한 개씩 표시 상태에 반영하며 연출, `skip()` 은 상태만 따라잡음 — 테스트 `battle_director.test.js`) → `session.js`(행동 디스패치·비행 객체·미리보기·게이지/체력 보조값) → `hud.js`·`stage.js`·`handtable.js`·`overlay.js`·`tips.js`·`flight.js`(그리기). 던지기는 `tosscinema.buildTossTimeline` 의 Frame/Cue 를 `flight.js` 가 틱마다 재생(큐 → `director.cue`).
- **조작**: 손패 코인을 위로 24px↑ 드래그(놓으면 던짐, 속도 = 정점 보정) 또는 클릭→테이블 클릭. 복수 적: 적 클릭/Tab = 대상, 드래그는 놓은 곳의 적. 키보드 `1~9,0` 손패 선택 · `Enter` 던지기 · `Space`/`E` 정산(연출 중엔 건너뛰기) · `C` 콜 순환 · `H`/`T` 콜 · `Tab` 대상 · `P` 뽑기 더미 · `A/S/D` 소모품 · `Esc` 취소/메뉴. 길게 누르기·호버 = 툴팁, 우클릭 = 코인 툴팁 고정. 연출 중 빈 곳 탭 = 건너뛰기(상태 동일).
- **더미 보기**: `scenes.push('pouchView', { mode:'battle', from:'battle', pile:'draw'|'discard'|'vanish', piles:{draw,discard,vanish,hand,table} })` — 각 배열은 `{inst,id,up,merged,…}` 코인 목록(뽑기 더미는 순서 비공개이니 정렬해서 보여 줄 것). 설정은 `push('settings', {returnTo:'battle'})`.
- **QA 훅(`?debug=1`)**: `__tf.k2 = { S, rects(), state(), force({face,bust}), freeze()/step(n)/thaw()/render(), throwCoin(), skip() }` — `force` 는 다음 토스의 면(H/T/E)·배드 트립 판정을 RNG 상태로 고정. `__tf.autoWin()` = 합법 행동만으로 전투를 끝까지 진행하고 다음 화면으로 이동(K3 스모크용). `window.__k2FreezeOnEnter = true` 로 씬 진입 즉시 시간 정지.
- **도구**: `tools/smoke_k2.py`(UI 봇 전체 플레이+시나리오) · `toss_seq_k2.py`(던지기 틱 시트) · `scen_k2.py <bust|edge|call|flip|retoss|intro|bossintro|houseintro|phase>`(틱 필름) · `film_k2.py`(정산·적 턴) · `zoom_k2.py`·`tips_k2.py`·`mobile_k2.py`·`perf_k2.py`. 공통은 `k2_lib.py`·`k2_bot.py`. 성능: 평균 프레임 16.7ms(60fps), `scenes.update` 0.15ms·`render` 0.95ms.
- `main.js` 에 한 줄: `ctx.cursorFrame`(0 기본·1 던지는 손·2 금지)을 커서 프레임으로 쓴다(전투가 드래그 중 설정).

---
## 9. QA2 추가분 (통합 점검·폴리시)
- **튜토리얼**: QA2 의 말풍선 6단계(`battle/tutorial.js`)는 K6 에서 §10 의 스포트라이트 시스템으로 **대체·삭제**됐다. 실제 전투에는 더 이상 튜토리얼이 끼지 않는다.
- **도움말**(`scenes/help.js`, push `help`): 허브 "도움말"·설정 "도움말" → 규칙 카드 6장 **슬라이드**(이전/다음/닫기·←→ 키·좌우 스와이프·진행 점). 예시 그림은 코인·아이콘·노드·바 에셋을 2배로 그린다. `HELP_CARDS`·`SLIDE`·`slideTo` export.
- **림라이트**(`gfx/sprites.js`): `rimMask`(순수)·`rimCanvas(id)`·`needsRim(id)`·`lumaOf`(평균 밝기 < `DARK_LUMA` 0.30 = 어두운 스프라이트). `AlienActor` 는 어두운 스프라이트에 자동으로 바깥 1px(violet_3) + 글로우 1겹(violet_2, 45%) 림을 몸체 뒤에 깐다(`rim: true|false` 로 강제/끔). `drawAsset(..., {rim: true})` 는 어두울 때만(`'force'` 면 항상). 눌이 3막·최종 막 배경에서 묻히던 문제 해결.
- **태그 한글화**(`tags.js`): `tagLabel`·`tagText` — 툴팁·상점·코인 상세·주머니 필터의 `#strike` 가 `#타격` 등으로 보인다(데이터의 영문 ID 는 그대로).
- **숫자 폰트 폴백**: `drawNumber` 에 숫자 폰트에 없는 글자(소수점 등)가 섞이면(`hasUnsupportedGlyph`) 글자가 사라지지 않고 일반 텍스트로 그린다.
- **BGM 미리 렌더**(`bgm_plan.js`): `bgmPlan(sceneId, run)` 이 곧 쓸 곡을 돌려주고, `main.js` 가 씬이 바뀐 0.9초 뒤 `audio.preloadBgm(plan)` 을 부른다(허브·종족 선택=1막 곡, 맵 6노드 이상=보스곡·다음 막 곡, 전투=승패 곡). `preloadBgm` 은 렌더만 끝난 원본 샘플이 `MAX_RAW`(4) 개를 넘지 않게 한다. 새 곡이 준비되기 전에는 이전 곡이 계속 나온다(무음 구간 없음).
- **세이브 견고성**: `savesync.readLocal` 이 깨진 세이브를 만나면 `shared/save.repairSave` 로 살릴 수 있는 만큼 복구(깨진 ID 원소만 제거, 섹션·하위 키 단위 채택)하고 원본을 `tripflip.save.bak` 에 보관, `saveSync.loadNote()` 가 `'repaired'|'corrupt'|null` → `main.js` 가 토스트. `safeStorage(raw)` 가 localStorage 접근·쓰기 실패 시 메모리로 폴백(탭을 닫으면 사라진다는 토스트). `createSaveSync({onEvent})` → `'expired'`(401, 게스트 전환) · `'offline'`(상태 전환 시 1회; 토스트는 60초에 한 번). `restoreRun` 은 `hp/maxHp/gold/act` 정수·범위 검사를 추가했다.
- **설정 키**: `settings.tutorialDone`(선택 불리언; 없으면 false). `validateSave` 는 없어도 유효·있으면 불리언만 허용, `setSettings` 허용. `DEFAULT_SETTINGS` 는 그대로(옛 세이브·서버 호환).
- **오버레이**: `scenemanager` 의 push 오버레이 딤을 0.6 → 0.42 로 낮췄고, 설정·크레딧의 `exit()` 가 `tweens.clear()` 를 부르지 않는다(아래 씬의 트윈 보호).
- **도구**: `tools/smoke_full.py`(풀 플레이 e2e) · `shots_qa2.py`(전 씬×3뷰포트 캡처) · `perf_qa2.py`(프레임·메모리·탭·리사이즈·4K·오디오) · `qa2_lib.py`/`qa2_flow.py`(공용) · `pw.sh`(도커 래퍼: `sh tools/pw.sh <script> KEY=VALUE…`).

---
## 10. K6 튜토리얼 시스템 (`src/client/tutorial/*`)
- **스포트라이트 엔진** `spotlight.js` — `createSpotlight(ctx, { steps, onFinish(reason), offLabel, onOff, panelW })`. 화면을 0.65 로 어둡게(효과 줄이기와 무관) 덮고 대상 사각형만 구멍(`evenodd`; 겹치는 구멍은 `mergeRects` 로 합침). 구멍 테두리 = 네온 점선(마칭·펄스; reduceFx 면 정지), 화살표(구멍 바깥에서 구멍을 가리킴), 설명 패널(`ui_frame_popup`, 제목 `lg`·본문 `md`, `placePanel` 이 대상과 겹치지 않는 자리를 자동 선택), 진행 점(장 단위)·`n/N`, 버튼 건너뛰기/이전/다음(터치 영역 ≥ 40). 단계 종류 `info`(다음) · `action`(`allow` 구멍 안에서 시작한 입력만 통과, 나머지 차단 + 힌트 손가락 `hint`) · `watch`(연출을 보여 주며 `done()` 이면 자동 진행). `when()` 이 참이 될 때까지 패널을 숨기고 연출을 그대로 둔다. 키보드 Enter/→/Space(다음)·←(이전)·Esc(건너뛰기). 순수 함수(`mergeRects`·`clipRect`·`placePanel`·`arrowFor`·`panelSize`·`canGoBack`·`chapterDots`·`fingerAt`)는 `test/client/tutorial_spotlight.test.js`.
- **튜토리얼 전투** — 허브 「튜토리얼」·첫 접속 모달·설정 「튜토리얼 시작」이 `scenes.go('battle', { tutorial: true })`. 전투 씬이 `tutorial/sandbox.js` 의 **샌드박스 ctx**(원본 state 를 프로토타입으로 두고 `run·commitRun·endRun·codex` 만 메모리 전용으로 덮음 + 허수아비가 들어간 content 뷰)로 갈아타므로 세이브·도감·통계·업적에 아무것도 남지 않는다(끝/건너뛰기 때 `tutorialDone=true` 만 원본에 저장하고 `go('hub', { tutorial: 'finished'|'skipped' })`). 시나리오(`scenario.js`): 글림, 주머니 10장(네온 잽 4·껍질 방패 2·별자리표·운세 다트 2·거울 코인), 「연습용 배드 바이브」(HP 18, 매 턴 공격 8 고정 — `data/` 는 건드리지 않고 `EN_slime_slot` 정의를 바탕으로 만든 클라이언트 쪽 정의), 고정 combat 시드(`TUT_COMBAT_SEED`, 탐색 `tools/k6_seedsearch.mjs`). 엔진(`battle.js`)은 그대로 쓰고, 토스 직전에 `session.js` 의 `S.hooks.beforeAct`(→ `force.js` `forceToss`)가 **rng.toss/bust 정수 상태만** 시나리오 값(앞/뒤/에지·배드 트립 여부)으로 맞춘다. `S.hooks.allowAct` 는 지금 단계가 허용한 행동만 통과시킨다(입력 가드의 2차 방어선). `simulate()` 가 같은 계획을 헤드리스로 돌려 시드·문구 수치를 검증한다(`test/client/tutorial_scenario.test.js`).
- **단계 8개(상한 12 — K7 축소)**: 환영·한 판 구조 → 적 의도·내 체력 → 네온 잽 던지기(action) → 판돈으로 쌓일 뿐 아직 안 터짐 → 트립 게이지·안전선 → 운세 다트 한 번 더(action) → 정산(action) → 승리 후 마무리(`when: S.ending`; 안내가 끝날 때까지 `battle.js` 가 퇴장을 미룬다). 1회 전투·1턴 승리(허수아비 HP 18, 잽 7 + 다트 12 = 19). 문구는 데이터 `battle_copy.js`(`COPY`, 상한 `MAX_TUTORIAL_STEPS`=12 — `test/client/tutorial_scenario.test.js` 가 `STEPS.length <= 12` 강제), 단계 로직은 `battle_steps.js`. 시나리오 강제값(`scenario.js` `FORCE`)은 두 번의 앞면뿐. 푸시·가장자리·공명·콜·행운·배드 트립·적 턴 같은 나머지 규칙은 아래 상황 해설이 "처음 일어났을 때" 알려 준다. 끝나면 허브 미니 가이드(`hub_tour.js`, 3단계).
- **자원 변화의 원인 표시 (K11, `src/client/battle/{cause,resource_log,res_hud,res_tips}.js`)** — `cause.attributeCauses(events, content)` 가 한 번의 dispatch 이벤트를 순서대로 읽어 자원 변화 이벤트(mojo·luck·trip·calls·foresight·draw·block·heal·status(player))마다 원인 `{kind, label, ref}`(turn·resonance·toss·coin·payout·relic·species·item·unknown)를 붙인다(엔진 이벤트 순서: 턴 시작 충전 → toss 꼬리[hex·예지·모조비용·콜·행운·트립] → streak 보상[draw→mojo→calls] → 트리거 → 코인 즉시 효과; 트리거는 정의된 op 가 그 자원일 때만 원인). 세션 `S.res`(`resource_log`)에 자원별 「최근 변화」 기록·말풍선(1.2초=70틱, 자원당 ≤2, 콜 1)·유물/코인 하이라이트·공명 보상 한 줄(`res.note`)이 쌓이고 HUD(`res_hud`)가 "← 공명 ×4 보너스" 같은 말풍선과 모조 구슬 한 알씩 점등/소모를 그린다. 툴팁(`res_tips`): 모조 「모조 n/기본 m」+"모조는 이렇게 차요"(가진 유물·종족·코인·소모품 나열)+「최근 변화」 3줄, 행운·트립·콜도 최근 변화 3줄, 테이블 위 「×n」 라벨(호버·길게 누르기) = 공명 단계표(수치는 constants·`modifiers.streakBonus`). 해설: `mojoRefill`(원인 동적 문구) 신설, `streak`·`luck` 은 큐 항목의 `info` 로 이번 원인·보상을 본문에 넣는다(`conceptWithInfo`). `공명` 키워드에 별칭 체인·연쇄.
- **상황 해설 "방금 일어난 일" (K7, `src/client/explain/*`)** — 개념 45개(전투 22 + 상태이상 18 + 화면 5; K11 `mojoRefill` 추가)를 **처음 일어났을 때 한 번**, 관련 UI 를 약하게(딤 0.35) 하이라이트(점선 테두리·화살표)하며 작은 카드로 설명한다. 카드 형식 고정: 제목 「방금 일어난 일 — <이름>」, 본문 "방금 발생한 건 <무엇>이야. 이건 <뜻/규칙>야. [팁]"(2~3문장, 전부 "~야." 체), 버튼 「알겠어」(Enter·Space·Esc 도 됨; 막 뜬 0.23초 동안은 입력 무시) + 작은 「해설 끄기」. 대상을 가릴 수밖에 없으면 카드 폭을 316→260→220→190 으로 좁혀 가며 가리지 않는 자리를 찾는다.
  - `concepts.js`(데이터: id·name·what·rule·tip·target·prio — 문구 수정은 여기만) · `detect.js`(전투 이벤트 §8.12 → 개념 후보, 순수) · `logic.js`(대기열: 우선순위 → 도착순, 한 전투 최대 `MAX_PER_BATTLE`=3장, 상한 초과는 버림, `startBattle`·`leave` 에서 큐를 비워 이월 없음 — 못 보여 준 개념은 seen 이 아니라 다음에 같은 사건이 나면 다시 뜸, 이미 본 것·꺼진 설정은 거름; 연속 calm 12프레임 뒤 표시, 전투를 끝낸 사건의 개념은 `leave()` 직전(승패 연출 뒤)에 띄움 — K12) · `targets.js`(전투 대상 사각형) · `card.js`(카드 UI) · `index.js`(`ctx.explain` 매니저). 테스트 `test/client/explain.test.js`.
  - **전투 연동**: `session.js` 의 `S.act` 가 `S.onEvents(battleEvents)` 로 후보를 모으고(시작 연출은 `S.introEv`), `scenes/battle.js` 의 `explainTick()` 이 **연출이 끝나 입력 가능한 조용한 순간**(`canAct`·director 큐 비어 있음·선택 대기 없음·0.5초 유지)에만 카드를 띄운다. 카드가 떠 있는 동안 `update()` 가 `tickSession`·director 를 돌리지 않아 게임 시계(자동 진행·타이머)가 멈춘다. 튜토리얼 전투 중에는 안 뜬다.
  - **화면 해설**: `run_coach.js` 의 `startCoach(ctx, key, R, { gate })` 가 같은 카드로 맵·보상·상점·휴식·이벤트에 화면당 1장(총 5장). 주머니·코인 상세·도감 안내는 삭제.
  - **기록·설정**: 본 기록 `settings.tutorialSeen[개념ID]`(최대 64키; 옛 화면 키 map·reward·shop·rest·event 재사용 → 기존 세이브 호환), 끄기 `settings.tutorialHints=false`(설정 「상황 해설」 토글 = 이 키; 끄면 일절 안 뜸, 켜도 본 기록은 유지). 도움말 「용어 사전」 탭: 본 개념은 이름·본문, 못 본 것은 `???`.
  - **QA 훅**(`?debug=1`): `__tf.explain.force(id, at)`(현재 씬에 카드 강제, 기록은 안 남김) · `.card()`(카드 상태) · `.glossary()` · `.queued()`. 해설도 `?debug=1` 에서는 기본 숨김(`window.__tfTutorial = true` 로 켠다). 도구 `tools/smoke_k7.py`(+`k7_lib.py`·`k7_parts.py`): 보상 겹침 캡처 · 전체 카드 시트 `out/k7/explain_sheet*.png` · 실제 전투 배드 트립(시드 고정 `__tf.k2.force`) · 끄기 · 새로고침 후 유지 · 용어 사전.
- **보상 화면 레이아웃(K7)**: `runscreens/reward_layout.js`(순수) — 코인 열(`coinColumns`)·열 안 설명 줄바꿈과 영역 바닥을 넘으면 줄 수 제한·`…`(`coinDescLayout`)·오른쪽 패널 좌표(`rewardRight`: 골드·유물·소모품·버튼)를 한곳에서 정한다. 코인 툴팁은 `picker` 의 `deferTip` + `renderTip(g)` 로 **맨 위**에 그린다. 회귀 `test/client/reward_layout.test.js`(가장 긴 설명 코인 × 3·4열 × 모든 위치 × 유물/소모품 구성에서 설명 상자와 오른쪽 패널이 교차하지 않음).
- **세이브 키**(모두 선택): `settings.tutorialDone`(bool) · `tutorialHints`(bool, 없으면 켜짐) · `tutorialSeen`(`{키:true}` ≤ 64개 — 해설 개념 ID). `shared/save.js` 검증·`setSettings`·`repairSave` 확장, 테스트 `test/shared/save_tutorial.test.js`·`test/server/tutorial_save.test.js`.
- **QA 훅**(`?debug=1`): `__tf.tutorial()` → 튜토리얼 전투 스포트라이트 상태 `{index,id,kind,phase,holes,panel,buttons,state}`, `__tf.coach()` → 런 화면 코치마크, `__tf.hubTour()`. `?debug=1` 페이지는 기존 스모크가 막히지 않게 **첫 접속 모달·코치마크를 숨긴다** — 튜토리얼 검수는 `window.__tfTutorial = true` 를 먼저 심는다(`tools/k6_lib.py`).
- **도구**: `tools/smoke_k6.py`(전체 UI 스모크, 단계 캡처 `out/k6/step_<n>.png`·`steps_sheet.png`) · `shots_k6.py`(전투 단계 캡처) · `shots_k6b.py`(허브·설정·도움말) · `shots_k6c.py`(런 코치마크) · `k6_lib.py`(UI 봇) · `k6_seedsearch.mjs`.

---
## 11. K9 진단 로그 (`src/client/diag.js` → `POST /api/diag`)
- **SceneManager 분석**: `pop(result)` 는 위 씬의 `exit()` 후 아래 씬에 `onResume(result)` **만** 부른다 — `enter()` 를 다시 부르지 않는다(창 크기 변경·탭 숨김/복귀도 씬 훅을 부르지 않는다). 따라서 휴식 씬의 `svc`/`result` 는 push/pop 으로는 소실되지 않고, `go()` 로 스택이 통째로 바뀔 때만 새 인스턴스가 생긴다(테스트 `test/client/diag.test.js`, 퍼저 `tools/rest_fuzz.py` 뒤로가기·리사이즈·탭 숨김 변형).
- **로거**: `createDiag` 링 버퍼 300개, 항목 `{n,t(ms),tag,d}`, 데이터는 깊이 2·문자열 80자·`pass|nick|recover|save|token|cookie` 키 제외. `ctx.diag.log/urgent/flush`, 씬은 `dlog(ctx, tag, data, urgent)`. 태그: `scene:go|push|pop|enter|exit|resume`, `rest:*`(enter·options·choose·pouch·resume·act·done·result·route·exit·warn), `act`·`rejected`·`route`(flow.js), `error`·`unhandledrejection`·`console.error`·`visibility`·`resize`, FX39: `frame_error`(update·render 예외, 프레임당 1회 `{where,msg,n,scene}`; 3프레임 연속이면 `safe` 씬으로 폴백 — `watchdog.js` `createFrameGuard`), `freeze_suspect`(전투 종료 연출 600틱 정체 `{scene,ending,busy,pending,card,t}` → 해설 큐·연출 건너뛰고 강제 `leave`), `result_enter_error`(결과 씬 enter 예외 → `safe` 씬). `safe` 씬(`scenes/safe.js`)은 요약 + 「로비로」만 그린다. 결과 씬은 런을 비운 뒤 `ctx.content` 가 v1 로 바뀌므로 enter 시점 콘텐츠를 고정해 쓴다.
- **전송**: 5초 디바운스, urgent(에러·거부·서비스 완료·경고)는 최소 3초 간격, 페이지 숨김은 `sendBeacon`. 한 번에 ≤100개·≤16KB, 보낸 항목은 재전송하지 않음. 끄기: `settings.diagLog=false`(설정 「오류 진단 로그 보내기」, 선택 불리언·기본 켜짐).
- **서버**: `POST /api/diag`(인증 불필요, IP 당 분당 30회, 본문 ≤20KB) → `STORE_DIR/diag.ndjson` 한 줄 `{at, ip(sha256 8자), sid, ua, meta, items}`, 2MB 초과 시 `diag.1.ndjson` 으로 회전(최대 2개). `BUILD_SHA` 환경변수가 있으면 `/api/config` 의 `build` 로 노출되어 `meta.build` 에 실린다. 읽기: `kubectl exec <pod> -- cat /data/diag.ndjson`.
- **경고 태그 `rest:warn`**: `reenter`(한 인스턴스에서 enter 2회+) · `resume-no-svc`(svc 없는데 결과가 옴) · `reopen-no-result`(합성/강화를 골랐는데 결과 표시 없이 휴식이 다시 열림) · `screen-mismatch`(엔진 screen≠rest 인데 선택지가 30프레임+ 보임).

## 12. K13 HUD 재배치·유물 트레이 (`gfx/relictray.js`)
- **전투**: 플레이어 체력바(폭 `layout.PLAYER_HP.w`=112, `체력 n/max`)·방어도 배지는 캐릭터 머리 위(`stage.drawPlayerOverhead`, 적과 같은 규칙; 핫스팟 `hp`·`block`, 팝업은 머리 −12~16px). 상단 바 왼쪽은 `별빛 n` + `N막 M층 · n턴`(핫스팟 `gold`·`floor`). 튜토리얼/해설 하이라이트는 `tutorial/battle_rects.hpRect(headY)`.
- **런 HUD**(`runscreens/hud.js`): 체력바 72px(숫자는 막대 안), `별빛` + `N막 M층`, 유물 줄 x=84, 소모품 x=480, 주머니(아이콘+개수, 버튼 `shortLabel`)·설정은 오른쪽 끝. 씬 `render` 끝에서 `hud.renderTray(g)` 호출 필수(트레이는 컨텐츠 위 오버레이).
- **유물 줄**: `relicRowLayout({count,x0,itemsX})` → 다 들어가면 전부, 넘치면 `+N` 버튼(14개 이상 표시). `+N` 호버(마우스)·탭(터치)·클릭(고정) → `createRelicTray` 가 12열 격자(5줄까지 스크롤 없음, 그 이상 휠)를 HUD 아래에 연다. 열려 있는 동안 `onInput` 이 true 로 아래 화면 입력을 막고 Esc/바깥 클릭으로 닫힌다. 칸 호버 = 이름·효과·키워드 패널(터치: 첫 탭 선택, 다시 탭 = 클릭 동작: 전투는 수동 유물 사용, 런은 유물 보기). `hud.relicTarget(i)` 는 줄 밖이면 `+N` 버튼 위치.

## 13. FX4 서사 컷 (`story.js` · `scenes/cutscene.js` · `scenes/runstart.js`)
- **`scenes/cutscene.js`** (씬 ID `cutscene`): params `{ kind:'intro'|'ending', scenes:[{bg?,portrait?,who?,kind?,title?,lines[]}], seenKey, species?, onDone() }`. 탭/Space/Enter = 줄 전부 → 다음 장면, Esc·「건너뛰기」 = 전체 넘김. 끝나거나 건너뛰면 `settings.tutorialSeen[seenKey]=true` 를 남기고 `onDone`. 효과 줄이기: 코인 회전·배경 흔들림 정지(페이드만).
- **인트로**: `goRunStart(ctx, run)`(`runstart.js`)가 종족 선택·일일 도전의 런 시작에서 `cutIntro` 를 안 봤으면 컷 → 첫 화면, 봤으면 바로 이동.
- **엔딩**: `result.js` 가 승리 정산 직후 컷을 `push` 하고(`cutEnd`), 컷이 `pop` 되면 `onResume` 에서 승리 연출·점수표를 시작한다. 요약을 직접 넘긴 결과(`params.summary`)에서는 컷을 건너뛴다.
- **사망 카드**: `result.js` 패배 시 점수 타임라인을 멈추고(`t` 정지) 카드(쓰러뜨린 쪽 한마디 + 종족 한 줄)를 3초(탭으로 넘김) 보여 준 뒤 점수표. 전투 화면이 `ctx.storyMemo = { bossId, kind, act }` 를 남겨 보스·정예를 구분한다(새로 고침 뒤엔 막 문구).
- **보스 컷인**: `overlay.say({name,portrait,text}, ticks)` / `speaking` / `endSpeech()`. 전투 시작(첫 만남만 `cutBoss<슬러그>`), 페이즈 진입(`phaseN`)·다개체 보스 아군 쓰러짐(`ally`)·격파(`death`)에서 `Director.bossSay`. 튜토리얼 전투 제외, 연출 중 탭/Esc 로 넘김, 컷인 동안 던지기·정산은 막힘(`S.canThrow/canAct`).
- **QA 게이트**: `?debug=1` 페이지는 서사 컷(인트로·엔딩·보스 첫 만남 대사 컷인)이 뜨지 않는다(기존 스모크가 막히지 않게). 컷을 보려면 페이지 로드 전에 `window.__tfStory = true`(`story.js cutsMuted`). 일반 접속·pt 세션은 영향 없음.
- **막 쪽지·팁**: 런 맵 막 소개(탭 건너뜀)가 `flavor.actBridge` 를 노란 줄로 덧붙임, 허브 팁은 `hubTip`, 부트 로딩 화면은 세계관 한 줄.

## 14. FX3 그래픽·연출 보강
- `coinrender.idleSpinFrame(t, unit=4)`: 호버·선택·미리보기용 코인 흔들림 프레임(옆면 3·9·세움 12 미경유). 던지기·비행 연출은 기존 12프레임 회전 그대로.
- `gfx/coins.drawCoin` 은 `opts.rarityMark`(기본 true)로 고급·희귀·저주 코인에 색 링+점 표식(`drawRarityMark`)을 그린다. `spinning`·`rarityMark:false` 면 생략.
- `text.clampText(text, maxWidth, font, maxLines)` · `keywords/draw.drawKeywordText(..., {maxLines})`: 줄 수 제한 + 말줄임(…).
- `scenes/common.dimScreen(g, a=0.72)`: push 오버레이가 뒤 화면을 눌러 두는 공용 함수(패널은 alpha 1).
- 전투: `battle/session` env 의 `hitStop(n≤3)` → `S.freeze` 틱 동안 `scenes/battle.update` 가 연출 시계를 멈춘다(`reduceFx` 면 무시). 데미지 팝업 위계는 `director.doDamage`(5 미만 시트 1배 / 5+ 큰 글자 / 15+ 2배 확대), `fxplayer.popup` 의 `scale` 로 전달.
- 보스 위성은 `layout.enemyLayout().sats` 크기(64px)대로 ×1 로 그린다(`stage.js`).
- FX63 전체 피해 묶음 비트: `battle/v2/beat.js planDamageBeat(events, i, kindOf)`(순수) 가 같은 source·inst·kind 의 적 대상 `damage`(+가시 반격·죽은 적 `death`)를 한 묶음으로 계획(보스 처치·적 1마리는 null) → `DirectorV2.doDamageBeat` 가 같은 틱에 `damageFx`(v1 `doDamage` 에서 분리, 대기 없음)·효음 1회·`stage.hpBeat(ids, dur, disp)`(`hpbar_model.hpBeatStep`, dur 0=즉시) 실행. 엔진 이벤트는 불변.
- **FX2(구조·정보 정확성)**: `shared/toss.faceOddsPct(pH,pE)` = 화면 확률 표기의 유일한 함수(합 100). `client/josa.js` = `josa(word,'을/를'|'이/가'|'은/는'|'과/와'|'으로/로')`·`josaQ(name,pair)`(「이름」 뒤 조사). `battle/turnlog.js`(순수) = 정산 요약(`summarizeEvents`·`settleLines`)·배드 트립 한 줄(`bustLine`)·패배 원인(`createTurnLog`·`defeatCause`·`defeatTip`·`turnLine`); 세션 `S.turnLog`·`S.note`(정산 직후 1.5초 요약, `scenes/battle.drawSettleNote`), 패배 시 `ctx.state.defeatLog = {cause,tip,turns}` 를 결과 씬(`result.js`, 「패인 보기」 = `result_cause.drawCausePanel`)이 읽고 비운다. 포기: `dispatchRun({type:'abandon'})` 가 `run.x.abandoned=true` → `summarizeRun().abandoned` → 결과 "포기"·기록 제외(`applyRunEnd`·`newRecords`). 합성 미리보기 `runscreens/model.mergeSummary(content, card)`. 용어 사전 기록: `ctx.explain.noteTip(tip)`(툴팁 키워드)·해설을 끈 상태의 `offerEvents` 도 개념을 기록. `runscreens/flow.recordCodex` 가 `battleStarted` 의 적을 도감에 기록. 용어집 정적 검사 `test/client/glossary.test.js`(금지어는 VOICE §7).
- **FX9(배드 트립 확률 감사)**: 세션 `S.bustView(inst?)` → `{pct(최대), min, exact, uncertain, detail, inst}` — 코인을 골랐으면 그 코인의 `tossOdds` 드라이런(콜 선택 포함, `S.handInfo` 캐시 키 = `inst|콜`), 아니면 던질 수 있는 손 코인 전체 범위(캐시 `__outlook|콜`). `S.bustPct(inst)` 는 `S.bustView(inst).pct`. 전투 V 에 `V.bust` 추가, HUD 는 면·코인마다 값이 다르면 「배드 트립 / 최대 n%」. 순수 문구 모듈 `battle/bust_text.js`: `bustFormula(trip,safe,K)`("트립 6 − 안전선 4 = 2단계 × 20% = 40%")·`bustTipLines(bust,K)`(게이지 툴팁)·`bustHitLine(pBust)`(배드 트립 배너 아래 "20% 확률에 걸렸어요")·`liveBustStats(run)`·`bustRunLine(stats)`("이번 런 배드 트립 n회 / 기대 m회", 게이지 툴팁·통계 화면). `cause.js`: `trip` 이벤트 `cause:'chill'` → "냉정 덕분에 트립 +n".

## 15. FX7 적 턴 연출·하단 문구
- `battle/timing.js`: `ENEMY`(예고·윈드업·돌진·명중·여운 틱), `NOTICE`(문구 체류·페이드·최소), `scaleTicks(n, speed)`, `actTotalTicks`, `noticeTicks(text, speed)`. 새 지연은 모두 여기 상수 + 연출 속도 배율(`env.speed()`)을 따른다.
- `battle/enemyfx.js`: `classifyMove`·`motionPlan`·`poseAt`(순수) + `EnemyFx`(Director.efx). 액터는 `actor.pose = {dx,dy,ghost,ring,flash}` 를 읽는다. `stage.center()` 는 pose 를 포함한다.
- Director: `enemyMove` 에서 예고+모션을 시작(`doEnemyMove`)하고, 이어지는 효과 이벤트가 명중을 만들며, `intent{reason:'next'}`/다음 `turnStart`/`turnEnd` 에서 `endAct`(복귀+여운). 이벤트 순서는 바꾸지 않는다.
- 하단 문구: `res.notes[]`(최대 3줄)·`res.hold`(호버/길게 누르기 시 정지)·말풍선 `life`. 상세·측정은 `docs/ENEMY_TURN_FX.md`.

### 2.2b `gfx/relicrarity.js` (FX23)
유물 `rarity`(`common|uncommon|rare|curse`, 없으면 common) → `relicRarity(def)`, `drawRelicFrame(g,x,y,rarity,{manual,hov})`(사용형이면 금 이중 테두리 안쪽 오프셋 2), `drawRarityChip`/`drawRelicChips`(등급+사용형 칩), `drawRelicAura`(코인 오라 렌더러 공용), `relicTitle(def)`(`등급 · 이름`). 코인 오라 4단(`curse`: 금 간 링 4·아래로 흐르는 방울)·`ringCount(rarity)` 는 `gfx/aura.js`.

### 2.2a `gfx/aura.js` (FX6)
순수: `auraTier(rarity)`·`auraParams(tier,{hover,selected,reduceFx,subtle,compact})`·`auraParticles(seed,n,t,shape,p,scale)`·`auraPixels`·`seedOf`. 그리기: `drawAura(g, {k:'c',r}|{k:'r',w,h,rad}, cx, cy, {rarity, hover, selected, subtle, compact, clip, seed, scale, particles})`. 메인 루프가 매 틱 `auraTick(reduceFx)`, 매 프레임 `auraBeginFrame()` 호출.
- **FX11(이벤트 결과·종료창)**: `runscreens/model.summarizeEvents` 가 엔진의 모든 이벤트 효과(`shopOpened`·`purchased`·`combatQueued`·`foresightQueued`·`nextCombatStatus`·`flagSet`·`coinSwapped`·`hp{max}`·`modifierAdded` 구체 문구 등)를 칩으로 만든다(전수 테스트 `test/client/event_summary.test.js`). 효과가 없을 때 칩은 '변화 없음'(결과 문구가 있으면) — 본문은 선택지 `resultText`. 이벤트에서 연 상점이 닫히면 `screen:'event'`(`run.event.shopEnd`)로 돌아와 같은 결과 화면에 구입 칩·구입품 아이콘·`shopEndText|shopLeaveText` 를 보여 주고 「계속」→ 맵(API_CONTRACT '이벤트 상점 종료창'). 상점 화면 상단에 `하나만 살 수 있어요 · n% 할인` 배너(`shop.drawEventBanner`), 이벤트 결과의 「상점으로」 아래에 같은 이유 한 줄.

- **툴팁 금지 영역(FX12, `client/tooltip.js`)**: `avoid(rects, key)`(매 프레임, TTL 200ms)로 조작 버튼 사각형을 등록하면 `placePanel`·`keywords/layout.placeBeside`·`drawCoinTip` 이 그 위를 피해 배치한다(`avoidRects()`). 위젯 호스트(`createUi`)와 전투 씬이 자동 등록. `placeBeside` 가 `blocked:true` 면 `drawKeywordPanel` 은 항목을 줄이다가 생략. 디버그: `__tf.tipTargets()`·`__tf.avoidRects()`·`__tf.tipDrawn`, `?noavoid=1` 로 회피를 끈다. 감사 `tools/tooltip_audit.py`.

## 16. Rules v2 전투 화면 (C1 — `scenes/battle_v2.js` + `src/client/battle/v2/*`)
정본: `docs/REDESIGN_V2.md` §8·§4, `docs/API_CONTRACT_V2.md`(이벤트 §8·`tossOdds`/`cashoutPreview`/`heatView` §9). 엔진은 `src/shared/v2/*`(완성). v1 경로는 한 줄도 옮기지 않았다.

### 16.1 규칙 선택·진입(분기는 한 곳)
- **분기**: `scenes/battle.js` 맨 아래 `createBattleScene` — 기존 v1 씬(`createBattleSceneV1`)을 만든 뒤 `enter` 에서 `run.rulesVersion === 2`(튜토리얼 제외)이면 같은 씬 객체의 메서드를 v2 씬(`createBattleSceneV2(ctx, self)`)의 것으로 바꿔 끼운다. 씬 객체의 정체성(`scenes.current().scene`)이 그대로라 두 구현의 기존 비교 코드가 안 깨진다. 맵·보상·상점·휴식·이벤트·주머니는 공용.
- **`src/client/rules.js`**: `dispatchRun/legalRunActions/summarizeRun/restoreRun/createRun/doseEffects` 를 `run.rulesVersion`(없으면 1)으로 v1/v2 엔진에 위임(화면은 `shared/run.js` 대신 여기서 가져온다). `pickRulesVersion(ctx, opts)` = `opts.rulesVersion` > URL `?rules=1|2`(`ctx.rulesFlag`) > `settings.rulesVersion` > `DEFAULT_RULES_VERSION`(현재 **2** — 2026-12-28 기본 전환). v2 콘텐츠가 없으면 항상 1. 일일 도전은 `dailyRulesVersion(date)`(2026-12-28 부터 2, 그 전 1)로 고정.
- **`ctx.viewContent`**(도감·결과 카드 등 "보기" 화면): 진행 중인 런이 있으면 `ctx.content`, 없으면 새 런이 따를 규칙(v2 기본)의 콘텐츠.
- **`ctx.content`** 는 getter: 진행 중인 런(`ctx.state.run`)이 v2 면 v2 콘텐츠(`ctx.contentV2`), 아니면 v1(`ctx.contentV1`). 키워드 사전(`data/v2/keywords.json` 37항목)도 같이 바뀐다(v2 일 때 코인 이름 참조도 켜진다 — FX32). v2 데이터는 부팅 때 `/data/v2/*.json` 을 읽어 `createContent`(실패하면 v1 만 동작).
- **설정**: `settings.rulesVersion`(1|2, 선택 키 — `shared/save.js` 에 추가). 설정 화면 「새 규칙」 토글(기본 켜짐, 끄면 새 런이 예전 규칙; 진행 중 런은 시작한 규칙으로 끝까지). `settings.tutorialV2Seen`(선택 bool) = v1 튜토리얼을 본 사용자에게 첫 v2 전투 직전 「새 규칙이에요. 1분 튜토리얼 볼래요?」(`battle_v2.js askV2Tutorial`)를 이미 물었다/답했다. 허브 이어하기 카드는 진행 중 런이 v1 이면 「예전 규칙으로 진행 중인 런이에요」를 보인다.
- 튜토리얼: 새 런이 v2 규칙이면 v2 5단계(`tutorial/v2`), 아니면 v1 8단계. 분기는 `scenes/battle.js` 진입점 한 곳. 스모크·감사 도구: v1 회귀는 접속 URL 에 `&rules=1`(`tools/qa2_lib.py`·`k6_lib.py` 기본), v2 기본 경로는 규칙 인자 없이(`tools/smoke_sw1.py`, `ui_audit.py`·`tooltip_audit.py`·`resume_audit.py` 기본; `--v1` 이 예전 규칙).

### 16.2 모듈(`src/client/battle/v2/`)
| 파일 | 역할 |
|---|---|
| `model.js` | 표시 모델(순수): `makeDisp/makeDispAtStart/applyEvent/introEvents/coinIndex`, `tossTailLength/splitCashout/segmentTarget`, 상태 8종 `STATUS_INFO_V2`·`statusListV2`, 의도 `intentWordV2/NumberV2/IconsV2`, 열기 표 `gaugeRows/bustStage/multText/settleSummary`. 테스트가 "이벤트 재생 = `makeDisp(엔진 상태)`" 를 보장한다 |
| `session.js` | 행동·표시 상태: `S.act/throwCoin/cashout/useItem/useRelic/choose`, `S.oddsOf(inst)`(= `tossOdds`), `S.hv`(= `heatView`), `S.refreshPreview`(= `cashoutPreview` → 판돈 숫자·합계), `S.nextHeat`, `S.heatStage()`(배경 사이클·오라 0..3) |
| `director.js` | `DirectorV2 extends Director`(v1 시퀀서·적 턴 연출 FX7 그대로): `doToss`(착지 → 열기 반영·원인 문구), `doBustCheck`(`안전!`/`터짐!`), `doBust`(용해·카메라), `doCashout`(배수 → 코인 비행 → 결과 배너), 승패 연출은 결과 배너 뒤 |
| `flight.js` · `fx.js` | `FlightV2`(97틱 타임라인 + 서스펜스), 순수: `hasSuspense/stretchTimeline/pulseAlpha/classifyCashout/outcomeLine/zoomCurve`, `createCamera`, `drawEdgePulse` |
| `hud.js` · `buttons.js` · `oddsbar.js` | 열기 게이지(10칸+바닥 줄, 칸마다 `터짐%·×배수`, 잔열 칸 어둡게)·"터짐 n%" 큰 글씨·"지금 정산하면" 합계 / 두 버튼 `[던지기]`(선택 코인) `[정산]`(상시, 첫 토스 후 1Hz 맥동, 터치 영역 88×40) / 던지기 직전 막대(`oddsBarModel` 순수) |
| `handtable.js` · `stage.js` | 손(코인 아래 앞/뒤 두 줄 `🔥2 6`, 유형 링) · 판 / 무대(체력바는 게이지 라벨을 피해 오른쪽으로 좁힘) |
| `tips.js` · `cause.js` · `turnlog.js` · `explain.js` · `debug.js` | 툴팁(게이지·버튼·코인·의도·상태 한 문장) / 열기 원인(`← 코인 「이름」 🔥2`·`← 잔열`·`← 불씨`) / 패배 원인 문구(터짐·열기 용어) / 해설 카드 연결 / `window.__tf.c1` |

### 16.3 화면 배치(640×360)
열기 게이지 x 0..64·y 36..(게이지 11줄)+큰 글씨 · 판 `TABLE_PANEL` · 판 아래 우측(x≤352,y 236) "지금 정산하면 피해 24 · 방어 6 · ×1.6"(배수는 열기와 같은 색) · 손 위 막대 y 248..277(x 144..542 안) · 버튼 `THROW_BTN{552,272,80,28}` `CASHOUT_BTN{552,304,80,28}`(터치 `*_HIT` 높이 40) · 주머니 버튼 왼쪽 아래. `tests: c1_ui.test.js "레이아웃 충돌"` 이 겹침을 지킨다.

### 16.4 연출 규칙
- **서스펜스**: 그 토스의 터짐 판정 확률 `bustCheck.pBust ≥ 25`(`SUSPENSE.minPct`)이면 착지 직전 20틱을 ×3 느리게(= 60틱 1.0초, 착지 +40틱) + `sfx_heartbeat` + 가장자리 마젠타 맥동(주기 50틱 = 초당 2.4회, ≤3Hz). **효과 줄이기**: 슬로우만 남기고 맥동·줌·흔들림·점멸 없음.
- **판정 배너**: `안전!`(시안) / `터짐!`(마젠타 색수차, `sfx_bust`). 굴림 숫자는 게이지 호버 한 줄에만.
- **결과 3감정**: 대박(처치·배수 ≥ ×2.0·잭팟 면 정산) = 배너 `대박!`+`sfx_cashout_big`+줌 1.1×+흔들림 / 보통 = `정산 ×1.2 · 피해 7`+`sfx_cashout` / 쪽박(터짐) = `터짐!`+용해+줌 1.1×+흔들림.
- 신규 SFX 2종 `sfx_heartbeat`·`sfx_cashout_big`(`shared/constants.SFX_NAMES` 57종, `sfx_defs.js` 합성). `text.js` 가 🔥 를 7×10 픽셀 불꽃으로 직접 그린다(폰트 의존 없음, 폭 8).

### 16.5 코인 표시 어댑터 `gfx/coinfaces.js`
v1(`cost`·`faces.E`)·v2(`faces.H/T{heat,text}`·`jackpot`·`type`) 코인 뷰를 한 곳에서 흡수: `isV2View`, `coinTypeOf/typeLabel/typeRingColor`(안전 시안·도박 마젠타·준비 노랑 — `gfx/coins.drawCoin` 이 v2 뷰에 안쪽 링을 그린다), `handLines/faceSummary`(손 두 줄), `coinSubline`(보상·상점·주머니 한 줄), `coinOddsFor`(상세 확률), `costKey`(정렬 「열기」), 툴팁 `coinTipModel` 의 v2 분기(모조·트립 없음, 앞/뒤 두 줄 + 잭팟 한 줄).

### 16.6 해설 카드 v2
`explain/concepts_v2.js`(열기·터짐·정산·의도 4장, id 는 `heat2/bust2/cashout2/intent2`), `explain/detect_v2.js`, `explain/index.js` 가 v2 런이면 별도 큐(`createExplainQueue({byId,autoIds})`)를 쓴다. 한 전투 1장·조용한 순간에만(S1 구조 그대로).

### 16.7 검증 도구
`tools/c1_srv.sh start|stop`(포트 8272) · `tools/c1_shots.py [pc|touch] [장면]` · `tools/c1_flow.py` · `tools/c1_nodes.py`(모든 노드 종류 v2 열기) · `tools/smoke_c1.py`(v2 전투 자동 진행 + 위젯 존재·범위 + 서스펜스·터짐·정산·이어하기·효과 줄이기, PC·터치) · `ui_audit.py --only battle_v2`·`tooltip_audit.py --only battle_v2`(상태 `battle_v2*` 4종). 디버그 훅 `window.__tf.c1`(`state/rects/force/setHeat/step/freeze/thaw/throwCoin`, `tf.autoWinV2`). 해설 카드를 검수하려면 페이지 시작 전에 `window.__tfTutorial = true`.


## FX16 (하준 v2 재플레이 반영)
- **입력 잠금**: `createSceneManager(ctx, { lockMs })` — `go/push/pop` 직후 `lockMs`(main.js 에서 400) 동안 `pointerdown/up` 을 버린다(이동·키는 통과, 잠금 중 버려진 누름의 뗌도 버림). `scenes.lockInput(ms)`·`scenes.inputLocked()` 로 수동 잠금(해설 카드 `close()` 가 400ms). 기본 `lockMs=0` 이라 단위 테스트·도구는 그대로.
- **상점**: 마우스·터치 모두 첫 클릭=선택·미리보기, 같은 곳 재클릭=구매(`slotClick`). 해설 카드가 떠 있는 동안 용어 패널(카드)·딜러 말풍선·상점 용어 패널은 숨긴다(설명 레이어 1개).
- **손 칸 배정**(`battle/v2/handtable.js`): 이미 있던 코인은 칸을 지키고 새 코인은 빈 칸부터 채운다. `ht.settling(v)`(미끄러지는 중이면 손 입력 무시), `ht.instAtSlot(v, n)`(숫자 키 = 화면 칸 번호).
- **정산 결과 문장**(`battle/v2/turnlog.js`): `dealtSentence/takenSentence/settleLines/SHIELDED_NOTE` — "내가 7 때림 · 적이 8 때림, 방어로 6 막음 → 체력 −2". v1 `turnlog.js` 는 그대로.
- **툴팁**: `tipForV2` 의 `enemy`·`intent` 는 `enemyTipV2` 한 패널(이름·체력·다음 행동·상태·대상 안내, `panel:false`), `cashout`·`settleLine` 도 `panel:false` + 판 위쪽 앵커. `drawTip` 은 `tip.panel === false` 면 용어 패널을 그리지 않는다.
- **막대·안내**: `oddsbar.heatLeftNote(od)`(열기를 안 올리는 코인 + 열기 남음 → "열기가 남아서 N%로 터질 수 있어요"), `model.nextGoalLine(table, heat)`(다음 목표 한 줄), "안전!" 배너는 25% 미만이면 작게.
- **쉬운 말**: `src/client/plain_v2.js` `plainText/plainVibe`(징크스·약화·취약·용해·축복 줄) — 보상·상점 코인 줄(`runscreens/cards.js`), 보스 카드(`runmap.js`·`codex.js`).
- **데이터 개명**(ID·아트 유지): `tools/fx16_rename.mjs`(트립 캔디→식힘 캔디 등), 폐기어 스캔 `tools/fx16_terms.mjs`.

## 17. UI 레이어 규약 (FX20 — `src/client/gfx/zlayers.js`)
씬의 `render` 는 임의 순서로 그리지 않고 `layers.add(Z.X, fn, {id})` 로 등록한 뒤 프레임 끝에서 `layers.flush(g)` 한다(계층 오름차순, 같은 계층은 등록 순). 디버그(`?debug=1`)에서는 `window.__tf.layerLog()` 가 프레임마다 {layer,id,rect,order} 를 돌려주고 `tools/layer_audit.py` 가 규약 위반을 검사한다.

| 계층(위→아래) | 값 | 내용 |
|---|---|---|
| SYSTEM_TOAST | 90 | 시스템 알림 |
| MODAL | 80 | 확인 창·선택 팝업(`ui.render`) |
| TUTORIAL_SPOT | 70 | 스포트라이트·코치 |
| TOOLTIP | 60 | 코인/유물/상태/키워드 패널 — 모달이 없으면 항상 일반 UI 위 |
| EXPLAIN_CARD | 50 | 해설 카드 |
| BANNER | 40 | 턴/터짐/결과 배너(`overlay.draw`) |
| HINT_LINE | 30 | 안내 한 줄·"코인을 던지세요"·정산 안내·드래그 안내 |
| TRAY | 20 | 유물 트레이 |
| HUD | 10 | HUD |
| WORLD | 0 | 적·플레이어·판·손패 |

규칙: 툴팁이 그려지는 프레임에는 안내 줄(`drawInfo`)을 쉰다(반쯤 가려진 글자 방지). 적용: `battle.js`·`battle_v2.js`(전투 v1·v2). 다른 씬은 이미 툴팁·모달이 마지막에 그려지며, 새 화면은 이 상수를 쓴다.

## 18. 열기 배지 (FX21 — `src/client/gfx/heaticon.js`)
불꽃 모양 안에 숫자(0~10)가 든 픽셀 배지. 시트 없이 **런타임 합성 + 캐시**(키 `size|n|frame` — `badgeCacheKey`). 코인 엠블럼에는 굽지 않는다.
- 크기 `SIZES`: `sm` 13×15(텍스트 줄 인라인·손패·막대) · `md` 17×20(`lg` 폰트 줄 인라인) · `lg` 23×27(게이지 현재 열기). 숫자는 흰색 + 어두운 외곽선(3×5 / 5×7 / 3×5×2 비트 폰트), 몸통 가장 넓은 줄에 중앙 정렬, `10` 도 같은 상자에 든다.
- 단계 `heatStage(n)`: 0 꺼짐(회색) · 1~3 낮음(한 가닥, 노랑) · 4~6 중간(두 가닥, 주황) · 7~10 높음(세 가닥, 마젠타). 색 없이도 가닥 수·숫자로 구분된다(`strandCount`).
- 순수: `chars(str)`(토큰 분리) · `badgeOf(ch)` · `badgeGrid(size, n, frame)`(팔레트 인덱스 격자, 외곽선 0·숫자 31·바깥 −1). 그리기: `paintBadge(ctx2d, x, y, size, n, {frame, color})`(글리프 캐시 안), `drawHeatBadge(g, x, y, size, n, {t, reduce, align})`(캐시된 캔버스). 7+ 는 `reduce` 가 아닐 때만 약 0.23초마다 프레임이 바뀌는 1px 일렁임(맨 윗줄이 한 칸 낮아짐 — 점멸 아님, 초당 3회 미만).
- **텍스트 통합**(`text.js`): `drawText`·`measureText`·`wrapText`·`clampText`·`drawKeywordText` 가 `🔥n`(n=0~10)을 배지 한 칸(폭 = 배지폭+1, `lg` 폰트는 `md` 배지)으로 그린다. 단독 `🔥` = 숫자 없는 불꽃, `🔥→3` = `[불꽃]→[배지 3]`(내부적으로 `🔥→🔥3`; 줄바꿈 뒤 재파싱해도 같다). 데이터·`faceText()` 문자열 형식은 그대로. 배지(15px)가 줄(10px)보다 크므로 글리프 캔버스에 위쪽 여백(`_pad`)을 두고, 배지가 든 면 줄은 행 높이에 위아래 2px 를 더한다(`gfx/coins.js`·`runscreens/cards.js`), 손패 앞/뒤 줄 간격은 12.
- 쓰는 곳: 손패 앞/뒤 요약, 던지기 직전 막대, 게이지(현재 칸 옆 `sm` + 하단 `lg`), 게이지 툴팁 제목, 코인 툴팁·도감·보상·상점·상세 면 문구, 원인 말풍선, 열기 변화 팝업(`+2 🔥5`), 튜토리얼 문구, 도움말 §10, 키워드 패널의 「열기」 아이콘, 통계 「최고 열기」.

## 19. 전략 태그·직업 코인 표시 (D4 — `src/client/strat.js` · `src/client/gfx/stratchip.js`)
- `strat.js`(순수): `STRAT_META{tag:{name, ci}}`(trip32 인덱스: 열기 24·연속 27·잭팟 28·복제 14·방어 12·상태 17·뽑기 10·뒷면 21·저주 20) · `SPECIES_STAR`(직업 별 색) · `stratChips(view)`(`[{tag, primary}]`) · `stratTipText`(`전략: 열기 · 방어(보조)`) · `jobTipText`(`직업 코인 · 무그의 불장난꾼`) · `topShares`/`topSharesText`/`shareSegments`/`directionLine`(주머니 방향 한 줄, 24자 안) · `MARK_TIP`·`HELP_LINE`.
- `gfx/stratchip.js`: 9×9 태그 비트맵 `TAG_ICON`(9종 모양이 전부 달라 색 없이도 구분) · `drawTagIcon`·`drawTagChip`(높이 11, 주=채움·보조=윤곽 70%)·`drawJobStar`(7×7 별 + 밝은 1px 테두리)·`drawMarkSpark`(4꼭지, 효과 줄이기면 정적)·`layoutStratRow`(순수: 폭이 모자라면 보조 이름 → 보조 칩 → 주 이름 순으로 줄임, 직업 별·주 칩은 유지)·`drawStratRow`·`drawStratIcons`(상자 없는 아이콘 줄, 작은 카드용)·`drawShareBar`·`barIconSlots`.
- 연결: 선택기(`runscreens/picker.js`, 보상·이벤트)는 카드 아래 칩 줄을 그리고 `entries[i].mark`(= `reward.coinMarks`/`pending.coinMarks`)로 마커를 단다. `coinDescLayout(..., {extraTop})` 로 면 설명 시작이 12px 내려간다. 코인 툴팁(`gfx/coins.js`)은 `strat` 행(태그 아이콘 + 전략 문구) · 직업 행(별) · `view.deckMark` 이면 마커 행을 더한다. 상점 진열은 카드의 이름 띠에 `drawStratIcons`, 상세 패널에 `drawStratRow`(+ `shop.coins[i].mark`). 주머니 화면: 칸 모서리 주 태그 아이콘·직업 별, 제목 오른쪽 `drawShareBar` + 상위 3 태그 + 방향 한 줄(전체 탭). 코인 상세: 칩 줄 + 직업군 이름. 도감 코인 탭: 전략 태그 9 칩 + `직업만` 토글(`meta/model.js filterEntries({strat, jobOnly})`). 종족 선택: 시작 유물 아래 직업군 2줄(아이콘 + 이름 — 한 줄, 호버 = 플레이 느낌), 아래 블록이 24px 내려간다.
- 레이어: 새 층 없음 — 기존 층에 그린다(툴팁 TOOLTIP·칩은 카드와 같은 층). 열기 배지·등급 아우라·저주 타이밍 칩과 같은 자리를 쓰지 않는다(칩 줄은 카드 아래, 저주 칩은 카드 위 가장자리).

## 20. 정보 위계·점진적 공개·위험 비교 (FX26)
- **4단계(`gfx/infohier.js`)**: P0 조작·결정(손패·판·열기·버튼·의도·체력) · P1 결과(토스 결과·피해 숫자) · P2 학습·맥락(튜토리얼·해설 카드·원인 말풍선·툴팁(+키워드 패널)·한 줄 힌트) · P3 장식. P2/P3 는 P0/P1 계층(`zlayers.js`) 아래로 그리지 않는다.
- **P2 중재자 `createP2Arbiter()`**: 프레임마다 `want(kind, on)` → `winner()` 하나만 그린다. 우선순위 `tutorial > explain > cause > tooltip > hint`. `hold(true)`(연출 tier ≥ 3, `holdsP2`) 동안은 tutorial·explain 만 남고 나머지는 보류(want 가 계속 true 면 끝난 뒤 올라온다). 전투 씬은 `S.p2Now` 와 `layerLog` id(`tutorial`·`explain`·`tooltip`·`causeBubble`·`hintLine`)로 노출 → `tools/layer_audit.py` 가 "동시 P2 > 1" 을 센다.
- **하단 안내 줄은 1줄**(`pickHintRow`): 방금 사건 힌트(prio 0) > 상황 > 대상 > 유물 > 소모품 > 다음 목표. 조작 안내는 첫 두 전투의 첫 토스 전까지, 다음 목표(열기 배수)는 둘째 전투부터.
- **점진적 공개**: `data/v2/concepts_schedule.json`(개념 41 = 키워드 37 + UI 4; 직접 편집 금지 — `tools/fx26_gen_schedule.mjs`)가 개념마다 stage(`core` 첫 전투부터 · `occurrence` 처음 일어날 때 1회 한 줄 · `demand` 해당 화면 첫 방문)·trigger·maxShows·manual(다시 읽는 곳)을 정한다. `explain/schedule.js`(`createSchedule`·`triggersFromEvents`·`hintSeen`/`hintSeenPatch`), 큐는 `battle/v2/hints.js`. 본 기록은 `settings.tutorialSeen` 의 **비트마스크 키 하나**(`hn<hex>`, 순서 `HINT_BITS`는 추가만) — 키 64개 한도를 먹지 않는다. 전투 순번은 `firstBattle`·`secondBattle` 비트(전투를 떠날 때 기록). 첫 전투: 키워드 설명 패널은 core 만(`keywords/draw.js setKeywordGate`), 연속 표시·다음 목표 줄 숨김. 힌트 문구는 키워드 사전의 `「이름」 요약`(새 문구 없음).
- **화면 첫 방문 안내**: `tutorial/progress.js AUTO_COACH_KEYS = ['event']` — 이벤트에 잠긴 선택지가 있을 때만 자동 카드(`startCoach(…, { when })`). 지도·보상·상점·휴식은 자동 안내 0(`ctx.explain.force` 수동 해설은 유지).
- **손패 위험 배지(`battle/v2/bustbadge.js`)**: 손패 코인마다 `S.badges()`(= `tossOdds.bustTotal`, 던지기 직전 막대 합계와 같은 값)를 코인 위에 그린다. 손패 최솟값 = 안전(시안 ●), 최댓값 = 위험(마젠타 ▲), 나머지 보통(■); 전부 같으면 모두 보통. 코인 툴팁에 "이 코인을 던지면 터질 확률 N%" + "앞면이면 a% · 뒷면이면 b%"(`tip.bust`), 열기 게이지 툴팁에 "한 칸 더 오르면 터질 확률 a% → b%". `settings.showProb=false` 면 배지·툴팁 줄 모두 숨김.
- **압축 표기**: `gfx/coinfaces.js` `readRepeat`("피해 4×3" → "4×3회")를 툴팁·코인 상세 면 문구에, `SYMBOL_GUIDE` 5줄을 코인 상세 「기호 해설」 접이식(첫 방문에만 펼침, 열려 있으면 키워드 패널은 쉰다)에.
- 디버그 훅 `window.__tf.fx26 = { state(), offer(events) }`(전투 v2).

## 21. 연출 강약·템포·공간적 진행감 (FX25)
- **tier 체계 `battle/v2/emphasis.js`(순수)**: 사건 → tier 0 무연출 · 1 약 · 2 보통 · 3 강 · 4 최대. `tossTier`(터질 확률·터짐·잭팟·열기·체력 위기) · `cashoutTier`(배수·열기·처치 종류·잭팟) · `phaseTier` · `enemyActTier` · `streakTier` · `entryTier`. 상수는 `data/v2/tuning.json` 의 `emphasis`(없으면 코드 기본값; `cfgOf(raw2)`).
- **배너·문구 조건 정본(TXT1c 가 호출)**: `safeBanner(pBust, tier)`(null = 문구 없음, 15% 미만; 15~25 scale 1, 25↑·tier≥3 scale 2, tier 4 scale 3, 느낌표 없음) · `isBigCashout({mult, kills:[{kind}], jackpot})`(배수 ≥ 220 · 엘리트/보스 처치 · 2마리 이상 · 잭팟) · `streakShowsText(n)`(n ≥ 3). `fx.js classifyCashout(events, kindOf)` 는 이 함수에 위임한다.
- **반복 압축**: `createTempo(cfg[, curve])` — `note(kind, tier)` 가 같은 종류 연출의 길이 배율(토스·정산·턴 100→70→45%, 적 행동 100→70→50%)을 돌려주고 tier ≥ 3 이 끼면 전부 리셋. 토스는 `flight.js compressTimeline`(타임라인 전체 k 배, 착지 프레임·큐 순서 보존; 서스펜스가 걸린 토스는 k=1), 정산·적 턴은 `DirectorV2.mul`(`speed()` 를 나눠 모든 `wt()` 대기·적 모션이 같이 빨라짐). tier ≤ 1 토스는 비행의 `releasePct`(55%) 지점부터 다음 코인을 던질 수 있다(`S.nextTossAt`). 정산을 누르면 착지한 코인의 바운스 여운은 접는다(`S.flightsIdle`).
- **연출 속도 설정**: 1×/1.5×/2×/**즉시**(`animSpeed 3`). 즉시는 tier ≤ 2 의 비행·정산·적 모션을 생략하고 tier ≥ 3 은 보통 속도로 재생한다(`skipsMotion`, `DirectorV2.speed`).
- **입장 연출**: `overlay.intro(name, sub, ticks, kind)` — `'boss'`(암전 + 타이틀 카드 72틱 + 사운드), `'elite'`(붉은 띠 스팅 44틱, 이름 `정예 — …`), 기본 띠. 보스 BGM 은 입장 즉시 0.4초 크로스페이드로 전환. `overlay.screenFlash(color, ticks)` = 화면 번쩍 1회(효과 줄이기에서 무시), `E.slowmo(n)` = 홀수 틱 건너뛰기 슬로모션(보스 처치 36틱).
- **연출 강도 4단계(UIQ3, `docs/UI_QUALITY_SPEC.md` §6)**: `emphasis.js` 의 `TIER_CAPS`(T0~T3 흔들림·비네트·줌·만화경·플래시 상한)·`capFx(T, 요청, {reduce})`·`tossFxTier`(35~60% 통과는 T2 — 만화경·줌 없음). `safeMaxPct` 25·`bannerBigPct` 35(25~35% = 「안전」 lg×1). 오버레이: 큰 글씨(scale ≥ 2)는 새로 오면 이전 것을 지움(`clearBig()`·턴 시작/적 행동 예고에서 호출), `bigCount`·`stats()`({big,bigPeak,stage,kind,queued,wash} — smoke 가 bigPeak ≤ 1 확인), `endBanner()`; 배너·타이틀 카드·대사는 줄 세워 동시에 1개(카드 56틱 → 대사 → 「전투 시작」, 탭 `endSpeech()` 는 카드·대사를 걷고 배너는 남김), `screenFlash` 는 전투당 1회. `DirectorV2`: 일반 적 공격 흔들림 0(T1)·정예 ≤ 2px(T2)·보스 ≤ 4px(T3), 보스 단계 전환 = 문구+글리치+팔레트 이동 3종(문구 뒤에 대사), 보스 처치 = 플래시 1회·흔들림(글리치 없음)·사망 연출 뒤 대사, 보조 글자(연속 ×n·원인 말풍선)는 T3 판정 공개 뒤로(`aux/flushAux`). `meta/achwatch.js`: 전투 화면에서는 업적 토스트를 보류하고 전투 밖 commitRun 에서 한 장씩 알림. `infohier.P2_ORDER` 에 `stage`(배너·카드·대사) 추가. `fxplayer.shakeLog()`.
- **배경 변형 `battle/v2/ambience.js`**: `ambienceFor({act,row,rows,kind,phase,heat})`(순수) → 막 안 층 단계(0~3)별 하늘 틴트·지평선·원경 능선, 엘리트(붉은 틴트+테두리 어둠), 보스(막별 고유 패턴 spores/beams/scan·단계 전환마다 팔레트 이동), 열기 ≥ 7 마젠타 숨쉬기·≥ 9 원경 진동 1~2px. `drawRidge`(far 와 mid 사이) · `drawAmbience`(mid/near 위, 지면 띠 아래 y ∈ [52, 240] 만, 알파 상한 0.3·비네트 0.85). 효과 줄이기는 정적. 세션 `S.ambience()` 가 캐시한다.
- **지도 진행 `runscreens/progress.js`**: `ladderModel(map,pos,nodeId,visited)`(순수) + `drawLadder` — 지도 오른쪽 끝 층 사다리(지나온 층 라임·지금 층 노란 배지·남은 층 보라·보스 주황)와 지금 층 띠, 좌측 패널 "6/10층 · 남은 4층", 지나온 길·노드는 흐리게.
- 디버그/도구: `tools/tempo_audit.py`(틱 단위 봇 — 입력 불가·연출 합계·이벤트별 틱, `LEGACY=1` 은 압축 끈 이전 동작) · `tools/tempo_table.py`(전/후 표) · `tools/smoke_fx25.py`(캡처) · `tools/fx25_audit.sh`.

## 22. 전투 정보 전달 (FX29a — `battle/v2/tipmode.js` · `bustresult.js`)
- **툴팁 일반/상세**: `tipForV2(v, hot, { level, hint })` — 손패·판 코인은 `level:'normal'`(이름·유형·면 효과·`이번 토스 터짐 N%` 한 줄·"자세히" 안내; `gfx/coins.js coinTipModelNormal`)과 `'detail'`(기존 전체: 확률 3종·전략 태그·키워드 패널·분해). 상세 전환은 `createTipPolicy().level({shift})` — Shift(PC)·롱프레스(터치)만 — 머문 시간으로는 바뀌지 않는다(FX41·FX42), 우클릭 고정(pin)은 상세.
- **배치**: 일반·상세 모두 `coreAvoidRects`(체력·플레이어·적 의도/이름·게이지·정산 줄·막대·조작 버튼·다른 손패, 일반은 판 포함)를 피한다. `placePanel(…, { spots })` 가 호출부 후보 자리(`coinTipSpots`: 중앙 위 하늘 → 손 왼쪽 → 오른쪽)를 먼저 보고, 자리가 없으면 `drawCoinTip` 이 mini(이름+터짐 한 줄)로 줄인다.
- **억제**: 토스·정산이 시작되는 순간(`resolving`/비행/연출 busy 상승 에지) 마우스 위치를 기록하고 `MOVE_PX`(8px) 움직이기 전까지 모든 툴팁을 막는다(`tipPol.suppress/move`). 던지기·정산 버튼 툴팁은 페이지 세션 전체에서 `BUTTON_FREE`(3)번만 자동, 이후엔 Shift+호버·롱프레스일 때만(`buttonAllowed(kind,{shift,touchLong})`, 시간 기준 없음).
- **터짐 결과 패널**: `S.act` 가 `bust` 이벤트에 `report`(토스 직전 `cashoutPreview` 의 소실 피해·방어·자해·열기 변화·작동한 종족 특성/유물)를 붙이고 `DirectorV2.doBust` 가 `env.bustPanelShow` → `S.bustPanel`. 씬이 72틱 뒤부터 `PANEL_HOLD`(240틱≈4초) 동안 그리고 클릭/Space/Enter/Esc 로 닫는다(효과 줄이기: 8틱 뒤·페이드 없음). 소실 값은 "정산했다면 받았을 예상"이며 방금 던진 코인 몫은 빠진다.
- **용어**: 게이지 쪽 = "이 열기에서 터짐 N%"(작은 속 빈 사각 + 작은 글씨), 토스 쪽 = "이번 토스 터짐 N%"(손패 배지 ●■▲·막대 합계·일반 툴팁). 
- **상태 표시**: `STATUS` 아이콘 옆 수치(지속형 `n턴`, 힘·가시 `n`), 호버 한 줄 `statusLineV2(key, n)`(효과 + 남은 턴/사라지지 않음).
- **위계**: 정산 합계 줄(`drawSettleLine`)은 md 글씨 + 뒤판 + 열기 단계색 밑줄, 열기 배수는 md 로 낮춤. 안내 줄은 플레이어 상태 줄을 피해 오른쪽으로(`hintCx`).
- 검수: `bash tools/fx29a_srv.sh start`(8302) → `tools/fx29a_shots.py [태그] [pc|touch]`(상태·툴팁·토스 직후·터짐 패널 캡처) · `tools/fx29a_checks.sh`(layer/tooltip/ui/sw1/t1/c1).

### FX29b — 전투 밖 화면 순수 모듈
- `runscreens/model.js`: `routeToBoss(map, id)`·`previewRoute(map, fromId, focusId)` → `{nodes:Set, edges:Set<'a>b'>}`(출발 간선은 `start>id`), `restHealState(heal, upgradableCount)` → `{ok, line, recommendUpgrade}`. `nodeLines` 는 이벤트 노드의 이름을 반환하지 않는다(들어가 보기 전엔 물음표 취급).
- `species_passives.js`: `speciesPassives(species, constants, statusName)` → `{hp, short, facts:[{short,text}], common}` — 종족 선택 화면의 수치 문장을 데이터(modifiers·triggers)에서 만든다. `BUST_COMMON` = 터짐 뒤 턴 유지는 모든 종족 공통.
- `scenes/reward.js`: `skipRewardLine(reward)` → 건너뛰기 보상 한 줄(엔진 `coinResult.gold`), 없으면 null.
- 상점: 칸 누름 = 선택만, 구매는 「구매」 버튼; 소모품 칸이 가득이면 `buyItem{index, replaceSlot}`(API_CONTRACT_V2 §reward 아래).

- **상태 풀이(FX31, `client/keywords/status_explain.js`, 순수)**: `statusExplainer(key, n, {side, phase, coinBase, heat, carryHeat, sample})` → `{head, lines:[{kind: now|example|coin|decay|next|cap|end, text}], text[]}`. 상태 아이콘 호버(`battle/v2/tips.js statusTipLines`)·적 툴팁 한 줄(`model.statusLineV2(key,n,'enemy')`)·코인 면 상태 부여 풀이(`grantExplainer`·`findGrants` → `gfx/coinfaces.statusGrantLines`)가 모두 이 함수 하나를 쓴다. 정본 수치는 `data/v2/status_spec.json`(엔진 상수와 `test/shared/v2/status_spec.test.js` 가 대조), 문구 규칙은 `test/shared/v2/status_text_consistency.test.js`(%p·×·지속/감소 어휘).

## 23. 코인 툴팁 2단 + 터치 카드 탭 규칙 (FX41)
- **두 단계**: `basic`(자동으로 뜨는 것은 이것뿐: 이름 · `앞 N% · 뒤 N% · 잭팟 N%` · 저주면 타이밍 칩+한 줄 · 앞/뒤 🔥 배지+효과 한 줄) ↔ `detail`(기본 + 등급 줄·전략 태그·확률 막대·면 풀어쓰기·잭팟 안내·키워드 설명 패널). 상세는 **Shift+호버(PC) · 길게 누르기(터치/펜)** 에서만 — `battle/v2/tipmode.js` 의 머무름(`DETAIL_MS`) 승격은 삭제(`createTipPolicy().level({shift, touchLong})` 가 기본/상세만 돌려준다; 버튼 툴팁 재노출도 `BUTTON_HOLD_MS` 대신 Shift·롱프레스(FX42)). 키워드 패널(`keywords/draw.js drawKeywordPanel`)은 상세에서만 호출(`gfx/coins.tipKeywordTexts(level, m)`), 밑줄 강조도 기본 면 줄에는 없다. 패널이 툴팁·대상과 겹치면 상세→압축→항목 줄이기로 겹침 0 인 자리를 찾는다.
- **모델**: `coininfo.coinTooltipModel(view, { before, face, level })` — `level:'basic'` 은 `BASIC_FIELDS`(`id, level, name, odds, oddsText, curse, faces{H,T:{label,text,heat,up,diff}}`)만, `'detail'`(기본값)은 FX30 필드 전부. 그리는 쪽: `gfx/coins.coinTipModelBasic`(기본 행) · `coinTipModel`(상세 행) · `drawCoinTip(g, view, anchor, { level? })` — `level` 이 없으면 `tipstate.currentTipLevel()`(위젯이 정한 단계 → 아니면 Shift 상태).
- **입력 상태 `tipstate.js`**: `tipState.shift`(`input.js` 가 keydown/keyup/마우스 이동/blur 로 갱신), `withTipLevel(level, fn)`(위젯이 영역 툴팁을 그릴 때). **`tapgate.js`(순수)**: `createDoubleTap()`(같은 대상·≤350ms·이동 ≤8px), `createCardTap()` → `tap(key,x,y,pointerType,now)` = `'select'|'preview'|'close'|'away'`, `longpress(key)`, `pin()`; `isTouchLike(pointerType)`(touch·pen). 마우스는 항상 `'select'`(클릭=선택, 호버=기본).
- **`ui.tipRegion(rect, content, key, { coin:true })`**: 코인 영역 — 마우스 호버=기본·Shift=상세, 터치 탭=기본 고정·길게 누르기=상세 고정·상세 위 재탭/다른 곳 탭=닫힘. `ui.unpin()`. 위젯 `pointerup` 에 `noActivate:true` 를 주면 활성화를 건너뛴다(더블탭 게이트용).
- **터치 한 번 탭 → 더블탭 선택으로 바뀐 지점 (7)**: 전투 손패 코인(선택)·전투 판 코인(던지기 대상 탭)·전투 소모품 칸(사용)·보상/이벤트/건너뛰기 선택기의 코인 카드(`runscreens/picker.js`; 유물·소모품 행은 기존 2탭 유지)·상점 코인 칸(`scenes/shop.js`)·주머니/강화·합성·제거·변환 대상 고르기(`scenes/pouchview.js`)·휴식 결과 코인 카드(탭=기본 툴팁만). 드래그 던지기·정산·던지기 버튼·메뉴 등 일반 버튼과 종족 선택은 한 번 탭 그대로.
- **첫 사용 안내**: `tipcoach.tipCoachOnce(ctx, 'ui_tip_detail'|'ui_double_tap')` — `explain/schedule.js` 비트마스크(`HINT_BITS` 끝에 추가) 로 한 번만 토스트, 도움말 규칙 화면 아래 한 줄(`TIP_HELP`).
- 검수: `bash tools/fx41_srv.sh start`(8318) → `tools/smoke_fx41.py [BASE] pc|touch`(보상·전투·상점·주머니) · `tools/fx41_shots.py`(도움말·이벤트 칩) · `tools/tooltip_audit.py BASE --fx41`(`reward_coin_pick_venom_pin_{left,mid,right}` × 기본/상세 × PC·터치, 0.2/1/2.5/4/8초 시간 경과) · 단위 `test/client/fx41.test.js`.

- **키워드 패널 단계(FX42)**: `drawKeywordPanel` 의 `det` 는 `opts.detail` 이 없으면 `tipstate.currentTipLevel()==='detail'`(Shift·롱프레스)일 때만 참 — 기본은 `short` 한 줄, 상세는 `long`. `DETAIL_MS`·`dwellMs` 삭제, `test/client/no_dwell_detail.test.js` 가 재도입을 막는다.

## 24. 코인 이름 표기 (FX35)
`src/client/coinname.js`(순수): `coinDisplayName(view)` → `{base, suffix:''|'+'|'++', merged, faces, state}`, `coinNameText(view)` → `◆ 이름++`, `fitCoinName(view, maxW, measure, markW)`(접미·마크 보존, 이름만 …). `gfx/coinname.js`: `drawCoinName(g, view, x, y, {font, align, color, maxWidth, dim})`, `coinNameWidth`, `drawCoinBadge`(drawCoin 이 프레임 0/6 에서 모서리 표식, `opts.enhBadge=false` 로 끔). `summarizeEvents(events, content, pouch?)`. 툴팁 모델에 `nameText`·`display`.

## FX33 — 면 문구 구간·풀어쓰기 (`src/client/gfx/facetone.js`)
순수 모듈(DOM 없음). 코인 면 문구 `조건이면 참 혹은 거짓`(FX61)·`+가산항`·`(소진)` 의 구간을 다룬다. 조건 경계는 `shared/v2/facecond.js splitCondFace`(끝말 이면·하면·있으면·순서면·일 때) 한 곳.
- `TONE`(구간→trip32 인덱스)·`toneColor(t)`·`contrast(a,b)`: 구간 색. FX31(상태 문구 색)도 이 팔레트 표를 확장해 쓴다.
- `toneMap(full)` → 글자별 구간 배열(`heat|text|cond|arrow|good|or|else|add|consume`), `parseFaceText(text)` → `[{t,s}]`(엔진 `faceText` 세그먼트와 같은 어휘).
- `breakFaceText(text)`: 조건 문구를 `조건이면` / `참 혹은 거짓`(길면 `혹은 거짓` 을 셋째 줄로)로 나눈다. 렌더러가 줄바꿈 전에 적용(툴팁 면 줄·보상 카드·`runscreens/cards.js drawFaceLines`).
- `splitFace(text)` → `{heat, pre, cond, good, els}`, `faceSentence(text, face?)` → 풀어쓰기 문장(조건·소멸·복제·추가 코인; `face` 에 정의가 있으면 `addCoin` 의 `to`·`temp` 를 읽는다).
- `keywords/draw.js drawKeywordLayout(g, kl, x, y, { tone: true })`: 줄 안의 구간마다 색(키워드 강조가 우선). `drawKeywordText` 는 `isCondFace(text)` 면 자동(조건·참 하늘 cyan_3 · `혹은` 회색 mauve_2 · 거짓 살구 orange_4).
- `coininfo.js coinTooltipModel` 상세 `faces[f].sentence` 추가(기본 `level:'basic'` 에는 없음). `gfx/coinfaces.js mainClause` 는 `▶`·`or` 기준 성공 쪽 절.
엔진 쪽(`src/shared/v2/migrate.js`): `faceText(face,{names,curse})` → 세그먼트 배열, `faceTextPlain` → 문자열(데이터 `text` 정본), `faceLines(text)` → `["조건 ▶","성공 or 실패"]`, `FACE_LINE_MAX`(줄당 24자). 재생성 `node tools/fx33_apply.mjs`.

## FX43 — 도감 카드 위치·노란 풀어쓰기 줄 삭제
- `unfoldFace`·`unfoldLines`·`statusGrantLines`·`FACE_NAME`(노란 "앞면(해): …·뒷면(달): …"·상태 부여 풀이 줄)을 삭제. 면 아이콘·면 문구·열기 배지는 그대로, 상태 겹당 수치는 키워드 패널(`축복` 등 `long`)과 `statusExplainer` 로만 본다.
- `drawCoinTip(..., { at: {x,y} })`: 배치기를 쓰지 않고 그 자리에 그린다(아래가 모자라면 y 만 화면 안으로 올림). 도감 상세 카드가 쓴다.
- `placePanel` 고정 자리 폴백은 앵커에서 가까운 자리부터 고른다(좌상단 우선 → 화면 왼쪽 구석으로 날아가던 문제).
- 감사: `tools/codex_tip_audit.py`(도감 코인 전부 × PC 2·터치), 가드 테스트 `test/client/no_unfold_labels.test.js`.

## 24. 툴팁 한 덩어리 배치 (FX34 — `battle/v2/tipplan.js`)
- **규칙**: ① 한 코인의 상세 툴팁은 **세 조각 = 코인 툴팁 + 공식 상자(`tip.extra`) + 키워드 패널**이며 서로 **맞닿되(2px) 겹치지 않는다**(키워드 패널은 부모 사각형에 붙는다) ② 지연 등장 패널도 등장 순간 **이미 떠 있는 모든 조각 + hard 영역**(체력·적 이름/예고·열기 게이지·정산 줄·막대·상태·조작 버튼(던지기/정산/메뉴/주머니/속도/소모품/유물)·판 위/손패의 다른 코인·호버한 코인)을 피해 계산한다 — soft(적·플레이어 그림, 판 틀, 금화·층 표시)는 가능하면 ③ 들어갈 자리가 없으면 키워드 패널을 상세 → 압축 → 항목 줄이기, 그래도 없으면 코인 툴팁을 `compact`(면 설명만)로 줄여 다시 찾는다 ④ 같은 대상·크기면 `planCached` 가 **이미 보이는 자리를 고정**한다(핵심 영역이 조금 움직여도 지금 자리가 안 가려지면 그대로 — 깜빡임·이동 없음) ⑤ 같이 나타나고 같이 사라진다(한 프레임에 세 조각을 같이 그림).
- API: `planLump({coin,extra,kw:[옵션 사다리]}, {hard, soft, anchor})` → `{coin, extra, kw, kwOpt, hard}`(순수) · `planCached`(대상·크기별 캐시, 최대 16) · `resetPlanCache()`. `tipmode.js lumpAvoidSets({hot, handRects, tableRects, table, extra, anchor})` → `{hard, soft}`. 전투 v2 가 상세 코인 툴팁에 `place.plan` 을 넘기면 `battle/tips.js drawTip` 이 `drawCoinLump` 로 그린다(`place.plan` 없으면 기존 경로 — 도감·상점 등 다른 화면은 `drawCoinTip` 의 `avoid` 로 같은 규칙).
- 디버그(`?debug=1`): 공식 상자도 `tipDrawn` 에 `kind:'extra'` 로 기록, `window.__tf.lumpLast = {compact, hard, kwOpt, kwN, kwAll}`. 종족 선택은 종족 카드 사각형을 코인 툴팁 `avoid` 에 넣는다.
- 검수: `tools/smoke_fx34.py [pc|touch] [--screens]` + `tools/tooltip_audit.py --fx34`(시간 경과 0.2/1/2.5/4초 · 툴팁끼리·버튼·핵심 정보·화면 밖 교차 검사, 서버 `tools/fx34_srv.sh` 포트 8310) · `layer_audit.py`(툴팁 rect 쌍 교차).

### FX44 — 잭팟 줄
`content.coinView(inst).jackpotText`(문자열; 잭팟 분기가 없는 코인은 `''`) = 엔진 `jackpotLine({faces})`(`migrate.js`, `V.jackpotLine`·`V.jackpotSegs`·`V.hasJackpotBranch` 로도 노출). 강화·면 교환 반영. 화면: `gfx/coins.js jackpotRowText(view)`(`★ ` 접두)·`wrapDots`(효과 사이에서만 줄바꿈)이 툴팁(기본·상세) 행 `{kind:'face', face:'E', jackpot:true}` 으로, `runscreens/cards.js drawFaceLines` 가 `faces` 에 `'E'` 가 있을 때 금색 줄로, `scenes/coindetail.js` 가 E 칸으로, `battle/v2/handtable.js` 가 손패 `★` 배지로 그린다. `coinTooltipModel` 은 `jackpotText` 필드를 낸다(`BASIC_FIELDS` 포함).
- **FX76**: 줄이 생기는 조건이 "잭팟 분기 **또는 잭팟 편집**(`jackpotEdit`)으로 잭팟 효과가 앞면+뒷면 그대로가 아님"(`V.hasJackpotLine`)으로 넓어졌다(44종). 뷰에 `jackpotFace {instant, payout, custom}`(엔진이 잭팟 때 실행하는 목록)가 추가됐고, 줄 접두는 `JACKPOT_ROW_PREFIX = '★ 잭팟: '`(`jackpotRowText`, 코인 상세 E 칸도 같은 함수). 이웃한 같은 효과(뽑기·식히기·열기 +·같은 상태)는 줄에서 합쳐 보인다. 남는 효과가 없으면 `효과 없음`.

### FX32 — 소진 키워드 · 코인 이름 참조 카드
- **소진(`consume`, 키워드 37번째·group coin)**: 면 문구 `(소진)`(`scale.consume`)은 **그 효과의 수치를 계산하는 순간**(해당 코인 payout 단계, `battle.js amountOf → doConsume`) 열기/방어/적 상태를 0으로 만든다. 정산 배수는 정산 시작에 이미 정해져 영향 없고, 같은 정산에서 **뒤에 오는 코인은 0 을 읽는다**. 일회용(코인이 이번 전투에서 사라짐)과 다르다. 풀어쓰기: `gfx/facetone.js consumeSentence(text)`(`faceSentence` 가 붙인다) — "피해를 계산하고 나면 열기가 0이 돼요(소진)…". 키워드는 `HINT_BITS` 맨 끝 `consume`(수동 열람 전용).
- **코인 이름 참조**: `shared/coinrefs.js createCoinRefs(coins)` → `spans(text)` = `[{id:'coin:<ID>', coinId, start, end, ctx}]`. 문맥(`ctx`): `quote`(「」·''·"") · `coinword`(이름 코인) · `count`(이름 N장) · `add`(이름 추가) · `paren`(괄호 목록 `(a·b)` 항목 전체가 코인 이름) · `curse`(저주 코인 이름은 어디서든). 일반 낱말과 겹치는 이름(`PLAIN_WORD_NAMES` + 글자 수 ≤3: 집게·탈피·후광·쉿·합창 …)은 `quote`·`coinword`·`paren` 에서만. 구조화 참조인 `addCoin` 면 19곳은 문자열 검색 결과가 데이터의 코인 ID 와 같음을 테스트가 확인(`test/client/fx32.test.js`).
- **연결**: `keywords/index.js setCoinRefs(coins, view)`(main.js 가 v2 규칙일 때 켜고 v1 이면 끔) → `kwIndex().spans/hits` 가 키워드와 코인 이름 구간을 합친다(겹치면 코인 이름 우선). 표시: `keywords/layout.js keywordLines` 가 코인 이름을 **「」** 로 감싸 줄바꿈하고(`shared/coinrefs bracketCoinSpans`, 데이터 문구는 그대로), `segmentLine` 이 코인 구간을 `'coin'` 으로 표시(키워드는 `true`) → `drawKeywordLayout` 이 보라색(`COIN_REF_COLOR`)+이어진 밑줄. 기본 코인 툴팁(`gfx/coins coinTipModelBasic`)도 면 문구의 코인 이름만 밑줄·카드(`COIN_REF_MAX`=2)를 붙인다(키워드 설명은 상세에서만 — FX41 유지).
- **패널 항목**: `keywords/coinref.js coinRefEntry('coin:<ID>')` → `{category:'coinref', name, short, long, chip(저주 타이밍 칩), rarity, view, model}` — 내용은 FX30 `coinTooltipModel` 에서 만든다(문구 새로 짓지 않음; 저주 타이밍 설명만 `CURSE_WHEN`·`CURSE_SHORT`). `keywordsFor` 가 코인 카드를 패널 맨 위에 최대 2장 + 키워드(총 5), 점진 공개 게이트 대상 아님. `drawKeywordPanel` 은 행에 미니 코인(`setCoinIconDrawer`, gfx/coins.js 가 등록)·등급색 이름·저주 칩을 그린다. `panelModel(detail:'coin')` = 코인 카드만 상세·키워드 압축(호출부가 단계를 안 정했으면 기본값, 배치 사다리 `kwLadder` 에도 한 단 추가).
- 디버그: `__tf.kwPanel.ids` 에 `coin:<ID>` 가 보인다. 도구: `tools/fx32/{scan_refs,scan_names,apply_keywords,try_sentence}.mjs`, 스모크 `tools/smoke_fx32.py`(포트 8308, `tools/fx32_srv.sh`).


## 25. 툴팁 글자 크기 (FX36 — `gfx/tipfont.js`)
- 정본: `TIP_FONTS[level] = { title, body, sub, num }`(폰트 키) · `TIP_LH`(레벨·폰트별 줄 높이) · `TIP_W`/`KW_W`(코인·줄 툴팁 폭 / 키워드 패널 폭). `tipFonts()`·`tipLh(font)`·`tipW()`·`kwW()` 는 현재 레벨을 따른다. 툴팁을 새로 그릴 때는 `'sm'`/`'md'` 를 직접 쓰지 말고 이 키를 쓴다.
- 레벨: `normal`(보통, 기본) = 제목 lg · 본문 md · 보조 sm · 숫자 lg / `large`(크게) = 보조 md + 줄간격 +1 + 폭 약간 더 / `legacy`(QA before 캡처용, 설정에는 없음).
- 설정 `tipSize: 'normal'|'large'`(save.js 선택 키, 없으면 normal). 설정 화면 「툴팁 글자」 탭. `main.js onSettings` 가 `setTipSize` 로 반영. QA: `?tipsize=normal|large|legacy`.
- 코인 툴팁 모델(`coinTipModel`·`coinTipModelBasic`)은 결과에 `f`(폰트 묶음)를 담고 그리기가 그 값을 쓴다. 화면(360)을 넘는 상세는 compact 로 줄인다. 키워드 패널(`panelModel`)은 높이 합이 화면의 70% 를 넘으면 뒤 항목부터 접는다.

## 26. 줄바꿈 금칙·QA 훅 (FX45)
- `text.js wrapText`: 괄호 묶음 `(소진)`·`「코인 이름」`(공백 없는 12자 이하)은 한 덩어리, 여는 괄호는 다음 글자에 붙고, 8자 이하 한글 낱말은 줄 중간에서 끊지 않으며, `setNoBreakWords(names)`(키워드 사전 이름·별칭 — `keywords/index.js rebuild` 가 자동 등록, 여러 낱말 이름 `칩` 포함)로 등록한 낱말도 그대로 둔다. 8자를 넘는 낱말·폭보다 긴 덩어리만 글자 단위로 쪼갠다. 가드: `test/client/fx45_wrap_nobreak.test.js`(전 코인 면 문구 × 폭 50~150 × sm/md).
- `runscreens/reward_layout.js coinDescLayout`: 카드 아래 면 요약 줄도 `keywordLines`(코인 이름만 「」·보라 밑줄)로 줄바꿈하고 줄마다 `segs` 를 돌려준다(`picker.js` 가 그대로 그림).
- `gfx/coins.js`: `coinTipModel(view, { maxH })`(상세가 maxH 를 넘으면 `sent`(전략·태그 줄 생략, 풀어쓴 문장 유지) → `mid` → 면 설명만), `drawCoinTip(..., { at, atBottom })`(제자리 카드의 바닥 한계 — 도감은 상세 영역 바닥). 디버그 훅 `__tf.coinTipLast`(`{ at, level, name, id, rect, rows[] }`) = 마지막으로 그린 코인 툴팁(`tools/smoke_fx45.py` 가 전 화면 규칙을 읽는다).
- `battle/tips.js drawLinesTip`: 줄에 `optional: true` 를 달면(열기 게이지의 판정 숫자·런 통계·최근 변화) 자리가 안 나올 때 뒤에서부터 덜어 낸다.

## 27. 또렷(비픽셀) 글꼴 레이어 (UIQ5 — `text.js`·`gfx/tipfont.js`·설정 `fontMode`)
설정 「글자: 픽셀 / 또렷」(`settings.fontMode: 'pixel'|'clean'`, 없으면 pixel). **범위 A**: 툴팁 본문·긴 설명·수치만 또렷, 제목·버튼·배너·코인 이름은 항상 픽셀(lg).
- 글꼴: Pretendard(OFL) 서브셋 `assets/fonts/Pretendard{Regular,SemiBold}.woff2`(합 ≈320KB, `tools/fonts/subset.py` 재생성, 라이선스 `LICENSE-Pretendard.txt`). JS `FontFace` 로 적재(`style.css` 불필요). 적재 전·실패 시 자동으로 픽셀(`fontMode()` 는 준비된 경우에만 'clean').
- 키(`FONTS`): `cmd`(13px, lh 12, ≙md) · `csm`(11px, lh 10, ≙sm) · `cnum`(SemiBold 15px tnum 숫자 폭 고정, lh 18, ≙lg). 한글 폭 0.864em 이라 같은 폭 안에서 줄 수가 늘지 않는다. `pxKey(k)` = 대응 픽셀 키.
- **호출법(UIQ1·UIQ4)**: 폰트 키만 바꾸면 된다 — `drawText(g, s, x, y, { font: uiFont('md'), … })`(md→cmd, sm→csm; lg 는 그대로), 수치는 `uiNum()`(clean 이면 cnum, 아니면 lg). `measureText`·`wrapText`·`clampText` 도 같은 키로(소수 폭, 줄 합계만 올림). 툴팁류는 `tipFonts()`(clean 이면 body cmd·sub csm·num cnum)와 `tipLh()`(줄 높이는 픽셀과 동일)를 그대로 쓰면 되고, `font === 'lg'` 같은 비교는 `pxKey(font)` 로.
- **그리는 법**: 렌더러 컨텍스트(`renderer.g`)에 `drawText` 하면 글자는 대기열에 쌓였다가 `present()` 에서 640×360 그림 위에 **화면 해상도로** 직접 그려진다(플래시·페이드 전). 그래서 ① 그 프레임의 모든 그림 **위**에 얹힌다(클립·덮는 그림 무시, 프레임당 ≲ 60줄 권장) ② 오프스크린 캔버스(캐시)에 그리면 대응 픽셀 폰트로 자동 대체 ③ 그림자는 화면 px `max(1, scale/2)`, 외곽선 `outline` 색 지원, 정렬·`maxWidth`·`alpha`·`g.translate` 반영. 🔥n 배지는 픽셀로 640×360 에 그려진다.
- **가림 규칙**: 또렷 글자 위에 불투명/딤 판을 덮을 때는 `clearTextLayer()`(전부) 또는 `cutTextLayer(x,y,w,h)`(겹치는 것만)를 판을 그리기 **전에** 호출. 이미 적용: 씬 스택 오버레이(scenemanager)·`dimScreen`·`ui.modal`·해설 카드 패널. 새 풀스크린 팝업·카드를 만들면 직접 호출.
- 설정·QA: `setFontMode(m)`(main.js onSettings 가 호출), `?fontmode=clean|pixel`(QA 덮어쓰기), 테스트는 `markCleanReady(true)`, 대기열 확인 `peekTextLayer()`. 캡처 `tools/uiq5_run.sh`·`uiq5_sbs.py`, 서버 `tools/uiq5_srv.sh`(8343).
- 알려진 한계: 이벤트·결과·도감 본문 등 UIQ4 소유 화면은 아직 `font:'md'` 고정이면 픽셀 → `uiFont('md')` 로 바꾸면 따라온다. 전환 크로스페이드용 `renderer.snapshot()` 에는 또렷 글자가 없다.

## FX65 — 코인별 타격 연출·사운드 (`src/client/battle/v2/hitfx/`)

정본 기획서 `docs/HIT_FX.md`, 배정표 `data/v2/hit_fx.json`(부팅 때 `ctx.raw2.hit_fx` 로 로드, 없으면 모든 피해가 기존 연출). 검사 `node tools/hit_fx_check.mjs`, 테스트 `test/client/hitfx_*.test.js`·`test/shared/v2/hit_fx_table.test.js`.

- `resolve.js` (순수): `resolveHitFx(ev, { table, events, index, coinOf })` → `{ fx, tone, pitch, level, source, face, jackpot, hit:{i,n} }` | `null`(= 기존 연출). `levelOf(ev)` 4단계(small/normal/big/crit, 전부 막힘 `blocked`), `lastSource`(유물 `trigger`·소모품 `itemUsed` 역추적), `faceOfInst`(payout 의 face), `hitIndexOf`(다단 히트), `relicTargetsRandom`(고르기 큐), `hitFxTableOf`(로더 가드).
- `archetypes.js` (순수): `ARCH[fx](o)` → `{ els, reaction, sfx, shake?, sweep?, vignette?, pulse? }`. 요소 `{ L(0·1 코어·2 확산·3 파편·'S' 스윕), a, b, type, … }` — 렌더 가능한 type: `line ring disc rect shape poly parts bolt flick ghost dart outline die spike orbit flame`. 모든 치수는 `o.k`(단계 × 보스 × `ZOOM`) 배율.
- `timeline.js` (순수): `buildHitTimeline({ fx, tone, level, targets:[{id,cx,cy,hy,fy,boss?,level?,dir?}], speed, reduceFx, pitch, jackpot, tier, hit })` → `{ length, warp, groups, sweep, sfx, shake, hitStop, vignette, pulse }`. 시간은 기본 속도 틱이고 재생 때 `t × warp` 로 표본한다(animSpeed 1.5·2, 다단 히트 60%). `speed ≥ 3`(즉시)이면 null. 파티클 상한은 단계(3·6·12·18, T3 치명 24)와 묶음 합계(6·12·24)로 깎는다. `reduceFx`: 코어(L1)만 중간 프레임 6틱 정지 + 반응은 플래시 색만.
- `render.js`: `drawHitFrame(g, tl, t, env)` — `fillRect`·정수 좌표만(같은 모양은 작은 캔버스로 캐시해 한 번에 찍는다), 숫자 팝업 띠(몸 중심 ±28 × y −44..−6)는 6틱 뒤 L2·L3 알파 ≤ 0.5(클립으로 띠 안쪽만 물린다).
- `index.js`: `createHitFx({ stage, getReduceFx, getSpeed, getTier, onSfx, makeCanvas, getSecondary })` → `{ play(spec), update(), render(g), clear(), count(), state() }`. 동시 인스턴스 ≤ 4, 타격 보이스 6틱 창에 ≤ 3, 같은 원형 2초 안 반복은 ±1 st 교대(`createSfxGate`). `fxplayer.setLayer('hitfx', hf)` 로 파티클 위·숫자 팝업 아래에 그려진다.
- `DirectorV2`: `damageFx` 를 덮어 `hitPlay`(단일)·`hitBeatBegin`(FX63 묶음 한 타 — 같은 틱·사운드 1세트)·가시 반격(`kind:'spikes'` → 적 몸에서 `spike.reflect`)·무작위 대상 유물의 고르기 큐(`doDamage`)를 붙인다. v1 `Director` 에는 확장점 `hitFxEnemy()`·`hitStopOf()` 만 추가(기본값 = 기존 동작). 디버그: `?debug=1` 이면 `window.__hitfx.play(spec)`.
- `AlienActor.hit({ dir, flash, fl, flashes, push, pt, press, pr, wobble, chroma, jump, lift, drop, flipTicks, tint, len })` — 선택 인자 추가만(없으면 기존 `hitFrame`). 순수 `hitFrameX(t, dir, o)`.
- 사운드 23종(`sfx_hit_*`, 정의 `hitfx/sfx_hit_defs.js` → `sfx_defs.js` 가 spread, `SFX_NAMES` 등록). 단계별 피치(+3·0·−2·−4 st)·볼륨(0.7·0.85·1·1)과 큼·치명의 `sfx_hit_heavy` 밑깔기.
- 캡처·스모크: `tools/fx65_srv.sh`(포트 8360), `tools/smoke_fx65.py`(shots·all·group·boss) + 호스트 `tools/fx65_sheet.py`, 일괄 `tools/fx65_shots.sh`.
