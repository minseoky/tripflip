#!/usr/bin/env node
// TRIPFLIP 이벤트 기대값 계산기 — data/events.json 의 각 선택지를 "별빛 조각·체력·최대 체력·기타 자산" 기대값으로 환산한다.
// 실행: node tools/bot/event_ev.mjs   (의존성 0, 마크다운 표 stdout). 결과는 docs/BALANCE_NOTES_C4.md 에 붙인다.
// 환산 기준(GDD §6.3·§13.3·RULES §13.4): 일반 유물 140골드, 보스 유물 200, 소모품 50, 희귀 코인 3택1 70, 전설 1택 110, 일반 1택 45,
//   코인 제거 1장 60(첫 제거 가격), 면 강화 75, 합성 50, 리포지 45, 체력 1 = 2골드(점수식 hp×2), 최대 체력 1 = 10골드(REL_neon_heart +12 ≈ 140),
//   행운 기본 1 = 4골드(REL_weighted_coin +5 ≈ 유물 1/7), 안전선 +1 = 140(REL_chill_stone), 드로우 −1/턴 = −100, 예지 2 = 20.
//   전투(이벤트 전투)는 보상 가치 − 예상 체력 손실(정예 20·일반 쌍 10)×2 로 근사.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const ev = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'events.json'), 'utf8')).events;

const V = { relicCommon: 140, relicBoss: 200, relicEvent: 150, item: 50, coinUnc3: 70, coinRare: 110, coinAny1: 45, coinUnc1: 55,
  remove: 60, upgrade: 75, merge: 50, reforge: 45, swap: 40, hp: 2, maxHp: 10, luckBase: 4, tripSafe: 140, drawPerTurn: 100, foresee: 10,
  addCoinCommon: 30, addCoinUnc: 55, curse: -70, eliteHpLoss: 20, normalPairHpLoss: 10, bossReveal: 15, skipElite: 60 };

function value(effects, acc) {
  for (const e of effects) {
    switch (e.op) {
      case 'gold': acc.gold += e.n; break;
      case 'heal': acc.hp += (e.scale || e.n >= 999) ? 25 : e.n; break;     // 체력 전부 회복(n ≥ 999)은 평균 결손 25 로 근사
      case 'loseHp': acc.hp -= e.n; break;
      case 'maxHp': acc.maxHp += e.n; break;
      case 'relic': acc.other += e.id ? V.relicEvent : e.kind === 'boss' ? V.relicBoss : V.relicCommon; acc.notes.push(e.id || `유물(${e.kind})`); break;
      case 'item': acc.other += V.item; acc.notes.push(e.id || '소모품'); break;
      case 'coinChoice': acc.other += e.rarity === 'rare' ? V.coinRare : e.rarity === 'uncommon' ? (e.count >= 3 ? V.coinUnc3 : V.coinUnc1) : V.coinAny1; acc.notes.push(`코인${e.count ?? 3}택1(${e.rarity ?? '가중'})`); break;
      case 'upgradeFace': acc.other += V.upgrade; acc.notes.push('강화'); break;
      case 'removeCoin': acc.other += e.scope === 'allCurses' ? 90 : V.remove * (e.n ?? 1); acc.notes.push(e.scope === 'allCurses' ? '저주 전부 제거' : `제거${e.n ?? 1}`); break;   // 저주 평균 1.5장
      case 'mergeCoin': acc.other += V.merge; acc.notes.push('합성'); break;
      case 'transformCoin': acc.other += e.rarity === 'rare' ? V.coinRare : e.face ? V.reforge : 45; acc.notes.push(e.face ? '리포지' : `변환(${e.rarity ?? '동급'})`); break;
      case 'swapFaces': acc.other += V.swap; acc.notes.push('양면 교환'); break;
      case 'addCoin': acc.other += e.coin.startsWith('CUR_') ? V.curse : e.coin.startsWith('UNC_') ? V.addCoinUnc : V.addCoinCommon + (e.up ? 40 : 0); acc.notes.push(e.coin); break;
      case 'modifier': acc.other += e.key === 'luckBase' ? e.n * V.luckBase : e.key === 'tripSafe' ? e.n * V.tripSafe : e.key === 'drawPerTurn' ? e.n * V.drawPerTurn
        : e.key === 'startSpikes' ? e.n * 70 : e.key === 'startForesight' ? e.n * 70 : 0; acc.notes.push(`${e.key}${e.n > 0 ? '+' : ''}${e.n}`); break;   // 가시 팔찌(가시 2)=140, 수정 구슬(예지 2)=140 기준 절반
      case 'foresee': acc.other += e.n * V.foresee; acc.notes.push(`예지${e.n}`); break;
      case 'setFlag': acc.other += e.flag === 'skip_final_elite' ? V.skipElite : e.flag === 'boss_revealed' ? V.bossReveal : 0; acc.notes.push(`flag:${e.flag}`); break;
      case 'combat': {
        const r = e.rewards || {};
        const elite = e.encounter.some((id) => id.startsWith('EL_'));
        acc.gold += r.gold || 0;
        acc.hp -= elite ? V.eliteHpLoss : V.normalPairHpLoss;
        acc.other += (r.relic === 'boss' ? V.relicBoss : r.relic ? V.relicCommon : 0) + (r.item ? V.item : 0) + (r.coinChoice ? V.coinAny1 : 0);
        acc.notes.push(`전투[${e.encounter.join('+')}]`); break;
      }
      case 'loseRelic': acc.gold += e.gold || 0; acc.other -= V.relicCommon; acc.notes.push('유물 상실'); break;
      case 'nextCombat': acc.other += e.n * 8; acc.notes.push(`다음 전투 ${e.status}${e.n}`); break;     // 축복 3 ≈ 한 전투 행운 +15 ≈ 소모품 반값
      case 'shop': acc.other += Math.round((e.discountPct || 0) * 1.4); acc.notes.push(`특수 상점 −${e.discountPct}%${e.single ? '(1개)' : ''}`); break; // 유물 140 기준 할인액
      case 'if': value(e.then, acc); break;
      case 'repeat': for (let i = 0; i < e.n; i++) value(e.effects, acc); break;
      default: acc.notes.push(`?${e.op}`);
    }
  }
  return acc;
}
const fresh = () => ({ gold: 0, hp: 0, maxHp: 0, other: 0, notes: [] });
const total = (a) => a.gold + a.hp * V.hp + a.maxHp * V.maxHp + a.other;
const f = (n) => (n >= 0 ? '+' : '') + Math.round(n);

const rows = [];
const perEvent = [];
for (const e of ev) {
  const choiceEv = [];
  for (const c of e.choices) {
    const base = value(c.effects, fresh());
    let exp;
    if (c.chance) {
      const a = value(c.chance.effects, fresh()), b = value(c.chance.else, fresh());
      const p = c.chance.p;
      exp = { gold: base.gold + p * a.gold + (1 - p) * b.gold, hp: base.hp + p * a.hp + (1 - p) * b.hp, maxHp: base.maxHp + p * a.maxHp + (1 - p) * b.maxHp,
        other: base.other + p * a.other + (1 - p) * b.other, notes: [...base.notes, `${p * 100}%→${a.notes.join('/') || '-'} | ${b.notes.join('/') || '-'}`] };
    } else exp = base;
    const t = total(exp);
    choiceEv.push(t);
    rows.push(`| ${e.id} | ${c.label} | ${f(exp.gold)} | ${f(exp.hp)} | ${f(exp.maxHp)} | ${f(exp.other)} | **${f(t)}** | ${exp.notes.join(', ')} |`);
  }
  perEvent.push({ id: e.id, acts: e.acts ? e.acts.join('') : '공용', best: Math.max(...choiceEv), avg: choiceEv.reduce((x, y) => x + y, 0) / choiceEv.length, spread: Math.max(...choiceEv) - Math.min(...choiceEv) });
}
console.log('### A. 선택지별 기대 가치(골드 환산)');
console.log('| 이벤트 | 선택지 | 골드 | 체력 | 최대체력 | 기타 가치 | 합계 | 내역 |');
console.log('|---|---|---|---|---|---|---|---|');
rows.forEach((r) => console.log(r));
console.log('\n### B. 이벤트별 요약(최선 선택 가치 / 선택지 평균 / 선택지 간 격차)');
console.log('| 이벤트 | 막 | 최선 | 평균 | 격차 |');
console.log('|---|---|---|---|---|');
perEvent.forEach((p) => console.log(`| ${p.id} | ${p.acts} | ${f(p.best)} | ${f(p.avg)} | ${Math.round(p.spread)} |`));
const bestAvg = perEvent.reduce((x, p) => x + p.best, 0) / perEvent.length;
const avgAvg = perEvent.reduce((x, p) => x + p.avg, 0) / perEvent.length;
console.log(`\n전체: 최선 선택 평균 ${f(bestAvg)} / 선택지 평균 ${f(avgAvg)} (GDD §6.3 '이벤트 ±30' 예산 — 막당 이벤트 약 2회 기준 골드 순변동 아래 C 표 참조)`);
// 골드만 따로
let gSum = 0, gN = 0;
for (const e of ev) for (const c of e.choices) {
  const base = value(c.effects, fresh());
  let g = base.gold;
  if (c.chance) g += c.chance.p * value(c.chance.effects, fresh()).gold + (1 - c.chance.p) * value(c.chance.else, fresh()).gold;
  gSum += g; gN++;
}
console.log(`\n### C. 골드 순변동만: 선택지 평균 ${f(gSum / gN)} 골드/선택 (이벤트 1회 ≈ 선택 1회)`);
