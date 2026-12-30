// FX76: 적용 도구가 JSON 을 다시 쓸 때 다른 줄이 바뀌지 않는지(파싱 → 2칸 직렬화 = 원본) 확인
import fs from 'node:fs';
for (const f of ['coins.json', 'coin_pool_spec.json', 'curse_spec.json']) {
  const t = fs.readFileSync(new URL(`../../data/v2/${f}`, import.meta.url), 'utf8');
  console.log(f, `${JSON.stringify(JSON.parse(t), null, 2)}\n` === t ? 'same' : 'DIFF');
}
