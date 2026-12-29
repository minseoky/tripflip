// DIFF1: tuning.json 복사본에 변형을 얹어 측정용 tuningfile 을 쓴다.
// 사용: node tools/diff1_variant.mjs <출력> '<변형 JSON>'
//   변형 JSON: { "constants": { "HEAT_DECAY_FLAT": 0, "ENEMY_DMG_PCT": 115, ... },
//               "heatUp": { "enabled": true, "n": { "EL_pit_boss.nudge": 3 }, "drop": ["BOSS_sand_dealer.storm"], "add": [{file,id,move,n}] } }
import { readFileSync, writeFileSync } from 'node:fs';

const [out, over = '{}'] = process.argv.slice(2);
const v = JSON.parse(over.trim().startsWith('{') ? over : readFileSync(over, 'utf8')); // 인자가 JSON 문자열이거나 JSON 파일 경로
const t = JSON.parse(readFileSync('data/v2/tuning.json', 'utf8'));
t.constants = { ...t.constants, ...(v.constants ?? {}) };
if (v.heatUp) {
  const h = v.heatUp;
  const drop = new Set(h.drop ?? []);
  const moves = (t.heatUp.moves ?? []).filter((m) => !drop.has(`${m.id}.${m.move}`)).map((m) => ({ ...m, n: h.n?.[`${m.id}.${m.move}`] ?? Math.max(1, Math.round(m.n * (h.scale ?? 1))) }));
  t.heatUp = { ...t.heatUp, enabled: h.enabled ?? t.heatUp.enabled, moves: [...moves, ...(h.add ?? [])] };
}
writeFileSync(out, JSON.stringify(t, null, 2));
