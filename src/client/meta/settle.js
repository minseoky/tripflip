// 런 종료 정산(순수): applyRunEnd + 도감 등록 + 신기록 비교. 결과 씬과 테스트가 쓴다.
import { applyRunEnd } from '../../shared/unlocks.js';
import { addCodex } from '../../shared/save.js';
import { evaluateAchievements } from '../../shared/achievements.js';
import { summarizeRun } from '../rules.js';
import { codexGains, newRecords } from './model.js';

/**
 * 반환 { save, achievements, unlocked, records, gains }.
 * - save: 기록·통계·업적·해금·도감이 병합된 새 세이브(run = null).
 * - gains: 이번에 도감에 새로 등록된 것(신규 발견 표시용). 콘텐츠에 없는 ID 는 버린다.
 */
export function settleRun(content, save, summary, { run = null, now = Date.now() } = {}) {
  const records = newRecords(save, summary);
  const res = applyRunEnd(content, save, summary, { now, runSeed: run ? run.seed : null });
  const raw = codexGains(save, run, summary);
  const gains = {
    coins: raw.coins.filter((id) => content.hasCoin(id)),
    relics: raw.relics,
    items: raw.items,
    enemies: raw.enemies.filter((id) => content.hasEnemy(id)),
    species: raw.species,
  };
  const withCodex = addCodex(res.save, gains);
  return { save: withCodex, achievements: res.achievements, unlocked: res.unlocked, records, gains };
}

/** 진행 중 런에서 지금 시점에 이미 만족한 (아직 저장 안 된) 업적 ID — 플레이 중 토스트용. 저장하지 않는다. */
export function liveAchievements(content, save, run) {
  if (!run || run.outcome) return [];
  return evaluateAchievements(content, { summary: summarizeRun(content, run), save });
}
