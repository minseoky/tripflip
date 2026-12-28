// 계약 §18.6 assets.js(순수부) + §3 fnv1a32 — placeholderSpec(asset, palette)(fnv1a32 색 선택, rlyeh 그대로),
// createAssets 매니페스트 해석, 누락·실패 시 플레이스홀더, get(id) 는 null 을 주지 않음.
// fnv1a32 기대값은 RULES §6.5 식(코드 포인트 단위 FNV-1a 32비트)을 BigInt 로 따로 계산한 값과 정본 벡터 rng_vectors.json 이다.
// 팔레트 = 픽스처 매니페스트 팔레트(= palette/trip32.hex 32색).
// 구현 모듈: src/client/assets.js, src/shared/rng.js
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { placeholderSpec, createAssets } from '../../src/client/assets.js';
import { fnv1a32 } from '../../src/shared/rng.js';
import { assertDeterministic, assertJsonRoundTrip, assertNotMutated, fixtureRaw, loadFixtureJson } from '../helpers/index.js';

const PAL = fixtureRaw().assets_manifest.palette; // 32색: [0] #05030f … [31] #f2eefa
const DEFAULT_PAL = ['#1b1b2f', '#ffe34d'];

describe('계약 §3 fnv1a32 — 결정성(플레이스홀더 색의 근거)', () => {
  test('§3 fnv1a32: 정본 벡터(rng_vectors.json fnv) 일치 — "", "a", "foobar", "트립플립", "daily|2026-12-26"', () => {
    for (const [k, expected] of Object.entries(loadFixtureJson('rng_vectors').fnv)) assert.equal(fnv1a32(k), expected, JSON.stringify(k));
  });

  test('§3 fnv1a32: 에셋 ID 손계산 값(BigInt 독립 계산)', () => {
    assert.equal(fnv1a32('coin_bas_jab_h'), 1077932732);
    assert.equal(fnv1a32('boss_the_house'), 1652424843);
    assert.equal(fnv1a32('species_glim'), 2546512935);
    assert.equal(fnv1a32('bg_final'), 918118721);
    assert.equal(fnv1a32('tripflip'), 3666510313);
  });

  test('§3 fnv1a32: 코드 포인트 단위(서로게이트 쌍 이모지 1글자) — "🛸" = 2119160071', () => {
    assert.equal(fnv1a32('🛸'), 2119160071);
  });

  test('§3 fnv1a32: 결과는 항상 uint32 정수, 같은 입력 → 같은 값', () => {
    for (const s of ['', 'x', 'coin_body', '가나다', 'a'.repeat(500), '\u0000', '🛸🛸']) {
      const h = assertDeterministic(() => fnv1a32(s));
      assert.ok(Number.isInteger(h) && h >= 0 && h <= 0xffffffff, `${JSON.stringify(s)} → ${h}`);
    }
  });
});

describe('계약 §18.6 placeholderSpec — 절차 플레이스홀더 사양', () => {
  // bg = PAL[h % len], fg = PAL[(h >>> 8) % len] (같으면 다음 인덱스, 끝에서 0 으로), label = 첫 "_" 뒤 첫 글자 대문자
  test('§18.6 coin_bas_jab_h — h=1077932732: %32=28 → bg #fff7b0, (h>>>8)%32=18 → fg #d9ff85, label "B", 16×16', () => {
    assert.deepStrictEqual(placeholderSpec({ id: 'coin_bas_jab_h', kind: 'coin', w: 16, h: 16, status: 'placeholder' }, PAL),
      { w: 16, h: 16, bg: '#fff7b0', fg: '#d9ff85', label: 'B' });
  });

  test('§18.6 boss_the_house — h=1652424843: bg PAL[11] #0f5a7a, fg PAL[0] #05030f, label "T", 64×64', () => {
    assert.deepStrictEqual(placeholderSpec({ id: 'boss_the_house', kind: 'boss', w: 64, h: 64, status: 'placeholder' }, PAL),
      { w: 64, h: 64, bg: '#0f5a7a', fg: '#05030f', label: 'T' });
  });

  test('§18.6 species_glim·consum_trip_candy 손계산', () => {
    // species_glim h=2546512935: %32=7, (h>>>8)%32=20 / consum_trip_candy h=2843947546: %32=26, (h>>>8)%32=18
    assert.deepStrictEqual(placeholderSpec({ id: 'species_glim', kind: 'species', w: 64, h: 64 }, PAL), { w: 64, h: 64, bg: '#7a1f6e', fg: '#a673ff', label: 'G' });
    assert.deepStrictEqual(placeholderSpec({ id: 'consum_trip_candy', kind: 'item', w: 24, h: 24 }, PAL), { w: 24, h: 24, bg: '#d9a01a', fg: '#d9ff85', label: 'T' });
  });

  test('§18.6 fg 인덱스가 bg 와 같으면 다음 인덱스 — bg_final(h=918118721, 둘 다 1) → bg #120a2a, fg PAL[2] #1d1446, label "F"', () => {
    assert.deepStrictEqual(placeholderSpec({ id: 'bg_final', kind: 'bg', w: 640, h: 360 }, PAL), { w: 640, h: 360, bg: '#120a2a', fg: '#1d1446', label: 'F' });
  });

  test('§18.6 충돌 두 번째 사례 — coin_shell(h=3314965, 둘 다 21) → bg #cfb5ff, fg PAL[22] #8a2a1a, label "S"', () => {
    assert.deepStrictEqual(placeholderSpec({ id: 'coin_shell', kind: 'coin', w: 16, h: 16 }, PAL), { w: 16, h: 16, bg: '#cfb5ff', fg: '#8a2a1a', label: 'S' });
  });

  test('§18.6 빈 팔레트 → 기본 ["#1b1b2f","#ffe34d"]: boss_the_house(h%2=1, (h>>>8)%2=0) → bg #ffe34d, fg #1b1b2f', () => {
    assert.deepStrictEqual(placeholderSpec({ id: 'boss_the_house', kind: 'boss', w: 64, h: 64 }, []), { w: 64, h: 64, bg: '#ffe34d', fg: '#1b1b2f', label: 'T' });
  });

  test('§18.6 빈 팔레트 + 충돌: coin_bas_jab_h(0,0) → fg [1]; tripflip(1,1) → 다음 인덱스는 끝에서 0 으로 감김', () => {
    assert.deepStrictEqual(placeholderSpec({ id: 'coin_bas_jab_h', w: 16, h: 16 }, []), { w: 16, h: 16, bg: '#1b1b2f', fg: '#ffe34d', label: 'B' });
    const t = placeholderSpec({ id: 'tripflip', w: 8, h: 8 }, []); // 밑줄 없는 ID 의 label 은 계약 밖이라 색만 단언
    assert.deepStrictEqual([t.bg, t.fg], ['#ffe34d', '#1b1b2f']);
  });

  test('§18.6 label 은 첫 "_" 뒤 첫 글자의 대문자 — 숫자는 그대로("icon_5x" → "5", h=178653024: bg [0], fg [7])', () => {
    assert.deepStrictEqual(placeholderSpec({ id: 'icon_5x', kind: 'icon', w: 16, h: 16 }, PAL), { w: 16, h: 16, bg: '#05030f', fg: '#7a1f6e', label: '5' });
  });

  test('§18.6 성질: 팔레트에 서로 다른 색이 2개 이상이면 fg ≠ bg, 둘 다 팔레트 원소 (ID 60개)', () => {
    for (let i = 0; i < 60; i++) {
      const id = `coin_x${i}`;
      for (const pal of [PAL, DEFAULT_PAL, ['#000000', '#111111', '#222222']]) {
        const s = placeholderSpec({ id, kind: 'coin', w: 8, h: 8 }, pal);
        assert.ok(pal.includes(s.bg) && pal.includes(s.fg), id);
        assert.notEqual(s.fg, s.bg, `${id} pal=${pal.length}`);
        assert.equal(s.label, 'X');
      }
    }
  });

  test('§18.6 성질: 색은 ID 로만 결정 — kind·status·file 이 달라도 bg/fg/label 같음', () => {
    const a = placeholderSpec({ id: 'alien_slime_slot', kind: 'alien', w: 64, h: 64, status: 'placeholder' }, PAL);
    const b = placeholderSpec({ id: 'alien_slime_slot', kind: 'boss', w: 64, h: 64, status: 'final', file: 'x.png' }, PAL);
    assert.deepStrictEqual(a, b);
  });

  test('§0.5 placeholderSpec: 입력 불변, 결정적, JSON 직렬화 가능', () => {
    const asset = { id: 'coin_bas_jab_h', kind: 'coin', w: 16, h: 16, status: 'placeholder' };
    const pal = [...PAL];
    assertNotMutated({ asset, pal }, (x) => placeholderSpec(x.asset, x.pal));
    assertJsonRoundTrip(assertDeterministic(() => placeholderSpec(asset, pal), { runs: 3 }));
  });
});

// ── createAssets: 캔버스가 없는 Node 에서 플레이스홀더를 그릴 수 있도록 최소 캔버스 스텁을 설치한다 ──
function makeCtx() {
  return new Proxy({}, {
    get(t, k) {
      if (k in t) return t[k];
      if (typeof k === 'symbol') return undefined;
      return () => ({ width: 0 });
    },
    set(t, k, v) { t[k] = v; return true; },
  });
}
class FakeCanvas {
  constructor(w = 300, h = 150) { this.width = w; this.height = h; this.fake = 'canvas'; }
  getContext() { return makeCtx(); }
  toDataURL() { return 'data:,'; }
}

describe('계약 §18.6 createAssets — 매니페스트 해석과 폴백', () => {
  const installed = [];
  before(() => {
    if (globalThis.OffscreenCanvas === undefined) { globalThis.OffscreenCanvas = FakeCanvas; installed.push('OffscreenCanvas'); }
    if (globalThis.document === undefined) {
      globalThis.document = { createElement: (tag) => (tag === 'canvas' ? new FakeCanvas() : {}) };
      installed.push('document');
    }
  });
  after(() => { for (const k of installed) delete globalThis[k]; });

  const MANIFEST = {
    palette: PAL,
    assets: [
      { id: 'coin_bas_jab_h', kind: 'coin', w: 16, h: 16, status: 'placeholder' }, // file 없음
      { id: 'boss_the_house', kind: 'boss', w: 64, h: 64, file: 'assets/bosses/boss_the_house.png', status: 'generated' },
      { id: 'alien_slime_slot', kind: 'alien', w: 64, h: 64, file: 'assets/aliens/alien_slime_slot.png', status: 'generated' }, // 404
      { id: 'coin_body', kind: 'coin', w: 32, h: 32, file: 'assets/coins/coin_body.png', status: 'final' },
    ],
  };
  const count = (v) => (Array.isArray(v) ? v.length : v);

  function fakeLoader(failUrls = []) {
    const calls = [];
    const images = new Map();
    const loadImage = (url) => {
      calls.push(String(url));
      if (failUrls.some((f) => String(url).endsWith(f))) return Promise.reject(new Error('404'));
      const img = { url: String(url), width: 1, height: 1 };
      images.set(String(url), img);
      return Promise.resolve(img);
    };
    return { loadImage, calls, images };
  }

  test('§18.6 load(): file 있는 에셋만 baseUrl("/")+file 로 loadImage, file 없는 에셋은 요청하지 않음', async () => {
    const L = fakeLoader();
    await createAssets(MANIFEST, { loadImage: L.loadImage }).load();
    assert.deepStrictEqual([...L.calls].sort(), ['/assets/aliens/alien_slime_slot.png', '/assets/bosses/boss_the_house.png', '/assets/coins/coin_body.png']);
  });

  test('INT1 load(): pending:true(아트 미납) 에셋은 요청하지 않고 플레이스홀더', async () => {
    const L = fakeLoader();
    const m = { palette: PAL, assets: [...MANIFEST.assets, { id: 'relic_x', kind: 'relic', w: 16, h: 16, file: 'assets/relics/relic_x.png', status: 'todo', pending: true }] };
    const res = await createAssets(m, { loadImage: L.loadImage }).load();
    assert.ok(!L.calls.some((u) => u.includes('relic_x')));
    assert.ok(res.placeholders.includes('relic_x'));
  });

  test('§18.6 baseUrl 옵션: "/game/" + file', async () => {
    const L = fakeLoader();
    await createAssets(MANIFEST, { baseUrl: '/game/', loadImage: L.loadImage }).load();
    assert.ok(L.calls.includes('/game/assets/bosses/boss_the_house.png'), L.calls.join(','));
    assert.equal(L.calls.length, 3);
  });

  test('§18.6 load(): {loaded 2, placeholders 2} — 404 와 file 없음은 플레이스홀더', async () => {
    const res = await createAssets(MANIFEST, { loadImage: fakeLoader(['alien_slime_slot.png']).loadImage }).load();
    assert.equal(count(res.loaded), 2);
    assert.equal(count(res.placeholders), 2);
  });

  test('§18.6 load(filter): kind 문자열·배열·함수로 일부만 로드', async () => {
    const L1 = fakeLoader();
    await createAssets(MANIFEST, { loadImage: L1.loadImage }).load('boss');
    assert.deepStrictEqual(L1.calls, ['/assets/bosses/boss_the_house.png']);
    const L2 = fakeLoader();
    await createAssets(MANIFEST, { loadImage: L2.loadImage }).load(['coin']);
    assert.deepStrictEqual(L2.calls, ['/assets/coins/coin_body.png']);
    const L3 = fakeLoader();
    await createAssets(MANIFEST, { loadImage: L3.loadImage }).load((a) => a.id.startsWith('alien_'));
    assert.deepStrictEqual(L3.calls, ['/assets/aliens/alien_slime_slot.png']);
  });

  test('§18.6 status(): loaded / placeholder(file 없음·로드 실패) / missing(매니페스트에 없음)', async () => {
    const assets = createAssets(MANIFEST, { loadImage: fakeLoader(['alien_slime_slot.png']).loadImage });
    await assets.load();
    assert.equal(assets.status('boss_the_house'), 'loaded');
    assert.equal(assets.status('coin_body'), 'loaded');
    assert.equal(assets.status('coin_bas_jab_h'), 'placeholder');
    assert.equal(assets.status('alien_slime_slot'), 'placeholder');
    assert.equal(assets.status('coin_not_in_manifest'), 'missing');
  });

  test('§18.6 get(): 로드된 에셋은 loadImage 가 준 바로 그 객체', async () => {
    const L = fakeLoader();
    const assets = createAssets(MANIFEST, { loadImage: L.loadImage });
    await assets.load();
    assert.equal(assets.get('boss_the_house'), L.images.get('/assets/bosses/boss_the_house.png'));
  });

  test('§18.6 get(): 절대 null/undefined 를 주지 않는다 — 실패·file 없음·매니페스트에 없는 ID 모두 플레이스홀더', async () => {
    const L = fakeLoader(['alien_slime_slot.png']);
    const assets = createAssets(MANIFEST, { loadImage: L.loadImage });
    await assets.load();
    const loadedImgs = new Set(L.images.values());
    for (const id of ['alien_slime_slot', 'coin_bas_jab_h', 'coin_not_in_manifest']) {
      const g = assets.get(id);
      assert.ok(g !== null && g !== undefined, id);
      assert.ok(!loadedImgs.has(g), `${id} 가 다른 에셋의 이미지를 받음`);
    }
  });

  test('§18.6 get(): load() 전에도 플레이스홀더를 준다(로딩 중 렌더 가능)', () => {
    const assets = createAssets(MANIFEST, { loadImage: fakeLoader().loadImage });
    assert.ok(assets.get('boss_the_house') != null);
    assert.equal(assets.status('boss_the_house'), 'placeholder');
  });

  test('§18.6 has(): 매니페스트에 없는 ID 는 false, 있는 ID 는 true', async () => {
    const assets = createAssets(MANIFEST, { loadImage: fakeLoader().loadImage });
    await assets.load();
    assert.equal(assets.has('coin_not_in_manifest'), false);
    assert.equal(assets.has('boss_the_house'), true);
  });

  test('§18.6 load(): 모든 로드가 실패해도 reject 하지 않는다 → {loaded 0, placeholders 4}', async () => {
    const assets = createAssets(MANIFEST, { loadImage: () => Promise.reject(new Error('decode')) });
    const res = await assets.load();
    assert.equal(count(res.loaded), 0);
    assert.equal(count(res.placeholders), 4);
    for (const a of MANIFEST.assets) assert.equal(assets.status(a.id), 'placeholder');
  });

  test('§0.5 createAssets/load 는 매니페스트 객체를 변경하지 않는다', async () => {
    await assertNotMutated(MANIFEST, (m) => createAssets(m, { loadImage: fakeLoader(['alien_slime_slot.png']).loadImage }).load());
  });

  test('§18.6 빈 매니페스트: load → {0,0}, 아무 ID 나 get 은 플레이스홀더, status "missing"', async () => {
    const assets = createAssets({ palette: [], assets: [] }, { loadImage: () => Promise.reject(new Error('x')) });
    const res = await assets.load();
    assert.equal(count(res.loaded), 0);
    assert.equal(count(res.placeholders), 0);
    assert.ok(assets.get('alien_whatever') != null);
    assert.equal(assets.status('alien_whatever'), 'missing');
  });

  test('§18.6 픽스처 매니페스트(fixtureRaw().assets_manifest) 전체: file 없음 → 모두 플레이스홀더, 요청 0', async () => {
    const man = fixtureRaw().assets_manifest;
    const L = fakeLoader();
    const assets = createAssets(man, { loadImage: L.loadImage });
    const res = await assets.load();
    assert.equal(L.calls.length, 0);
    assert.equal(count(res.placeholders), man.assets.length);
    assert.equal(assets.has('coin_body'), true);
    assert.ok(assets.get('coin_body') != null);
  });
});
