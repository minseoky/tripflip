import { measureText } from '../src/client/text.js';
for (const s of ['← 공명 ×4 보너스', '← 턴 시작 충전', '← 코인 「별자리표」', '← 종족 패시브', '← 유물 「트리플 왕관」', '← 소모품 「모조 소다」', '+1', '이 코인 판돈 +2 · 코인 1장 뽑기 · 모조 +1']) console.log(s, measureText(s, 'sm'), measureText(s, 'md'));
