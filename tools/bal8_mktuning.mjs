// BAL8: 현재 tuning.json 을 바탕으로 변형본 생성. 사용: node tools/bal8_mktuning.mjs <라벨> '<JSON 병합 패치>' → out/bal8/tun_<라벨>.json
// 패치는 최상위 키 얕은 병합(예: '{"actHpPct":{"1":104,"2":115,"3":135}}'). species patch 는 "speciesHp":{"SP_glim":86,..} 로 maxHp 만 덮는다.
import { readFileSync, writeFileSync } from 'node:fs';
const [label, patchJson = '{}'] = process.argv.slice(2);
const t = JSON.parse(readFileSync('data/v2/tuning.json', 'utf8'));
const p = JSON.parse(patchJson);
const { speciesHp, extraPatch, ...rest } = p;
Object.assign(t, rest);
if (extraPatch) t.patch = [...t.patch, ...extraPatch]; // 예: [{"file":"relics","id":"REL_monks_calm","set":{"modifiers.heatCap":6}}]
if (speciesHp) for (const e of t.patch) if (e.file === 'species' && speciesHp[e.id] !== undefined) e.set.maxHp = speciesHp[e.id];
writeFileSync(`out/bal8/tun_${label}.json`, JSON.stringify(t, null, 1));
console.log(`out/bal8/tun_${label}.json`, JSON.stringify(t.actHpPct), t.patch.filter((e) => e.file === 'species').map((e) => `${e.id.slice(3)}:${e.set.maxHp}`).join(' '));
