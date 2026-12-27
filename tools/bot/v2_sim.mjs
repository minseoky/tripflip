// F3 — Rules v2 추상 시뮬레이터. 엔진·데이터를 쓰지 않는다(독립). v2 코어 루프(열기·판돈·정산·터짐)의 상수를
// 정책 3종(a 무작위 / c 휴리스틱 / d 근시안 EV)으로 비교해 "이해하면 더 잘하는가", "위험 0 토스 비율", "결정 지점 수"를 잰다.
// 사용: node tools/bot/v2_sim.mjs [--seeds 400] [--curve sq|lin8|safe2|sq12] [--decay zero|half|m3] [--grid]
import { argv } from 'node:process';

const arg = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : d; };
const SEEDS = +arg('seeds', 400);

function rngOf(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// ── 터질 확률 곡선(열기 h → %)
const CURVES = {
  sq:    (h) => Math.min(90, h * h),                  // 1,4,9,16,25,36,49,64,81,90
  sq12:  (h) => Math.min(90, Math.round(h * h * 1.2)),
  lin8:  (h) => Math.min(90, h * 8),
  lin10: (h) => Math.min(90, h * 10),
  safe2: (h) => Math.min(90, Math.max(0, h - 2) * 15),
  tri:   (h) => Math.min(90, Math.round(h * (h + 1) / 2 * 1.6)), // 2,5,10,16,24,34,45,58,72,88
  tbl:   (h) => [0, 2, 5, 10, 15, 25, 35, 45, 60, 75, 90][Math.min(10, h)], // v2 채택 표
};
const DECAY = { zero: () => 0, half: (h) => Math.floor(h / 2), m3: (h) => Math.max(0, h - 3) };
let MULT_STEP = 10, DMG_SCALE = 1, BUST_HP = 0;
const MULT_TBL = [100, 110, 120, 140, 160, 180, 200, 220, 240, 270, 300];
const MULT = (h) => (MULT_STEP === 0 ? MULT_TBL[Math.min(10, h)] / 100 : 1 + h / MULT_STEP); // 배수

// ── 코인 원형(v2 변환 후). face: { dmg, hits, blk, heat, draw, cool, all }
const F = (o) => ({ dmg: 0, hits: 1, blk: 0, heat: 0, draw: 0, cool: 0, all: false, ...o });
const COINS = {
  jab:    { n: '네온 잽', p: 50, H: F({ dmg: 6, heat: 2 }), T: F({ dmg: 3, heat: 1 }) },
  shell:  { n: '껍질 방패', p: 50, H: F({ blk: 6 }), T: F({ blk: 3 }) },
  penny:  { n: '행운 페니', p: 50, H: F({ draw: 1, cool: 1 }), T: F({ draw: 1 }) },
  bomb:   { n: '포자 폭탄', p: 40, H: F({ dmg: 9, heat: 3 }), T: F({ dmg: 2, heat: 0 }) },
  drum:   { n: '버섯 북', p: 50, H: F({ dmg: 3, hits: 3, heat: 3 }), T: F({ blk: 5 }) },
  chill:  { n: '진정 포자', p: 50, H: F({ cool: 1 }), T: F({ cool: 2 }) },
  cap:    { n: '갓 방패', p: 50, H: F({ blk: 6 }), T: F({ blk: 3, heat: 0 }) },
  dart:   { n: '네온 다트', p: 50, H: F({ dmg: 4, heat: 1 }), T: F({ dmg: 1, heat: 0 }) },
  lolli:  { n: '레이저 롤리팝', p: 50, H: F({ dmg: 9, heat: 3 }), T: F({}) },
  bubble: { n: '거품 방패', p: 50, H: F({ blk: 7 }), T: F({ blk: 4 }) },
  dd:     { n: '더블 딥', p: 50, H: F({ dmg: 3, hits: 2, heat: 2 }), T: F({ dmg: 2, hits: 2, heat: 1 }) },
  sun:    { n: '주머니 태양', p: 70, H: F({ dmg: 5, heat: 2 }), T: F({ dmg: 5, heat: 2 }) },
  hammer: { n: '앞면 망치', p: 60, H: F({ dmg: 7, heat: 2 }), T: F({ dmg: 2, heat: 1 }) },
  breeze: { n: '시원한 바람', p: 50, H: F({ cool: 2 }), T: F({ cool: 1 }) },
  tea:    { n: '버섯차', p: 50, H: F({ blk: 5 }), T: F({ blk: 5 }) },
  glitter:{ n: '글리터 폭탄', p: 50, H: F({ dmg: 7, heat: 3, all: true }), T: F({ dmg: 3, heat: 1, all: true }) },
  tail:   { n: '뒷면 압정', p: 40, H: F({ dmg: 3, heat: 1 }), T: F({ dmg: 7, heat: 2 }) },
  warp:   { n: '접힌 시계', p: 50, H: F({ draw: 2, heat: 1 }), T: F({ draw: 1 }) },
};
const START = ['jab', 'jab', 'jab', 'shell', 'shell', 'penny', 'bomb', 'drum', 'chill', 'cap'];
const REWARD_POOL = ['dart', 'lolli', 'bubble', 'dd', 'sun', 'hammer', 'breeze', 'tea', 'glitter', 'tail', 'warp', 'jab', 'shell'];

// ── 1막 적(단순화: hp, 행동 루프 {a 공격, b 방어}). GDD §7.9 수치.
const ACT1 = [
  [{ hp: 24, mv: [{ a: 7 }, { b: 5 }] }],
  [{ hp: 18, mv: [{ a: 4 }, { a: 5 }] }, { hp: 12, mv: [{ a: 3 }, { a: 3 }] }],
  [{ hp: 30, mv: [{ b: 8 }, { a: 6 }] }],
  'elite', // 65: jinx / A10 / D10 / A6x2
  [{ hp: 22, mv: [{ a: 6 }, { a: 6 }, { b: 4 }] }, { hp: 20, mv: [{ a: 4 }, { b: 6 }] }],
  'rest',
  [{ hp: 34, mv: [{ a: 5, b: 6 }, { a: 9 }] }],
  'elite2', // 70: 충전 / A16 / D12
  [{ hp: 26, mv: [{ a: 7 }, { a: 7 }] }],
  'boss', // 110: A9 / D8 / A5x2
];
const ENEMY = {
  elite: [{ hp: 65, mv: [{ a: 0 }, { a: 10 }, { b: 10 }, { a: 12 }] }],
  elite2: [{ hp: 70, mv: [{ a: 0 }, { a: 16 }, { b: 12 }] }],
  boss: [{ hp: 110, mv: [{ a: 9 }, { b: 8 }, { a: 10 }] }],
};

function makeRun(seed, cfg) {
  const rnd = rngOf(seed);
  return { rnd, cfg, hp: 80, maxHp: 80, pouch: [...START], stats: { tosses: 0, zeroRisk: 0, busts: 0, decisions: 0, turns: 0, fights: 0, riskSum: 0, stopHeat: [], cashHeat: [] } };
}

function shuffle(a, rnd) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

// ── 한 전투. policy(state) → 'cash' | 손 인덱스
function fight(run, enemies, policy) {
  const { rnd, cfg } = run;
  const bustPct = CURVES[cfg.curve];
  const es = enemies.map((e) => ({ hp: e.hp, mhp: e.hp, blk: 0, mv: e.mv, i: 0 }));
  let draw = shuffle([...run.pouch], rnd), disc = [];
  let heat = 0, turn = 0;
  const drawN = (hand, n) => { for (let k = 0; k < n; k++) { if (!draw.length) { draw = shuffle(disc, rnd); disc = []; } if (!draw.length) break; hand.push(draw.pop()); } };
  while (turn < 30) {
    turn++; run.stats.turns++;
    let hand = []; drawN(hand, 5);
    let block = 0; // v2: 방어는 턴 시작 0
    let table = []; // {dmg, hits, all, blk}
    const used = []; // 이번 턴 던진 코인 키(턴 종료에 버림 더미로)
    heat = DECAY[cfg.decay](heat);
    let busted = false;
    const intent = es.filter((e) => e.hp > 0).reduce((s, e) => s + (e.mv[e.i % e.mv.length].a ?? 0), 0);
    const st = () => ({ hand: hand.map((k) => COINS[k]), heat, table, block, intent, ehp: es.filter((e) => e.hp > 0).map((e) => e.hp + e.blk), bustPct, cfg });
    for (;;) {
      const act = policy(st(), rnd);
      if (act === 'cash' || hand.length === 0) break;
      const coin = COINS[hand[act]]; used.push(hand[act]); hand.splice(act, 1);
      run.stats.tosses++;
      // 위험 0 토스 = 터질 확률 0 인 토스(열기 0 에서 열기 0 면만 가능하거나, 현재 열기+면 열기가 모두 0)
      const pr = (coin.p / 100) * bustPct(heat + coin.H.heat) + (1 - coin.p / 100) * bustPct(heat + coin.T.heat);
      if (pr === 0) run.stats.zeroRisk++; else run.stats.decisions++;
      run.stats.riskSum += pr;
      const face = rnd() * 100 < coin.p ? coin.H : coin.T;
      heat = Math.max(0, Math.min(10, heat + face.heat - face.cool));
      if (face.draw) drawN(hand, face.draw);
      table.push({ dmg: face.dmg, hits: face.hits, all: face.all, blk: face.blk });
      if (face.heat > 0 || heat > 0) { // 열기 > 0 이면 판정
        const p = bustPct(heat);
        if (p > 0 && rnd() * 100 < p) { run.stats.busts++; if (BUST_HP) run.hp -= Math.min(10, table.length); table = []; heat = 0; busted = true; if (run.hp <= 0) return false; }
      }
    }
    // 정산
    run.stats.cashHeat.push(heat);
    const m = MULT(heat);
    for (const t of table) {
      block += t.blk;
      const d = Math.floor(t.dmg * DMG_SCALE * m);
      if (!t.dmg) continue;
      const targets = t.all ? es.filter((e) => e.hp > 0) : [es.filter((e) => e.hp > 0).sort((x, y) => x.hp - y.hp)[0]].filter(Boolean);
      for (const e of targets) for (let h = 0; h < t.hits; h++) { const ab = Math.min(e.blk, d); e.blk -= ab; e.hp = Math.max(0, e.hp - (d - ab)); }
    }
    disc.push(...hand, ...used); // 손·판 코인 전부 버림 더미로
    if (es.every((e) => e.hp <= 0)) { run.stats.fights++; return true; }
    // 적 턴
    for (const e of es) {
      if (e.hp <= 0) continue;
      e.blk = 0;
      const mv = e.mv[e.i % e.mv.length]; e.i++;
      if (mv.b) e.blk += mv.b;
      if (mv.a) { const ab = Math.min(block, mv.a); block -= ab; run.hp -= mv.a - ab; }
    }
    if (run.hp <= 0) return false;
  }
  return false;
}

// ── 정책
const isSafe = (c) => c.H.heat === 0 && c.T.heat === 0;
const policyRandom = (s, rnd) => { if (!s.hand.length) return 'cash'; if (s.heat > 0 && rnd() < 0.2) return 'cash'; return Math.floor(rnd() * s.hand.length); };
const policyAll = (s) => (s.hand.length ? 0 : 'cash');
function policyHeur(s) {
  if (!s.hand.length) return 'cash';
  const stake = s.table.reduce((a, t) => a + t.dmg * t.hits, 0) * MULT(s.heat);
  const blk = s.table.reduce((a, t) => a + t.blk, 0);
  const minE = Math.min(...s.ehp);
  if (stake >= minE && s.ehp.length === 1) return 'cash';
  const safeIdx = s.hand.findIndex(isSafe);
  if (safeIdx >= 0 && s.heat === 0) return safeIdx; // 안전 코인은 열기 0 에서
  if (safeIdx >= 0 && blk < s.intent && s.bustPct(s.heat) <= 16) return safeIdx;
  if (s.bustPct(s.heat) >= s.cfg.stopAt) return 'cash';
  // 공격 코인 중 기대값 최고
  let best = -1, bv = -1;
  s.hand.forEach((c, i) => { if (isSafe(c)) return; const ev = (c.p / 100) * c.H.dmg * c.H.hits + (1 - c.p / 100) * c.T.dmg * c.T.hits + (c.H.cool + c.T.cool) * 2; if (ev > bv) { bv = ev; best = i; } });
  if (best < 0) { // 안전 코인만 남음: 열기 낮으면 던짐
    return s.bustPct(s.heat) <= 9 ? 0 : 'cash';
  }
  return best;
}
// d: 근시안 EV — 각 후보(정산 / 코인 i 던진 뒤 휴리스틱 속행 가치 근사)를 면·판정 기대값으로
function valueOf(s, table, heat, block) {
  const m = MULT(heat);
  const dmg = table.reduce((a, t) => a + Math.floor(t.dmg * m) * t.hits * (t.all ? s.ehp.length : 1), 0);
  const blk = block + table.reduce((a, t) => a + t.blk, 0);
  const minE = Math.min(...s.ehp);
  const kill = dmg >= minE ? 12 : 0;
  return Math.min(dmg, s.ehp.reduce((a, b) => a + b, 0)) + kill + Math.min(blk, s.intent) * 1.5 + Math.max(0, blk - s.intent) * 0.2;
}
function policyEV(s) {
  if (!s.hand.length) return 'cash';
  const base = valueOf(s, s.table, s.heat, s.block);
  let best = 'cash', bv = base;
  s.hand.forEach((c, i) => {
    let ev = 0;
    for (const [face, pf] of [[c.H, c.p / 100], [c.T, 1 - c.p / 100]]) {
      const h2 = Math.max(0, Math.min(10, s.heat + face.heat - face.cool));
      const t2 = [...s.table, { dmg: face.dmg, hits: face.hits, all: face.all, blk: face.blk }];
      const pb = (h2 > 0 ? s.bustPct(h2) : 0) / 100;
      // 다음 한 수: 남은 손 중 최선 코인을 한 번 더 던진다고 가정한 2수 값(간단한 lookahead)
      const rest = s.hand.filter((_, j) => j !== i);
      let cont = valueOf(s, t2, h2, s.block);
      for (const c2 of rest) {
        let e2 = 0;
        for (const [f2, p2] of [[c2.H, c2.p / 100], [c2.T, 1 - c2.p / 100]]) {
          const h3 = Math.max(0, Math.min(10, h2 + f2.heat - f2.cool));
          const pb2 = (h3 > 0 ? s.bustPct(h3) : 0) / 100;
          e2 += p2 * ((1 - pb2) * valueOf(s, [...t2, { dmg: f2.dmg, hits: f2.hits, all: f2.all, blk: f2.blk }], h3, s.block));
        }
        cont = Math.max(cont, e2);
      }
      ev += pf * (1 - pb) * cont + pf * pb * (0 + Math.min(s.block, s.intent) * 1.5);
    }
    if (ev > bv + 0.01) { bv = ev; best = i; }
  });
  return best;
}
// c0: 한 줄 규칙만(열기 ≥ stopAt 이면 정산), 순서는 무작위
const policyRule = (s, rnd) => { if (!s.hand.length) return 'cash'; if (s.bustPct(s.heat) >= s.cfg.stopAt) return 'cash'; return Math.floor(rnd() * s.hand.length); };
const POLICIES = { a: policyRandom, b: policyAll, c0: policyRule, c: policyHeur, d: policyEV };

function runOne(seed, cfg, pol) {
  const run = makeRun(seed, cfg);
  let floor = 0, boss = false;
  for (const node of ACT1) {
    if (node === 'rest') { run.hp = Math.min(run.maxHp, run.hp + 24); continue; }
    const enemies = typeof node === 'string' ? ENEMY[node] : node;
    const ok = fight(run, enemies, pol);
    if (!ok) break;
    floor++;
    if (node === 'boss') boss = true;
    // 보상: 코인 1장(무작위 풀)
    run.pouch.push(REWARD_POOL[Math.floor(run.rnd() * REWARD_POOL.length)]);
  }
  return { boss, floor, hp: run.hp, st: run.stats };
}

function evalCfg(cfg) {
  MULT_STEP = cfg.multStep ?? 10; DMG_SCALE = cfg.dmg ?? 1; BUST_HP = cfg.bustHp ?? 0;
  const out = {};
  for (const [name, pol] of Object.entries(POLICIES)) {
    const rs = [];
    for (let s = 1; s <= SEEDS; s++) rs.push(runOne(s * 7919 + 13, cfg, pol));
    const agg = (f) => rs.reduce((a, r) => a + f(r), 0) / rs.length;
    const T = rs.reduce((a, r) => a + r.st.tosses, 0), TU = rs.reduce((a, r) => a + r.st.turns, 0);
    const cash = rs.flatMap((r) => r.st.cashHeat);
    out[name] = {
      boss: +(agg((r) => (r.boss ? 100 : 0))).toFixed(1),
      floor: +agg((r) => r.floor).toFixed(1),
      hp: +agg((r) => Math.max(0, r.hp)).toFixed(0),
      tossPerTurn: +(T / TU).toFixed(2),
      zeroRisk: +((rs.reduce((a, r) => a + r.st.zeroRisk, 0) / T) * 100).toFixed(1),
      decPerTurn: +(rs.reduce((a, r) => a + r.st.decisions, 0) / TU).toFixed(2),
      bustPerToss: +((rs.reduce((a, r) => a + r.st.busts, 0) / T) * 100).toFixed(1),
      avgRisk: +((rs.reduce((a, r) => a + r.st.riskSum, 0) / T)).toFixed(1),
      cashHeat: +(cash.reduce((a, b) => a + b, 0) / cash.length).toFixed(2),
      turnsPerFight: +(TU / Math.max(1, rs.reduce((a, r) => a + r.st.fights, 0))).toFixed(2),
    };
  }
  return out;
}

function table(cfg, out) {
  const cols = ['boss', 'floor', 'hp', 'tossPerTurn', 'zeroRisk', 'decPerTurn', 'bustPerToss', 'avgRisk', 'cashHeat', 'turnsPerFight'];
  console.log(`\n### curve=${cfg.curve} decay=${cfg.decay} stopAt=${cfg.stopAt} multStep=${cfg.multStep??10} dmg=${cfg.dmg??1} bustHp=${cfg.bustHp??0}`);
  console.log('| 정책 | ' + cols.join(' | ') + ' |');
  console.log('|---|' + cols.map(() => '---').join('|') + '|');
  for (const [p, v] of Object.entries(out)) console.log(`| ${p} | ` + cols.map((c) => v[c]).join(' | ') + ' |');
  console.log(`d−c: ${(out.d.boss - out.c.boss).toFixed(1)}%p · c−c0: ${(out.c.boss - out.c0.boss).toFixed(1)}%p · c0−a: ${(out.c0.boss - out.a.boss).toFixed(1)}%p · d−c0: ${(out.d.boss - out.c0.boss).toFixed(1)}%p`);
}

if (argv.includes('--grid')) {
  for (const decay of ['zero', 'half']) for (const dmg of [1, 1.15]) for (const bustHp of [0, 1]) {
    const cfg = { curve: 'tbl', decay, stopAt: 25, multStep: 0, dmg, bustHp };
    table(cfg, evalCfg(cfg));
  }
} else {
  const cfg = { curve: arg('curve', 'sq'), decay: arg('decay', 'half'), stopAt: +arg('stopAt', 25), multStep: +arg('multStep', 0), dmg: +arg('dmg', 1), bustHp: +arg('bustHp', 1) };
  table(cfg, evalCfg(cfg));
}
