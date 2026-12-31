// FX78: 튜닝(faceHeatRule 등) 반영 후의 유효 코인 표 — 면 문구의 열기 접두를 박는 도구들이 같은 값을 쓰게 한다.
import fs from 'node:fs';
import { applyTuning } from '../../src/shared/v2/tuning.js';

const FILES = ['coins', 'species', 'relics', 'items', 'enemies', 'bosses', 'events', 'acts', 'constants', 'tuning'];

/** Map<coinId, 유효 코인> (faces/up 의 heat·text 가 튜닝 반영 후 값) */
export function effectiveCoins(root = process.cwd()) {
  const raw = {};
  for (const f of FILES) raw[f] = JSON.parse(fs.readFileSync(`${root}/data/v2/${f}.json`, 'utf8'));
  return new Map(applyTuning(raw).coins.coins.map((c) => [c.id, c]));
}
