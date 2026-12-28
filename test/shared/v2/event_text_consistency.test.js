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
