// FX70: 종족 패시브 → 시작 유물 통합 전/후 동등성 스냅샷.
// 사용: node tools/fx70_snapshot.mjs <before|after>  → out/fx70/<name>.json
//   data: 종족별 { maxHp, 합산 modifiers(modifiersFor), 트리거(플레이어 쪽 실행 순서) }
//   logs: 6종족 × 10시드 전투의 이벤트 로그(해시·원문). 로직은 fx70_snapshot_lib.mjs.
import { mkdirSync, writeFileSync } from 'node:fs';
import { buildContent } from './bot/depth_audit_v2.mjs';
import { createRun } from '../src/shared/v2/run.js';
import { SPECIES, playBattleLogs } from './fx70_snapshot_lib.mjs';

const name = process.argv[2] ?? 'after';
const content = buildContent();
const data = {};
for (const sp of SPECIES) {
  const { run } = createRun(content, { seed: 7, speciesId: sp });
  // triggers: 엔진이 플레이어 쪽에서 도는 순서(유물들 → 종족) 그대로의 합. 통합 뒤엔 종족 쪽이 비고 유물에 들어가 있다.
  const triggers = [...run.relics.flatMap((id) => content.getRelic(id).triggers ?? []), ...(content.getSpecies(sp).triggers ?? [])];
  data[sp] = { maxHp: run.maxHp, relics: run.relics, modifiers: content.modifiersFor({ speciesId: sp, relics: run.relics }), triggers };
}
const logs = playBattleLogs(content);
mkdirSync('out/fx70', { recursive: true });
writeFileSync(`out/fx70/${name}.json`, JSON.stringify({ data, logs }, null, 1));
console.log(name, SPECIES.map((s) => `${s}:${logs[s].map((l) => l.outcome[0]).join('')}`).join(' '));
