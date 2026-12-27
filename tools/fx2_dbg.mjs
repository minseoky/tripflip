import { readFileSync } from 'node:fs';
import { setKeywords, kwIndex } from '../src/client/keywords/index.js';
import { findKeywords } from '../src/shared/keywords.js';
setKeywords(JSON.parse(readFileSync('data/keywords.json', 'utf8')));
console.log(findKeywords('푸시: 모조 없이 던져요(트립 +2).', kwIndex()).map((h) => h.id));
console.log(findKeywords('축복 — 겹마다 앞면 확률 +5%p', kwIndex()).map((h) => h.id));
