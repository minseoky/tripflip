// 실제 콘텐츠(data/*.json) 테스트 — 계약 §19.1-6, DATA_SCHEMA §12, GDD §7·§8.
// A부: JSON 만으로 하는 순수 데이터 검사(content.js 없이도 실행·통과해야 한다).
// B부: content.js 를 동적 import 해서 validateContent/createContent 로 확인(구현 전에는 실패해도 정상 — TDD).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  ID_RE, ASSET_ID_RE, PATTERN_RE, TAGS, RARITIES, SPECIES_IDS, SPECIES_PREFIX, COIN_PREFIX_RARITY, STATUS_KEYS, TARGETS,
  RELIC_KINDS, AI_TYPES, OPS, TRIGGER_EVENTS, MODIFIER_KEYS, RUN_STATS, ACCOUNT_STATS, CUSTOM_CONDS, ROW_TEMPLATES,
  ENEMY_KINDS, ENEMY_SIZES, DEFAULT_CONSTANTS, SCALE_SOURCES, COND_EXTRA_VARS, AI_COND_VARS, COND_OPS,
} from '../../src/shared/constants.js';
import { hasRealContent, loadRealRaw } from '../helpers/index.js';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const HAS = hasRealContent();
const SKIP = { skip: !HAS && 'data/*.json 없음' };
const MANIFEST_PATH = `${ROOT}data/assets_manifest.json`;
const HAS_MANIFEST = existsSync(MANIFEST_PATH);
const MANIFEST_SKIP = { skip: (!HAS || !HAS_MANIFEST) && 'data/assets_manifest.json 없음(에셋 작업 후 실행)' };

const raw = HAS ? loadRealRaw() : null;
const coins = HAS ? raw.coins.coins : [];
const species = HAS ? raw.species.species : [];
const relics = HAS ? raw.relics.relics : [];
const items = HAS ? raw.items.items : [];
const enemies = HAS ? raw.enemies.enemies : [];
const encounters = HAS ? raw.enemies.encounters : {};
const bosses = HAS ? raw.bosses.bosses : [];
const events = HAS ? raw.events.events : [];
const acts = HAS ? raw.acts.acts : [];
const doses = HAS ? raw.acts.doses : [];
const achievements = HAS && raw.achievements ? raw.achievements.achievements : [];

const coinById = new Map(coins.map((c) => [c.id, c]));
const relicById = new Map(relics.map((r) => [r.id, r]));
const itemIds = new Set(items.map((i) => i.id));
const enemyById = new Map([...enemies, ...bosses].map((e) => [e.id, e]));
const achIds = new Set(achievements.map((a) => a.id));
const speciesIds = new Set(species.map((s) => s.id));
const prefixOf = (id) => id.slice(0, id.indexOf('_'));
const slugOf = (id) => id.slice(id.indexOf('_') + 1).toLowerCase();
const partyMembers = new Set(bosses.flatMap((b) => b.party ?? []));
const bossReps = bosses.filter((b) => !partyMembers.has(b.id));
// 변형 정예(예: EL_choir_master_b) = 다른 정예와 art 를 공유하는 항목. GDD 의 "정예 12" 에 세지 않는다.
const eliteEntries = enemies.filter((e) => e.kind === 'elite');
const eliteBase = eliteEntries.filter((e) => !eliteEntries.some((o) => o !== e && o.art === e.art && e.id.startsWith(`${o.id}_`)));

// ---- DSL 순회 도우미: 모든 효과를 (effect, where) 로 방문 ----
function* walkEffects(list, where) {
  for (const e of list ?? []) {
    yield [e, where];
    if (e.op === 'if') {
      yield* walkEffects(e.then, where);
      yield* walkEffects(e.else, where);
    }
    if (e.op === 'repeat') yield* walkEffects(e.effects, where);
    if (e.op === 'vision') for (const t of e.triggers ?? []) yield* walkEffects(t.effects, { ...where, vision: true });
  }
}
function* walkTriggers(owner, list, where) {
  for (const t of list ?? []) yield [t, owner, where];
}
function* allEffects() {
  for (const c of coins) {
    for (const f of ['H', 'T', 'E']) {
      for (const src of [c.faces[f], c.up?.[f]]) {
        if (!src) continue;
        yield* walkEffects(src.instant, { file: 'coins', id: c.id, stage: 'I' });
        yield* walkEffects(src.payout, { file: 'coins', id: c.id, stage: 'P' });
      }
    }
  }
  for (const s of species) for (const t of s.triggers ?? []) yield* walkEffects(t.effects, { file: 'species', id: s.id, stage: 'T' });
  for (const r of relics) {
    for (const t of r.triggers ?? []) yield* walkEffects(t.effects, { file: 'relics', id: r.id, stage: 'T', on: t.on });
    if (r.manual) yield* walkEffects(r.manual.effects, { file: 'relics', id: r.id, stage: 'M' });
  }
  for (const i of items) yield* walkEffects(i.effects, { file: 'items', id: i.id, stage: 'ITEM' });
  for (const e of [...enemies, ...bosses]) {
    for (const m of Object.values(e.moves ?? {})) yield* walkEffects(m.effects, { file: 'enemies', id: e.id, stage: 'B' });
    for (const t of e.triggers ?? []) yield* walkEffects(t.effects, { file: 'enemies', id: e.id, stage: 'T' });
    for (const p of e.ai?.type === 'phased' ? e.ai.phases : e.ai?.fallback?.type === 'phased' ? e.ai.fallback.phases : []) {
      yield* walkEffects(p.onEnter, { file: 'enemies', id: e.id, stage: 'B' });
    }
  }
  for (const ev of events) {
    for (const ch of ev.choices) {
      yield* walkEffects(ch.effects, { file: 'events', id: ev.id, stage: 'R' });
      if (ch.chance) {
        yield* walkEffects(ch.chance.effects, { file: 'events', id: ev.id, stage: 'R' });
        yield* walkEffects(ch.chance.else, { file: 'events', id: ev.id, stage: 'R' });
      }
    }
  }
}
function* allTriggers() {
  for (const s of species) yield* walkTriggers('s', s.triggers, { file: 'species', id: s.id });
  for (const r of relics) yield* walkTriggers('r', r.triggers, { file: 'relics', id: r.id });
  for (const e of [...enemies, ...bosses]) yield* walkTriggers('e', e.triggers, { file: 'enemies', id: e.id });
  for (const [eff, where] of allEffects()) if (eff.op === 'vision') yield* walkTriggers('v', eff.triggers, where);
}
function* allConds() {
  const walkCond = function* (c, where) {
    if (!c) return;
    yield [c, where];
    for (const k of ['all', 'any']) for (const x of c[k] ?? []) yield* walkCond(x, where);
    if (c.not) yield* walkCond(c.not, where);
  };
  for (const [e, where] of allEffects()) if (e.op === 'if') yield* walkCond(e.cond, where);
  for (const ev of events) for (const ch of ev.choices) if (ch.require) yield* walkCond(ch.require, { file: 'events', id: ev.id });
  const walkAi = function* (ai, where) {
    if (!ai) return;
    for (const r of ai.rules ?? []) yield* walkCond(r.when, { ...where, ai: true });
    for (const p of ai.phases ?? []) {
      yield* walkCond(p.until, { ...where, ai: true });
      yield* walkAi(p.ai, where);
    }
    yield* walkAi(ai.fallback, where);
  };
  for (const e of [...enemies, ...bosses]) yield* walkAi(e.ai, { file: 'enemies', id: e.id });
}
const fmt = (bad) => JSON.stringify(bad.slice(0, 10));

// =========================================================================================
// A부 — 순수 데이터 검사
// =========================================================================================

test('계약 §19.1-6 실제 콘텐츠: 필수 8파일 + achievements 존재', SKIP, () => {
  for (const k of ['coins', 'species', 'relics', 'items', 'enemies', 'bosses', 'events', 'acts', 'achievements', 'constants']) {
    assert.ok(raw[k], `data/${k}.json`);
  }
});

test('GDD §7.0 수량: 코인 90·종족 6·유물 60·소모품 15·이벤트 25·업적 30', SKIP, () => {
  assert.equal(coins.length, 90);
  assert.equal(species.length, 6);
  assert.equal(relics.length, 60);
  assert.equal(items.length, 15);
  assert.equal(events.length, 25);
  assert.equal(achievements.length, 30);
});

test('GDD §7.9·§7.10 수량: 일반 적 30(막당 10)·정예 12(변형 제외)', SKIP, () => {
  const normal = enemies.filter((e) => e.kind === 'normal');
  assert.equal(normal.length, 30);
  for (const act of [1, 2, 3]) assert.equal(normal.filter((e) => e.act === act).length, 10, `${act}막 일반 적`);
  assert.equal(eliteBase.length, 12, eliteBase.map((e) => e.id).join(','));
  assert.equal(enemies.filter((e) => e.kind === 'boss').length, 0, 'enemies.json 에 보스 없음');
});

test('GDD §7.11 수량: 보스 7 (다개체 보스의 개체 항목은 대표의 party 로만 등장)', SKIP, () => {
  assert.equal(bossReps.length, 7, bossReps.map((b) => b.id).join(','));
  const encBosses = Object.values(encounters).flatMap((a) => a.boss);
  assert.deepEqual([...new Set(encBosses)].sort(), bossReps.map((b) => b.id).sort());
  for (const b of bosses) assert.equal(b.kind, 'boss', b.id);
});

test('GDD §7.0 코인 희귀도 분포: 기본 3·저주 2·종족 24(common)·일반 28·희귀 22·전설 11', SKIP, () => {
  const count = (pred) => coins.filter(pred).length;
  assert.equal(count((c) => c.rarity === 'basic'), 3);
  assert.equal(count((c) => c.rarity === 'curse'), 2);
  assert.equal(count((c) => c.species !== null), 24);
  assert.equal(count((c) => c.species !== null && c.rarity === 'common'), 24, '종족 코인은 전부 common');
  assert.equal(count((c) => c.species === null && c.rarity === 'common'), 28);
  assert.equal(count((c) => c.species === null && c.rarity === 'uncommon'), 22);
  assert.equal(count((c) => c.species === null && c.rarity === 'rare'), 11);
  for (const sp of SPECIES_IDS) assert.equal(count((c) => c.species === sp), 4, sp);
});

test('GDD §6.4 보상 풀 크기: 공용 61(일반 28·희귀 22·전설 11), 해금 전 전설 6', SKIP, () => {
  const pool = coins.filter((c) => c.species === null && ['common', 'uncommon', 'rare'].includes(c.rarity));
  assert.equal(pool.length, 61);
  const lockedRare = pool.filter((c) => c.rarity === 'rare' && c.unlock?.ach).map((c) => c.id).sort();
  assert.deepEqual(lockedRare, ['RAR_dealer_glove', 'RAR_golden_edge', 'RAR_house_key', 'RAR_overdose', 'RAR_singularity']);
  assert.equal(pool.filter((c) => c.rarity === 'rare' && !c.unlock).length, 6);
});

test('GDD §7.0 유물 분포: 시작 6(종족당 1)·일반 38·보스 12·이벤트 4', SKIP, () => {
  const kinds = (k) => relics.filter((r) => r.kind === k);
  assert.equal(kinds('starter').length, 6);
  assert.equal(kinds('common').length, 38);
  assert.equal(kinds('boss').length, 12);
  assert.equal(kinds('event').length, 4);
  assert.deepEqual(kinds('starter').map((r) => r.species).sort(), [...SPECIES_IDS].sort());
});

test('DATA_SCHEMA §12-1 ID: 정규식·파일 내 유일·enemies∪bosses 유일', SKIP, () => {
  const files = { coins, species, relics, items, events, achievements, acts, enemies: [...enemies, ...bosses] };
  for (const [file, list] of Object.entries(files)) {
    const ids = list.map((x) => x.id);
    const bad = ids.filter((id) => !ID_RE.test(id));
    assert.deepEqual(bad, [], `${file} BAD_ID_FORMAT`);
    const dup = ids.filter((id, i) => ids.indexOf(id) !== i);
    assert.deepEqual(dup, [], `${file} DUPLICATE_ID`);
  }
});

test('DATA_SCHEMA §0·§12-1 접두: 파일별 접두, 코인 접두 ↔ rarity/species, 적 접두 ↔ kind', SKIP, () => {
  const bad = [];
  for (const c of coins) {
    const p = prefixOf(c.id);
    if (COIN_PREFIX_RARITY[p]) { if (c.rarity !== COIN_PREFIX_RARITY[p] || c.species !== null) bad.push(c.id); } else if (SPECIES_PREFIX[p]) {
      if (c.species !== SPECIES_PREFIX[p]) bad.push(c.id);
    } else bad.push(c.id);
  }
  for (const s of species) if (prefixOf(s.id) !== 'SP') bad.push(s.id);
  for (const r of relics) if (prefixOf(r.id) !== 'REL') bad.push(r.id);
  for (const i of items) if (prefixOf(i.id) !== 'ITM') bad.push(i.id);
  for (const e of events) if (prefixOf(e.id) !== 'EV') bad.push(e.id);
  for (const a of achievements) if (prefixOf(a.id) !== 'ACH') bad.push(a.id);
  for (const a of acts) if (prefixOf(a.id) !== 'ACT') bad.push(a.id);
  const kindPrefix = { normal: 'EN', elite: 'EL', boss: 'BOSS' };
  for (const e of [...enemies, ...bosses]) if (prefixOf(e.id) !== kindPrefix[e.kind]) bad.push(e.id);
  assert.deepEqual(bad, []);
});

test('계약 §2 종족: species.json 순서 = SPECIES_IDS, 처음 해금 4종(unlock.ach 없음)', SKIP, () => {
  assert.deepEqual(species.map((s) => s.id), [...SPECIES_IDS]);
  assert.deepEqual(species.filter((s) => !s.unlock?.ach).map((s) => s.id), ['SP_glim', 'SP_moog', 'SP_carapace', 'SP_zizi']);
  assert.equal(species.find((s) => s.id === 'SP_null').unlock.ach, 'ACH_act3');
  assert.equal(species.find((s) => s.id === 'SP_echo').unlock.ach, 'ACH_house_down');
});

test('DATA_SCHEMA §12-3 종족: maxHp 50~100, 시작 유물 starter·species 일치', SKIP, () => {
  for (const s of species) {
    assert.ok(Number.isInteger(s.maxHp) && s.maxHp >= 50 && s.maxHp <= 100, s.id);
    const r = relicById.get(s.relic);
    assert.ok(r, `${s.id} 시작 유물 ${s.relic} 없음`);
    assert.equal(r.kind, 'starter', s.id);
    assert.equal(r.species, s.id, s.id);
  }
});

test('GDD §7.1 시작 주머니: 합 10 = 잽×3·방패×2·페니×1 + 자기 종족 코인 4종×1', SKIP, () => {
  for (const s of species) {
    const total = s.pouch.reduce((n, p) => n + p.count, 0);
    assert.equal(total, 10, s.id);
    const get = (id) => s.pouch.find((p) => p.id === id)?.count ?? 0;
    assert.equal(get('BAS_jab'), 3, s.id);
    assert.equal(get('BAS_shell'), 2, s.id);
    assert.equal(get('BAS_penny'), 1, s.id);
    const own = s.pouch.filter((p) => !p.id.startsWith('BAS_'));
    assert.equal(own.length, 4, s.id);
    for (const p of own) {
      assert.equal(p.count, 1, p.id);
      assert.equal(coinById.get(p.id)?.species, s.id, `${s.id}: ${p.id} 은 자기 종족 코인이 아니다(POUCH_COIN)`);
    }
    // 종족 코인 4종 전부가 시작 주머니에 있다
    assert.deepEqual(own.map((p) => p.id).sort(), coins.filter((c) => c.species === s.id).map((c) => c.id).sort());
  }
});

test('DATA_SCHEMA §4·§12-2 코인 필드 범위: heads 20~80, edge 0~50, trip 0~3, cost 0~3, tags 1~3', SKIP, () => {
  const bad = [];
  for (const c of coins) {
    if (!Number.isInteger(c.heads) || c.heads < 20 || c.heads > 80) bad.push([c.id, 'heads', c.heads]);
    if (['basic', 'curse'].includes(c.rarity) && c.heads !== 50) bad.push([c.id, 'heads(기본·저주 50)', c.heads]);
    const edge = c.edge ?? 2;
    if (!Number.isInteger(edge) || edge < 0 || edge > 50) bad.push([c.id, 'edge', edge]);
    const trip = c.trip ?? 1;
    if (!Number.isInteger(trip) || trip < 0 || trip > 3) bad.push([c.id, 'trip', trip]);
    if (!Number.isInteger(c.cost) || c.cost < 0 || c.cost > 3) bad.push([c.id, 'cost', c.cost]);
    if (!Array.isArray(c.tags) || c.tags.length < 1 || c.tags.length > 3 || c.tags.some((t) => !TAGS.includes(t))) bad.push([c.id, 'tags']);
    if (new Set(c.tags).size !== c.tags.length) bad.push([c.id, 'tags 중복']);
    if (!RARITIES.includes(c.rarity)) bad.push([c.id, 'rarity']);
  }
  assert.deepEqual(bad, [], fmt(bad));
});

test('DATA_SCHEMA §12-2 코인 면: H·T 필수·text 필수, up 은 면별 1단계·허용 키만, 저주는 up 없음·species null', SKIP, () => {
  const bad = [];
  for (const c of coins) {
    for (const f of ['H', 'T']) if (!c.faces?.[f] || typeof c.faces[f].text !== 'string') bad.push([c.id, `faces.${f}`]);
    if (c.faces.E && typeof c.faces.E.text !== 'string') bad.push([c.id, 'faces.E.text']);
    for (const f of Object.keys(c.faces)) if (!['H', 'T', 'E'].includes(f)) bad.push([c.id, `faces.${f}`]);
    if (c.up) {
      for (const k of Object.keys(c.up)) if (!['H', 'T', 'E', 'cost', 'heads', 'edge'].includes(k)) bad.push([c.id, `up.${k}`]);
      for (const f of ['H', 'T', 'E']) {
        if (!c.up[f]) continue;
        for (const k of Object.keys(c.up[f])) if (!['instant', 'payout', 'text'].includes(k)) bad.push([c.id, `up.${f}.${k}`]);
      }
      if (c.up.E && !c.faces.E) bad.push([c.id, 'up.E 인데 faces.E 없음']);
    }
    if (c.rarity === 'curse' && (c.up || c.species !== null)) bad.push([c.id, 'CURSE_UP']);
    if (c.rarity !== 'curse' && (!c.up?.H || !c.up?.T)) bad.push([c.id, '강화 정의 없음']);
  }
  assert.deepEqual(bad, [], fmt(bad));
});

test('GDD §7 가장자리 전용 E 면 39개(C1 §3-6), retain·vanish 는 불리언', SKIP, () => {
  assert.equal(coins.filter((c) => c.faces.E).length, 39);
  for (const c of coins) {
    for (const k of ['retain', 'vanish']) if (k in c) assert.equal(typeof c[k], 'boolean', `${c.id}.${k}`);
  }
});

test('DATA_SCHEMA §12-4 유물: kind 열거, starter 는 species 필수, 그 외는 species 없음', SKIP, () => {
  for (const r of relics) {
    assert.ok(RELIC_KINDS.includes(r.kind), r.id);
    if (r.kind === 'starter') assert.ok(speciesIds.has(r.species), r.id);
    else assert.equal(r.species ?? null, null, r.id);
    if (r.manual) {
      assert.ok(Number.isInteger(r.manual.perCombat) && r.manual.perCombat >= 1, r.id);
      assert.equal(typeof r.manual.label, 'string', r.id);
    }
  }
});

test('DATA_SCHEMA §12-4 LUCK_RULE: 단일 유물 |modifiers.luckBase| ≤ 15', SKIP, () => {
  const bad = relics.filter((r) => Math.abs(r.modifiers?.luckBase ?? 0) > 15).map((r) => r.id);
  assert.deepEqual(bad, []);
});

test('DATA_SCHEMA §12-5 소모품: price 40~60 정수, effects 비어 있지 않음', SKIP, () => {
  for (const i of items) {
    assert.ok(Number.isInteger(i.price) && i.price >= 40 && i.price <= 60, i.id);
    assert.ok(Array.isArray(i.effects) && i.effects.length > 0, i.id);
    if ('target' in i) assert.ok(['none', 'tableCoin'].includes(i.target), i.id);
  }
});

test('DATA_SCHEMA §7 적: kind·size 열거, hp 양의 정수, act 0~4, immune 은 상태 키', SKIP, () => {
  for (const e of [...enemies, ...bosses]) {
    assert.ok(ENEMY_KINDS.includes(e.kind), e.id);
    assert.ok(ENEMY_SIZES.includes(e.size), e.id);
    assert.ok(Number.isInteger(e.hp) && e.hp > 0, e.id);
    assert.ok([0, 1, 2, 3, 4].includes(e.act), e.id);
    for (const s of e.immune ?? []) assert.ok(STATUS_KEYS.includes(s), `${e.id} immune ${s}`);
  }
});

test('DATA_SCHEMA §12-6 적 AI: 참조 move 존재, startIndex 범위, phased 마지막 단계 until 없음', SKIP, () => {
  const bad = [];
  const checkAi = (e, ai, path) => {
    if (!ai || !AI_TYPES.includes(ai.type)) return bad.push([e.id, path, 'type']);
    const has = (m) => m in (e.moves ?? {});
    if (ai.type === 'sequence') {
      for (const m of ai.moves) if (!has(m)) bad.push([e.id, path, m]);
      if (ai.startIndex !== undefined && !(ai.startIndex >= 0 && ai.startIndex < ai.moves.length)) bad.push([e.id, path, 'startIndex']);
    } else if (ai.type === 'weighted') {
      for (const m of ai.moves) if (!has(m.id)) bad.push([e.id, path, m.id]);
    } else if (ai.type === 'phased') {
      ai.phases.forEach((p, i) => checkAi(e, p.ai, `${path}.phases[${i}]`));
      if (ai.phases.at(-1).until) bad.push([e.id, path, 'PHASE_LAST_UNTIL']);
    } else if (ai.type === 'reactive') {
      for (const r of ai.rules) if (!has(r.move)) bad.push([e.id, path, r.move]);
      checkAi(e, ai.fallback, `${path}.fallback`);
    }
    return undefined;
  };
  for (const e of [...enemies, ...bosses]) {
    if (e.party) continue; // 다개체 보스 대표 메타 항목(moves:{})은 전투에 등장하지 않음
    checkAi(e, e.ai, 'ai');
  }
  assert.deepEqual(bad, [], fmt(bad));
});

test('DATA_SCHEMA §7·§12-6 인카운터: 막 1~4, 조합 길이 1~3, 종류·막 일치, 보스 1~2', SKIP, () => {
  assert.deepEqual(Object.keys(encounters).sort(), ['1', '2', '3', '4']);
  const bad = [];
  for (const [act, tbl] of Object.entries(encounters)) {
    const n = Number(act);
    for (const [slot, kinds] of [['weak', ['normal']], ['strong', ['normal']], ['elite', ['elite', 'normal']]]) {
      for (const combo of tbl[slot]) {
        if (combo.length < 1 || combo.length > 3) bad.push([act, slot, combo, 'length']);
        // 정예 조합은 정예 1 이상 + 같은 막 일반 졸개 허용(EL_gloop_mother + EN_gloop_twins)
        if (slot === 'elite' && !combo.some((id) => enemyById.get(id)?.kind === 'elite')) bad.push([act, slot, combo, '정예 없음']);
        for (const id of combo) {
          const e = enemyById.get(id);
          // GDD §7.10: EL_pit_boss 는 "3·최종"(data act 4) — 3막 정예 풀에도 등장
          const actOk = e && (e.act === n || e.act === 0 || (n === 3 && e.act === 4 && e.kind === 'elite'));
          if (!e) bad.push([act, slot, id, 'UNKNOWN_REF']);
          else if (!kinds.includes(e.kind) || !actOk) bad.push([act, slot, id, e.kind, e.act]);
        }
      }
    }
    if (tbl.boss.length < 1 || tbl.boss.length > 2) bad.push([act, 'ACT_BOSSES']);
    for (const id of tbl.boss) {
      const b = enemyById.get(id);
      if (!b || b.kind !== 'boss' || b.act !== n) bad.push([act, 'boss', id]);
    }
  }
  assert.deepEqual(bad, [], fmt(bad));
  assert.deepEqual(encounters['4'], { weak: [], strong: [], elite: [['EL_pit_boss']], boss: ['BOSS_the_house'] });
});

test('GDD §6 인카운터 사용: 모든 일반·정예 적이 어떤 인카운터에 등장', SKIP, () => {
  const used = new Set(Object.values(encounters).flatMap((t) => [...t.weak, ...t.strong, ...t.elite].flat()));
  assert.deepEqual(enemies.filter((e) => !used.has(e.id)).map((e) => e.id), []);
  for (const act of ['1', '2', '3']) {
    assert.ok(encounters[act].weak.length > 0 && encounters[act].strong.length > 0 && encounters[act].elite.length > 0, act);
  }
});

test('DATA_SCHEMA §7 다개체 보스: party 개체 존재·kind boss·같은 막', SKIP, () => {
  const withParty = bosses.filter((b) => b.party);
  assert.deepEqual(withParty.map((b) => b.id).sort(), ['BOSS_choir_static', 'BOSS_mirage_twins']);
  for (const b of withParty) {
    for (const id of b.party) {
      const m = enemyById.get(id);
      assert.ok(m, `${b.id} party ${id}`);
      assert.equal(m.kind, 'boss');
      assert.equal(m.act, b.act);
    }
  }
});

test('DATA_SCHEMA §12-8 막: ACT_1~4, rows 10/10/10/3, rowTemplates 길이 rows−1·이름 유효', SKIP, () => {
  assert.deepEqual(acts.map((a) => [a.id, a.n, a.rows]), [['ACT_1', 1, 10], ['ACT_2', 2, 10], ['ACT_3', 3, 10], ['ACT_4', 4, 3]]);
  for (const a of acts) {
    assert.equal(a.rowTemplates.length, a.rows - 1, a.id);
    for (const t of a.rowTemplates) assert.ok(ROW_TEMPLATES.includes(t), `${a.id} ${t}`);
  }
  assert.deepEqual(acts[3].rowTemplates, ['rest', 'elite']);
});

test('DATA_SCHEMA §12-8 도즈: n 1~10 연속, 수정자 키 유효, startCurse 는 저주 코인', SKIP, () => {
  assert.deepEqual(doses.map((d) => d.n), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  for (const d of doses) {
    for (const k of Object.keys(d.modifiers ?? {})) assert.ok(MODIFIER_KEYS.includes(k), `dose ${d.n} ${k}`);
    if (d.startCurse) assert.equal(coinById.get(d.startCurse)?.rarity, 'curse', `dose ${d.n}`);
  }
});

test('DATA_SCHEMA §12-7 이벤트: acts ⊆ {1,2,3,4}, chance.p ∈ (0,1), 선택지 1개 이상', SKIP, () => {
  for (const ev of events) {
    for (const a of ev.acts ?? []) assert.ok([1, 2, 3, 4].includes(a), ev.id);
    assert.ok(Array.isArray(ev.choices) && ev.choices.length >= 1, ev.id);
    for (const ch of ev.choices) {
      if (ch.chance) assert.ok(ch.chance.p > 0 && ch.chance.p < 1, ev.id);
    }
  }
  for (const act of [1, 2, 3]) {
    const n = events.filter((e) => !e.acts || e.acts.includes(act)).length;
    assert.ok(n >= 10, `${act}막 이벤트 ${n}개(재등장 금지라 막당 이벤트 노드 수보다 많아야 한다)`);
  }
});

test('DATA_SCHEMA §3.5 수정자 키: 종족·유물·이벤트 modifier op 가 MODIFIER_KEYS 안', SKIP, () => {
  const bad = [];
  for (const x of [...species, ...relics]) for (const k of Object.keys(x.modifiers ?? {})) if (!MODIFIER_KEYS.includes(k)) bad.push([x.id, k]);
  for (const [e, w] of allEffects()) if (e.op === 'modifier' && !MODIFIER_KEYS.includes(e.key)) bad.push([w.id, e.key]);
  for (const e of [...enemies, ...bosses]) for (const k of Object.keys(e.modifiers ?? {})) if (k !== 'damageTakenPct') bad.push([e.id, k]);
  assert.deepEqual(bad, [], fmt(bad));
});

test('DATA_SCHEMA §3.1 DSL: 모든 op 가 OPS 표 안, status·target 유효', SKIP, () => {
  const bad = [];
  const FLIP_T = ['last', 'prev', 'choose', 'allTails', 'allHeads', 'all'];
  for (const [e, w] of allEffects()) {
    if (!(e.op in OPS)) { bad.push([w.id, 'op', e.op]); continue; }
    if ((e.op === 'apply' || e.op === 'doubleStatus') && !STATUS_KEYS.includes(e.status)) bad.push([w.id, 'status', e.status]);
    if (e.op === 'cleanse' && e.status !== 'debuffs' && !STATUS_KEYS.includes(e.status)) bad.push([w.id, 'cleanse', e.status]);
    const targetArg = ['flip', 'retoss', 'clone'].includes(e.op) ? null : e.target;
    if (targetArg !== undefined && targetArg !== null && !TARGETS.includes(targetArg)) bad.push([w.id, 'target', e.op, targetArg]);
    if (['flip', 'retoss', 'clone'].includes(e.op) && e.target !== undefined && !FLIP_T.includes(e.target)) bad.push([w.id, e.op, e.target]);
  }
  assert.deepEqual(bad, [], fmt(bad));
});

test('계약 §5.6 DSL 단계: 효과 op 가 그 자리(I/P/B/R/T/M/ITEM)에서 허용', SKIP, () => {
  const allowed = (op, stage, on) => {
    const s = OPS[op];
    if (op === 'if' || op === 'repeat') return true;
    if (stage === 'T') return (/[IPBT]/.test(s) && op !== 'vision') || (on === 'beforeBust' && /X/.test(s)) || (['rest', 'pickup', 'shop'].includes(on) && /R/.test(s));
    if (stage === 'M') return /[IM]/.test(s);
    if (stage === 'ITEM') return /[IP]/.test(s) && op !== 'vision';
    return s.includes(stage);
  };
  const bad = [];
  for (const [e, w] of allEffects()) {
    if (!(e.op in OPS)) continue;
    const stage = w.vision ? 'T' : w.stage;
    if (!allowed(e.op, stage, w.on)) bad.push([w.id, w.stage, e.op]);
  }
  assert.deepEqual(bad, [], fmt(bad));
});

test('DATA_SCHEMA §3.1·§12-2 vision: instant 의 유일한 op, 비전 트리거 on 은 비전 소유 가능', SKIP, () => {
  const bad = [];
  for (const c of coins) {
    for (const f of ['H', 'T', 'E']) {
      for (const src of [c.faces[f], c.up?.[f]]) {
        if (!src) continue;
        const ins = src.instant ?? [];
        if (ins.some((e) => e.op === 'vision') && ins.length !== 1) bad.push([c.id, f, 'vision 단독 아님']);
        if ((src.payout ?? []).some((e) => e.op === 'vision')) bad.push([c.id, f, 'payout vision']);
      }
    }
  }
  assert.deepEqual(bad, [], fmt(bad));
});

test('DATA_SCHEMA §3.4 트리거: on 은 TRIGGER_EVENTS 안·소유자 허용, cancelBust/keepTable 은 beforeBust 안', SKIP, () => {
  const bad = [];
  for (const [t, owner, w] of allTriggers()) {
    const own = TRIGGER_EVENTS[t.on];
    if (!own) bad.push([w.id, 'UNKNOWN_TRIGGER', t.on]);
    else if (!own.includes(owner)) bad.push([w.id, 'TRIGGER_OWNER', owner, t.on]);
    for (const k of Object.keys(t.filter ?? {})) if (!['face', 'pushed', 'called', 'hit', 'min', 'tag'].includes(k)) bad.push([w.id, 'filter', k]);
    for (const [e] of walkEffects(t.effects, w)) if (['cancelBust', 'keepTable'].includes(e.op) && t.on !== 'beforeBust') bad.push([w.id, 'BUST_OP']);
  }
  assert.deepEqual(bad, [], fmt(bad));
});

test('DATA_SCHEMA §3.2 scale: by 는 SCALE_SOURCES·targetStatus:<k>, consume 은 허용 소스만, div ≥ 1', SKIP, () => {
  const bad = [];
  for (const [e, w] of allEffects()) {
    for (const sc of [e.scale, e.timesScale]) {
      if (!sc) continue;
      const ts = /^targetStatus:(.+)$/.exec(sc.by);
      if (ts) { if (!STATUS_KEYS.includes(ts[1])) bad.push([w.id, sc.by]); } else if (!(sc.by in SCALE_SOURCES)) bad.push([w.id, sc.by]);
      else if (sc.consume && !SCALE_SOURCES[sc.by]) bad.push([w.id, 'BAD_CONSUME', sc.by]);
      if (sc.div !== undefined && !(Number.isInteger(sc.div) && sc.div >= 1)) bad.push([w.id, 'div', sc.div]);
    }
  }
  assert.deepEqual(bad, [], fmt(bad));
});

test('DATA_SCHEMA §3.3 조건: var 유효(AI 전용 var 는 AI 에서만), op 유효, pattern ^[HTE]{1,6}$', SKIP, () => {
  const bad = [];
  const okVar = (v, ai) => v in SCALE_SOURCES || COND_EXTRA_VARS.includes(v) || ['trip', 'luck'].includes(v) ||
    /^(targetStatus:[a-z]+|hasFlag:[a-z0-9_]+|hasRelic:[A-Z]+_[a-z0-9_]+)$/.test(v) || (ai && AI_COND_VARS.includes(v));
  for (const [c, w] of allConds()) {
    if ('pattern' in c && !PATTERN_RE.test(c.pattern)) bad.push([w.id, 'pattern', c.pattern]);
    if ('var' in c) {
      if (!okVar(c.var, w.ai)) bad.push([w.id, 'var', c.var]);
      if (!COND_OPS.includes(c.op)) bad.push([w.id, 'op', c.op]);
    }
  }
  assert.deepEqual(bad, [], fmt(bad));
});

test('DATA_SCHEMA §12 참조 무결성: addCoin·summon·relic·item·combat·hasRelic·startCurse', SKIP, () => {
  const bad = [];
  for (const [e, w] of allEffects()) {
    if (e.op === 'addCoin' && e.coin !== 'randomPool' && !coinById.has(e.coin)) bad.push([w.id, 'addCoin', e.coin]);
    if (e.op === 'summon' && !enemyById.has(e.enemy)) bad.push([w.id, 'summon', e.enemy]);
    if (e.op === 'relic' && e.id && !relicById.has(e.id)) bad.push([w.id, 'relic', e.id]);
    if (e.op === 'item' && e.id && !itemIds.has(e.id)) bad.push([w.id, 'item', e.id]);
    if (e.op === 'combat') for (const id of e.encounter) if (!enemyById.has(id)) bad.push([w.id, 'combat', id]);
    if (e.op === 'transformCoin' && e.rarity && !RARITIES.includes(e.rarity)) bad.push([w.id, 'transform rarity', e.rarity]);
  }
  for (const [c, w] of allConds()) {
    const m = /^hasRelic:(.+)$/.exec(c.var ?? '');
    if (m && !relicById.has(m[1])) bad.push([w.id, 'hasRelic', m[1]]);
  }
  assert.deepEqual(bad, [], fmt(bad));
});

test('DATA_SCHEMA §12-9 업적: cond 는 {stat,op,value,scope} 또는 {custom}, stat·custom 이름 유효', SKIP, () => {
  const bad = [];
  for (const a of achievements) {
    const c = a.cond;
    if ('custom' in c) {
      if (!CUSTOM_CONDS.includes(c.custom)) bad.push([a.id, c.custom]);
    } else {
      if (!['>=', '=='].includes(c.op) || !Number.isInteger(c.value)) bad.push([a.id, 'op/value']);
      const names = c.scope === 'account' ? ACCOUNT_STATS : ['run', 'combat', 'turn'].includes(c.scope) ? RUN_STATS : null;
      if (!names || !names.includes(c.stat)) bad.push([a.id, c.scope, c.stat]);
    }
  }
  assert.deepEqual(bad, [], fmt(bad));
  const used = new Set(achievements.map((a) => a.cond.custom).filter(Boolean));
  assert.deepEqual(CUSTOM_CONDS.filter((n) => !used.has(n)), [], '모든 custom 이름이 실제로 쓰인다');
});

test('DATA_SCHEMA §12-9 업적 보상: reward.id 존재(species/coin/relic), avatar AV_·title TITLE_', SKIP, () => {
  const bad = [];
  for (const a of achievements) {
    const r = a.reward;
    if (!r) continue;
    const ok = { species: speciesIds.has(r.id), coin: coinById.has(r.id), relic: relicById.has(r.id), avatar: /^AV_[a-z0-9_]+$/.test(r.id), title: /^TITLE_[a-z0-9_]+$/.test(r.id) }[r.type];
    if (!ok) bad.push([a.id, r.type, r.id]);
  }
  assert.deepEqual(bad, [], fmt(bad));
});

test('GDD §8.2·DATA_SCHEMA §12-9 해금: unlock.ach 는 존재하는 업적, 해금 코인은 그 업적의 보상', SKIP, () => {
  const bad = [];
  for (const x of [...coins, ...relics, ...species]) {
    if (x.unlock?.ach && !achIds.has(x.unlock.ach)) bad.push([x.id, x.unlock.ach]);
  }
  for (const c of coins.filter((c) => c.unlock?.ach)) {
    const a = achievements.find((y) => y.id === c.unlock.ach);
    if (!(a?.reward?.type === 'coin' && a.reward.id === c.id)) bad.push([c.id, '보상에 없음']);
  }
  assert.deepEqual(bad, [], fmt(bad));
  // GDD §8.2 표: 업적 9·13·24·15·12 → 전설 5종
  const unlockOf = Object.fromEntries(coins.filter((c) => c.unlock?.ach).map((c) => [c.id, c.unlock.ach]));
  assert.deepEqual(unlockOf, {
    RAR_golden_edge: 'ACH_edge_10', RAR_house_key: 'ACH_no_bust_run', RAR_dealer_glove: 'ACH_call_10',
    RAR_overdose: 'ACH_trip_12', RAR_singularity: 'ACH_one_turn_boss',
  });
  assert.deepEqual(relics.filter((r) => r.unlock?.ach).map((r) => [r.id, r.unlock.ach]).sort(), [
    ['REL_blood_chips', 'ACH_house_down'], ['REL_echo_chamber', 'ACH_house_down'], ['REL_time_loop', 'ACH_house_down'],
  ]);
});

test('GDD §8.3 업적 30: ID 목록·순서', SKIP, () => {
  assert.deepEqual(achievements.map((a) => a.id), [
    'ACH_first_flip', 'ACH_first_bust', 'ACH_act1', 'ACH_act2', 'ACH_act3', 'ACH_house_down', 'ACH_all_species', 'ACH_edge_1',
    'ACH_edge_10', 'ACH_streak_5', 'ACH_streak_8', 'ACH_trip_12', 'ACH_no_bust_run', 'ACH_bust_10', 'ACH_call_10', 'ACH_call_streak',
    'ACH_all_tails', 'ACH_all_heads', 'ACH_luck_60', 'ACH_luck_m60', 'ACH_merge_3', 'ACH_tiny_pouch', 'ACH_big_pouch',
    'ACH_one_turn_boss', 'ACH_dose_5', 'ACH_dose_10', 'ACH_daily_7', 'ACH_speed', 'ACH_full_hp', 'ACH_codex_coins',
  ]);
});

test('계약 §19.1-6 GDD 에 적힌 콘텐츠 ID 는 전부 data 에 존재', SKIP, () => {
  const gdd = readFileSync(`${ROOT}docs/GDD.md`, 'utf8');
  const re = /\b(?:BAS|CUR|COM|UNC|RAR|GLM|MOG|CAR|ZIZ|NUL|ECH|SP|REL|ITM|EN|EL|BOSS|EV|ACH|ACT)_[a-z0-9_]+/g;
  const ids = [...new Set(gdd.match(re))];
  const all = new Set([...coins, ...species, ...relics, ...items, ...enemies, ...bosses, ...events, ...achievements, ...acts].map((x) => x.id));
  assert.ok(ids.length > 200, `GDD 에서 찾은 ID ${ids.length}`);
  assert.deepEqual(ids.filter((id) => !all.has(id)), []);
});

test('계약 §20 #60·#66 constants.json: DEFAULT_CONSTANTS 의 값과 같다(객체는 DEFAULT 의 키만 비교, data 의 추가 키 허용)', SKIP, () => {
  const bad = [];
  const cmp = (path, d, v) => {
    if (d && typeof d === 'object' && !Array.isArray(d)) {
      if (!v || typeof v !== 'object') return bad.push([path, v]);
      for (const k of Object.keys(d)) cmp(`${path}.${k}`, d[k], v[k]);
    } else if (JSON.stringify(d) !== JSON.stringify(v)) bad.push([path, v, d]);
    return undefined;
  };
  for (const [k, d] of Object.entries(DEFAULT_CONSTANTS)) if (k in raw.constants) cmp(k, d, raw.constants[k]);
  assert.deepEqual(bad, [], fmt(bad));
  for (const k of ['BASE_MOJO', 'TRIP_SAFE', 'BUST_STEP', 'EDGE_BASE', 'START_GOLD']) assert.ok(k in raw.constants, k);
});

// ---- 종족별 시작 주머니 EV 균형 ----
// 정적 포인트 모델(BALANCE_NOTES_C1 §1.1 환산표): 피해 1 / 방어 0.7 / 회복 1 / 드로우 2 / 모조 3 / 행운 1 당 0.12 /
// 예지·콜 0.8 / 트립 +1 당 −0.8 / 상태(축복 1.2, 냉정 1.5, 과열 1, 약화 2, 취약 2.5, 표적 1.5, 가시 1.2, 힘 3, 민첩 2.5,
// 재생 0.8, 허약 2, 혼미 −2, 징크스 −1.2, 용해 n(n+1)/2) / 플립 2 / 리토스 1.5 / 복제 3.5 / 비전 4 / if = 분기 평균 /
// repeat = n× / 모든 적 피해 ×1.5. 한 코인 기대 = pE×E면(없으면 H+T) + (1−pE)×(pH×H + (1−pH)×T),
// pH = clamp(heads + 종족 luckBase, 5, 95)/100. 패시브·스케일·트립 배수는 넣지 않는다(코인 데이터의 큰 실수를 잡는 가드).
// 2026-12-27 데이터 값: 주머니 합 36.4(눌)~44.8(카라파스), 평균 39.4 / 종족 코인 4종 14.4~22.6, 평균 17.5.
const ST_PTS = { blessed: 1.2, chill: 1.5, hype: 1, weak: 2, vulnerable: 2.5, marked: 1.5, spikes: 1.2, strength: 3, dexterity: 2.5, regen: 0.8, frail: 2, dazed: -2, jinx: -1.2, stun: 4 };
function effPts(list) {
  let s = 0;
  for (const e of list ?? []) {
    const n = e.n ?? 0;
    switch (e.op) {
      case 'damage': s += n * (e.times ?? 1) * (e.target === 'allEnemies' ? 1.5 : 1); break;
      case 'block': s += n * 0.7; break;
      case 'heal': s += n; break;
      case 'draw': s += 2 * n; break;
      case 'mojo': s += 3 * n; break;
      case 'luck': s += 0.12 * n; break;
      case 'foresee': case 'calls': s += 0.8 * n; break;
      case 'trip': s -= 0.8 * n; break;
      case 'loseHp': s -= n; break;
      case 'apply': s += e.status === 'melt' ? (n * (n + 1)) / 2 : (ST_PTS[e.status] ?? 1) * n; break;
      case 'flip': s += 2; break;
      case 'retoss': s += 1.5; break;
      case 'clone': s += 3.5 * (e.n ?? 1); break;
      case 'vision': s += 4; break;
      case 'if': s += (effPts(e.then) + effPts(e.else)) / 2; break;
      case 'repeat': s += n * effPts(e.effects); break;
      default: break;
    }
  }
  return s;
}
const facePts = (f) => (f ? effPts(f.instant) + effPts(f.payout) : 0);
function coinEv(c, luck) {
  const pE = (c.edge ?? 2) / 100;
  const pH = Math.min(95, Math.max(5, c.heads + luck)) / 100;
  const e = c.faces.E ? facePts(c.faces.E) : facePts(c.faces.H) + facePts(c.faces.T);
  return pE * e + (1 - pE) * (pH * facePts(c.faces.H) + (1 - pH) * facePts(c.faces.T));
}
function pouchEv(s, { ownOnly = false } = {}) {
  const luck = s.modifiers?.luckBase ?? 0;
  return s.pouch.filter((p) => !ownOnly || !p.id.startsWith('BAS_')).reduce((sum, p) => sum + coinEv(coinById.get(p.id), luck) * p.count, 0);
}

test('밸런스 §2.1 시작 주머니 EV: 기본 6코인 부분은 종족 간 동일 구성(행운 차이만)', SKIP, () => {
  const base = (s) => s.pouch.filter((p) => p.id.startsWith('BAS_')).map((p) => `${p.id}×${p.count}`).sort().join(',');
  assert.equal(new Set(species.map(base)).size, 1);
});

test('밸런스 §2.1 시작 주머니 EV: 각 종족 10코인 합이 평균 ±20% 안, 최대/최소 ≤ 1.35', SKIP, () => {
  const evs = species.map((s) => [s.id, pouchEv(s)]);
  const mean = evs.reduce((a, [, v]) => a + v, 0) / evs.length;
  for (const [id, v] of evs) assert.ok(Math.abs(v - mean) / mean <= 0.2, `${id} ${v.toFixed(2)} vs 평균 ${mean.toFixed(2)}`);
  const vals = evs.map(([, v]) => v);
  assert.ok(Math.max(...vals) / Math.min(...vals) <= 1.35, JSON.stringify(evs));
});

test('밸런스 §2.1 시작 주머니 EV: 종족 코인 4종 합이 평균 ±35% 안, 0 인 종족 없음', SKIP, () => {
  const evs = species.map((s) => [s.id, pouchEv(s, { ownOnly: true })]);
  const mean = evs.reduce((a, [, v]) => a + v, 0) / evs.length;
  for (const [id, v] of evs) {
    assert.ok(v > 0, id);
    assert.ok(Math.abs(v - mean) / mean <= 0.35, `${id} ${v.toFixed(2)} vs 평균 ${mean.toFixed(2)}`);
  }
});

test('밸런스 §2.2 시작 주머니 EV: 종족 코인 하나가 그 종족 주머니 기대값의 30% 를 넘지 않는다', SKIP, () => {
  for (const s of species) {
    const luck = s.modifiers?.luckBase ?? 0;
    const total = pouchEv(s);
    for (const p of s.pouch.filter((x) => !x.id.startsWith('BAS_'))) {
      const v = coinEv(coinById.get(p.id), luck);
      assert.ok(v <= total * 0.3, `${s.id} ${p.id} ${v.toFixed(2)} / ${total.toFixed(2)}`);
    }
  }
});

test('밸런스 §2.1 시작 주머니 비용: 10코인 비용 합 8~10 (모조 3 × 턴당 ~3토스 기준)', SKIP, () => {
  for (const s of species) {
    const cost = s.pouch.reduce((n, p) => n + coinById.get(p.id).cost * p.count, 0);
    assert.ok(cost >= 8 && cost <= 10, `${s.id} 비용 ${cost}`);
  }
});

// ---- 에셋 ID(art) ----

test('DATA_SCHEMA §0·ART §12.1 에셋 ID 규칙: coin_/relic_/consum_/alien_/boss_/event_/species_/portrait_/badge_ + 소문자 슬러그', SKIP, () => {
  const bad = [];
  const want = (x, got, exp) => { if (got !== exp || !ASSET_ID_RE.test(got)) bad.push([x.id, got, exp]); };
  for (const c of coins) want(c, c.art, `coin_${c.id.toLowerCase()}`);
  for (const r of relics) want(r, r.art, `relic_${slugOf(r.id)}`);
  for (const i of items) want(i, i.art, `consum_${slugOf(i.id)}`); // 계약 §20 #36
  for (const b of bosses) want(b, b.art, `boss_${slugOf(b.id)}`);
  for (const e of events) want(e, e.art, `event_${slugOf(e.id)}`);
  for (const s of species) {
    want(s, s.sprite, `species_${slugOf(s.id)}`);
    want(s, s.portrait, `portrait_${slugOf(s.id)}`);
  }
  for (const a of achievements) want(a, a.icon, `badge_${a.id.toLowerCase()}`);
  for (const e of enemies) {
    if (eliteBase.includes(e) || e.kind === 'normal') want(e, e.art, `alien_${slugOf(e.id)}`);
    else assert.ok(eliteEntries.some((o) => o !== e && o.art === e.art), `${e.id} 변형은 원본 art 공유`);
  }
  assert.deepEqual(bad, [], fmt(bad));
});

test('ART §12.1 코인·유물·소모품 이미지 파일: 코인 엠블럼 _h/_t, relic_*, consum_* 존재', SKIP, () => {
  const missing = [];
  for (const c of coins) for (const s of ['_h', '_t']) if (!existsSync(`${ROOT}assets/coins/${c.art}${s}.png`)) missing.push(`${c.art}${s}`);
  for (const r of relics) if (!existsSync(`${ROOT}assets/relics/${r.art}.png`)) missing.push(r.art);
  for (const i of items) if (!existsSync(`${ROOT}assets/consum/${i.art}.png`)) missing.push(i.art);
  assert.deepEqual(missing, [], fmt(missing));
});

// 매니페스트 테스트는 data/assets_manifest.json 이 있을 때만. 업적 icon(badge_*)은 ART_BIBLE §12 메모 ③ 에서 보류라 제외.
test('DATA_SCHEMA §12-2 MISSING_ASSET: 모든 art·sprite·portrait 가 매니페스트에(코인은 art 또는 _h·_t)', MANIFEST_SKIP, () => {
  const man = JSON.parse(readFileSync(MANIFEST_PATH, 'utf8'));
  const ids = new Set(man.assets.map((a) => a.id));
  const missing = [];
  for (const c of coins) if (!ids.has(c.art) && !(ids.has(`${c.art}_h`) && ids.has(`${c.art}_t`))) missing.push(c.art);
  const refs = [
    ...relics.map((r) => r.art), ...items.map((i) => i.art), ...enemies.map((e) => e.art), ...bosses.map((b) => b.art),
    ...events.map((e) => e.art), ...species.flatMap((s) => [s.sprite, s.portrait]),
  ];
  for (const id of refs) if (!ids.has(id)) missing.push(id);
  assert.deepEqual([...new Set(missing)], [], fmt(missing));
});

test('ART §12.1 매니페스트 코인 엠블럼: E 면이 있는 코인은 _e 도(있다면 _h·_t 와 같은 크기)', MANIFEST_SKIP, () => {
  const man = JSON.parse(readFileSync(MANIFEST_PATH, 'utf8'));
  const byId = new Map(man.assets.map((a) => [a.id, a]));
  const bad = [];
  for (const c of coins) {
    const h = byId.get(`${c.art}_h`);
    const t = byId.get(`${c.art}_t`);
    if (!h || !t) continue; // 앞 테스트가 잡는다
    if (h.w !== t.w || h.h !== t.h) bad.push([c.id, 'H/T 크기']);
    const e = byId.get(`${c.art}_e`);
    if (e && (e.w !== h.w || e.h !== h.h)) bad.push([c.id, 'E 크기']);
  }
  assert.deepEqual(bad, [], fmt(bad));
});

test('DATA_SCHEMA §10 assets_manifest 모양: id 유일·ASSET_ID_RE, kind 열거, w/h 양의 정수, palette 32색', MANIFEST_SKIP, () => {
  const man = JSON.parse(readFileSync(MANIFEST_PATH, 'utf8'));
  // DATA_SCHEMA §10 kind + ART_BIBLE §12 의 'consum'(계약 §20 #36: 소모품 에셋은 consum_)
  const KINDS = ['coin', 'species', 'portrait', 'alien', 'boss', 'npc', 'relic', 'item', 'consum', 'icon', 'bg', 'event', 'fx', 'ui', 'logo', 'badge'];
  const seen = new Set();
  const bad = [];
  for (const a of man.assets) {
    if (seen.has(a.id)) bad.push([a.id, 'dup']);
    seen.add(a.id);
    if (!ASSET_ID_RE.test(a.id)) bad.push([a.id, 'id']);
    if (!KINDS.includes(a.kind)) bad.push([a.id, 'kind', a.kind]);
    if (!(Number.isInteger(a.w) && a.w > 0 && Number.isInteger(a.h) && a.h > 0)) bad.push([a.id, 'size']);
    if (typeof a.status !== 'string') bad.push([a.id, 'status']);
  }
  assert.deepEqual(bad, [], fmt(bad));
  assert.ok(Array.isArray(man.palette) && man.palette.length === 32 && man.palette.every((c) => /^#[0-9a-f]{6}$/i.test(c)));
});

// =========================================================================================
// B부 — content.js 로 같은 데이터를 검증·조회 (계약 §4)
// =========================================================================================

async function contentModule() {
  return import('../../src/shared/content.js');
}

test('계약 §19.1-6 validateContent(실제): ok, errors 없음 (warnings 허용)', SKIP, async () => {
  const { validateContent } = await contentModule();
  const r = validateContent(loadRealRaw());
  assert.deepEqual(r.errors.map((e) => [e.code, e.file, e.id, e.path]), []);
  assert.equal(r.ok, true);
});

test('계약 §4.3 validateContent(실제): LUCK_RULE 경고 없음, 수량 맞는 파일은 COUNT 경고 없음', SKIP, async () => {
  const { validateContent } = await contentModule();
  const r = validateContent(loadRealRaw());
  assert.ok(!r.warnings.some((w) => w.code === 'LUCK_RULE'), JSON.stringify(r.warnings.filter((w) => w.code === 'LUCK_RULE')));
  const countFiles = r.warnings.filter((w) => w.code === 'COUNT').map((w) => w.file);
  for (const f of ['coins', 'relics', 'items', 'events', 'species', 'achievements']) assert.ok(!countFiles.includes(f), `COUNT ${f}`);
  if (!HAS_MANIFEST) assert.ok(!r.warnings.some((w) => w.code === 'MISSING_ASSET'), '매니페스트 없으면 에셋 검사 생략');
});

test('계약 §4.4 createContent(실제): 조회 수량·인카운터·도즈', SKIP, async () => {
  const { createContent } = await contentModule();
  const c = createContent(loadRealRaw());
  assert.equal(c.listCoins().length, 90);
  assert.equal(c.listSpecies().length, 6);
  assert.equal(c.listRelics().length, 60);
  assert.equal(c.listItems().length, 15);
  assert.equal(c.listEvents().length, 25);
  assert.equal(c.listAchievements().length, 30);
  assert.equal(c.listEnemies().length, enemies.length + bosses.length);
  assert.deepEqual(c.getEncounters(4).boss, ['BOSS_the_house']);
  assert.equal(c.listDoses().length, 10);
  assert.equal(c.getDose(0), null);
});

test('계약 §4.4 rewardCoinPool(실제): 종족마다 common 28+4·uncommon 22·rare 6(해금 전), 해금 5종 추가 시 rare 11', SKIP, async () => {
  const { createContent } = await contentModule();
  const c = createContent(loadRealRaw());
  for (const sp of SPECIES_IDS) {
    const p = c.rewardCoinPool({ speciesId: sp });
    assert.equal(p.common.length, 32, sp);
    assert.equal(p.uncommon.length, 22, sp);
    assert.equal(p.rare.length, 6, sp);
    assert.ok(p.common.every((id) => !/^(GLM|MOG|CAR|ZIZ|NUL|ECH)_/.test(id) || c.getCoin(id).species === sp), sp);
  }
  const all = c.rewardCoinPool({ speciesId: 'SP_glim', unlockedCoins: ['RAR_golden_edge', 'RAR_house_key', 'RAR_singularity', 'RAR_dealer_glove', 'RAR_overdose'] });
  assert.equal(all.rare.length, 11);
});

test('계약 §4.4 relicPool(실제): common 38·boss 9(해금 전)/12(해금 후)·event 4', SKIP, async () => {
  const { createContent } = await contentModule();
  const c = createContent(loadRealRaw());
  assert.equal(c.relicPool({ kind: 'common' }).length, 38);
  assert.equal(c.relicPool({ kind: 'boss' }).length, 9);
  assert.equal(c.relicPool({ kind: 'boss', unlockedRelics: ['REL_echo_chamber', 'REL_blood_chips', 'REL_time_loop'] }).length, 12);
  assert.equal(c.relicPool({ kind: 'event' }).length, 4);
});

test('계약 §4.4 modifiersFor(실제): 6종족 전부 계산 가능, 종족 수정자 반영', SKIP, async () => {
  const { createContent } = await contentModule();
  const c = createContent(loadRealRaw());
  for (const s of species) {
    const m = c.modifiersFor({ speciesId: s.id, relics: [s.relic] });
    assert.deepEqual(Object.keys(m).sort(), [...MODIFIER_KEYS].sort(), s.id);
  }
  assert.equal(c.modifiersFor({ speciesId: 'SP_glim' }).luckBase, 10);
  assert.equal(c.modifiersFor({ speciesId: 'SP_moog' }).bustDamagePct, 0);
  assert.equal(c.modifiersFor({ speciesId: 'SP_carapace' }).keepBlockPct, 25); // BAL1(2026-12-27): 50 → 25
  assert.equal(c.modifiersFor({ speciesId: 'SP_null' }).luckBase, -20);
});

test('계약 §4.4.1 coinView(실제 90개 × 강화 4가지 × swap): H·T 해석, JSON 직렬화 가능', SKIP, async () => {
  const { createContent } = await contentModule();
  const c = createContent(loadRealRaw());
  for (const coin of c.listCoins()) {
    const ups = coin.rarity === 'curse' ? [{ H: 0, T: 0 }] : [{ H: 0, T: 0 }, { H: 1, T: 0 }, { H: 0, T: 1 }, { H: 1, T: 1 }];
    for (const up of ups) {
      for (const swapped of [false, true]) {
        const v = c.coinView({ id: coin.id, up, merged: up.H === 1 && up.T === 1, swapped });
        assert.ok(v.faces.H && v.faces.T, coin.id);
        assert.equal(v.hasEdgeFace, Boolean(coin.faces.E), coin.id);
        assert.deepEqual(JSON.parse(JSON.stringify(v)), v, coin.id);
      }
    }
  }
});
