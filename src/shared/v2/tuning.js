// Rules v2 튜닝 적용(BAL2) — `data/v2/tuning.json`(RawContentV2 의 `tuning` 키)을 콘텐츠 원본에 얹는다. 순수 함수, 입력 불변.
// tuning 이 없거나 비어 있으면 입력을 그대로 돌려준다(= 현재 동작).
// 스키마(모두 선택):
//   constants      : 상수 얕은 덮어쓰기 { BUST_PCT, MULT_PCT, HEAT_CARRY_MODE, HEAT_DECAY_FLAT, HEAT_CARRY_PCT, ENEMY_HP_PCT, BOSS_HP_PCT, ENEMY_DMG_PCT, … }
//   shopPricePct   : 상점 코인·유물·서비스 가격 배율(%, 기본 100)
//   goldPct        : 전투 골드 보상 배율(%, 기본 100)
//   faceHeatMap    : 면 열기 재배치 { "3": 2 } — 코인 면·강화 면의 heat 값을 키 → 값으로 바꾼다(면 열기 산정 경계)
//   faceHeatRule   : { dmg: [1칸 하한, 2칸 하한, 3칸 하한], blockMin } — 면 열기 산정 경계(기본 [1,6,9]). 피해 합으로 정한 기존 열기를 새 경계로 다시 산정하고(즉시 효과·코인 가산분은 보존),
//                    blockMin 이상의 방어 합을 가진 면은 열기 +1(최대 3). 코인·강화 면 모두 적용
//   actHpPct       : { "1": 100, "2": 110, "3": 120 } — 막별 적(보스 포함) 체력 배율(%). 전역 배율 ENEMY_HP_PCT 위에 곱해진다
//   heatPunish     : { when: 5, mulPct: 130, kinds: ["normal","elite"] } — 반응형 의도 확대(REDESIGN §9.3): 순차·가중 AI 적마다 "플레이어 열기 ≥ when 이면 가장 센 공격을 mulPct% 로" 규칙을
//                    앞에 얹는다(원 AI 는 fallback). 턴을 열기 높게 끝내는 플레이를 벌한다
//   heatUp         : { enabled, moves: [{ file: 'enemies'|'bosses', id, move, n, mechanic? }] } — 적 "달아오름"(DIFF1): enabled 면 지정한 적 행동 끝에
//                    { op:'heat', n, target:'player' }(플레이어 열기 +n)를 붙이고 mechanic(도감 설명)을 바꾼다. enabled 가 아니면 아무 일도 없다(중립 스위치)
//   patch          : [{ file, id, set: { "dot.path": value } }] — coins/species/relics/items/enemies/bosses 의 항목을 부분 수정(value null = 삭제)
import { DEFAULT_CONSTANTS_V2 } from './constants.js';
import { dmgSum } from './migrate.js';

const ROOT_KEY = { coins: 'coins', species: 'species', relics: 'relics', items: 'items', enemies: 'enemies', bosses: 'bosses' };
const scale = (n, pct) => Math.max(1, Math.round((n * pct) / 100));

// FX78: 면 문구의 열기 접두("🔥N ")를 유효 heat(튜닝 반영 후)에 맞춘다 — heat 0 은 접두 없음. 바뀔 면이 없으면 입력을 그대로 돌려준다(멱등).
const HEAT_LEAD = /^🔥\d+\s*/u;
export const heatText = (text, heat) => {
  const body = String(text ?? '').replace(HEAT_LEAD, '');
  return heat > 0 ? `🔥${heat} ${body}` : body;
};
export function syncHeatText(raw) {
  const faces = [];
  for (const c of raw?.coins?.coins ?? []) for (const g of [c.faces, c.up]) for (const k of ['H', 'T']) if (g?.[k]?.text !== undefined) faces.push([c.id, g === c.up, k]);
  const stale = ([id, up, k]) => { const c = raw.coins.coins.find((x) => x.id === id); const f = (up ? c.up : c.faces)[k]; return f.text !== heatText(f.text, f.heat ?? 0); };
  if (!faces.some(stale)) return raw;
  const out = structuredClone(raw);
  for (const c of out.coins.coins) for (const g of [c.faces, c.up]) for (const k of ['H', 'T']) { const f = g?.[k]; if (f?.text !== undefined) f.text = heatText(f.text, f.heat ?? 0); }
  return out;
}

export function applyTuning(raw) {
  return syncHeatText(applyTuningRaw(raw));
}

function applyTuningRaw(raw) {
  const t = raw?.tuning;
  if (!t || typeof t !== 'object' || Object.keys(t).length === 0) return raw;
  const out = structuredClone(raw);
  const K = { ...DEFAULT_CONSTANTS_V2, ...(out.constants ?? {}), ...(t.constants ?? {}) };
  const out_K = { ...(out.constants ?? {}), ...(t.constants ?? {}) };
  if (t.shopPricePct !== undefined && t.shopPricePct !== 100) {
    const S = structuredClone(K.SHOP);
    for (const k of Object.keys(S.coinPrice)) S.coinPrice[k] = scale(S.coinPrice[k], t.shopPricePct);
    for (const k of Object.keys(S.relicPrice)) S.relicPrice[k] = scale(S.relicPrice[k], t.shopPricePct);
    for (const k of Object.keys(S.relicPriceByRarity ?? {})) S.relicPriceByRarity[k] = scale(S.relicPriceByRarity[k], t.shopPricePct);
    for (const k of Object.keys(S.service)) S.service[k] = scale(S.service[k], t.shopPricePct);
    out_K.SHOP = S;
  }
  if (t.goldPct !== undefined && t.goldPct !== 100) {
    const G = {};
    for (const [k, [a, b]] of Object.entries(K.GOLD)) G[k] = [scale(a, t.goldPct), scale(b, t.goldPct)];
    out_K.GOLD = G;
  }
  out.constants = out_K;
  if (t.faceHeatMap) {
    const map = (f) => { if (f && f.heat !== undefined && t.faceHeatMap[String(f.heat)] !== undefined) f.heat = t.faceHeatMap[String(f.heat)]; };
    for (const c of out.coins.coins) {
      for (const k of ['H', 'T']) { map(c.faces?.[k]); map(c.up?.[k]); }
    }
  }
  if (t.faceHeatRule) {
    const [a1, a2, a3] = t.faceHeatRule.dmg ?? [1, 6, 9];
    const bm = t.faceHeatRule.blockMin ?? null;
    const tier = (d, x1, x2, x3) => (d >= x3 ? 3 : d >= x2 ? 2 : d >= x1 ? 1 : 0);
    const blockSum = (list) => {
      let b = 0;
      for (const e of list || []) {
        if (e && e.op === 'block') b += e.n || 0;
        else if (e && e.op === 'if') b += Math.max(blockSum(e.then), blockSum(e.else));
      }
      return b;
    };
    const redo = (f, base) => {
      if (!f || f.heat === undefined) return; // 강화 면이 열기를 따로 안 적으면 원 면 값을 따른다
      const pay = f.payout ?? base?.payout ?? [];
      const d = Math.floor(dmgSum(pay));
      let h = (f.heat ?? 0) - tier(d, 1, 6, 9) + tier(d, a1, a2, a3);
      if (bm !== null && blockSum(pay) >= bm) h += 1;
      f.heat = Math.max(0, Math.min(3, h));
    };
    for (const c of out.coins.coins) for (const k of ['H', 'T']) { redo(c.faces?.[k]); if (c.up?.[k]) redo(c.up[k], c.faces?.[k]); }
  }
  if (t.actHpPct) {
    for (const file of ['enemies', 'bosses']) {
      for (const e of out[file][file]) {
        const pct = t.actHpPct[String(e.act)];
        if (pct !== undefined) e.hp = Math.max(1, Math.round((e.hp * pct) / 100));
      }
    }
  }
  if (t.heatPunish) {
    const { when = 5, mulPct = 130, kinds = ['normal', 'elite'] } = t.heatPunish;
    const hit = (m) => (m.effects || []).reduce((a, e) => a + (e.op === 'damage' && e.target === 'player' ? (e.n || 0) * (e.times ?? 1) : 0), 0);
    for (const e of out.enemies.enemies) {
      if (!kinds.includes(e.kind) || !e.ai || !['sequence', 'weighted'].includes(e.ai.type)) continue;
      const best = Object.entries(e.moves).map(([k, m]) => [k, hit(m)]).sort((x, y) => y[1] - x[1])[0];
      if (!best || best[1] <= 0) continue;
      const mv = e.moves[best[0]].effects.find((x) => x.op === 'damage' && x.target === 'player');
      e.moves.punish = { name: '열기 응징', effects: [{ ...mv, n: Math.max(1, Math.round((mv.n * mulPct) / 100)) }] };
      e.ai = { type: 'reactive', rules: [{ when: { var: 'playerHeat', op: '>=', value: when }, move: 'punish' }], fallback: e.ai };
    }
  }
  for (const p of t.patch ?? []) {
    const list = out[p.file]?.[ROOT_KEY[p.file]];
    const item = list?.find((x) => x.id === p.id);
    if (!item) throw new Error(`tuning.patch: ${p.file}/${p.id} 없음`);
    for (const [path, value] of Object.entries(p.set)) {
      const keys = path.split('.');
      let o = item;
      for (const k of keys.slice(0, -1)) o = o[k];
      if (value === null) delete o[keys.at(-1)];
      else o[keys.at(-1)] = value;
    }
  }
  if (t.heatUp?.enabled) {
    for (const h of t.heatUp.moves ?? []) {
      const e = out[h.file]?.[ROOT_KEY[h.file]]?.find((x) => x.id === h.id);
      const mv = e?.moves?.[h.move];
      if (!mv) throw new Error(`tuning.heatUp: ${h.file}/${h.id}.${h.move} 없음`);
      mv.effects = [...(mv.effects ?? []), { op: 'heat', n: h.n, target: 'player' }];
      if (h.mechanic) e.mechanic = h.mechanic;
    }
  }
  return out;
}
