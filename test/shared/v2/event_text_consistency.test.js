// FX24-3: 이벤트·유물·소모품·코인 문구의 확률·등급 표기가 효과 정의와 맞는지 자동 검사.
// 본문/라벨의 "N%" 는 선택지 chance.p·modifier·shop 할인과 대조하고, 등급 이름은 실제 등급 집합 안에 있어야 한다.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const load = (n) => JSON.parse(readFileSync(new URL(`../../../data/v2/${n}.json`, import.meta.url), 'utf8'));
const EVENTS = load('events').events;
const COINS = load('coins');
const RARITY_KO = { basic: '기본', common: '일반', uncommon: '고급', rare: '희귀', curse: '저주' };
const KO_RARITY = Object.fromEntries(Object.entries(RARITY_KO).map(([k, v]) => [v, k]));
const FAKE_GRADES = ['전설', '에픽', '레전드', '레전더리', '영웅', '신화', '유니크'];
const coinRarity = Object.fromEntries((COINS.coins ?? COINS).map((c) => [c.id, c.rarity]));

const pcts = (s) => [...s.matchAll(/(\d+)\s*%/g)].map((m) => Number(m[1]));
const walk = (o, f) => { if (Array.isArray(o)) o.forEach((x) => walk(x, f)); else if (o && typeof o === 'object') { f(o); Object.values(o).forEach((v) => walk(v, f)); } };

describe('이벤트 문구 정합성(FX24-3)', () => {
  test('등급 이름: 플레이어에게 보이는 이벤트 본문·라벨에 없는 등급(전설 등)이 없다', () => {
    const bad = [];
    for (const e of EVENTS) {
      const strs = [e.name, ...(e.text ?? []), ...e.choices.map((c) => c.label)];
      for (const s of strs) for (const w of FAKE_GRADES) if (new RegExp(`${w}\\s*(확률|코인|유물|등급)`).test(s)) bad.push(`${e.id}: ${s}`);
    }
    assert.deepEqual(bad, []);
  });

  test('"<등급> 코인" 표기는 그 선택지의 코인 효과(coinChoice.rarity·addCoin) 등급 집합 안에 있다', () => {
    const bad = [];
    for (const e of EVENTS) {
      for (const c of e.choices) {
        const rars = new Set();
        walk(c, (o) => {
          if (o.op === 'coinChoice') rars.add(o.rarity ?? 'any');
          if (o.op === 'addCoin' && o.coin) rars.add(coinRarity[o.coin] ?? (/urse/.test(o.coin) ? 'curse' : 'any'));
          if (o.op === 'transformCoin' && o.rarity) rars.add(o.rarity);
          if ((o.op === 'removeCoin' || o.op === 'transformCoin') && (o.scope === 'allCurses' || o.tag === 'curse')) rars.add('curse');
        });
        for (const m of c.label.matchAll(/(기본|일반|고급|희귀|저주) 코인/g)) {
          const r = KO_RARITY[m[1]];
          if (!rars.has(r)) bad.push(`${e.id}: "${c.label}" — '${m[0]}' 인데 효과 등급은 [${[...rars]}]`);
        }
      }
    }
    assert.deepEqual(bad, []);
  });

  test('"N%: …" 라벨의 확률은 chance.p 와 같다(나머지 분기는 100−p)', () => {
    const bad = [];
    for (const e of EVENTS) {
      for (const c of e.choices) {
        const ch = c.chance;
        const found = [...c.label.matchAll(/(\d+)\s*%\s*:/g)].map((m) => Number(m[1]));
        if (!ch) { if (found.length) bad.push(`${e.id}: "${c.label}" — chance 없는데 확률 표기`); continue; }
        const p = Math.round(ch.p * 100);
        if (found.length === 0) bad.push(`${e.id}: "${c.label}" — chance(${p}%) 인데 라벨에 확률 없음`);
        else if (found[0] !== p) bad.push(`${e.id}: "${c.label}" — 라벨 ${found[0]}% ≠ chance ${p}%`);
        else if (found[1] !== undefined && found[1] !== 100 - p) bad.push(`${e.id}: "${c.label}" — 둘째 분기 ${found[1]}% ≠ ${100 - p}%`);
      }
    }
    assert.deepEqual(bad, []);
  });

  test('본문·라벨의 그 밖의 N%: 앞면 확률은 headsBonus, 할인은 shop.discountPct 와 같다', () => {
    const bad = [];
    for (const e of EVENTS) {
      const chances = new Set();
      const bonus = [];
      const disc = [];
      walk(e, (o) => {
        if (o.chance && typeof o.chance.p === 'number') { const p = Math.round(o.chance.p * 100); chances.add(p); chances.add(100 - p); }
        if (o.op === 'modifier' && o.key === 'headsBonus') bonus.push(Math.abs(o.n));
        if (o.op === 'shop' && o.discountPct) disc.push(o.discountPct);
      });
      const strs = [...(e.text ?? []).map((s) => ['본문', s]), ...e.choices.map((c) => ['라벨', c.label])];
      for (const [where, s] of strs) {
        for (const m of s.matchAll(/(\d+)\s*%/g)) {
          const n = Number(m[1]);
          const around = s.slice(Math.max(0, m.index - 8), m.index + m[0].length + 6);
          if (/앞면 확률/.test(around)) { if (!bonus.includes(n)) bad.push(`${e.id} ${where}: "${s}" — 앞면 확률 ${n}% ≠ headsBonus [${bonus}]`); }
          else if (/할인/.test(around)) { if (!disc.includes(n)) bad.push(`${e.id} ${where}: "${s}" — 할인 ${n}% ≠ shop [${disc}]`); }
          else if (!chances.has(n)) bad.push(`${e.id} ${where}: "${s}" — ${n}% 에 해당하는 chance 가 없다`);
        }
        // 본문의 "<등급> 확률 N%" 는 그 이벤트 선택지의 chance 분기가 가진 등급과 맞아야 한다
        for (const m of s.matchAll(/(기본|일반|고급|희귀|저주)\s*(?:코인\s*)?확률\s*(\d+)\s*%/g)) {
          const r = KO_RARITY[m[1]];
          const ok = e.choices.some((c) => c.chance && Math.round(c.chance.p * 100) === Number(m[2]) && JSON.stringify(c.chance.effects ?? []).includes(`"rarity":"${r}"`));
          if (!ok) bad.push(`${e.id} ${where}: "${s}" — ${m[1]} ${m[2]}% 인 선택지 효과가 없다`);
        }
      }
    }
    assert.deepEqual(bad, []);
  });

  test('유물·소모품·코인 문구에도 없는 등급 이름이 없다', () => {
    const bad = [];
    for (const f of ['relics', 'items', 'coins', 'enemies', 'bosses']) {
      walk(load(f), (o) => {
        for (const k of ['name', 'text', 'desc', 'frontText', 'backText']) {
          const v = o[k];
          if (typeof v === 'string') for (const w of FAKE_GRADES) if (new RegExp(`${w}\\s*(확률|코인|유물|등급)`).test(v)) bad.push(`${f}: ${v}`);
        }
      });
    }
    assert.deepEqual(bad, []);
  });
});

// FX29b: 안내문·라벨이 말하는 소모품/코인/유물의 **이름·개수**가 효과 정의(고정 id / 무작위)와 맞는지.
// 자판기 외계인: 안내 "식힘 캔디 2개" 인데 효과는 id 없는 `item`(무작위) → 과열 고추·해독제가 나왔다.
const NAMES = {
  item: Object.fromEntries(load('items').items.map((i) => [i.name, i.id])),
  coin: Object.fromEntries((COINS.coins ?? COINS).map((c) => [c.name, c.id])),
  relic: Object.fromEntries(load('relics').relics.map((r) => [r.name, r.id])),
};
const KIND_OF_OP = { item: 'item', relic: 'relic', addCoin: 'coin' };
const idOf = (o) => (o.op === 'addCoin' ? o.coin : o.id);
const isFixed = (o) => (o.op === 'relic' ? typeof o.id === 'string' : typeof idOf(o) === 'string' && idOf(o) !== 'randomCurse');

/** 한 선택지(분기 포함)가 주는 {kind: [효과...]} 목록들 — 메인 효과 + chance 분기(성공/else) 각각을 한 시나리오로. */
function scenarios(c) {
  const main = (c.effects ?? []).filter((o) => KIND_OF_OP[o.op]);
  const sc = [main];
  if (c.chance) {
    sc.push([...main, ...(c.chance.effects ?? []).filter((o) => KIND_OF_OP[o.op])]);
    sc.push([...main, ...(c.chance.else ?? []).filter((o) => KIND_OF_OP[o.op])]);
  }
  return sc;
}
const allOps = (c) => [...new Set(scenarios(c).flat())];
const mentioned = (s) => {
  const out = [];
  for (const [kind, map] of Object.entries(NAMES)) {
    for (const name of Object.keys(map)) if (name.length >= 2 && s.includes(name)) out.push({ kind, name, id: map[name] });
  }
  // 긴 이름이 짧은 이름을 포함하면(예: '행운 사탕' ⊃ …) 짧은 쪽은 버린다
  return out.filter((a) => !out.some((b) => b !== a && b.name.length > a.name.length && b.name.includes(a.name)));
};

describe('이벤트 안내문·라벨의 이름·개수 ↔ 효과(FX29b)', () => {
  test('안내문·라벨이 말하는 소모품·코인·유물 이름은 효과에 같은 고정 id 로 있다(무작위 효과로는 이름을 약속할 수 없다)', () => {
    const bad = [];
    for (const e of EVENTS) {
      const eventOps = e.choices.flatMap(allOps);
      for (const s of e.text ?? []) {
        for (const m of mentioned(s)) {
          // 본문은 정보 전달(상점 진열 등)일 수 있어 효과에 아예 없는 건 허용, "무작위 효과인데 이름을 약속"만 잡는다
          const ofKind = eventOps.filter((o) => KIND_OF_OP[o.op] === m.kind);
          if (ofKind.length && ofKind.every((o) => !isFixed(o))) bad.push(`${e.id} 본문: "${s}" — '${m.name}' 이라 했지만 ${m.kind} 효과는 전부 무작위`);
        }
      }
      for (const c of e.choices) {
        const ops = allOps(c);
        for (const m of mentioned(c.label)) {
          const fixed = ops.some((o) => KIND_OF_OP[o.op] === m.kind && isFixed(o) && idOf(o) === m.id);
          if (!fixed) bad.push(`${e.id} 라벨: "${c.label}" — '${m.name}' 이 효과(고정 ${m.kind} id)에 없다`);
        }
      }
    }
    assert.deepEqual(bad, []);
  });

  test('"소모품 N"·"<소모품 이름> N개" 표기의 N 은 효과의 소모품 수와 같고, 무작위 효과면 본문·라벨이 "무작위" 라고 말한다', () => {
    const bad = [];
    for (const e of EVENTS) {
      const eventItems = e.choices.flatMap(allOps).filter((o) => o.op === 'item');
      const randomItem = eventItems.some((o) => !isFixed(o));
      const bodyLine = (e.text ?? []).join(' ');
      // 본문이 소모품 개수·이름을 약속하는 이벤트는, 무작위 소모품 효과가 있다면 "무작위" 를 말해야 한다
      if (randomItem && /소모품\s*\d|(캔디|사탕|젤리|소다|민트|고추|향|렌즈|포장)\s*\d+\s*개/.test(bodyLine) && !/무작위/.test(bodyLine)) bad.push(`${e.id} 본문: "${bodyLine}" — 무작위 소모품인데 "무작위" 가 없다`);
      for (const c of e.choices) {
        const sc = scenarios(c).map((ops) => ops.filter((o) => o.op === 'item').length);
        const m = c.label.match(/소모품\s*(\d+)/);
        if (m && !sc.includes(Number(m[1]))) bad.push(`${e.id} 라벨: "${c.label}" — 소모품 ${m[1]} ≠ 효과 [${[...new Set(sc)]}]`);
        const rnd = scenarios(c).flat().some((o) => o.op === 'item' && !isFixed(o));
        if (rnd && m && !/무작위/.test(c.label) ) bad.push(`${e.id} 라벨: "${c.label}" — 무작위 소모품인데 라벨에 "무작위" 가 없다`);
      }
    }
    assert.deepEqual(bad, []);
  });

  test('"코인 N"·"유물 N" 개수 표기는 효과 수와 같다(코인: addCoin/coinChoice, 유물: relic)', () => {
    const bad = [];
    const cnt = (ops, f) => ops.filter(f).reduce((n, o) => n + (o.n ?? o.count ?? 1), 0);
    for (const e of EVENTS) {
      for (const c of e.choices) {
        const scs = scenarios(c);
        const combatRelic = (c.effects ?? []).filter((o) => o.op === 'combat' && o.rewards && o.rewards.relic).length; // "이기면 보스 유물 1" 은 전투 보상
        // 유물은 라벨에 "유물 N" 이 한 번뿐일 때만(종류가 섞인 "저주 유물 1, 보스 유물 1" 은 종류별로 나눠 셀 수 없어 건너뛴다)
        const m1 = (c.label.match(/유물/g) ?? []).length === 1 && c.label.match(/유물\s*(\d+)(?!\s*%)/);
        if (m1) { const ns = scs.map((ops) => cnt(ops, (o) => o.op === 'relic') + combatRelic); if (!ns.includes(Number(m1[1]))) bad.push(`${e.id}: "${c.label}" — 유물 ${m1[1]} ≠ [${[...new Set(ns)]}]`); }
        const m2 = !/제거|→/.test(c.label) && c.label.match(/저주 코인\s*(\d+)/); // 제거·변환("저주 코인 1장 → 고급 코인")은 받는 게 아니라 건너뛴다
        if (m2) { const ns = scs.map((ops) => cnt(ops, (o) => o.op === 'addCoin' && /^CUR_|randomCurse/.test(o.coin))); if (!ns.includes(Number(m2[1]))) bad.push(`${e.id}: "${c.label}" — 저주 코인 ${m2[1]} ≠ [${[...new Set(ns)]}]`); }
      }
    }
    assert.deepEqual(bad, []);
  });

  test('전 이벤트 32종을 검사한다', () => {
    assert.equal(EVENTS.length, 32);
  });
});
