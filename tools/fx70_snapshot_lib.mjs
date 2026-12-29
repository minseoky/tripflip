// FX70 공용: 고정 정책 전투 로그(6종족 × 10시드)와 하우스 보스 봉인 프로브. tools/fx70_snapshot.mjs·테스트가 같이 쓴다.
import { createHash } from 'node:crypto';
import * as V from '../src/shared/v2/index.js';
import { createRun } from '../src/shared/v2/run.js';

export const SPECIES = ['SP_glim', 'SP_moog', 'SP_carapace', 'SP_zizi', 'SP_null', 'SP_echo'];

function rngOf(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 고정 정책: 손에서 무작위 코인 토스, 열기 ≥4 이거나 손이 비면 정산, 아니면 턴 끝. 선택 대기는 첫 합법 수. */
export function playBattle(content, setup, seed, maxSteps = 400) {
  const rnd = rngOf(seed);
  let { state, events } = V.createBattle(content, setup);
  const log = [...events];
  for (let i = 0; i < maxSteps && state.phase !== 'over'; i++) {
    const acts = V.legalActions(content, state);
    let a;
    if (state.pending) a = acts[0];
    else {
      const tosses = acts.filter((x) => x.type === 'toss');
      const cash = acts.find((x) => x.type === 'cashout');
      const end = acts.find((x) => x.type === 'endTurn');
      if (cash && (state.player.heat >= 4 || tosses.length === 0)) a = cash;
      else if (tosses.length) a = tosses[Math.floor(rnd() * tosses.length)];
      else a = end ?? acts[0];
    }
    const r = V.dispatch(content, state, a);
    state = r.state;
    log.push({ a: a.type }, ...r.events);
  }
  return { state, log };
}

/** 종족 6 × 시드 10 전투. 반환 { SP: [{ seed, outcome, hp, n, hash, sortedHash, lines }] }. */
export function playBattleLogs(content) {
  const logs = {};
  for (const sp of SPECIES) {
    logs[sp] = [];
    for (let seed = 1; seed <= 10; seed++) {
      const r = createRun(content, { seed, speciesId: sp }).run;
      const encounter = seed % 2 ? ['EN_slime_slot', 'EN_spore_puff'] : ['EN_moon_snail'];
      const setup = {
        seed, kind: 'normal', speciesId: sp, player: { hp: r.hp, maxHp: r.maxHp }, pouch: r.pouch.cards, enemies: encounter,
        relics: r.relics, items: r.items, modifiers: r.modifiers, extraModifiers: [], playerStatus: {}, flags: r.flags,
      };
      const { state, log } = playBattle(content, setup, seed);
      // 통합 전엔 종족 트리거 출처가 source:'species' id:SP_x — 통합 뒤엔 source:'relic' id:REL_x 라서 시작 유물 쪽으로 맞춰 비교한다.
      const norm = (e) => (e.source === 'species' ? { ...e, source: 'relic', id: content.getSpecies(e.id).relic } : e);
      const lines = log.map((e) => JSON.stringify(norm(e)));
      logs[sp].push({
        seed, outcome: state.outcome, hp: state.player.hp, n: lines.length,
        hash: createHash('sha1').update(lines.join('\n')).digest('hex'),
        sortedHash: createHash('sha1').update([...lines].sort().join('\n')).digest('hex'),
        lines,
      });
    }
  }
  return logs;
}

/** 하우스 보스(봉인 켬)를 단계 2 까지 몰아 봉인된 유물 id 목록을 돌려준다. extra = 시작 유물 말고 추가로 든 유물('none' 이면 없음). */
export function sealProbe(content, extra) {
  const r = createRun(content, { seed: 3, speciesId: 'SP_glim' }).run;
  const relics = [...r.relics, ...(extra === 'none' ? [] : [extra])];
  let { state } = V.createBattle(content, {
    seed: 5, kind: 'boss', speciesId: 'SP_glim', player: { hp: 999, maxHp: 999 }, pouch: r.pouch.cards, enemies: ['BOSS_the_house'],
    relics, modifiers: content.modifiersFor({ speciesId: 'SP_glim', relics }), enemyScale: { sealRelic: true },
  });
  const sealed = [];
  for (let i = 0; i < 400 && state.phase !== 'over' && sealed.length === 0; i++) {
    const e = state.enemies[0];
    if (e.hp > e.maxHp * 0.05) e.hp = Math.max(1, Math.floor(e.maxHp * 0.04));
    const acts = V.legalActions(content, state);
    const a = state.pending ? acts[0] : (acts.find((x) => x.type === 'cashout' && state.table.length > 0) ?? acts.find((x) => x.type === 'toss') ?? acts.find((x) => x.type === 'endTurn') ?? acts[0]);
    const res = V.dispatch(content, state, a);
    state = res.state;
    for (const ev of res.events) if (ev.t === 'relicSealed') sealed.push(ev.id);
  }
  return sealed;
}
