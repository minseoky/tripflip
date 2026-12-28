// D2: 코인 풀 확장(F4 설계, docs/COIN_POOL_V2.md) 데이터 불변식 — data/v2 가 정본이다.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { faceTextPlain, faceLines } from '../../../src/shared/v2/migrate.js';
import { RETIRED_TERMS } from '../../../src/shared/v2/keywords.js';
import { OPS, STATUS_KEYS, TAGS } from '../../../src/shared/v2/constants.js';
import { structureDup } from '../../../tools/lib/coin_sig.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const rd = (...p) => JSON.parse(fs.readFileSync(path.join(ROOT, ...p), 'utf8'));
const COINS = rd('data/v2/coins.json').coins;
const SPECIES = rd('data/v2/species.json').species;
const RELICS = rd('data/v2/relics.json').relics;
const SPEC = rd('data/v2/coin_pool_spec.json');
// D3(CURSE_V2): 저주 18 + 지원 10 은 curse_spec.json 이 정본이라 F4 spec(coin_pool_spec.json) 대조에서 따로 뺀다.
const CURSE_SPEC = rd('data/v2/curse_spec.json');
// D4(F6 JOB_COINS_V2): 신규 직업 코인 9 도 job_spec.json 이 정본 — 같은 방식으로 F4 대조에서 뺀다. 시작 주머니 교체 3건도 job_spec.pouches 우선.
const JOB_SPEC = rd('data/v2/job_spec.json');
const D3_IDS = new Set([...CURSE_SPEC.curses, ...CURSE_SPEC.supportCoins, ...JOB_SPEC.newCoins].map((c) => c.id));
const MANIFEST = rd('data/assets_manifest.json');
const byId = new Map(COINS.map((c) => [c.id, c]));
const NAMES = Object.fromEntries(COINS.map((c) => [c.id, c.name]));
const RARITY = { BAS: 'basic', CUR: 'curse', COM: 'common', UNC: 'uncommon', RAR: 'rare', GLM: null, MOG: null, CAR: null, ZIZ: null, NUL: null, ECH: null };
const SPECIES_PREFIX = { GLM: 'SP_glim', MOG: 'SP_moog', CAR: 'SP_carapace', ZIZ: 'SP_zizi', NUL: 'SP_null', ECH: 'SP_echo' };
const retiredIn = (text) => RETIRED_TERMS.filter((w) => new RegExp(`(^|[^가-힣])${w}($|[^가-힣]|[은는이가을를의도만과와로으])`).test(String(text)));

function walk(effects, fn) {
  for (const e of effects || []) {
    if (!e || typeof e !== 'object') continue;
    fn(e);
    walk(e.then, fn);
    walk(e.else, fn);
    walk(e.effects, fn);
  }
}

describe('코인 풀 v2 — 스키마 불변식', () => {
  test('코인 수 ≥ 150, spec 과 일치, ID 중복 없음', () => {
    assert.ok(COINS.length >= 150, `코인 ${COINS.length}`);
    assert.equal(new Set(COINS.map((c) => c.id)).size, COINS.length);
    assert.deepEqual(COINS.filter((c) => !D3_IDS.has(c.id)).map((c) => c.id), SPEC.coins.filter((c) => !D3_IDS.has(c.id)).map((c) => c.id));
    for (const id of D3_IDS) assert.ok(byId.has(id), `D3 코인 ${id}`);
    for (const id of Object.keys(SPEC.retired)) assert.ok(!byId.has(id), `폐기 코인 ${id} 가 남아 있다`);
  });

  test('ID 접두 ↔ 등급·종족, 필수 필드, 확률·잭팟 범위', () => {
    for (const c of COINS) {
      const pre = c.id.split('_')[0];
      assert.ok(pre in RARITY, `${c.id}: 알 수 없는 접두`);
      if (SPECIES_PREFIX[pre]) {
        assert.equal(c.species, SPECIES_PREFIX[pre], `${c.id} 종족`);
        assert.ok(['common', 'uncommon', 'rare'].includes(c.rarity), `${c.id} 등급 ${c.rarity}`);
      } else {
        assert.equal(c.species, null, `${c.id} 은 공통 코인`);
        assert.equal(c.rarity, RARITY[pre], `${c.id} 등급`);
      }
      assert.ok(typeof c.name === 'string' && c.name.length >= 1 && c.name.length <= 10, `${c.id} 이름 ${c.name}`);
      assert.ok(c.flavor === undefined || (typeof c.flavor === 'string' && c.flavor.length > 8), `${c.id} 플레이버`); // TXT1c: flavor 는 선택 필드(없는 코인은 플레이버 줄을 그리지 않는다)
      assert.ok(Number.isInteger(c.heads) && c.heads >= 20 && c.heads <= 80, `${c.id} heads ${c.heads}`);
      assert.ok(Number.isInteger(c.jackpot) && c.jackpot >= 0 && c.jackpot <= 50, `${c.id} jackpot ${c.jackpot}`);
      assert.ok(['gamble', 'safe', 'prep'].includes(c.type), `${c.id} type`);
      assert.ok(Array.isArray(c.tags) && c.tags.length >= 1 && c.tags.every((t) => TAGS.includes(t)), `${c.id} tags ${c.tags}`);
      assert.equal(c.art, `coin_${c.id.toLowerCase()}`, `${c.id} art`);
    }
  });

  test('면: 열기 정수 0..3, op·상태 유효, 텍스트 = faceTextPlain(한 줄·24자 이내·폐기어 없음), 강화면 동일 규칙', () => {
    for (const c of COINS) {
      for (const f of ['H', 'T']) {
        const faces = [[`${c.id}.${f}`, c.faces[f]]];
        if (c.up && c.up[f]) faces.push([`${c.id}.up.${f}`, { ...c.faces[f], ...c.up[f] }]);
        for (const [where, face] of faces) {
          assert.ok(Number.isInteger(face.heat) && face.heat >= 0 && face.heat <= 3, `${where} 열기 ${face.heat}`);
          assert.equal(face.text, faceTextPlain(face, { names: NAMES, curse: c.curse ?? null }), `${where} 텍스트가 faceTextPlain 와 다르다`);
          assert.ok(!/[\n\r]/.test(face.text) && faceLines(face.text).every((l) => [...l].length <= 24), `${where} 줄 길이(조건 ▶ 는 두 줄, 줄마다 24자): ${face.text}`);
          assert.deepEqual(retiredIn(face.text), [], `${where} 폐기어: ${face.text}`);
          walk([...(face.instant || []), ...(face.payout || [])], (e) => {
            assert.ok(e.op in OPS, `${where} op ${e.op}`);
            if (e.op === 'apply') assert.ok(STATUS_KEYS.includes(e.status), `${where} 상태 ${e.status}`);
            if (typeof e.n === 'number') assert.ok(Number.isInteger(e.n), `${where} 정수 아닌 n`);
          });
        }
      }
    }
  });

  test('새 코인의 이름·플레이버에 폐기어 없음(v1 에도 있던 코인의 옛 플레이버는 제외)', () => {
    const v1 = new Set(rd('data/coins.json').coins.map((c) => c.id));
    for (const c of COINS.filter((x) => !v1.has(x.id))) assert.deepEqual(retiredIn(`${c.name} ${c.flavor}`), [], c.id);
  });

  test('addCoin 이 가리키는 코인은 존재한다', () => {
    for (const c of COINS) {
      for (const f of ['H', 'T']) {
        for (const face of [c.faces[f], c.up && c.up[f]]) {
          if (face) walk([...(face.instant || []), ...(face.payout || [])], (e) => { if (e.op === 'addCoin') assert.ok(byId.has(e.coin), `${c.id} addCoin ${e.coin}`); });
        }
      }
    }
  });
});

describe('코인 풀 v2 — 종족·시작 주머니', () => {
  test('종족 전용 코인 ≥ 12, 종족당 희귀도 분포', () => {
    for (const s of SPECIES) {
      const own = COINS.filter((c) => c.species === s.id);
      assert.ok(own.length >= 12, `${s.id} 전용 ${own.length}`);
      assert.ok(own.some((c) => c.rarity === 'rare'), `${s.id} 희귀 없음`);
    }
  });

  test('시작 주머니: 10장, 공통은 네온 잽·껍질 방패뿐(행운 페니 없음), 나머지는 자기 종족 코인', () => {
    assert.equal(SPECIES.length, 6);
    for (const s of SPECIES) {
      const total = s.pouch.reduce((a, p) => a + p.count, 0);
      assert.equal(total, 10, `${s.id} 합 ${total}`);
      for (const p of s.pouch) {
        const c = byId.get(p.id);
        assert.ok(c, `${s.id} 주머니의 ${p.id} 가 없다`);
        assert.notEqual(p.id, 'BAS_penny', `${s.id} 에 행운 페니`);
        if (c.species === null) assert.ok(['BAS_jab', 'BAS_shell'].includes(p.id), `${s.id} 에 공통 코인 ${p.id}`);
        else assert.equal(c.species, s.id, `${s.id} 에 남의 종족 코인 ${p.id}`);
        assert.ok(c.rarity === 'basic' || c.rarity === 'common', `${s.id} 시작 ${p.id} 등급 ${c.rarity}`);
      }
      assert.equal(s.pouch.filter((p) => p.id === 'BAS_jab').reduce((a, p) => a + p.count, 0), 2);
      assert.equal(s.pouch.filter((p) => p.id === 'BAS_shell').reduce((a, p) => a + p.count, 0), 2);
      assert.equal(s.pouch.filter((p) => byId.get(p.id).species === s.id).reduce((a, p) => a + p.count, 0), 6);
    }
  });

  test('species.json 의 pouch = job_spec.pouches(F6 교체 3건 반영; 나머지는 F4 spec 과 같다)', () => {
    for (const s of SPECIES) assert.deepEqual(s.pouch, JOB_SPEC.pouches[s.id], s.id);
    const changed = JOB_SPEC.pouchChanges.map((c) => c.species);
    for (const s of SPECIES) if (!changed.includes(s.id)) assert.deepEqual(s.pouch, SPEC.pouches[s.id], s.id);
  });

  test('tuning.json patch 대상이 실제 존재한다', () => {
    const t = rd('data/v2/tuning.json');
    const files = { coins: COINS, species: SPECIES, relics: RELICS };
    for (const p of t.patch || []) {
      assert.ok(files[p.file], `patch 파일 ${p.file}`);
      assert.ok(files[p.file].some((x) => x.id === p.id), `patch ${p.file}/${p.id} 없음`);
    }
  });

  test('종족 desc·pitch 에 폐기어·삭제된 시작 코인 언급 없음', () => {
    for (const s of SPECIES) {
      assert.deepEqual(retiredIn(`${s.pitch} ${s.desc}`), [], s.id);
      assert.ok(!/페니/.test(`${s.pitch} ${s.desc}`), s.id);
    }
  });
});

describe('코인 풀 v2 — 참조 무결성·구조 중복', () => {
  test('data/v2 어디서든 코인 ID 로 보이는 문자열은 실재한다(폐기 코인 참조 0)', () => {
    const re = /^(BAS|COM|UNC|RAR|CUR|GLM|MOG|CAR|ZIZ|NUL|ECH)_[a-z0-9_]+$/;
    const bad = [];
    const scan = (x, where) => {
      if (typeof x === 'string') { if (re.test(x) && !byId.has(x)) bad.push(`${where}: ${x}`); }
      else if (Array.isArray(x)) x.forEach((v, i) => scan(v, `${where}[${i}]`));
      else if (x && typeof x === 'object') for (const [k, v] of Object.entries(x)) scan(v, `${where}.${k}`);
    };
    for (const f of ['species', 'relics', 'items', 'enemies', 'bosses', 'events', 'acts', 'achievements']) scan(rd('data/v2', `${f}.json`), f);
    assert.deepEqual(bad, []);
  });

  test('유물: spec 의 12개가 모두 있고 ID 중복 없음, 코인 ID 참조 유효', () => {
    assert.equal(new Set(RELICS.map((r) => r.id)).size, RELICS.length);
    for (const r of SPEC.relics) {
      const got = RELICS.find((x) => x.id === r.id);
      assert.ok(got, r.id);
      const { rarity: _rarity, ...rest } = got; // CURSE_V2(D3): 모든 유물에 rarity 가 붙는다 — F4 spec 비교에서는 제외
      assert.deepEqual(rest, r);
      assert.deepEqual(retiredIn(`${got.name} ${got.text} ${got.flavor}`), [], r.id);
    }
    for (const [id, m] of Object.entries(SPEC.relicMeta)) for (const l of m.links || []) assert.ok(byId.has(l), `${id} link ${l}`);
  });

  test('구조 중복률 ≤ 10% (같은 구조 시그니처의 두 번째 이후 코인 비율)', () => {
    const d = structureDup(COINS);
    assert.ok(d.excessPct <= 10, `중복률 ${d.excessPct.toFixed(1)}% ${JSON.stringify(d.groups)}`);
  });

  test('assets_manifest 에 모든 코인의 앞/뒤 엠블럼 항목이 있다', () => {
    const ids = new Set((MANIFEST.assets || MANIFEST).map((a) => a.id));
    for (const c of COINS) for (const f of ['h', 't']) assert.ok(ids.has(`coin_${c.id.toLowerCase()}_${f}`), `${c.id}_${f}`);
  });

  test('spec 통계와 실제 데이터 일치(등급·유형·종족 수)', () => {
    const count = (key) => COINS.reduce((m, c) => ({ ...m, [c[key] ?? 'none']: (m[c[key] ?? 'none'] || 0) + 1 }), {});
    const rest = (list) => list.filter((c) => !D3_IDS.has(c.id));
    const countOf = (list, key) => list.reduce((m, c) => ({ ...m, [c[key] ?? 'none']: (m[c[key] ?? 'none'] || 0) + 1 }), {});
    assert.deepEqual(countOf(rest(COINS), 'rarity'), countOf(rest(SPEC.coins), 'rarity'));
    assert.deepEqual(countOf(rest(COINS), 'type'), countOf(rest(SPEC.coins), 'type'));
    assert.ok(count('rarity').curse === 18 && SPEC.stats.byRarity.curse === 4);
  });
});
