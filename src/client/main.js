// 부트스트랩: 폰트 → 에셋 매니페스트 → 렌더러·입력·오디오·씬 → 콘텐츠 → 우선 에셋 → 세이브 → 타이틀.
import { createRenderer } from './renderer.js';
import { createInput } from './input.js';
import { createSceneManager } from './scenemanager.js';
import { createAudio } from './audio.js';
import { createTweens } from './tween.js';
import { createFx } from './fx.js';
import { createToasts } from './ui.js';
import { createAssets } from './assets.js';
import { createApi } from './api.js';
import { createSaveSync } from './savesync.js';
import { loadFonts } from './text.js';
import { initCardView, setCardKeywords } from './cardview.js';
import { createKeywordIndex } from '../shared/keywords.js';
import { ACCOUNT_HINT } from './scenes/title.js';
import { createContent } from '../shared/content.js';
import { setFlags as storySetFlags, computeUnlocks } from '../shared/story.js';

const CONTENT_FILES = ['cards', 'decks', 'packs', 'enemies', 'bosses', 'relics', 'events', 'story', 'constants', 'keywords'];
const MAP_IDS = ['MAP_hub', 'MAP_ch1', 'MAP_ch2', 'MAP_ch3', 'MAP_ch4', 'MAP_ch5'];

// 씬 id → [모듈, 팩토리 이름]. 파일이 있는 씬만 올린다(없는 파일을 가져오면 404 콘솔 오류가 난다).
// 다른 화면(씬) 작성자는 자기 파일을 만든 뒤 아래 주석 줄을 풀어 등록한다.
export const SCENE_MODULES = {
  boot: ['./scenes/boot.js', 'createBootScene'],
  title: ['./scenes/title.js', 'createTitleScene'],
  login: ['./scenes/login.js', 'createLoginScene'],
  settings: ['./scenes/settings.js', 'createSettingsScene'],
  credits: ['./scenes/credits.js', 'createCreditsScene'],
  hub: ['./scenes/hub.js', 'createHubScene'],
  explore: ['./scenes/explore.js', 'createExploreScene'],
  deckSelect: ['./scenes/deckSelect.js', 'createDeckSelectScene'],
  runMap: ['./scenes/runmap.js', 'createRunMapScene'],
  battle: ['./scenes/battle.js', 'createBattleScene'],
  reward: ['./scenes/reward.js', 'createRewardScene'],
  shop: ['./scenes/shop.js', 'createShopScene'],
  rest: ['./scenes/rest.js', 'createRestScene'],
  event: ['./scenes/event.js', 'createEventScene'],
  deckView: ['./scenes/deckview.js', 'createDeckViewScene'],
  codex: ['./scenes/codex.js', 'createCodexScene'],
  result: ['./scenes/result.js', 'createResultScene'],
  ending: ['./scenes/ending.js', 'createEndingScene'],
  dialog: ['./scenes/dialog.js', 'createDialogScene'],
  chipCreate: ['./scenes/chipcreate.js', 'createChipCreateScene'],
  archive: ['./scenes/archive.js', 'createArchiveScene'],
  challenge: ['./scenes/challenge.js', 'createChallengeScene'],
};

async function fetchJson(url) {
  const res = await fetch(url, { credentials: 'same-origin' });
  if (!res.ok) throw new Error(`${url} → ${res.status}`);
  return res.json();
}

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(url));
    img.src = url;
  });
}

async function registerScenes(scenes, ctx) {
  await Promise.all(Object.entries(SCENE_MODULES).map(async ([id, [path, name]]) => {
    try {
      const mod = await import(path);
      if (typeof mod[name] === 'function') scenes.register(id, mod[name]);
    } catch (e) {
      if (ctx.debug && !/Failed to fetch|Failed to load|error loading|404|Importing a module script failed/i.test(String(e.message))) console.warn(`[scene ${id}]`, e);
    }
  }));
}

export async function start() {
  const doc = document;
  const win = window;
  const q = new URLSearchParams(win.location.search);
  const debug = q.get('debug') === '1';
  const canvas = doc.getElementById('game');
  const splash = doc.getElementById('splash');

  await loadFonts(doc);

  // 에셋 매니페스트(작음) — 부트 씬이 로고를 쓰려면 먼저 필요
  const manifest = await fetchJson('/data/assets_manifest.json');
  let assetsDone = 0;
  let assetsTotal = 0;
  const assets = createAssets(manifest, {
    baseUrl: '/',
    loadImage: (url) => loadImage(url).finally(() => { assetsDone++; }),
  });

  const renderer = createRenderer({ canvas, assets, win, doc });
  const audio = createAudio({ win, doc });
  const api = createApi({ fetch: win.fetch.bind(win) });
  const saveSync = createSaveSync({
    api,
    storage: win.localStorage,
    now: () => Date.now(),
    // 브라우저의 setTimeout 은 window 에 묶여 있어 객체 메서드로 호출하면 Illegal invocation → 래핑
    timers: { setTimeout: (f, ms) => win.setTimeout(f, ms), clearTimeout: (id) => win.clearTimeout(id) },
  });
  const tweens = createTweens();
  const fx = createFx();
  const toasts = createToasts();
  initCardView({ assets, renderer });

  const ctx = {
    content: null,
    raw: null,
    keywords: null,
    renderer,
    assets,
    audio,
    api,
    saveSync,
    scenes: null,
    input: null,
    tweens,
    fx,
    ui: { toast: (msg, o) => toasts.push(msg, o) },
    state: null,
    debug,
    boot: { progress: 0, label: '', error: null },
    now: () => Date.now(),
  };

  const state = {
    save: null,
    story: { flags: [] },
    run: null,
    explore: null,
    user: null,
    guest: true,
    setSave(save) {
      saveSync.set(save);
      state.save = saveSync.load();
      state.story = { flags: [...state.save.flags] };
      if (ctx.input && ctx.input.setPadMode) ctx.input.setPadMode(state.save.settings && state.save.settings.padMode);
      return state.save;
    },
    setFlags(flags) {
      const r = storySetFlags(ctx.content, state.story, flags);
      const next = { ...state.save, flags: [...r.story.flags], unlocks: computeUnlocks(ctx.content, r.story.flags) };
      state.setSave(next);
      return r.events;
    },
  };
  ctx.state = state;

  const scenes = createSceneManager(ctx, {
    snapshot: () => renderer.snapshot(),
    onStep: () => { tweens.update(); fx.update(); toasts.update(); renderer.update(); },
  });
  ctx.scenes = scenes;

  const input = createInput({
    canvas,
    win,
    doc,
    getViewport: () => renderer.viewport,
    dispatch: (ev) => scenes.dispatchInput(ev),
    padRoot: doc.getElementById('pad'),
    forcePad: q.get('pad') === '1',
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
  input.cursor = 'default';
  ctx.input = input;
  input.attach();

  const unlock = () => audio.unlock();
  for (const t of ['pointerdown', 'keydown', 'touchend']) win.addEventListener(t, unlock, { capture: true });

  await registerScenes(scenes, ctx);
  scenes.go('boot');

  // 메인 루프
  let last = win.performance.now();
  function frame(t) {
    const dt = (t - last) / 1000;
    last = t;
    scenes.update(dt);
    const g = renderer.g;
    g.fillStyle = '#0b0a1a';   // 매 프레임 비우기(배경 이미지가 화면을 다 덮지 못해도 이전 프레임이 비쳐 겹치지 않게)
    g.fillRect(0, 0, 640, 360);
    scenes.render(g);
    fx.render(g);
    toasts.render(g);
    drawCursor(g);
    renderer.present();
    win.requestAnimationFrame(frame);
  }
  function drawCursor(g) {
    const p = input.pointer;
    const ok = assets.status('ui_cursor') === 'loaded';
    canvas.style.cursor = ok ? 'none' : '';
    if (!ok || !p.inside) return;
    const aim = input.cursor === 'aim';
    renderer.drawFrame(g, 'ui_cursor', aim ? 1 : 0, p.x - (aim ? 8 : 1), p.y - (aim ? 8 : 1), 16);
  }
  win.requestAnimationFrame(frame);
  if (splash) { splash.classList.add('done'); win.setTimeout(() => { splash.hidden = true; }, 300); }

  const boot = ctx.boot;
  try {
    // 1) 콘텐츠
    boot.label = '콘텐츠';
    const raw = {};
    const names = [...CONTENT_FILES];
    let done = 0;
    const total = names.length + MAP_IDS.length;
    const tick = () => { done++; boot.progress = (done / total) * 0.3; };
    await Promise.all(names.map(async (n) => { raw[n] = await fetchJson(`/data/${n}.json`); tick(); }));
    raw.maps = {};
    await Promise.all(MAP_IDS.map(async (id) => { raw.maps[id] = await fetchJson(`/data/maps/${id}.json`); tick(); }));
    raw.assets_manifest = manifest;
    ctx.raw = raw;
    ctx.keywords = createKeywordIndex(raw.keywords);
    setCardKeywords(ctx.keywords);
    try {
      ctx.content = createContent(raw);
    } catch (e) {
      // 콘텐츠 검증 실패는 데이터 문제 — 경고만 남기고 검증 없이 계속(부팅 불능보다 낫다)
      console.warn('[content] 검증 실패', e.errors || e);
      ctx.content = createContent(raw, { validate: false });
    }

    // 2) 우선 에셋
    boot.label = '그림';
    const priority = (a) => a.kind === 'ui' || a.kind === 'logo' || a.kind === 'icon' || a.id === 'bg_title';
    assetsTotal = manifest.assets.filter((a) => priority(a) && a.file).length;
    const timer = win.setInterval(() => { boot.progress = 0.3 + 0.5 * Math.min(1, assetsDone / Math.max(1, assetsTotal)); }, 50);
    await assets.load(priority);
    win.clearInterval(timer);
    boot.progress = 0.8;

    // 3) 세션·세이브
    boot.label = '저장 데이터';
    // 계정이 있었던 기기에서만 /api/me 를 부른다(게스트의 401 콘솔 오류 방지)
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
    state.save = saveSync.load();
    state.story = { flags: [...state.save.flags] };
    const s = state.save.settings || {};
    audio.setVolume({ bgm: s.bgm, sfx: s.sfx });
    input.setPadMode(s.padMode);
    renderer.setScale(s.scale === 2 || s.scale === 3 ? s.scale : null);
    boot.progress = 1;
    boot.label = '완료';

    // 나머지 에셋은 뒤에서 조용히
    assets.load((a) => !priority(a));
  } catch (e) {
    console.error(e);
    boot.error = String((e && e.message) || e);
    return;
  }

  scenes.go('title');
  win.__dsrReady = true;
  if (debug) win.__dsr = { ctx, scenes, SCENE_MODULES };
}

if (typeof document !== 'undefined' && typeof window !== 'undefined') {
  start().catch((e) => {
    console.error(e);
    const s = document.getElementById('splash');
    if (s) { s.classList.remove('done'); s.hidden = false; const n = s.querySelector('.splash-note'); if (n) n.textContent = `불러오지 못했어요: ${e.message}`; }
  });
}
