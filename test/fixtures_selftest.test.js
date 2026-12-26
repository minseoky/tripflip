// O0 자체 검사: 헬퍼·픽스처·정본 벡터가 계약서(§2·§3·§19)와 DATA_SCHEMA 문법을 지키는지.
// 구현 모듈(src/shared 의 미구현 파일)에 의존하지 않는다 — constants.js·rng.js(기존)만 쓴다.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  fixtureRaw, FIXTURE_IDS, loadFixtureJson, scriptedRng, pctRng, rngStateFor, mulberryNext, makePouch, makeSetup,
  makeRunOptions, checkBattleInvariants, assertRejected, hashState, stableStringify, hasRealContent, missingRealFiles,
  loadRealRaw, REQUIRED_FILES,
} from './helpers/index.js';
import {
  ID_RE, OPS, TRIGGER_EVENTS, STATUS_KEYS, TAGS, TARGETS, SCALE_SOURCES, COND_EXTRA_VARS, AI_COND_VARS, COND_OPS,
  MODIFIER_KEYS, MODIFIER_DEFAULTS, ROW_TEMPLATES, SPECIES_PREFIX, COIN_PREFIX_RARITY, PATTERN_RE, DEFAULT_CONSTANTS,
  STREAMS, RUN_STATS, ACCOUNT_STATS, CUSTOM_CONDS,
} from '../src/shared/constants.js';
import { fnv1a32, deriveSeed, createRng, mulberry32Step } from '../src/shared/rng.js';

// ---- 작은 DSL 문법 검사기(픽스처 자체 검증용 — content.js 의 대체가 아니다) ----
function condVars(cond, out = []) {
  if (!cond) return out;
  if (cond.all) cond.all.forEach((c) => condVars(c, out));
  else if (cond.any) cond.any.forEach((c) => condVars(c, out));
  else if (cond.not) condVars(cond.not, out);
  else if (cond.pattern !== undefined) out.push({ pattern: cond.pattern });
  else out.push({ var: cond.var, op: cond.op });
  return out;
}

function checkCond(cond, errs, where, ai = false) {
  for (const c of condVars(cond)) {
    if (c.pattern !== undefined) {
      if (!PATTERN_RE.test(c.pattern)) errs.push(`${where}: pattern ${c.pattern}`);
      continue;
    }
    const base = String(c.var).split(':')[0];
    const ok = c.var in SCALE_SOURCES || COND_EXTRA_VARS.includes(c.var) || (ai && AI_COND_VARS.includes(c.var))
      || ['targetStatus', 'hasFlag', 'hasRelic'].includes(base) || ['trip', 'luck'].includes(c.var);
    if (!ok) errs.push(`${where}: cond var ${c.var}`);
    if (!COND_OPS.includes(c.op)) errs.push(`${where}: cond op ${c.op}`);
  }
}

function stageAllows(op, stage) {
  const s = OPS[op];
  if (s === undefined) return false;
  if (stage === 'T') return op !== 'vision' && /[IPBT]/.test(s);
  if (stage === 'X') return op !== 'vision' && /[IPBTX]/.test(s);
  if (stage === 'M') return /[IM]/.test(s);
  if (stage === 'ITEM') return op !== 'vision' && /[IP]/.test(s);
  return s.includes(stage);
}

function checkEffects(list, stage, errs, where, ai = false) {
  (list || []).forEach((e, i) => {
    const w = `${where}[${i}]`;
    if (!(e.op in OPS)) return errs.push(`${w}: 알 수 없는 op ${e.op}`);
    if (!stageAllows(e.op, stage)) errs.push(`${w}: op ${e.op} 는 단계 ${stage} 불가`);
    if (e.status && !STATUS_KEYS.includes(e.status) && e.status !== 'debuffs') errs.push(`${w}: status ${e.status}`);
    if (e.target && !['last', 'prev', 'choose', 'allTails', 'allHeads', 'all'].includes(e.target) && !TARGETS.includes(e.target)) {
      errs.push(`${w}: target ${e.target}`);
    }
    if (e.scale && !(e.scale.by in SCALE_SOURCES) && !String(e.scale.by).startsWith('targetStatus:')) errs.push(`${w}: scale.by ${e.scale.by}`);
    if (e.op === 'if') {
      checkCond(e.cond, errs, w, ai);
      checkEffects(e.then, stage, errs, `${w}.then`, ai);
      checkEffects(e.else, stage, errs, `${w}.else`, ai);
    }
    if (e.op === 'repeat') checkEffects(e.effects, stage, errs, `${w}.effects`, ai);
    if (e.op === 'vision') {
      for (const t of e.triggers) {
        if (!(TRIGGER_EVENTS[t.on] || '').includes('v')) errs.push(`${w}: 비전 트리거 on ${t.on}`);
        checkEffects(t.effects, 'T', errs, `${w}.triggers`);
      }
    }
    return undefined;
  });
}

function checkTriggers(triggers, owner, errs, where) {
  (triggers || []).forEach((t, i) => {
    if (!(TRIGGER_EVENTS[t.on] || '').includes(owner)) errs.push(`${where}[${i}]: on ${t.on} 는 소유자 ${owner} 불가`);
    const stage = t.on === 'beforeBust' ? 'X' : ['rest', 'pickup', 'shop'].includes(t.on) ? 'R' : 'T';
    checkEffects(t.effects, stage, errs, `${where}[${i}].effects`);
  });
}

function allIds(raw) {
  return {
    coins: raw.coins.coins.map((c) => c.id),
    species: raw.species.species.map((s) => s.id),
    relics: raw.relics.relics.map((r) => r.id),
    items: raw.items.items.map((i) => i.id),
    enemies: [...raw.enemies.enemies, ...raw.bosses.bosses].map((e) => e.id),
    events: raw.events.events.map((e) => e.id),
    achievements: raw.achievements.achievements.map((a) => a.id),
  };
}

test('fixtureRaw: 매 호출 새 깊은 복사본', () => {
  const a = fixtureRaw();
  const b = fixtureRaw();
  assert.deepStrictEqual(a, b);
  a.coins.coins[0].cost = 3;
  assert.equal(fixtureRaw().coins.coins[0].cost, 1);
  assert.equal(stableStringify(fixtureRaw()), stableStringify(b));
});

test('fixtureRaw: 필수 파일 키·최상위 모양(계약 §4.1)', () => {
  const raw = fixtureRaw();
  for (const k of REQUIRED_FILES) assert.ok(raw[k], `${k} 없음`);
  assert.ok(Array.isArray(raw.coins.coins) && Array.isArray(raw.acts.doses));
  assert.deepStrictEqual(Object.keys(raw.enemies.encounters).sort(), ['1', '2', '3', '4']);
});

test('fixtureRaw: ID 형식·유일·접두 규칙(DATA_SCHEMA §0, 계약 §4.3 BAD_PREFIX)', () => {
  const raw = fixtureRaw();
  const ids = allIds(raw);
  const flat = Object.values(ids).flat();
  for (const id of flat) assert.match(id, ID_RE);
  assert.equal(new Set(flat).size, flat.length, 'ID 중복');
  for (const c of raw.coins.coins) {
    const pre = c.id.split('_')[0];
    if (COIN_PREFIX_RARITY[pre]) {
      assert.equal(c.rarity, COIN_PREFIX_RARITY[pre], c.id);
      assert.equal(c.species, null, c.id);
    } else {
      assert.equal(c.species, SPECIES_PREFIX[pre], c.id);
    }
  }
  for (const e of raw.enemies.enemies) assert.equal(e.kind, e.id.startsWith('EL_') ? 'elite' : 'normal', e.id);
  for (const b of raw.bosses.bosses) assert.equal(b.kind, 'boss');
  assert.deepStrictEqual(ids.coins, FIXTURE_IDS.coins);
});

test('fixtureRaw: 코인 문법(면·단계 제약·범위·태그·up)', () => {
  const errs = [];
  for (const c of fixtureRaw().coins.coins) {
    assert.ok(c.faces.H && c.faces.T, c.id);
    assert.ok(Number.isInteger(c.cost) && c.cost >= 0 && c.cost <= 3, c.id);
    assert.ok(c.tags.length >= 1 && c.tags.length <= 3 && c.tags.every((t) => TAGS.includes(t)), c.id);
    if (!['basic', 'curse'].includes(c.rarity)) assert.ok(c.heads >= 20 && c.heads <= 80, c.id);
    if (c.rarity === 'curse') assert.equal(c.up, undefined, c.id);
    for (const [f, def] of Object.entries(c.faces)) {
      assert.equal(typeof def.text, 'string');
      checkEffects(def.instant, 'I', errs, `${c.id}.${f}.instant`);
      checkEffects(def.payout, 'P', errs, `${c.id}.${f}.payout`);
      if ((def.instant || []).some((e) => e.op === 'vision')) assert.equal(def.instant.length, 1, `${c.id} vision 단독`);
    }
    for (const [f, def] of Object.entries(c.up || {})) {
      if (['H', 'T', 'E'].includes(f)) {
        checkEffects(def.instant, 'I', errs, `${c.id}.up.${f}.instant`);
        checkEffects(def.payout, 'P', errs, `${c.id}.up.${f}.payout`);
      }
    }
  }
  assert.deepStrictEqual(errs, []);
});

test('fixtureRaw: 종족·유물·소모품·적·이벤트 문법과 참조', () => {
  const raw = fixtureRaw();
  const ids = allIds(raw);
  const errs = [];
  for (const s of raw.species.species) {
    assert.equal(s.pouch.reduce((n, p) => n + p.count, 0), 10, '주머니 합 10');
    for (const p of s.pouch) {
      assert.ok(ids.coins.includes(p.id), p.id);
      assert.ok(p.id.startsWith('BAS_') || SPECIES_PREFIX[p.id.split('_')[0]] === s.id, p.id);
    }
    const relic = raw.relics.relics.find((r) => r.id === s.relic);
    assert.equal(relic.kind, 'starter');
    assert.equal(relic.species, s.id);
    for (const k of Object.keys(s.modifiers || {})) assert.ok(MODIFIER_KEYS.includes(k), k);
  }
  for (const r of raw.relics.relics) {
    checkTriggers(r.triggers, 'r', errs, r.id);
    for (const k of Object.keys(r.modifiers || {})) assert.ok(MODIFIER_KEYS.includes(k), `${r.id}.${k}`);
  }
  for (const it of raw.items.items) {
    assert.ok(it.price >= 40 && it.price <= 60);
    checkEffects(it.effects, 'ITEM', errs, it.id);
  }
  for (const e of [...raw.enemies.enemies, ...raw.bosses.bosses]) {
    for (const [mid, m] of Object.entries(e.moves)) checkEffects(m.effects, 'B', errs, `${e.id}.${mid}`);
    checkTriggers(e.triggers, 'e', errs, e.id);
    const moveRefs = [];
    const walk = (ai) => {
      if (ai.type === 'sequence') moveRefs.push(...ai.moves);
      if (ai.type === 'weighted') moveRefs.push(...ai.moves.map((m) => m.id));
      if (ai.type === 'phased') {
        ai.phases.forEach((p, i) => {
          if (i === ai.phases.length - 1) assert.equal(p.until, undefined, `${e.id} 마지막 단계 until`);
          if (p.until) checkCond(p.until, errs, `${e.id}.until`, true);
          checkEffects(p.onEnter, 'B', errs, `${e.id}.onEnter`);
          walk(p.ai);
        });
      }
      if (ai.type === 'reactive') {
        ai.rules.forEach((r) => {
          checkCond(r.when, errs, `${e.id}.rules`, true);
          moveRefs.push(r.move);
        });
        walk(ai.fallback);
      }
    };
    walk(e.ai);
    for (const m of moveRefs) assert.ok(m in e.moves, `${e.id}: move ${m}`);
  }
  for (const [act, enc] of Object.entries(raw.enemies.encounters)) {
    for (const pool of ['weak', 'strong', 'elite']) {
      for (const combo of enc[pool]) {
        assert.ok(combo.length >= 1 && combo.length <= 3);
        for (const id of combo) assert.ok(ids.enemies.includes(id), `${act}.${pool}: ${id}`);
      }
    }
    assert.ok(enc.boss.length >= 1 && enc.boss.length <= 2);
    for (const id of enc.boss) assert.ok(ids.enemies.includes(id));
  }
  for (const ev of raw.events.events) {
    for (const ch of ev.choices) {
      if (ch.require) checkCond(ch.require, errs, ev.id);
      checkEffects(ch.effects, 'R', errs, ev.id);
      if (ch.chance) {
        assert.ok(ch.chance.p > 0 && ch.chance.p < 1);
        checkEffects(ch.chance.effects, 'R', errs, ev.id);
        checkEffects(ch.chance.else, 'R', errs, ev.id);
      }
    }
  }
  assert.deepStrictEqual(errs, []);
});

test('fixtureRaw: 막·도즈·업적·상수·매니페스트', () => {
  const raw = fixtureRaw();
  for (const a of raw.acts.acts) {
    assert.equal(a.rowTemplates.length, a.rows - 1, a.id);
    for (const t of a.rowTemplates) assert.ok(ROW_TEMPLATES.includes(t), t);
  }
  assert.deepStrictEqual(raw.acts.doses.map((d) => d.n), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  const coinIds = raw.coins.coins.map((c) => c.id);
  for (const d of raw.acts.doses) if (d.startCurse) assert.ok(coinIds.includes(d.startCurse));
  const achIds = raw.achievements.achievements.map((a) => a.id);
  for (const c of raw.coins.coins) if (c.unlock?.ach) assert.ok(achIds.includes(c.unlock.ach));
  for (const a of raw.achievements.achievements) {
    if (a.cond.custom) assert.ok(CUSTOM_CONDS.includes(a.cond.custom));
    else assert.ok((a.cond.scope === 'account' ? ACCOUNT_STATS : RUN_STATS).includes(a.cond.stat), a.cond.stat);
  }
  // constants.json 픽스처 = DEFAULT_CONSTANTS 의 DATA_SCHEMA 부분과 같은 값(계약 §20 #60)
  for (const [k, v] of Object.entries(raw.constants)) assert.deepStrictEqual(v, DEFAULT_CONSTANTS[k], k);
  const assetIds = new Set(raw.assets_manifest.assets.map((a) => a.id));
  for (const c of raw.coins.coins) assert.ok(assetIds.has(`${c.art}_h`) && assetIds.has(`${c.art}_t`), c.art);
  for (const r of raw.relics.relics) assert.ok(assetIds.has(r.art));
  for (const e of [...raw.enemies.enemies, ...raw.bosses.bosses]) assert.ok(assetIds.has(e.art));
  assert.equal(raw.assets_manifest.palette.length, 32);
});

test('constants: 수정자 기본값·스트림·op 표 모양', () => {
  assert.deepStrictEqual(STREAMS, ['map', 'combat', 'toss', 'bust', 'rewards', 'shop', 'events']);
  assert.equal(MODIFIER_DEFAULTS.bustDamagePct, 100);
  assert.equal(MODIFIER_DEFAULTS.damageTakenPct, 100);
  for (const s of Object.values(OPS)) assert.match(s, /^[IPBRTXM]+$/);
  for (const s of Object.values(TRIGGER_EVENTS)) assert.match(s, /^[vres]+$/);
});

test('rng_vectors.json: 현재 rng.js 와 일치(계약 §3)', () => {
  const v = loadFixtureJson('rng_vectors');
  for (const [k, h] of Object.entries(v.fnv)) assert.equal(fnv1a32(k), h, k);
  for (const [name, seed] of Object.entries(v.streams12345)) {
    assert.equal(deriveSeed(12345, name), seed);
    assert.equal(deriveSeed('12345', name), v.streamsString12345[name]);
  }
  assert.notEqual(v.streams12345.toss, v.streams12345.combat); // E61
  assert.notEqual(v.streams12345.bust, v.streams12345.combat);
  const r = createRng(12345);
  assert.deepStrictEqual([0, 1, 2, 3, 4].map(() => r.next()), v.next5);
  assert.equal(r.getState(), v.stateAfter5);
  const r2 = createRng(12345);
  assert.deepStrictEqual([0, 1, 2, 3, 4].map(() => r2.int(12, 20)), v.int12_20);
  const r3 = createRng(12345);
  assert.deepStrictEqual([0, 1, 2, 3, 4].map(() => Math.floor(r3.next() * 100)), v.pct5);
  const sh = loadFixtureJson('shuffle_12345');
  const s = createRng(12345);
  assert.deepStrictEqual(s.shuffle(sh.input), sh.first);
  assert.deepStrictEqual(s.shuffle(sh.input), sh.second);
  assert.equal(s.getState(), sh.stateAfter);
});

test('rng_stub: mulberryNext = rng.js mulberry32Step', () => {
  let a = 12345;
  let b = 12345;
  for (let i = 0; i < 20; i++) {
    const x = mulberryNext(a);
    const y = mulberry32Step(b);
    assert.deepStrictEqual(x, y);
    a = x.state;
    b = y.state;
  }
});

test('rng_stub: scriptedRng·pctRng 메서드와 소진', () => {
  const r = scriptedRng([0.5, 0.01, 0.99]);
  assert.equal(r.pct(), 50);
  assert.equal(r.int(0, 9), 0);
  assert.equal(r.getState(), 2);
  assert.equal(r.pick(['a', 'b']), 'b');
  assert.throws(() => r.next(), { code: 'RNG_EXHAUSTED' });
  const p = pctRng([1, 2, 49, 50]);
  assert.deepStrictEqual([p.pct(), p.pct(), p.pct(), p.pct()], [1, 2, 49, 50]);
  assert.throws(() => pctRng([100]), RangeError);
  assert.equal(scriptedRng([0.95]).weighted([3, 2]), 1);
});

test('rng_stub: rngStateFor 가 실제 mulberry32 수열을 맞춘다', () => {
  for (const want of [[1], [19], [50, 49], [2, 50]]) {
    const s = rngStateFor(want);
    const r = createRng(s);
    assert.deepStrictEqual(want.map(() => Math.floor(r.next() * 100)), want);
  }
  assert.throws(() => rngStateFor([1, 2, 3], { limit: 10 }), { code: 'NOT_FOUND' });
});

test('battle_setup: makePouch·makeSetup·makeRunOptions', () => {
  const p = makePouch(['BAS_jab', 'BAS_shell', 'BAS_jab'], { up: { 1: { H: 1 } }, merged: [2] });
  assert.deepStrictEqual(p, [
    { inst: 'k1', id: 'BAS_jab', up: { H: 0, T: 0 }, merged: false },
    { inst: 'k2', id: 'BAS_shell', up: { H: 1, T: 0 }, merged: false },
    { inst: 'k3', id: 'BAS_jab', up: { H: 1, T: 1 }, merged: true },
  ]);
  const s = makeSetup({ enemies: ['EN_drip_bat'] });
  assert.equal(s.seed, 12345);
  assert.equal(s.speciesId, null);
  assert.equal(s.pouch.length, 5);
  assert.deepStrictEqual(s.enemies, ['EN_drip_bat']);
  assert.equal(makeRunOptions().speciesId, FIXTURE_IDS.species);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(s)), s);
});

function miniState() {
  return {
    v: 1, kind: 'normal', turn: 1, phase: 'toss', outcome: null, rng: { toss: 1, bust: 2, combat: 3 }, speciesId: null,
    player: { hp: 70, maxHp: 70, block: 0, mojo: 3, luck: 0, luckBase: 0, trip: 0, tripSafe: 4, callsLeft: 1, statuses: { blessed: 1 }, visions: [], foresight: 0, vibeShield: 0, alive: true },
    enemies: [{ instId: 'e0', id: 'EN_slime_slot', slot: 0, hp: 24, maxHp: 24, block: 0, statuses: {}, intent: { move: 'chip' }, aiState: { i: 0 }, alive: true, spawnedTurn: 0 }],
    drawPile: [], hand: makePouch(['BAS_jab', 'BAS_jab']).map((c) => ({ ...c, temp: false })), discardPile: [], vanishPile: [], table: [],
    items: [null, null, null], relics: [], relicUses: {}, sealed: [], modifiers: { ...MODIFIER_DEFAULTS }, pending: null, queue: [],
    result: null,
  };
}

test('assert: checkBattleInvariants 통과·위반 검출', () => {
  const s = miniState();
  assert.deepStrictEqual(checkBattleInvariants(s, { pouchInsts: ['k1', 'k2'] }), []);
  const bad = structuredClone(s);
  bad.discardPile.push(bad.hand[0]);
  bad.player.trip = 13;
  bad.player.statuses.jinx = 0;
  bad.phase = 'over';
  const errs = checkBattleInvariants(bad, { pouchInsts: ['k1', 'k2', 'k3'] });
  assert.ok(errs.some((e) => e.includes('중복')));
  assert.ok(errs.some((e) => e.includes('trip')));
  assert.ok(errs.some((e) => e.includes('jinx')));
  assert.ok(errs.some((e) => e.includes('k3')));
  assert.ok(errs.some((e) => e.includes('outcome')));
});

test('assert: assertRejected·hashState', () => {
  const s = miniState();
  assertRejected({ state: s, events: [{ t: 'rejected', action: 'toss', code: 'BAD_ACTION', reason: 'noPush' }] }, s, 'noPush');
  assert.throws(() => assertRejected({ state: structuredClone(s), events: [{ t: 'rejected', code: 'BAD_ACTION' }] }, s));
  assert.equal(hashState({ b: 1, a: 2 }), hashState({ a: 2, b: 1 }));
  assert.match(hashState(s), /^[0-9a-f]{8}$/);
});

test('content_loader: 실제 콘텐츠 유무를 명확히 알린다', () => {
  if (hasRealContent()) {
    const raw = loadRealRaw();
    for (const k of REQUIRED_FILES) assert.ok(raw[k], k);
  } else {
    assert.ok(missingRealFiles().length > 0);
    assert.throws(() => loadRealRaw(), (e) => e.code === 'NO_REAL_CONTENT' && /data\/\w+\.json/.test(e.message));
  }
});
