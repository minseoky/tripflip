// 부트스트랩: 폰트 → 매니페스트·팔레트 → 렌더러·입력·오디오·씬 → 콘텐츠·우선 에셋 → 세이브 → 타이틀.
import { setRelicFxReduce } from './gfx/relicfx.js';
import { setTipSize } from './gfx/tipfont.js';
import { createExplain } from './explain/index.js';
import { avoidRects } from './tooltip.js';
import { createRenderer } from './renderer.js';
import { createInput } from './input.js';
import { createSceneManager } from './scenemanager.js';
import { createAudio } from './audio.js';
import { createTweens } from './tween.js';
import { createToasts } from './gfx/widgets.js';
import { createFxPlayer } from './gfx/fxplayer.js';
import { initGfx } from './gfx/sprites.js';
import { createAssets } from './assets.js';
import { createApi } from './api.js';
import { createSaveSync, safeStorage } from './savesync.js';
import { createState } from './state.js';
import { loadFonts, setFontMode } from './text.js';
import { makeCycles, createClock, tickClock } from './palettecycle.js';
import { stubFactory } from './scenes/stub.js';
import { createContent } from '../shared/content.js';
import { createContent as createContentV2 } from '../shared/v2/index.js';
import { setRulesContent, pickRulesVersion } from './rules.js';
import { createFrameGuard } from './watchdog.js';
import { ACCOUNT_HINT, GUEST_KEY } from './scenes/title.js';
import { installAchievementWatcher } from './meta/achwatch.js';
import { bgmPlan } from './bgm_plan.js';
import { auraTick, auraBeginFrame } from './gfx/aura.js';
import { setKeywords, setCoinRefs } from './keywords/index.js';
import { setKeywordShownHook } from './keywords/draw.js';
const QA_FONTMODE = (/[?&]fontmode=(pixel|clean)/.exec(typeof location !== 'undefined' ? location.search : '') || [])[1] || null; // UIQ5: QA 용 글꼴 덮어쓰기
const QA_TIPSIZE = (/[?&]tipsize=(normal|large|legacy)/.exec(typeof location !== 'undefined' ? location.search : '') || [])[1] || null;
import { createDiag, installGlobalHooks, summarizeUa } from './diag.js';

const DATA_FILES = ['coins', 'species', 'relics', 'items', 'enemies', 'bosses', 'events', 'acts', 'achievements', 'constants', 'flavor', 'lore', 'coin_glyphs', 'keywords', 'help'];
const V2_FILES = ['concepts_schedule', 'coins', 'species', 'relics', 'items', 'enemies', 'bosses', 'events', 'acts', 'achievements', 'constants', 'keywords', 'help', 'tips', 'tuning', 'hit_fx'];
const BG_META = ['bg_title', 'bg_title_loop', 'bg_act1', 'bg_act2', 'bg_act3', 'bg_final', 'bg_map_act1', 'bg_map_act2', 'bg_map_act3', 'bg_map_final', 'bg_booth', 'bg_lounge', 'bg_hub', 'bg_hub_loop', 'bg_act1_boss', 'bg_act2_boss', 'bg_act3_boss', 'bg_act4_boss'];

// 씬 id → [모듈, 팩토리 이름, 한글 이름]. 파일은 전부 존재한다(아직 구현 전인 씬은 stubFactory 스텁 파일).
// K2·K3·K5 는 자기 씬 파일을 통째로 교체하기만 하면 된다 — 이 표는 바꾸지 않는다.
export const SCENE_MODULES = {
  boot: ['./scenes/boot.js', 'createBootScene', '부팅'],
  title: ['./scenes/title.js', 'createTitleScene', '타이틀'],
  login: ['./scenes/login.js', 'createLoginScene', '로그인'],
  hub: ['./scenes/hub.js', 'createHubScene', '로비'],
  speciesSelect: ['./scenes/speciesselect.js', 'createSpeciesSelectScene', '종족 선택'],
  settings: ['./scenes/settings.js', 'createSettingsScene', '설정'],
  credits: ['./scenes/credits.js', 'createCreditsScene', '크레딧'],
  runMap: ['./scenes/runmap.js', 'createRunMapScene', '노드 맵'],
  battle: ['./scenes/battle.js', 'createBattleScene', '전투'],
  reward: ['./scenes/reward.js', 'createRewardScene', '보상'],
  shop: ['./scenes/shop.js', 'createShopScene', '상점'],
  rest: ['./scenes/rest.js', 'createRestScene', '휴식'],
  event: ['./scenes/event.js', 'createEventScene', '이벤트'],
  pouchView: ['./scenes/pouchview.js', 'createPouchViewScene', '코인 주머니'],
  relicView: ['./scenes/relicview.js', 'createRelicViewScene', '유물'],
  coinDetail: ['./scenes/coindetail.js', 'createCoinDetailScene', '코인 상세'],
  codex: ['./scenes/codex.js', 'createCodexScene', '도감'],
  stats: ['./scenes/stats.js', 'createStatsScene', '통계'],
  result: ['./scenes/result.js', 'createResultScene', '결과'],
  daily: ['./scenes/daily.js', 'createDailyScene', '일일 도전'],
  account: ['./scenes/account.js', 'createAccountScene', '계정'],
  help: ['./scenes/help.js', 'createHelpScene', '도움말'],
  cutscene: ['./scenes/cutscene.js', 'createCutsceneScene', '서사 컷'],
  safe: ['./scenes/safe.js', 'createSafeScene', '안전 화면'],
};

// 부팅 데이터 요청: 15초 안에 안 끝나면 끊고 한 번 더(첫 접속 로딩 정지 방지, ART1). 4xx 는 재시도 안 함.
async function fetchJson(url, { timeoutMs = 15000, tries = 2 } = {}) {
  let last;
  for (let i = 0; i < tries; i++) {
    const ac = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = ac ? setTimeout(() => ac.abort(), timeoutMs) : null;
    try {
      const res = await fetch(url, { credentials: 'same-origin', signal: ac ? ac.signal : undefined });
      if (!res.ok) { const err = new Error(`${url} → ${res.status}`); err.status = res.status; throw err; }
      return await res.json();
    } catch (e) {
      last = e;
      if (e && e.status && e.status < 500) break;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }
  throw last;
}

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(url));
    img.src = url;
  });
}

async function registerScenes(scenes, ctx) {
  await Promise.all(Object.entries(SCENE_MODULES).map(async ([id, [path, name, label]]) => {
    try {
      const mod = await import(path);
      if (typeof mod[name] === 'function') { scenes.register(id, mod[name]); return; }
      console.warn(`[scene ${id}] ${name} 가 없어 스텁으로 등록`);
    } catch (e) {
      console.warn(`[scene ${id}] 불러오기 실패 → 스텁`, e);
    }
    scenes.register(id, stubFactory(id, label));
  }));
}

export async function start() {
  const doc = document;
  const win = window;
  const rotSkip = document.getElementById('rotate-skip'); // 세로 폰 회전 안내 닫기(이번 방문 동안)
  if (rotSkip) rotSkip.addEventListener('click', () => document.getElementById('rotate').classList.add('off'));
  const q = new URLSearchParams(win.location.search);
  const debug = q.get('debug') === '1';
  const canvas = doc.getElementById('game');
  const splash = doc.getElementById('splash');

  await loadFonts(doc);

  const [manifest, ramps] = await Promise.all([fetchJson('/data/assets_manifest.json'), fetchJson('/palette/trip32_ramps.json')]);
  let assetsDone = 0;
  let assetsTotal = 0;
  const assets = createAssets(manifest, {
    baseUrl: '/',
    loadImage: (url) => loadImage(url).finally(() => { assetsDone++; }),
  });

  // 진단 로그: 가장 먼저 만들어 부팅 오류도 잡는다. 끄기는 settings.diagLog === false(세이브가 로드되기 전에는 켜짐).
  let diagState = null;
  let contentV1 = null;
  let contentV2 = null;
  const raw2Keywords = () => (ctx.raw2 && ctx.raw2.keywords) || null;
  const diag = createDiag({
    enabled: () => !(diagState && diagState.settings && diagState.settings.diagLog === false),
    meta: { ua: summarizeUa(win.navigator && win.navigator.userAgent), vp: `${win.innerWidth}x${win.innerHeight}@${win.devicePixelRatio || 1}` },
    send: (body, { beacon }) => {
      if (beacon && win.navigator.sendBeacon && win.navigator.sendBeacon('/api/diag', new Blob([body], { type: 'application/json' }))) return;
      win.fetch('/api/diag', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: true, credentials: 'same-origin' }).catch(() => {});
    },
  });
  installGlobalHooks(diag, { win, doc });
  fetchJson('/api/config').then((c) => { if (c && c.build) diag.setMeta({ build: c.build }); }).catch(() => {});
  diag.log('boot', { q: debug ? 'debug' : '' });

  const renderer = createRenderer({ canvas, assets, win, doc });
  const audio = createAudio({ win, doc });
  const api = createApi({ fetch: win.fetch.bind(win) });
  let toastRef = null; // toasts 는 아래에서 만든다
  let lastOfflineToast = -1e9;
  let rawLs = null;
  try { rawLs = win.localStorage; } catch { rawLs = null; } // 쿠키·저장소 차단 환경
  const store = safeStorage(rawLs, () => toastRef && toastRef.push('이 브라우저에는 저장할 수 없어요. 탭을 닫으면 진행이 사라져요', { tone: 'warn', frames: 260 }));
  const saveSync = createSaveSync({
    api,
    storage: store,
    now: () => Date.now(),
    timers: { setTimeout: (f, ms) => win.setTimeout(f, ms), clearTimeout: (id) => win.clearTimeout(id) },
    onEvent: (kind) => {
      if (!toastRef) return;
      if (kind === 'expired') toastRef.push('로그인이 만료됐어요. 다시 로그인하기 전까지는 이 기기에만 저장돼요', { tone: 'warn', frames: 260 });
      else if (kind === 'offline' && Date.now() - lastOfflineToast > 60000) {
        lastOfflineToast = Date.now();
        toastRef.push('서버에 연결할 수 없어요. 이 기기에는 계속 저장돼요', { tone: 'warn', frames: 200 });
      }
    },
  });
  const tweens = createTweens();
  const toasts = createToasts();
  toastRef = toasts;
  const cycles = makeCycles(ramps);
  const cycle = { clock: createClock(), stage: 0, reduceFx: false, cycles };
  const fx = createFxPlayer({ renderer, getReduceFx: () => cycle.reduceFx });

  // 배경별 사이클 메타(assets/bg/<id>.json) — 없으면 건너뜀
  const bgMeta = {};
  await Promise.all(BG_META.map(async (id) => {
    try { bgMeta[id] = await fetchJson(`/assets/bg/${id}.json`); } catch { /* 메타 없음: 기본 그룹 사용 */ }
  }));
  initGfx({ assets, manifest, ramps, bgMeta, cycles });

  const ctx = {
    content: null,
    raw: null,
    manifest,
    ramps,
    renderer,
    assets,
    audio,
    api,
    saveSync,
    scenes: null,
    input: null,
    tweens,
    fx,
    cycle,
    ui: { toast: (msg, o) => toasts.push(msg, o) },
    state: null,
    debug,
    boot: { progress: 0, label: '', error: null },
    diag,
    now: () => Date.now(),
    touch: !!(win.matchMedia && win.matchMedia('(pointer: coarse)').matches), // 마지막 입력 장치(scenemanager 가 갱신) — 문구의 탭/클릭 분기
  };

  const state = createState({
    saveSync,
    now: () => Date.now(),
    onSettings: (s) => {
      cycle.reduceFx = !!s.reduceFx;
      setRelicFxReduce(cycle.reduceFx);
      setFontMode(QA_FONTMODE || s.fontMode); // UIQ5: 본문·긴 설명·수치 글꼴(픽셀/또렷)
      setTipSize(QA_TIPSIZE || s.tipSize); // FX36: 툴팁 글자 크기(보통/크게). ?tipsize=large 는 QA 용 덮어쓰기
      audio.setVolume({ bgm: s.bgm, sfx: s.sfx });
      renderer.setScale(s.scale === 2 || s.scale === 3 || s.scale === 4 ? s.scale : null);
    },
  });
  ctx.state = state;
  diagState = state;
  ctx.explain = createExplain(ctx);
  setKeywordShownHook((ids) => ctx.explain.noteKeywords(ids));

  const scenes = createSceneManager(ctx, {
    lockMs: 400,
    snapshot: () => renderer.snapshot(),
    onEvent: (kind, info) => diag.log(kind, info),
    onStep: () => {
      tweens.update();
      fx.update();
      toasts.update();
      renderer.update();
      auraTick(cycle.reduceFx);
      cycle.clock = tickClock(cycle.clock, cycles, { ticks: 1, stage: cycle.stage, reduceFx: cycle.reduceFx });
    },
  });
  ctx.scenes = scenes;

  const input = createInput({
    canvas,
    win,
    doc,
    getViewport: () => renderer.viewport,
    dispatch: (ev) => scenes.dispatchInput(ev),
    onGlobalKey: (key) => {
      if (key === 'm') {
        audio.mute(!audio.isMuted());
        toasts.push(audio.isMuted() ? '소리 끔' : '소리 켬', { frames: 60 });
        return true;
      }
      if (key === 'f') { renderer.toggleFullscreen(); return true; }
      return false;
    },
  });
  ctx.input = input;
  input.attach();

  const unlock = () => audio.unlock();
  for (const t of ['pointerdown', 'keydown', 'touchend']) win.addEventListener(t, unlock, { capture: true });
  const flush = () => { saveSync.flush(); };
  win.addEventListener('pagehide', flush);
  doc.addEventListener('visibilitychange', () => { if (doc.visibilityState === 'hidden') flush(); });

  await registerScenes(scenes, ctx);
  // 부트 씬이 쓰는 최소 에셋만 먼저(없으면 플레이스홀더가 보인다)
  await assets.load((a) => ['ui_loading_coin', 'ui_bar_mojo', 'logo_small', 'ui_button'].includes(a.id));
  scenes.go('boot');

  // 메인 루프
  let last = win.performance.now();
  let lastSceneId = null;
  // FX39: update·render 예외가 rAF 루프를 죽이지 못하게 한다(루프가 죽으면 화면은 굳고 소리만 난다). 3프레임 연속 실패하면 안전 화면.
  const guard = createFrameGuard({
    log: (tag, d) => diag.urgent(tag, { ...d, scene: lastSceneId }),
    onFallback: () => { try { scenes.go('safe', { summary: ctx.lastSummary || null }); } catch { /* 안전 화면도 실패하면 더는 못 한다 */ } },
  });
  function frame(t) {
    win.requestAnimationFrame(frame);
    const dt = (t - last) / 1000;
    last = t;
    guard.beginFrame();
    const okUpdate = guard.run('update', () => scenes.update(dt));
    const cur = scenes.current();
    if (cur && cur.id !== lastSceneId) {
      lastSceneId = cur.id;
      guard.reset();
      // 곧 쓸 BGM 을 한 화면 앞서 렌더(렌더 2~5초 → 곡이 바뀔 때 끊김 방지)
      const sid = cur.id;
      win.setTimeout(() => { if (scenes.current() && scenes.current().id === sid) audio.preloadBgm(bgmPlan(sid, state.run)); }, 900);
    }
    const g = renderer.g;
    const okRender = guard.run('render', () => {
      g.fillStyle = '#05030f';
      g.fillRect(0, 0, 640, 360);
      auraBeginFrame();
      scenes.render(g);
      fx.render(g);
      toasts.render(g);
      drawCursor(g);
    });
    if (!okRender) g.globalAlpha = 1;
    renderer.present();
    guard.endFrame(okUpdate && okRender);
  }
  function drawCursor(g) {
    const p = input.pointer;
    const ok = assets.status('ui_cursor') === 'loaded';
    canvas.style.cursor = ok ? 'none' : '';
    if (!ok || !p.inside) return;
    renderer.drawFrame(g, 'ui_cursor', ctx.cursorFrame || 0, p.x - (ctx.cursorFrame === 1 ? 8 : 1), p.y - (ctx.cursorFrame === 1 ? 8 : 1), 16);
  }
  win.requestAnimationFrame(frame);
  if (splash) { splash.classList.add('done'); win.setTimeout(() => { splash.hidden = true; }, 300); }

  const boot = ctx.boot;
  try {
    // 1) 콘텐츠
    boot.label = '콘텐츠';
    const raw = {};
    let done = 0;
    await Promise.all(DATA_FILES.map(async (n) => {
      try { raw[n] = await fetchJson(`/data/${n}.json`); } catch (e) { if (!['achievements', 'flavor', 'lore', 'coin_glyphs', 'constants', 'keywords', 'help'].includes(n)) throw e; }
      done++;
      boot.progress = (done / DATA_FILES.length) * 0.3;
    }));
    raw.assets_manifest = manifest;
    ctx.raw = raw;
    setKeywords(raw.keywords);
    try {
      contentV1 = createContent(raw);
    } catch (e) {
      console.warn('[content] 검증 실패', e.errors || e);
      contentV1 = createContent(raw, { validate: false });
    }
    // Rules v2 콘텐츠(data/v2/*.json). 실패해도 v1 은 그대로 동작한다(v2 런만 만들 수 없다).
    try {
      const raw2 = {};
      await Promise.all(V2_FILES.map(async (n) => { try { raw2[n] = await fetchJson(`/data/v2/${n}.json`); } catch (e) { if (!['achievements', 'constants', 'keywords', 'help', 'tips', 'tuning', 'concepts_schedule', 'hit_fx'].includes(n)) throw e; } }));
      raw2.assets_manifest = manifest;
      ctx.raw2 = raw2;
      contentV2 = createContentV2(raw2);
    } catch (e) {
      console.warn('[content] v2 콘텐츠를 불러오지 못함 — v1 만 사용', e && (e.errors || e));
      contentV2 = null;
    }
    setRulesContent({ v1: contentV1, v2: contentV2 });
    ctx.contentV1 = contentV1;
    ctx.contentV2 = contentV2;
    ctx.rulesFlag = (() => { try { const r = new URL(win.location.href).searchParams.get('rules'); return r === '2' ? 2 : r === '1' ? 1 : 0; } catch { return 0; } })();
    // ctx.content = 진행 중인 런의 규칙에 맞는 콘텐츠(v2 런이면 v2). 키워드 사전도 같이 바꾼다.
    let kwVer = 1;
    Object.defineProperty(ctx, 'content', {
      configurable: true,
      enumerable: true,
      get() {
        const run = ctx.state && ctx.state.run;
        const v = contentV2 && run && run.rulesVersion === 2 ? 2 : 1;
        // 키워드 사전은 런이 없을 때(허브·종족 선택·튜토리얼·도움말) 새 런이 따를 규칙을 따른다.
        const kv = run ? v : (contentV2 && pickRulesVersion(ctx) === 2 ? 2 : 1);
        if (kv !== kwVer) {
          kwVer = kv;
          setKeywords(kv === 2 && raw2Keywords() ? raw2Keywords() : raw.keywords);
          // FX32: v2 규칙에서는 문구 속 코인 이름이 코인 카드 참조가 된다(v1 은 끈다)
          setCoinRefs(kv === 2 && contentV2 ? contentV2.listCoins() : null, (id) => contentV2.coinView({ id, up: { H: 0, T: 0 }, merged: false }));
        }
        return v === 2 ? contentV2 : contentV1;
      },
    });

    // 도감·결과 카드처럼 "보기" 전용 화면의 콘텐츠: 진행 중인 런이 있으면 그 런의 규칙, 없으면 새 런이 따를 규칙(v2 기본).
    Object.defineProperty(ctx, 'viewContent', { configurable: true, enumerable: true, get() { const run = ctx.state && ctx.state.run; return run || !contentV2 || pickRulesVersion(ctx) !== 2 ? ctx.content : contentV2; } });

    // 2) 우선 에셋(UI·로고·아이콘·타이틀 배경·이펙트·코인 몸체)
    boot.label = '그림';
    // 첫 화면(타이틀·허브·종족 선택)에 필요한 것: UI·로고·아이콘·이펙트·타이틀 배경·코인 몸체·종족 스프라이트(작다)
    const priority = (a) => a.kind === 'ui' || a.kind === 'logo' || a.kind === 'icon' || a.kind === 'fx' || a.kind === 'species' || a.id.startsWith('bg_title') || a.id.startsWith('coin_body');
    assetsTotal = manifest.assets.filter((a) => priority(a) && a.file).length;
    const timer = win.setInterval(() => { boot.progress = 0.3 + 0.5 * Math.min(1, assetsDone / Math.max(1, assetsTotal)); }, 50);
    await assets.load(priority);
    win.clearInterval(timer);
    boot.progress = 0.8;

    // 3) 세션·세이브
    boot.label = '저장 데이터';
    let hinted = false;
    try { hinted = !!win.localStorage.getItem(ACCOUNT_HINT); } catch { hinted = false; }
    const me = hinted ? await api.me() : { ok: false, status: 401 };
    if (hinted && !me.ok && me.status === 401) { try { win.localStorage.removeItem(ACCOUNT_HINT); } catch { /* 저장 불가 */ } }
    if (me.ok && me.data && me.data.user) {
      state.user = { nick: me.data.user.nick };
      state.guest = false;
      saveSync.setGuest(false);
      await saveSync.onLogin();
    } else {
      state.guest = true;
      saveSync.setGuest(true);
    }
    let fresh = false;
    try { fresh = win.localStorage.getItem('tripflip.save') === null; } catch { fresh = false; }
    state.loadSave();
    const note = saveSync.loadNote();
    if (note === 'repaired') ctx.ui.toast('저장 데이터 일부가 손상돼 복구했어요', { tone: 'warn', frames: 220 });
    else if (note === 'corrupt') ctx.ui.toast('저장 데이터가 손상돼 새로 시작해요', { tone: 'warn', frames: 220 });
    // OS 의 "동작 줄이기" 가 켜져 있으면 첫 실행에서 효과 줄이기로 시작(ART §11.2)
    try {
      if (fresh && win.matchMedia && win.matchMedia('(prefers-reduced-motion: reduce)').matches) state.patchSettings({ reduceFx: true });
    } catch { /* 미지원 */ }
    state.run = state.savedRun();
    installAchievementWatcher(ctx); // 플레이 중 업적 달성 토스트(K5)
    boot.progress = 1;
    boot.label = '완료';

    // 나머지 에셋은 뒤에서 조용히
    // 첫 전투·상점에 필요한 것(코인·유물·소모품·적·막 배경)을 먼저, 나머지(이벤트·초상·보스·기타 배경)는 그 뒤에 — 이벤트·초상은 화면에 들어갈 때 따로 우선 요청한다
    const early = (a) => a.kind === 'coin' || a.kind === 'relic' || a.kind === 'consum' || a.kind === 'alien' || a.id.startsWith('bg_act');
    assets.load((a) => !priority(a) && early(a), { priority: 1 });
    assets.load((a) => !priority(a) && !early(a));
  } catch (e) {
    console.error(e);
    boot.error = String((e && e.message) || e);
    return;
  }

  scenes.go('title');
  win.__tfReady = true;
  if (debug) {
    win.__tf = {
      ctx,
      scenes,
      state,
      SCENE_MODULES,
      GUEST_KEY,
      /** 현재 씬의 위젯 목록(?debug=1 전용): [{label, x, y, w, h}] */
      widgets: () => [...(ctx.debugUis || [])].filter((u) => performance.now() - u.lastUpdate < 400).flatMap((u) => u.widgets().filter((w) => !w.hidden).map((w) => ({ type: w.type, label: w.label || '', x: w.x, y: w.y, w: w.w, h: w.h, disabled: !!w.disabled, hit: w.hit || null, noPointer: !!w.noPointer, tabs: w.type === 'tabs' ? w.items.map((i) => i.label) : undefined }))),
      /** QA(UI 감사): 살아 있는 위젯 원본(탭 전환 등). */
      rawWidgets: () => [...(ctx.debugUis || [])].filter((u) => performance.now() - u.lastUpdate < 400).flatMap((u) => u.widgets().filter((w) => !w.hidden)),
      /** QA(툴팁 감사): 툴팁 호버 영역 [{key,x,y,w,h}] · 현재 툴팁 금지 영역(조작 버튼) · 이번에 그려진 툴팁/키워드 패널(tipDrawn). */
      tipTargets: () => [...(ctx.debugUis || [])].filter((u) => performance.now() - u.lastUpdate < 400).flatMap((u) => u.tipRects()),
      avoidRects: () => avoidRects(),
      /** 라벨로 위젯을 눌러 본다(논리 좌표 pointerdown/up). */
      click(label) {
        const w = this.widgets().find((i) => i.label === label && !i.disabled);
        if (!w) return false;
        const x = w.x + (w.w >> 1);
        const y = w.y + (w.h >> 1);
        scenes.dispatchInput({ type: 'pointermove', x, y, button: 0, pointerType: 'mouse' });
        scenes.dispatchInput({ type: 'pointerdown', x, y, button: 0, pointerType: 'mouse' });
        scenes.dispatchInput({ type: 'pointerup', x, y, button: 0, pointerType: 'mouse' });
        return true;
      },
      scene: () => (scenes.current() ? scenes.current().id : null),
      /** 상황 해설 디버그: force(id, at) 로 현재 씬에 카드를 강제 표시, glossary() 로 용어 사전 확인. */
      explain: {
        force: (id, at, instId, info) => ctx.explain.force(id, at, instId, info),
        glossary: () => ctx.explain.glossary(),
        queued: () => ctx.explain.queued(),
        card: () => (ctx.explain.host && ctx.explain.host.card ? ctx.explain.host.card() : null),
      },
    };
  }
}

if (typeof document !== 'undefined' && typeof window !== 'undefined') {
  start().catch((e) => {
    console.error(e);
    const s = document.getElementById('splash');
    if (s) { s.classList.remove('done'); s.hidden = false; const n = s.querySelector('.splash-note'); if (n) n.textContent = `불러오지 못했어요: ${e.message}`; }
  });
}
