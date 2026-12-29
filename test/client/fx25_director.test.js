// FX25: DirectorV2 연결 검사 — 판정 공개 배너 조건·정산/적 행동 압축 배율·보스 처치 연출(스텁 환경에서 제너레이터를 끝까지 돌린다).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { DirectorV2 } from '../../src/client/battle/v2/director.js';
import { EMPHASIS, createTempo, tossTier } from '../../src/client/battle/v2/emphasis.js';

function stubEnv({ speed = 1, reduce = false, enemies = [], hp = 80 } = {}) {
  const log = { big: [], text: [], sfx: [], kick: [], flash: 0, slow: [], play: [], shake: [], glitch: 0 };
  const E = {
    cfg: EMPHASIS,
    tempo: createTempo(EMPHASIS),
    enemyTempo: createTempo(EMPHASIS, EMPHASIS.enemyRepeat),
    disp: { player: { hp, maxHp: 100 }, enemies, table: [], hand: [] },
    flights: new Map(),
    overlay: { bigText: (...a) => log.big.push(a), screenFlash: () => { log.flash++; } },
    camera: { kick: (o) => log.kick.push(o) },
    ctx: { fx: { text: (...a) => log.text.push(a), vignette() {}, play: (id) => log.play.push(id), shake: (...a) => log.shake.push(a), burst() {}, glitch: () => { log.glitch++; } } },
    audio: { playSfx: (n) => log.sfx.push(n) },
    reduce: () => reduce,
    clearSuspense() {},
    speed: () => speed,
    slowmo: (n) => log.slow.push(n),
    stage: { center: () => ({ x: 400, y: 200 }), head: () => ({ y: 100 }), unit: () => null, relayout() {} },
  };
  return { E, log };
}

/** 제너레이터를 끝까지 돌리며 총 대기 틱을 센다(함수형 대기는 즉시 충족). */
function drive(gen) {
  let ticks = 0;
  for (let n = 0; n < 500; n++) {
    const r = gen.next();
    if (r.done) return ticks;
    if (typeof r.value === 'number') ticks += r.value;
  }
  throw new Error('끝나지 않음');
}

const flightOf = (pBust, tier) => ({ t: 999, land: 20, tier, w: (n) => n });
const check = (pBust, { bust = false, ...env } = {}) => {
  const { E, log } = stubEnv(env);
  const d = new DirectorV2(E);
  d.apply = () => {};
  const tier = tossTier({ pBust, bust, hpPct: 80, heat: 3 });
  E.flights.set('a', flightOf(pBust, tier));
  const ticks = drive(d.doBustCheck({ t: 'bustCheck', inst: 'a', pBust, bust }));
  return { log, tier, ticks };
};

describe('판정 공개 배너(조건 정본 = emphasis.safeBanner)', () => {
  test('터질 확률 < 25% 통과: 배너 없음(tier 0 은 소리도 없음)', () => {
    const a = check(2);
    assert.equal(a.log.big.length, 0);
    assert.equal(a.log.sfx.length, 0);
    const b = check(10);
    assert.equal(b.log.big.length, 0);
    assert.deepEqual(b.log.sfx, ['sfx_safe']);
  });
  test('25~35%: 작은 "안전"(lg×1), 35~60%: lg×2 + 비네트만(T2), 60% 이상: lg×3 + 줌·만화경(T3)', () => {
    const mid = check(28);
    assert.equal(mid.log.big.length, 1);
    assert.equal(mid.log.big[0][0], '안전');
    assert.equal(mid.log.big[0][3].scale, 1);
    assert.equal(mid.log.kick.length, 0);
    const hi = check(45);
    assert.equal(hi.log.big[0][3].scale, 2);
    assert.equal(hi.log.kick.length, 0, '35~60% 는 T2 — 줌·만화경 없음');
    assert.equal(hi.log.play.length, 0);
    const top = check(70);
    assert.equal(top.log.big[0][3].scale, 3);
    assert.equal(top.log.kick.length, 1);
    assert.equal(top.log.play.filter((p) => p === 'fx_burst_kaleido').length, 1, '만화경 버스트 1개');
    assert.ok(top.ticks > mid.ticks, '특별한 순간일수록 숨을 길게 고른다');
  });
  test('효과 줄이기: 큰 배너여도 줌·번쩍임 없음', () => {
    assert.equal(check(70, { reduce: true }).log.kick.length, 0);
  });
  test('터짐은 확률이 낮아도 항상 큰 배너', () => {
    const r = check(3, { bust: true });
    assert.equal(r.log.big[0][0], '터짐!');
    assert.equal(r.log.big[0][3].scale, 3);
    assert.ok(r.log.sfx.includes('sfx_bust'));
  });
});

describe('압축 배율 · 속도', () => {
  test('mul 이 작을수록 wt() 대기가 짧아진다, 즉시(3)도 tier ≥ 3 은 보통 속도', () => {
    const { E } = stubEnv();
    const d = new DirectorV2(E);
    assert.equal(d.wt(20), 20);
    d.mul = 0.5;
    assert.equal(d.wt(20), 10);
    d.mul = 1;
    E.speed = () => 3;
    assert.equal(d.wt(30), 10);
    d.tier = 3;
    assert.equal(d.wt(30), 30);
  });
  test('enemyMove: 평범한 적 행동은 반복할수록 압축, 보스는 항상 100%', () => {
    const run = (enemy, n) => {
      const { E } = stubEnv({ enemies: [enemy] });
      const d = new DirectorV2(E);
      d.apply = () => {};
      d.job = { events: [] };
      const out = [];
      for (let i = 0; i < n; i++) {
        const g = d.doEnemyMove({ t: 'enemyMove', instId: enemy.instId });
        try { g.next(); } catch { /* 스텁에는 content 가 없어 super 가 던져도 mul 은 이미 정해졌다 */ }
        out.push(d.mul);
      }
      return out;
    };
    const normal = run({ instId: 'e1', kind: 'normal' }, 3);
    assert.deepEqual(normal, [1, 0.7, 0.5]);
    const boss = run({ instId: 'b1', kind: 'boss', size: 'boss' }, 3);
    assert.deepEqual(boss, [1, 1, 1]);
  });
});

describe('보스 처치 연출', () => {
  test('보스 = 슬로모션 36틱 + 화면 번쩍 1회 + 큰 줌, 일반 적은 없음', () => {
    const run = (kind) => {
      const { E, log } = stubEnv({ enemies: [{ instId: 'x', kind, alive: true }] });
      const d = new DirectorV2(E);
      d.apply = () => {};
      const g = d.doDeath({ t: 'death', target: 'x' });
      try { g.next(); } catch { /* 스텁 stage 는 u=null 이라 super 가 곧 끝난다 */ }
      return log;
    };
    const boss = run('boss');
    assert.deepEqual(boss.slow, [36]);
    assert.equal(boss.flash, 1);
    assert.ok(boss.kick[0].zoom >= 1.1);
    const normal = run('normal');
    assert.equal(normal.slow.length, 0);
    assert.equal(normal.flash, 0);
    const elite = run('elite');
    assert.equal(elite.slow.length, 0);
    assert.equal(elite.kick.length, 1);
  });
});
