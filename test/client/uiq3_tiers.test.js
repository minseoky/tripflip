// UIQ3: 연출 강도 4단계 상한표·큰 글씨 1개·입장 직렬화·토스트 이월·결과 버스트.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { TIER_CAPS, capFx, tossFxTier, fxTier, EMPHASIS, createTempo } from '../../src/client/battle/v2/emphasis.js';
import { createOverlay } from '../../src/client/battle/overlay.js';
import { DirectorV2 } from '../../src/client/battle/v2/director.js';
import { installAchievementWatcher } from '../../src/client/meta/achwatch.js';
import { createFxPlayer } from '../../src/client/gfx/fxplayer.js';

describe('단계 상한표(§6.1)', () => {
  test('T0·T1 은 흔들림·플래시·줌 없음, T2 ≤ 2px·6틱, T3 ≤ 4px·12틱·플래시 허용', () => {
    assert.deepEqual(TIER_CAPS[0].shake, [0, 0]);
    assert.deepEqual(TIER_CAPS[1].shake, [0, 0]);
    assert.deepEqual(TIER_CAPS[2].shake, [2, 6]);
    assert.deepEqual(TIER_CAPS[3].shake, [4, 12]);
    assert.equal(TIER_CAPS[2].flash, false);
    assert.equal(TIER_CAPS[3].flash, true);
    assert.equal(TIER_CAPS[2].kaleido, false);
  });
  test('capFx: 요청을 단계 상한으로 깎고, reduceFx 는 T2 캡 + 흔들림·플래시·줌 0', () => {
    assert.equal(capFx(1, { shake: [4, 10] }).shake, null);
    assert.deepEqual(capFx(2, { shake: [4, 10], zoom: 1.1, vignette: 20 }), { shake: [2, 6], zoom: 1.04, vignette: 10 });
    assert.deepEqual(capFx(3, { shake: [9, 30], zoom: 1.5 }), { shake: [4, 12], zoom: 1.12 });
    const r = capFx(3, { shake: [4, 12], zoom: 1.1, flash: true, vignette: 12 }, { reduce: true });
    assert.deepEqual(r, { shake: null, vignette: 0, zoom: 1, flash: false });
  });
  test('토스 → 단계: 35~60% 통과(코드 3)는 T2 로 강등, 60% 이상·터짐만 T3', () => {
    assert.equal(tossFxTier(2), 2);
    assert.equal(tossFxTier(3), 2);
    assert.equal(tossFxTier(4), 3);
    assert.equal(tossFxTier(0, { bust: true }), 3);
    assert.equal(fxTier(4), 3);
  });
  test('tuning.json: safeMaxPct 25', () => {
    const t = JSON.parse(readFileSync(new URL('../../data/v2/tuning.json', import.meta.url), 'utf8'));
    assert.equal(t.emphasis.safeMaxPct, 25);
  });
});

describe('overlay: 큰 글씨 1개 · 입장 직렬화 · 전면 플래시 1회', () => {
  const mk = () => createOverlay({ reduceFx: () => false });
  test('새 큰 글씨가 오면 이전 것을 즉시 지운다, 작은 글씨(scale 1)는 건드리지 않는다', () => {
    const o = mk();
    o.bigText('대박!', 320, 66, { scale: 3 });
    o.bigText('저주!', 320, 84, { scale: 1 });
    o.update();
    assert.equal(o.bigCount, 1);
    o.bigText('안전', 320, 96, { scale: 2 });
    o.update();
    assert.equal(o.bigCount, 1);
    assert.equal(o.stats().bigPeak, 1);
    o.clearBig();
    assert.equal(o.bigCount, 0);
  });
  test('보스 입장: 카드 → 대사 → 배너 순서로 동시에 1개만 뜬다', () => {
    const o = mk();
    o.intro('보스', '부제', 72, 'boss');
    o.say({ name: '보스', text: '안녕' }, 100);
    o.banner('전투 시작');
    const order = [];
    for (let i = 0; i < 400; i++) {
      o.update();
      const st = o.stats();
      assert.ok(st.stage <= 1, `틱 ${i}: 동시 ${st.stage}`);
      if (st.kind && order[order.length - 1] !== st.kind) order.push(st.kind);
    }
    assert.deepEqual(order, ['intro', 'say', 'banner']);
    assert.equal(o.stats().queued, 0);
  });
  test('탭 넘기기는 카드·대사를 걷고 대기 중 배너는 이어서 뜬다', () => {
    const o = mk();
    o.intro('보스', null, 72, 'boss');
    o.say({ name: 'a', text: 'b' }, 150);
    o.banner('전투 시작');
    assert.equal(o.speaking, true);
    o.endSpeech();
    o.update();
    assert.equal(o.speaking, false);
    assert.equal(o.stats().stage, 1);
  });
  test('대기 중 배너는 최신 것 하나만 · endBanner 로 즉시 걷는다', () => {
    const o = mk();
    o.say({ name: 'a', text: 'b' }, 50);
    o.banner('내 턴');
    o.banner('적의 턴');
    assert.equal(o.stats().queued, 1);
    o.endBanner();
    assert.equal(o.stats().queued, 0);
  });
  test('전면 플래시는 전투당 1회', () => {
    const o = mk();
    o.screenFlash('#fff', 8);
    o.update();
    o.screenFlash('#fff', 8);
    assert.equal(o.stats().wash, true);
    o.clear();
    assert.equal(o.stats().wash, false);
  });
});

describe('DirectorV2 UIQ3', () => {
  const stub = () => {
    const log = { big: [], shake: [], glitch: 0, kick: [], play: [], text: [], clearBig: 0, endBanner: 0, vig: [] };
    const E = {
      cfg: EMPHASIS, tempo: createTempo(EMPHASIS), enemyTempo: createTempo(EMPHASIS, EMPHASIS.enemyRepeat),
      disp: { player: { hp: 80, maxHp: 100 }, enemies: [], table: [], hand: [] }, flights: new Map(),
      overlay: { bigText: (...a) => log.big.push(a), screenFlash() {}, clearBig: () => { log.clearBig++; }, endBanner: () => { log.endBanner++; }, banner() {}, say() {}, bgBoost() {} },
      camera: { kick: (o) => log.kick.push(o) },
      ctx: { fx: { text: (...a) => log.text.push(a), vignette: (...a) => log.vig.push(a), play: (id) => log.play.push(id), shake: (...a) => log.shake.push(a), burst() {}, glitch: () => { log.glitch++; } }, audio: { setBgmStage() {} } },
      audio: { playSfx() {} }, reduce: () => false, clearSuspense() {}, speed: () => 1, slowmo() {}, tick: () => 0,
      stage: { center: () => ({ x: 400, y: 200 }), head: () => ({ y: 100 }), unit: () => ({ def: { id: 'b' }, actor: { emote() {} }, sats: [] }), relayout() {} },
      onPlayerTurn() {},
    };
    return { E, log };
  };
  const drive = (g) => { for (let n = 0; n < 200; n++) if (g.next().done) return; throw new Error('끝나지 않음'); };
  test('보스 단계 전환 = 문구 1 + 글리치 + 팔레트 이동 — 만화경·흔들림·비네트·줌 없음', () => {
    const { E, log } = stub();
    const d = new DirectorV2(E);
    d.apply = () => {};
    drive(d.doPhase({ t: 'phase', instId: 'b', phase: 1 }));
    assert.equal(log.big.length, 1);
    assert.equal(log.glitch, 1);
    assert.equal(log.play.length, 0);
    assert.equal(log.shake.length, 0);
    assert.equal(log.vig.length, 0);
    assert.equal(log.kick.length, 0);
  });
  test('턴 시작: 큰 글씨를 지운다(「대박!」이 다음 단계로 새지 않는다)', () => {
    const { E, log } = stub();
    const d = new DirectorV2(E);
    d.apply = () => {};
    drive(d.doEvent({ t: 'turnStart', side: 'enemy', turn: 2 }));
    assert.ok(log.clearBig >= 1);
  });
  test('일반 적 공격은 화면 흔들림 없음, 정예(T2) ≤ 2px, 보스(T3) 큰 타격만 4px', () => {
    const run = (tier, hpLoss) => {
      const { E, log } = stub();
      E.hitStop = () => {};
      E.pulse = {};
      E.ctx.fx.popup = () => {};
      E.stage = { center: () => ({ x: 100, y: 200 }), head: () => ({ y: 90 }), unit: () => null, player: { hit() {} } };
      const d = new DirectorV2(E);
      d.apply = () => {};
      d.tier = tier;
      d.efx = { impactRing() {} };
      drive(d.doDamage({ t: 'damage', target: 'player', hpLoss, blocked: 0, amount: hpLoss, hits: 1, hit: 1 }));
      return log.shake;
    };
    assert.deepEqual(run(1, 6), []);
    assert.deepEqual(run(1, 20), []);
    assert.deepEqual(run(2, 6), [[2, 6]]);
    assert.deepEqual(run(3, 20), [[4, 10]]);
  });
});

describe('토스트 이월(achwatch)', () => {
  test('전투 화면이면 알리지 않고 보류 → 전투 밖 commitRun 에서 한 번만 알린다', async () => {
    const { loadRealContent } = await import('../helpers/content_loader.js');
    const { createSave } = await import('../../src/shared/save.js');
    const { fakeRun } = await import('../../src/client/meta/fake.js');
    const content = await loadRealContent();
    const run = { ...fakeRun(content), outcome: null, screen: 'battle' };
    run.stats = { ...run.stats, bosses: 1 };
    const toasts = [];
    let scene = 'battle';
    const save = createSave({ nick: 't', now: 1000 });
    save.story.clears.major = 3; // ST4: 진엔딩 전에는 업적 토스트가 없다
    const st = { save, commitRun: () => true };
    const ctx = { content, state: st, ui: { toast: (m) => toasts.push(m) }, audio: { playSfx() {} }, scenes: { current: () => ({ id: scene }) } };
    const off = installAchievementWatcher(ctx);
    st.commitRun(run);
    assert.equal(toasts.length, 0, '전투 중에는 토스트 없음');
    scene = 'reward';
    st.commitRun({ ...run, screen: 'reward' });
    assert.ok(toasts.some((m) => m.includes('버섯 달 탈출')), '전투 밖에서 알림');
    const n = toasts.length;
    st.commitRun({ ...run, screen: 'map' });
    assert.equal(toasts.length, n, '다시 알리지 않는다');
    off();
  });
});

describe('fxplayer 흔들림 로그', () => {
  test('1초에 1회 이하 · ≤ 4px · ≤ 12틱', () => {
    const fx = createFxPlayer({ renderer: { shake() {} }, getReduceFx: () => false });
    for (let i = 0; i < 130; i++) { fx.shake(9, 30); fx.update(); }
    const log = fx.shakeLog();
    assert.ok(log.length <= 3, `130틱에 ${log.length}회`);
    assert.ok(log.every((l) => l.px <= 4 && l.ticks <= 12));
    for (let i = 1; i < log.length; i++) assert.ok(log[i].tick - log[i - 1].tick >= 60);
  });
});
