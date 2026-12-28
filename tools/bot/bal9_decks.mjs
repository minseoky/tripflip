// BAL9: BAL4 S3 와 같은 덱 파일을 out/bal9/decks 에 생성(저주 메인 4 · 저주 뺌 · 공통형 변형 · 비저주 덱).
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
const spec = JSON.parse(readFileSync('data/v2/curse_spec.json', 'utf8'));
const pool = JSON.parse(readFileSync('data/v2/coin_pool_spec.json', 'utf8'));
mkdirSync('out/bal9/decks', { recursive: true });
const w = (n, v) => writeFileSync(`out/bal9/decks/${n}.json`, JSON.stringify(v));
const isCur = (id) => id.startsWith('CUR_');
w('curse', spec.decks);
w('nocurse', spec.decks.map((d) => ({ ...d, name: d.name + ' (저주 뺌)', coins: d.coins.filter((c) => !isCur(c)) })));
const base = spec.decks[3];
const own = (sp, pre) => pool.decks.find((d) => d.species === sp).coins.filter((c) => c.startsWith(pre)).slice(0, 6);
const mk = (sp, pre, label) => {
  const rep = own(sp, pre); let i = 0;
  return { ...base, name: `${label} · 공통형`, species: sp, coins: base.coins.map((c) => (c.startsWith('CAR_') ? rep[i++] : c)) };
};
w('variants', [mk('SP_glim', 'GLM_', '글림'), mk('SP_zizi', 'ZIZ_', '지지')]);
w('noncurse', pool.decks.filter((d, i) => i !== 8));
