// FX70: 종족 패시브 → 시작 유물 통합(동작은 그대로). 종족 데이터엔 체력·주머니만, 효과는 전부 시작 유물이 가진다.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as V from '../../../src/shared/v2/index.js';
import { loadRawV2 } from '../../helpers/c1_v2.js';

const read = (p) => JSON.parse(readFileSync(new URL(`../../../${p}`, import.meta.url), 'utf8'));
const BEFORE = read('test/fixtures/fx70_before.json'); // 통합 전 데이터 스냅샷(tools/fx70_snapshot.mjs before)
const raw0 = loadRawV2();
raw0.tuning = read('data/v2/tuning.json'); // 실제 게임과 같은 BAL 튜닝 적용본
const C = V.createContent(raw0, { rules: 2 });
const SPECIES = ['SP_glim', 'SP_moog', 'SP_carapace', 'SP_zizi', 'SP_null', 'SP_echo'];
// 종족 데이터에 남아도 되는 키(효과를 담는 modifiers·triggers 는 없다)
const SPECIES_KEYS = ['id', 'name', 'subtitle', 'pitch', 'maxHp', 'relic', 'pouch', 'unlock', 'sprite', 'portrait', 'desc', 'flavor', 'lines', 'jobClasses'];

describe('FX70 ① 종족 데이터에 패시브 없음', () => {
  const raw = loadRawV2();
  test('species.json 은 허용 키만(modifiers·triggers 없음)', () => {
    for (const sp of raw.species.species) for (const k of Object.keys(sp)) assert.ok(SPECIES_KEYS.includes(k), `${sp.id}.${k}`);
  });
  test('tuning.patch 가 종족 modifiers/triggers 를 건드리지 않는다(maxHp·pouch 만)', () => {
    for (const p of read('data/v2/tuning.json').patch) {
      if (p.file !== 'species') continue;
      for (const path of Object.keys(p.set)) assert.ok(!/^(modifiers|triggers)/.test(path), `${p.id} ${path}`);
    }
  });
  test('합성된 콘텐츠의 종족에도 없다', () => {
    for (const id of SPECIES) {
      const sp = C.getSpecies(id);
      assert.equal(sp.modifiers, undefined, id);
      assert.equal(sp.triggers, undefined, id);
    }
  });
});

describe('FX70 ② 시작 유물 = 옛 종족 패시브 + 옛 유물 효과', () => {
  for (const id of SPECIES) {
    test(`${id}: 합산 수정자·트리거 순서·체력 동일`, () => {
      const run = V.createRun(C, { seed: 7, speciesId: id }).run;
      const b = BEFORE.data[id];
      assert.deepEqual(run.relics, b.relics);
      assert.equal(run.maxHp, b.maxHp);
      assert.deepEqual(C.modifiersFor({ speciesId: id, relics: run.relics }), b.modifiers);
      assert.deepEqual(run.modifiers, b.modifiers);
      const trig = run.relics.flatMap((r) => C.getRelic(r).triggers ?? []);
      assert.deepEqual(trig, b.triggers);
    });
  }
  test('시작 유물은 kind:starter 이고 종족 하나에만 묶인다', () => {
    for (const id of SPECIES) {
      const r = C.getRelic(C.getSpecies(id).relic);
      assert.equal(r.kind, 'starter');
      assert.equal(r.species, id);
    }
  });
});

describe('FX70 ③ 유물 문구가 모든 효과 수치를 말한다', () => {
  const WORDS = {
    SP_glim: ['10%p', '0.3', '축복 1'],
    SP_moog: ['1칸', '체력을 잃지', '열기 5', '체력 1 회복'],
    SP_carapace: ['가시 1', '40%', '방어 2'],
    SP_zizi: ['뽑기 +1', '연속 2', '피해 3', '3 이상', '뽑기 1', '턴당 1회'],
    SP_null: ['20%p', '+3', '식히기 1', '열기 +3', '첫 뒷면', '전부 뒷면'],
    SP_echo: ['복제', '축복 1'],
  };
  for (const id of SPECIES) {
    test(`${id} 문구`, () => {
      const t = C.getRelic(C.getSpecies(id).relic).text;
      for (const w of WORDS[id]) assert.ok(t.includes(w), `${id}: "${w}" 없음 — ${t}`);
      assert.ok(!/패시브|종족 특성/.test(t));
      assert.ok(!t.includes('\n'));
    });
  }
  test('FX71 장황한 두 문구 ≤50자, 종족 특색 낱말이 앞에', () => {
    const z = C.getRelic('REL_eel_coil').text;
    const n = C.getRelic('REL_void_pupil').text;
    assert.ok([...z].length <= 50, `지지 ${[...z].length}자`);
    assert.ok([...n].length <= 50, `눌 ${[...n].length}자`);
    assert.ok(z.startsWith('연속'));
    assert.ok(n.startsWith('뒷면'));
  });
  test('수정자 수치가 문구에 그대로 나온다(데이터 → 문구 가드)', () => {
    for (const id of SPECIES) {
      const r = C.getRelic(C.getSpecies(id).relic);
      const m = r.modifiers ?? {};
      const t = r.text;
      if (m.headsBonus) assert.ok(t.includes(`${Math.abs(m.headsBonus)}%p`), `${id} headsBonus`);
      if (m.multBonus) assert.ok(t.includes(String(m.multBonus / 100)), `${id} multBonus`);
      if (m.keepBlockPct) assert.ok(t.includes(`${m.keepBlockPct}%`), `${id} keepBlockPct`);
      if (m.tailsBonus) assert.ok(t.includes(`+${m.tailsBonus}`), `${id} tailsBonus`);
      if (m.drawPerTurn) assert.ok(t.includes(`뽑기 +${m.drawPerTurn}`), `${id} drawPerTurn`);
      if (m.safeHeat) assert.ok(t.includes(`${m.safeHeat}칸`), `${id} safeHeat`);
      if (m.bustDamagePct === 0) assert.ok(t.includes('체력을 잃지'), `${id} bustDamagePct`);
    }
  });
});

// 통합 전 로그와 줄 단위로 같은지 — 트리거 출처 id 는 종족 → 시작 유물로 맞춰 비교한다(snapshot 도구 norm).
describe('FX70 ④ 같은 시드 전투 이벤트 로그 동등(6종족 × 10시드)', () => {
  test('해시 일치', async () => {
    const { playBattleLogs } = await import('../../../tools/fx70_snapshot_lib.mjs');
    const now = playBattleLogs(C);
    for (const id of SPECIES) {
      for (const [i, row] of BEFORE.logs[id].entries()) {
        const got = now[id][i];
        assert.equal(got.outcome, row.outcome, `${id} seed ${row.seed} 결과`);
        assert.equal(got.hp, row.hp, `${id} seed ${row.seed} 체력`);
        assert.equal(got.n, row.n, `${id} seed ${row.seed} 이벤트 수`);
        assert.equal(got.sortedHash, row.sortedHash, `${id} seed ${row.seed} 이벤트(순서 무시)`);
        assert.equal(got.hash, row.hash, `${id} seed ${row.seed} 이벤트 순서`);
      }
    }
  });
});

describe('FX70 ⑤ 봉인·제거 경로가 시작 유물을 건드리지 않는다', () => {
  test('하우스 보스 봉인은 시작 유물을 고르지 않는다(다른 유물이 없으면 봉인 없음)', async () => {
    const { sealProbe } = await import('../../../tools/fx70_snapshot_lib.mjs');
    assert.deepEqual(sealProbe(C, 'none'), []);
    assert.deepEqual(sealProbe(C, 'REL_chill_stone'), ['REL_chill_stone']);
  });
  test('유물 잃기 효과(loseRelic) 선택지에 시작 유물이 없다', () => {
    const run = V.createRun(C, { seed: 9, speciesId: 'SP_echo' }).run;
    run.relics.push('REL_chill_stone');
    const ev = C.listRelics({ kind: 'starter' }).map((r) => r.id);
    assert.equal(ev.length, 6);
    const opts = run.relics.filter((id) => C.getRelic(id).kind !== 'starter');
    assert.deepEqual(opts, ['REL_chill_stone']);
  });
  test('보상의 유물 해제(release)·상점 제거는 저주 유물만 대상이다(소스 가드)', () => {
    const src = readFileSync(new URL('../../../src/shared/v2/run.js', import.meta.url), 'utf8');
    assert.ok(src.includes("content.relicRarity(action.relicId) !== 'curse'"), '상점 제거는 저주 유물만');
    assert.ok(/held = r\.relics\.filter\(\(id\) => content\.relicRarity\(id\) === 'curse'\)/.test(src), '해제 목록은 저주 유물만');
  });
});

describe('FX70 ⑦ 옛 세이브 이중 적용 없음', () => {
  test('옛 수정자(종족 패시브가 이미 합산된 값)를 가진 세이브를 읽어도 합계가 같다', () => {
    for (const id of SPECIES) {
      const run = V.createRun(C, { seed: 11, speciesId: id }).run;
      const old = structuredClone(run);
      old.modifiers = structuredClone(BEFORE.data[id].modifiers); // 옛 세이브: 합산 저장
      const r = V.restoreRun(C, JSON.stringify(old));
      assert.deepEqual(r.modifiers, BEFORE.data[id].modifiers, id);
    }
  });
  test('전투 중 저장의 once/turn 카운터 키가 새 소유자(시작 유물)·번호로 옮겨진다', () => {
    const snap = { battle: { modifiers: {}, x: { trigOnce: { 's:SP_echo#0': true, 'r:REL_x#0': true }, trigTurn: { 's:SP_zizi#0': 1, 's:SP_null#0': 1 } } } };
    const out = V.migrateRunSnapshot(C, snap);
    assert.deepEqual(out.battle.x.trigOnce, { 'r:REL_twin_bell#1': true, 'r:REL_x#0': true });
    assert.deepEqual(out.battle.x.trigTurn, { 'r:REL_eel_coil#1': 1, 'r:REL_void_pupil#1': 1 });
    // 옮긴 번호가 실제 트리거와 맞는다: 에코 #1 = 전투당 1회 복제, 지지·눌 #1 = 턴당 1회
    assert.equal(C.getRelic('REL_twin_bell').triggers[1].once, true);
    assert.equal(C.getRelic('REL_eel_coil').triggers[1].oncePerTurn, true);
    assert.equal(C.getRelic('REL_void_pupil').triggers[1].perTurn, 1);
    assert.equal(C.getRelic('REL_twin_bell').triggers[2].on, 'cloned');
  });
});
