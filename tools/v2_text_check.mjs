// M1: 플레이어 문구 ↔ 엔진 계산 대조(data/v2). 코드를 바꾸지 않고 읽기만 한다.
//  1. 코인 면 텍스트 전수 = faceText(면 정의)  2. 던지기 드라이런 표본 ≥ 200: 면 텍스트의 🔥n = tossOdds.heatAdded, 배수·터질 확률 = 상수표
//  3. 유물 문구 수치 = 수정자  4. 소모품 문구 수치 = 효과  5. 적 vibe 문구의 상태 수치 = 행동 데이터  6. 업적 stat 이름 = summarizeRun 키
//  7. 키워드 축복·징크스 % = BLESS_PCT
// 사용: node tools/v2_text_check.mjs [--samples 200] [--verbose]   종료 코드: 불일치 있으면 1
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as V2 from '../src/shared/v2/index.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const SAMPLES = Number(args[args.indexOf('--samples') + 1]) || 200;
const verbose = args.includes('--verbose');
const FILES = ['coins', 'species', 'relics', 'items', 'enemies', 'bosses', 'events', 'acts', 'achievements', 'constants', 'keywords', 'help'];
const raw = {};
for (const n of FILES) raw[n] = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'v2', `${n}.json`), 'utf8'));
const content = V2.createContent(raw);
const K = content.constants;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const num = (s) => Number(String(s).replace('−', '-'));

const problems = [];
const bad = (where, msg) => problems.push(`${where}: ${msg}`);
const counts = {};
const tick = (k) => { counts[k] = (counts[k] || 0) + 1; };

// ── 1. 면 텍스트 전수 ───────────────────────────────────────────
const names = Object.fromEntries(raw.coins.coins.map((c) => [c.id, c.name]));
function upFace(def, F) {
  const u = def.up && def.up[F];
  if (!u) return null;
  return { heat: u.heat ?? def.faces[F].heat, instant: 'instant' in u ? u.instant : def.faces[F].instant, payout: 'payout' in u ? u.payout : def.faces[F].payout, text: u.text };
}
for (const c of raw.coins.coins) {
  for (const F of ['H', 'T']) {
    const f = c.faces[F];
    tick('faces');
    const want = V2.faceTextPlain(f, { names, curse: c.curse ?? null });
    if (f.text !== want) bad(`${c.id}.${F}`, `텍스트 "${f.text}" ≠ faceText "${want}"`);
    const u = upFace(c, F);
    if (u) {
      tick('faces');
      const wantU = V2.faceTextPlain(u, { names });
      if (u.text !== wantU) bad(`${c.id}.up${F}`, `텍스트 "${u.text}" ≠ faceText "${wantU}"`);
    }
  }
}

// ── 2. 던지기 드라이런 표본 ──────────────────────────────────────
function battleRun(seed, speciesId) {
  const { run } = V2.createRun(content, { seed, speciesId, dose: 0 });
  const node = run.map.nodes.find((n) => n.type === 'combat');
  run.map.start.push(node.id);
  return V2.dispatchRun(content, run, { type: 'selectNode', node: node.id }).run;
}
const SPECIES = raw.species.species.map((s) => s.id);
let samples = 0;
let seed = 1;
const rand = (() => { let x = 12345; return () => ((x = (x * 1103515245 + 12345) >>> 0) / 2 ** 32); })();
while (samples < SAMPLES && seed < 400) {
  let run = battleRun(seed, SPECIES[seed % SPECIES.length]);
  seed += 1;
  for (let step = 0; step < 40 && run.battle && run.battle.phase === 'toss' && run.battle.pending === null; step++) {
    const st = run.battle;
    for (const c of st.hand) {
      const o = V2.tossOdds(content, st, { inst: c.inst });
      if (!o) continue;
      const def = content.getCoin(c.id);
      for (const F of ['H', 'T']) {
        const of = o.faces[F];
        if (!of) continue;
        const face = (c.up && c.up[F] && upFace(def, F)) || def.faces[F];
        const m = /^🔥(\d+)\s/.exec(face.text);
        const textHeat = m ? Number(m[1]) : 0;
        samples += 1;
        tick('samples');
        if (textHeat !== face.heat) bad(`${c.id}.${F}`, `텍스트 🔥${textHeat} ≠ 면 열기 ${face.heat}`);
        const expAdded = st.modifiers.noHeat ? 0 : Math.min(face.heat, K.HEAT_MAX - st.player.heat);
        if (!of.uncertain && of.heatAdded !== expAdded) bad(`${c.id}.${F} seed${seed - 1}`, `heatAdded ${of.heatAdded} ≠ 🔥${face.heat} 기대 ${expAdded}(열기 ${st.player.heat})`);
        const expMult = K.MULT_PCT[of.heatFinal] + st.modifiers.multBonus;
        if (of.mult !== expMult) bad(`${c.id}.${F} seed${seed - 1}`, `배수 ${of.mult} ≠ MULT_PCT[${of.heatFinal}]+${st.modifiers.multBonus}`);
        const expBust = of.heatFinal > 0 ? K.BUST_PCT[clamp(of.heatFinal - st.modifiers.safeHeat, 0, K.HEAT_MAX)] : 0;
        if (of.pBust !== expBust) bad(`${c.id}.${F} seed${seed - 1}`, `터질 확률 ${of.pBust} ≠ BUST_PCT ${expBust}`);
      }
    }
    // 진행: 손이 있으면 70% 던지기, 아니면 정산
    const action = st.hand.length && rand() < 0.7 ? { type: 'toss', inst: st.hand[Math.floor(rand() * st.hand.length)].inst } : { type: 'cashout' };
    try { run = V2.dispatchRun(content, run, { type: 'battle', action }).run; } catch (e) { break; }
    if (run.battle && run.battle.pending !== null) {
      try { run = V2.dispatchRun(content, run, { type: 'battle', action: { type: 'choose', index: 0 } }).run; } catch (e) { break; }
    }
  }
}

// ── 3. 유물 문구 수치 = 수정자 ──────────────────────────────────
const MOD_RULES = [
  [/앞면 확률 ([+−-]\d+)%/, 'headsBonus', (v) => v],
  [/턴당 뽑기 ([+−-]\d+)/, 'drawPerTurn', (v) => v],
  [/터질 확률이 열기 (\d)칸 (낮아|높아)/, 'safeHeat', (v, m) => (m[2] === '낮아' ? v : -v)],
  [/정산 배수 \+(\d\.\d)/, 'multBonus', (v) => Math.round(v * 100)],
  [/최대 체력 ([+−-]\d+)/, 'maxHp', (v) => v],
  [/잭팟 확률 \+(\d+)%/, 'jackpotBonus', (v) => v],
  [/손 상한 ([+−-]\d+)/, 'handMax', (v) => v],
  [/소모품 칸 \+(\d+)/, 'itemSlots', (v) => v],
  [/상점 (\d+)% 할인/, 'shopDiscountPct', (v) => v],
  [/방어의 (\d+)%가 남는다/, 'keepBlockPct', (v) => v],
  [/뒷면 효과 첫 수치 \+(\d+)/, 'tailsBonus', (v) => v],
  [/별빛 조각 보상 \+(\d+)%/, 'goldBonusPct', (v) => v],
  [/휴식 회복 \+(\d+)/, 'restHealBonus', (v) => v],
  [/건너뛰면 별빛 조각을 (\d+) 더 받아요/, 'skipGoldBonus', (v) => v],
  [/터지면 받는 피해가 (\d)배예요/, 'bustDamagePct', (v) => v * 100],
];
for (const r of raw.relics.relics) {
  const mods = r.modifiers || {};
  for (const [re, key, conv] of MOD_RULES) {
    const m = re.exec(r.text);
    if (!m) continue;
    tick('relicNums');
    const want = conv(num(m[1]), m);
    if ((mods[key] ?? 0) !== want && !(key === 'maxHp' && !(key in mods) && /전투|정산|회복/.test(r.text))) bad(r.id, `"${m[0]}" ↔ ${key}=${mods[key]}`);
  }
}

// ── 4. 소모품 문구 수치 = 효과 ──────────────────────────────────
const ITEM_RULES = [
  [/축복 (\d+)/, (e) => e.op === 'apply' && e.status === 'blessed'], [/코인 (\d+)장을 뽑아요/, (e) => e.op === 'draw'], [/열기를 (\d+) 낮춰요/, (e) => e.op === 'cool'],
  [/열기를 (\d+) 올려요/, (e) => e.op === 'heat'], [/체력 (\d+)를 회복/, (e) => e.op === 'heal'], [/방어 (\d+)/, (e) => e.op === 'block'], [/피해 (\d+)/, (e) => e.op === 'damage'],
];
for (const it of raw.items.items) {
  for (const [re, pick] of ITEM_RULES) {
    const m = re.exec(it.text);
    if (!m) continue;
    tick('itemNums');
    const e = (it.effects || []).find(pick);
    if (!e || e.n !== Number(m[1])) bad(it.id, `"${m[0]}" ↔ 효과 ${e ? e.n : '없음'}`);
  }
}

// ── 5. 적 vibe 문구의 상태 수치 = 행동 데이터 ─────────────────────
const KO_STATUS = { 징크스: 'jinx', 불씨: 'ember' };
function playerApplies(e) {
  const out = [];
  const moveSum = (effects) => {
    const sums = {};
    for (const x of effects || []) if (x.op === 'apply' && (x.target ?? 'player') === 'player') sums[x.status] = (sums[x.status] || 0) + (x.n ?? 1);
    return sums;
  };
  for (const m of Object.values(e.moves || {})) out.push(moveSum(m.effects));
  const walkAi = (ai) => { for (const p of (ai && ai.phases) || []) { if (p.onEnter) out.push(moveSum(p.onEnter)); if (p.ai) walkAi(p.ai); } if (ai && ai.fallback) walkAi(ai.fallback); };
  walkAi(e.ai);
  return out;
}
const ALL_ENEMIES = [...raw.enemies.enemies, ...raw.bosses.bosses];
for (const e of ALL_ENEMIES) {
  if (!e.vibe || !e.vibe.text) continue;
  // 파티 대표(행동 없음)는 구성원의 행동으로 본다
  const members = Object.keys(e.moves || {}).length ? [e] : ALL_ENEMIES.filter((x) => (e.party || []).includes(x.id));
  const sums = members.flatMap(playerApplies);
  for (const m of e.vibe.text.matchAll(/(징크스|불씨) (\d+)/g)) {
    tick('vibeNums');
    const key = KO_STATUS[m[1]];
    if (!sums.some((s) => s[key] === Number(m[2]))) bad(e.id, `vibe "${m[0]}" 에 맞는 행동 없음(행동별 합: ${sums.map((s) => s[key] ?? 0).join('/')})`);
  }
}

// ── 6. 업적 stat 이름 = summarizeRun 키 ───────────────────────────
const sumRun = V2.summarizeRun(content, battleRun(3, SPECIES[0]));
for (const a of raw.achievements.achievements) {
  if (!a.cond || a.cond.stat === undefined) continue;
  tick('achStats');
  if (a.cond.scope !== 'account' && !(a.cond.stat in sumRun.stats)) bad(a.id, `stat ${a.cond.stat} 이 summarizeRun.stats 에 없다`);
}

// ── 7. 키워드 축복·징크스 % ─────────────────────────────────────
for (const k of raw.keywords.keywords) {
  if (k.id === 'blessed' || k.id === 'jinx') {
    tick('kwNums');
    if (!k.long.includes(`${K.BLESS_PCT}%`)) bad(`keywords.${k.id}`, `"${k.long}" 에 ${K.BLESS_PCT}% 없음`);
  }
}

console.log('v2 문구 ↔ 엔진 대조', JSON.stringify(counts));
if (verbose) for (const p of problems) console.log(' -', p);
console.log(problems.length ? `불일치 ${problems.length}건\n${problems.slice(0, 40).map((p) => '  - ' + p).join('\n')}` : '불일치 0');
process.exitCode = problems.length ? 1 : 0;
