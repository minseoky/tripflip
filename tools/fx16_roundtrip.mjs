// FX16: data/v2/*.json 이 JSON.stringify(…, null, 2) 와 같은 서식인지 확인(재저장해도 diff 가 작은지).
import fs from 'node:fs';
for (const f of ['coins', 'items', 'relics', 'events', 'enemies', 'bosses', 'achievements', 'acts', 'tips', 'help', 'species']) {
  const t = fs.readFileSync(`data/v2/${f}.json`, 'utf8');
  const j = JSON.stringify(JSON.parse(t), null, 2);
  console.log(f, j === t, j + '\n' === t);
}
