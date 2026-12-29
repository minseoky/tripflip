// FX70 일회성: relics.json 에서 시작 유물이 아닌 유물의 키 순서를 HEAD 와 같게 되돌린다(내용은 그대로, diff 잡음만 줄인다).
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const head = JSON.parse(execFileSync('git', ['show', 'HEAD:data/v2/relics.json'], { encoding: 'utf8' }));
const now = JSON.parse(readFileSync('data/v2/relics.json', 'utf8'));
const order = new Map(head.relics.map((r) => [r.id, Object.keys(r)]));
now.relics = now.relics.map((r) => {
  if (r.kind === 'starter' || !order.has(r.id)) return r;
  const keys = order.get(r.id).filter((k) => k in r);
  for (const k of Object.keys(r)) if (!keys.includes(k)) keys.push(k);
  return Object.fromEntries(keys.map((k) => [k, r[k]]));
});
writeFileSync('data/v2/relics.json', `${JSON.stringify(now, null, 2)}\n`);
console.log('ok');
