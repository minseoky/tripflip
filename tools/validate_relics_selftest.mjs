#!/usr/bin/env node
// validate_relics.mjs 의 음성 테스트: 데이터를 일부러 망가뜨린 복사본을 만들어 검증기가 각 오류를 잡는지 확인한다.
// 실행: node tools/validate_relics_selftest.mjs
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

const ROOT = new URL('../', import.meta.url).pathname;
const dir = mkdtempSync(join(tmpdir(), 'c2-'));
const rd = (n) => JSON.parse(readFileSync(join(ROOT, 'data', `${n}.json`), 'utf8'));
const wr = (n, v) => writeFileSync(join(dir, `${n}.json`), JSON.stringify(v));

const r = rd('relics');
const by = (id) => r.relics.find((x) => x.id === id);
by('REL_lucky_antenna').triggers[0].effects[0].status = 'blesed';           // 상태 오타
by('REL_weighted_coin').modifiers.luckBase = 20;                             // luckBase ±15 초과
by('REL_hot_sauce').text = '트립 배수 분자 +2';                               // text 수치 불일치
by('REL_insurance').triggers[0].on = 'turnStart';                            // cancelBust 를 beforeBust 밖에서
by('REL_flip_glove').manual.effects[0] = { op: 'damage', n: 3 };             // manual 에 P op
by('REL_retoss_token').art = 'relic_retoss';                                  // art 규칙
r.relics.push({ ...by('REL_rabbit_foot'), id: 'REL_weighted_coin' });        // 중복 ID + 수량 61
wr('relics', r);
const c = rd('constants'); c.TRIP_SAFE = 5; wr('constants', c);               // RULES 와 불일치
const a = rd('achievements');
a.achievements.find((x) => x.id === 'ACH_edge_10').reward.id = 'RAR_nope';   // 없는 코인 보상
a.achievements.find((x) => x.id === 'ACH_act1').cond.scope = 'turn';          // scope 에 없는 stat
wr('achievements', a);
const it = rd('items');
it.items.find((x) => x.id === 'ITM_mirror_candy').target = 'none';           // choose 인데 tableCoin 아님
it.items.find((x) => x.id === 'ITM_trip_candy').price = 30;                  // 가격 범위
wr('items', it);

const res = spawnSync(process.execPath, [join(ROOT, 'tools/validate_relics.mjs'), '--data', dir], { encoding: 'utf8' });
rmSync(dir, { recursive: true, force: true });
const out = res.stdout + res.stderr;
const EXPECT = ['status 오타 blesed', 'luckBase ±15 초과', 'text 에 수치 1', 'op cancelBust 는 단계 T', 'op damage 는 단계 M', 'art 는 relic_retoss_token',
  'ID 중복 REL_weighted_coin', '유물 수 61', 'constants.TRIP_SAFE', 'reward 코인 없음 RAR_nope', 'scope turn 에 stat bosses 없음',
  'choose 효과는 target:"tableCoin" 필요', 'price 40~60 아님(30)'];
let ok = res.status === 1;
for (const e of EXPECT) if (!out.includes(e)) { ok = false; console.error(`놓침: ${e}`); }
console.log(ok ? `음성 테스트 통과: 기대 오류 ${EXPECT.length}건 전부 검출(종료 코드 1)` : `음성 테스트 실패\n${out}`);
process.exit(ok ? 0 : 1);
