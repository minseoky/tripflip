// FX76: 잭팟 전수 점검 시뮬레이터 — 엔진(dispatch)을 직접 돌려 코인 하나의 앞면·뒷면·잭팟 결과 가치를 상황별로 잰다.
// 쓰는 곳: tools/fx76/jackpot_audit.mjs(표 docs/JACKPOT_AUDIT.md), test/shared/v2/fx76_jackpot_audit.test.js(속성 테스트).
//
// 비교 원칙(docs/JACKPOT_AUDIT.md §2): "효과"만 비교한다 — 잭팟의 규칙상 특성(열기 0·터짐 판정 없음)은 빼고 본다.
//  · 열기 배수 고정(MULT_PCT 전부 100)·터짐 확률 0 — 면 열기의 배수 이득·터짐 위험이 비교에 끼지 않게.
//  · 코인 면 열기(🔥)를 0 으로 — 앞·뒷면이 스스로 올린 열기가 열기 비례 수치·열기 조건에 끼지 않게(잭팟은 원래 0).
//  · 창: 토스 → (선택은 전 가짓수 중 최선) → 정산, 첫 플레이어 turnEnd 이벤트 전까지의 이벤트 합.
import { readFileSync } from 'node:fs';
import * as V from '../../src/shared/v2/index.js';
import { loadRawV2 } from '../../test/helpers/c1_v2.js';
import { startV2, tossAs, makePouchV2, arrangeHand } from '../../test/helpers/v2.js';

/** 가치 환산 가중치(단순 휴리스틱 — tools/bot 에 v2 면 가치 모델이 없어 여기서 정한다. 문서 §2 표와 같아야 한다). */
export const WEIGHTS = Object.freeze({
  damage: 1, // 적에게 준 피해 1
  block: 1, // 내 방어 1
  heal: 1, // 회복 1(실제 오른 체력)
  hpLoss: -1, // 내 체력 손실 1(자해·체력 −n)
  maxHp: 2, // 최대 체력 ±1
  draw: 3, // 뽑기 1장
  gold: 0.2, // 칩 1
  heat: 0, // 열기 ±1 — 전략마다 좋고 나쁨이 갈려 0(상충 분류에서 따로 본다)
  coinAddedCurse: -4, // 저주 코인 1장이 들어옴
  coinAdded: 2, // 저주가 아닌 코인 1장이 들어옴
  vanishCurse: 4, // 손의 저주 코인 1장 소멸
  vanishCoin: -3, // 손의 보통 코인 1장 소멸
  vanishSelf: -1, // 이 코인이 사라짐(일회용 소멸)
  player: { blessed: 2, jinx: -2, strength: 3, spikes: 1, ember: -1, weak: -3, vulnerable: -3, melt: -1.5 },
  enemy: { vulnerable: 3, weak: 3, melt: 1.5, strength: -3, spikes: -1 },
});

const PREV_COINS = ['BAS_jab', 'BAS_shell']; // 대표 직전 코인(시작 주머니 공통 2종 — 앞면 > 뒷면)
const HAND_CURSE = 'CUR_rust_lock'; // 손 저주 상황용: 손에 남으면 시점(자동으로 던져지지 않음, 창 밖에서 발동)

let cached = null;
/** 시뮬레이션 전용 콘텐츠(실제 tuning 적용 → 배수 고정·터짐 0·면 열기 0). rawEdit 로 코인 데이터를 바꿔 볼 수 있다. */
export function simContent({ rawEdit = null } = {}) {
  if (!rawEdit && cached) return cached;
  const raw = loadRawV2();
  raw.tuning = JSON.parse(readFileSync(new URL('../../data/v2/tuning.json', import.meta.url), 'utf8'));
  if (rawEdit) rawEdit(raw);
  raw.tuning.constants = { ...raw.tuning.constants, MULT_PCT: Array(11).fill(100), BUST_PCT: Array(11).fill(0), ATTACK_HAND_GUARANTEE: false };
  delete raw.tuning.faceHeatRule;
  delete raw.tuning.heatPunish;
  for (const d of raw.coins.coins) {
    for (const f of ['H', 'T']) {
      if (d.faces[f]) d.faces[f].heat = 0;
      if (d.up && d.up[f] && d.up[f].heat !== undefined) d.up[f].heat = 0;
    }
  }
  const C = V.createContent(raw);
  if (!rawEdit) cached = { V, C, raw };
  return rawEdit ? { V, C, raw } : cached;
}

/** 이벤트 목록 → 가치(가중치 합)와 내역. */
// FX77: 눌(NUL_*) 코인의 징크스는 대가가 아니라 이득(뒷면 전략에서 징크스는 뒷면을 부른다 — 주인님 판단). auditCoin 이 코인마다 잠시 바꾼다.
const NUL_JINX_WEIGHT = 2;
let jinxWeight = null;
export function valueOf(events, curseIds) {
  const cut = events.findIndex((e) => e.t === 'turnEnd' && e.side === 'player');
  const evs = cut < 0 ? events : events.slice(0, cut);
  const parts = {};
  const add = (k, v) => { parts[k] = (parts[k] ?? 0) + v; };
  for (const e of evs) {
    switch (e.t) {
      case 'damage':
        if (e.source === 'player' && e.target !== 'player') add('damage', e.amount);
        else if (e.target === 'player') add('hpLoss', e.hpLoss ?? e.amount);
        break;
      case 'block': if (e.target === 'player') add('block', e.delta); break;
      case 'heal': if (e.target === 'player') add('heal', e.amount); else add('enemyHeal', e.amount); break;
      case 'maxHp': if (e.target === 'player') add('maxHp', e.delta); break;
      case 'draw': add('draw', 1); break;
      case 'gold': add('gold', e.delta); break;
      case 'heat': add('heat', e.delta); break;
      case 'status': {
        const k = `${e.target === 'player' ? 'p' : 'e'}.${e.status}`;
        add(k, e.delta);
        break;
      }
      case 'coinAdded': add(curseIds.has(e.id) ? 'coinAddedCurse' : 'coinAdded', 1); break;
      case 'coinMoved':
        if (e.from === 'hand' && (e.to === 'vanish' || e.to === 'gone') && e.reason !== 'endTurn') add(curseIds.has(e.id) ? 'vanishCurse' : 'vanishCoin', 1);
        if (e.from === 'table' && (e.to === 'vanish' || e.to === 'gone') && e.reason !== 'cashout' && e.reason !== 'curseEnd' && e.reason !== 'bust') add('vanishSelf', 1);
        break;
      default: break;
    }
  }
  let v = 0;
  for (const [k, n] of Object.entries(parts)) {
    if (k === 'p.jinx' && jinxWeight !== null) v += jinxWeight * n;
    else if (k.startsWith('p.')) v += (WEIGHTS.player[k.slice(2)] ?? 0) * n;
    else if (k.startsWith('e.')) v += (WEIGHTS.enemy[k.slice(2)] ?? 0) * n;
    else if (k === 'enemyHeal') v -= n;
    else v += (WEIGHTS[k] ?? 0) * n;
  }
  return { v: Math.round(v * 100) / 100, parts };
}

/** 대표 상황 목록: 직전 코인(없음·잽/껍질 × 잭팟/앞/뒤) × 시작 열기(0·6) × 손 저주(없음·2장). */
export function scenarios({ full = true } = {}) {
  const prevs = [null];
  for (const id of PREV_COINS) for (const f of ['J', 'H', 'T']) prevs.push({ id, face: f });
  const out = [];
  for (const prev of prevs) for (const heat of full ? [0, 6] : [0]) for (const curses of full ? [0, 2] : [0]) out.push({ prev, heat, curses });
  return out;
}
export const scenarioKey = (sc) => `${sc.prev ? `${sc.prev.id === 'BAS_jab' ? '잽' : '껍질'}${sc.prev.face}` : '첫'}·열기${sc.heat}${sc.curses ? '·손저주' : ''}`;

// pending 선택은 전 가짓수(+ 건너뛰기)를 펼쳐 최선(가치 최대)을 고른다(플레이어가 고른다는 가정). 깊이 6 이후는 건너뛴다.
function finish(env, s, events, depth = 0) {
  const { V: VV, C } = env;
  if (s.pending) {
    // FX77: 자기 자신 뒤집기는 한 번까지만 센다 — 점멸 코인류가 자기를 번갈아 뒤집어 뽑기를 깊이 한도까지 쌓는 연쇄는 잭팟(면 잠금)이 못 따라 하는 버그성 이득이라 기준에서 뺀다.
    const src = s.pending.kind === 'flip' ? s.pending.source?.inst : null;
    const selfFlips = src ? events.filter((e) => e.t === 'flip' && e.inst === src).length : 0;
    const idxs = s.pending.options.map((o, index) => index).filter((index) => !(src && selfFlips >= 1 && s.pending.options[index] === src));
    const acts = depth < 6 ? [...idxs.map((index) => ({ type: 'choose', index })), { type: 'choose', skip: true }] : [{ type: 'choose', skip: true }];
    let best = null;
    for (const a of acts) {
      const r = VV.dispatch(C, structuredClone(s), a);
      const got = finish(env, r.state, [...events, ...r.events], depth + 1);
      if (!best || got.v > best.v) best = got;
    }
    if (best) return best;
  }
  if (s.phase === 'over') return { ...valueOf(events, env.curseIds), events };
  const r = VV.dispatch(C, s, { type: 'cashout' });
  return { ...valueOf([...events, ...r.events], env.curseIds), events: [...events, ...r.events] };
}

// 토스형 저주는 직접 던질 수 없어(curseAuto) 그 코인만 시점을 '손에 남으면'으로 바꾼 콘텐츠에서 던진다 — 면 효과는 같고 남기면 효과는 창 밖.
// (전역으로 바꾸면 addCoin 으로 들어온 다른 저주가 자동 발동하지 않아 결과가 틀어진다.)
function curseEnv(env, id) {
  const d = env.raw.coins.coins.find((c) => c.id === id);
  if (!d || d.rarity !== 'curse' || d.curse?.mode !== 'toss' || d.curse.timing === 'endTurnHeld') return env;
  env.curseCache ??= new Map();
  if (!env.curseCache.has(id)) {
    const { rawEdit } = env;
    const sub = simContent({ rawEdit: (raw) => {
      if (rawEdit) rawEdit(raw);
      const x = raw.coins.coins.find((c) => c.id === id);
      x.curse = { ...x.curse, timing: 'endTurnHeld' };
    } });
    env.curseCache.set(id, { ...env, C: sub.C });
  }
  return env.curseCache.get(id);
}

/** 코인 id 를 face 로 던져(상황 sc) 정산까지 돌린 결과 { v, parts, events }. up = {H,T} 강화 플래그. */
export function runFace(env0, id, face, sc, up = { H: 0, T: 0 }) {
  const env = curseEnv(env0, id);
  const { V: VV, C } = env;
  const ids = [];
  if (sc.prev) ids.push(sc.prev.id);
  ids.push(id);
  const filler = ['BAS_jab', 'BAS_shell', 'BAS_jab', 'BAS_shell', 'BAS_jab', 'BAS_shell', 'BAS_jab', 'BAS_shell'];
  const curseList = Array.from({ length: sc.curses }, () => HAND_CURSE);
  const pouch = makePouchV2([...ids, ...curseList, ...filler]);
  let s = startV2(VV, C, { pouch, enemies: ['EN_slime_slot', 'EN_slime_slot'], player: { hp: 40, maxHp: 70 } }, (x) => {
    for (const e of x.enemies) { e.hp = e.maxHp = 9999; }
    x.player.heat = sc.heat;
  });
  s = arrangeHand(s, [...ids, ...curseList]);
  // arrangeHand 는 ids 순서로 손 앞에 놓는다 — 시험 코인이 채움 코인(잽·껍질)과 같은 id 여도 자리로 고른다
  const p = sc.prev ? s.hand[0] : null;
  const me = s.hand[ids.length - 1];
  me.up = { H: up.H ? 1 : 0, T: up.T ? 1 : 0 };
  const events = [];
  if (p) {
    p.up = { H: 0, T: 0 };
    const r = tossAs(VV, C, s, p.inst, sc.prev.face);
    s = r.state; events.push(...r.events);
    while (s.pending) { const q = VV.dispatch(C, s, { type: 'choose', index: 0 }); s = q.state; events.push(...q.events); }
  }
  const c = s.hand.find((h) => h.inst === me.inst);
  if (!c) return { v: NaN, parts: {}, events, error: 'notInHand' };
  const r = tossAs(VV, C, s, c.inst, face);
  if (r.events.some((e) => e.t === 'rejected')) return { v: NaN, parts: {}, events: r.events, error: 'rejected' };
  // 직전 코인의 몫은 세 면 모두에 똑같이 들어가므로 빼지 않는다(뒤집기·복제로 바뀌는 차이만 남는다).
  return { ...finish(env, r.state, [...events, ...r.events]), me: me.inst, from: events.length };
}

/** 잭팟 결과 안의 "손해 성분"(태그 코인 엄격 규칙): 가치가 음수인 성분 + 다른 코인을 잭팟/앞면에서 뒤집음. */
export function harmsOf(res) {
  const out = [];
  const p = res.parts ?? {};
  for (const k of ['hpLoss', 'coinAddedCurse', 'vanishCoin', 'enemyHeal']) if ((p[k] ?? 0) > 0) out.push(k);
  for (const st of ['jinx', 'weak', 'vulnerable', 'melt']) if ((p[`p.${st}`] ?? 0) > 0) out.push(`p.${st}`);
  // 고르기 뒤집기는 건너뛸 수 있어(choose skip) 플레이어가 고른 뒤집기(choiceMade 직후)는 손해 성분이 아니다
  const evs = (res.events ?? []).slice(res.from ?? 0);
  evs.forEach((e, i) => {
    if (e.t === 'flip' && e.inst !== res.me && (e.from === 'J' || e.from === 'H') && evs[i - 1]?.t !== 'choiceMade') out.push(`flip${e.from}`);
  });
  return [...new Set(out)];
}

export const UP_COMBOS = Object.freeze([{ H: 0, T: 0 }, { H: 1, T: 0 }, { H: 0, T: 1 }, { H: 1, T: 1 }]);

/** 코인 하나의 상황별 H·T·J 가치와 최악 차이. */
export function auditCoin(env, id, { up = { H: 0, T: 0 }, full = true } = {}) {
  const rows = [];
  jinxWeight = id.startsWith('NUL_') ? NUL_JINX_WEIGHT : null;
  for (const sc of scenarios({ full })) {
    const H = runFace(env, id, 'H', sc, up);
    const T = runFace(env, id, 'T', sc, up);
    const J = runFace(env, id, 'J', sc, up);
    rows.push({ sc, key: scenarioKey(sc), H: H.v, T: T.v, J: J.v, gap: Math.round((J.v - Math.max(H.v, T.v)) * 100) / 100, parts: { H: H.parts, T: T.parts, J: J.parts }, harms: harmsOf(J) });
  }
  jinxWeight = null;
  const worst = rows.reduce((a, b) => (b.gap < a.gap ? b : a), rows[0]);
  return { id, rows, worst };
}

export function makeEnv(opts = {}) {
  const base = simContent(opts);
  const curseIds = new Set(base.raw.coins.coins.filter((c) => c.rarity === 'curse').map((c) => c.id));
  return { ...base, curseIds, rawEdit: opts.rawEdit ?? null };
}
