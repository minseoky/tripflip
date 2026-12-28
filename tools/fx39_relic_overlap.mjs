// FX39: v2 전용 유물 ID 가 v1 콘텐츠에 없는 개수(결과 화면이 v1 콘텐츠로 getRelic 하면 던진다).
import fs from 'node:fs';

const ids = (f) => {
  const j = JSON.parse(fs.readFileSync(f, 'utf8'));
  const a = Array.isArray(j) ? j : (j.relics || Object.values(j).find(Array.isArray));
  return a.map((r) => r.id);
};
const a = new Set(ids('data/relics.json'));
const b = ids('data/v2/relics.json');
console.log('v2 only:', b.filter((x) => !a.has(x)).length, 'of', b.length);
