// FX32: 기본 툴팁 면 문구의 코인 이름 구간 확인(눈으로).
import fs from 'node:fs';
import { setCoinRefs, setKeywords, kwIndex } from '../../src/client/keywords/index.js';
import { keywordLines } from '../../src/client/keywords/layout.js';
import { setMeasure } from '../../src/client/text.js';

setMeasure((ch) => (/[가-힣]/.test(ch) ? 8 : 5));
const coins = JSON.parse(fs.readFileSync(new URL('../../data/v2/coins.json', import.meta.url), 'utf8')).coins;
setKeywords(JSON.parse(fs.readFileSync(new URL('../../data/v2/keywords.json', import.meta.url), 'utf8')));
setCoinRefs(coins, () => null);
const f = (t) => { const c = kwIndex().coinRefs; return c ? c.spans(t) : []; };
f.epoch = () => 1;
const kl = keywordLines('🔥1 나쁜 기운 추가 · 피해 8', 140, 'sm', f);
console.log(JSON.stringify(kl));
