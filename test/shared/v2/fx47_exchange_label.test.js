// FX47-5: "1:1 교환" 같은 비율 이름표는 실제 교환 내용과 어긋나기 쉽다 — v2 이벤트·상점 문구는 무엇을 무엇으로 바꾸는지 직접 적는다.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const EVENTS = JSON.parse(readFileSync(new URL('../../../data/v2/events.json', import.meta.url), 'utf8')).events;
const strs = (e) => [e.name, ...(e.text ?? []), ...e.choices.flatMap((c) => [c.label, c.resultText, c.chance?.resultText, c.chance?.elseText].filter(Boolean))];

describe('교환 문구(FX47-5)', () => {
  test('비율 이름표("1:1 교환"·"등가교환") 가 이벤트 문구에 없다', () => {
    const bad = [];
    for (const e of EVENTS) for (const s of strs(e)) if (/\d\s*:\s*\d|등가\s*교환|\d\s*대\s*\d/.test(s)) bad.push(`${e.id}: ${s}`);
    assert.deepEqual(bad, []);
  });

  test('재화를 받고 코인·유물을 내주는 선택지는 라벨에 내주는 것과 받는 별빛 조각 수가 둘 다 적힌다', () => {
    const bad = [];
    for (const e of EVENTS) {
      for (const c of e.choices) {
        const ef = c.effects ?? [];
        const gives = ef.filter((o) => o.op === 'removeCoin' || o.op === 'loseRelic');
        const gold = ef.filter((o) => o.op === 'gold' && o.n > 0).map((o) => o.n).concat(ef.filter((o) => o.op === 'loseRelic' && o.gold).map((o) => o.gold));
        if (!gives.length || !gold.length) continue;
        const what = gives.some((o) => o.op === 'removeCoin') ? '코인' : '유물';
        if (!c.label.includes(what)) bad.push(`${e.id}: "${c.label}" — 내주는 ${what} 가 라벨에 없다`);
        for (const g of gold) if (!c.label.includes(String(g))) bad.push(`${e.id}: "${c.label}" — 받는 ${g} 가 라벨에 없다`);
      }
    }
    assert.deepEqual(bad, []);
  });
});
