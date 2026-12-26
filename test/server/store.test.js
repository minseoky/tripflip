// 계약 §17(rlyeh 셸 재사용) store.js — 원자적 쓰기·백업(.prev)·재시작 복구·사용자별 세이브·삭제 흔적 0.
// 실제 파일 시스템(임시 디렉터리)을 쓴다. 구현 내부(쓰기 큐 등)는 단언하지 않는다.
// 저장 파일 이름은 §17·§20#35 로 `tripflip.json` 으로 바뀐다. 이름 자체는 전용 테스트 하나가 단언하고,
// 나머지 행동 테스트는 커밋 뒤 디렉터리에서 주 파일을 찾아 쓴다(이름 변경 전·후 모두 행동을 검증하기 위함).
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { openStore } from '../../src/server/store.js';

const MAIN_NAME = 'tripflip.json'; // §17 / §20#35
const UID_A = '0123456789abcdef';
const UID_B = 'fedcba9876543210';

const made = [];
function tmpDir() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'tripflip-store-'));
  made.push(d);
  return d;
}
after(() => {
  for (const d of made) fs.rmSync(d, { recursive: true, force: true });
});

const mode = (f) => fs.statSync(f).mode & 0o777;
const readJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));

// 커밋이 한 번 이상 일어난 저장소 디렉터리의 주 파일(계정·세션 JSON) 경로.
// secret.key·saves/·.prev·.tmp 를 뺀 유일한 *.json 이어야 한다.
function mainFile(d) {
  const names = fs.readdirSync(d).filter((n) => n.endsWith('.json') && fs.statSync(path.join(d, n)).isFile());
  assert.equal(names.length, 1, `주 파일이 정확히 1개여야 함: ${names.join(',')}`);
  return path.join(d, names[0]);
}
const prevFile = (d) => `${mainFile(d)}.prev`;

// §17 User 모양(값은 테스트용 가짜 해시)
function user(id, nick) {
  return { id, nick, nickKey: nick.toLowerCase(), pw: 's1$c2FsdA==$a2V5', rec: 's1$c2FsdA==$cmVj', createdAt: 1766400000000 };
}

// 계약 §16 정본 모양 세이브(손으로 작성). store 는 세이브 내용을 해석하지 않는다.
function save(updatedAt, extra = {}) {
  return {
    version: 1,
    updatedAt,
    profile: { nick: '플리퍼', avatar: 'AV_default', createdAt: 1766400000000, ageConfirmed: true, title: null },
    unlocks: { species: ['SP_glim', 'SP_moog', 'SP_carapace', 'SP_zizi'], coins: [], relics: [], avatars: ['AV_default'], titles: [], doseMax: 0, daily: false },
    codex: { coins: ['BAS_jab'], relics: [], items: [], enemies: ['EN_slime_slot'], species: ['SP_glim'] },
    achievements: {},
    records: { SP_glim: { 0: { runs: 3, wins: 1, bestScore: 2310, bestTimeSec: 1890, bestFloor: 33 } } },
    stats: { runs: 3, wins: 1, tosses: 120, heads: 60, tails: 58, edges: 2, busts: 4, calls: 9, callHits: 5, maxStreak: 4, maxTrip: 7, kills: 30, gold: 400, playSec: 3600 },
    daily: {},
    run: null,
    settings: { bgm: 0.6, sfx: 0.8, fastAnim: false, animSpeed: 1, reduceFx: false, fullscreen: false, scale: 'auto', colorAssist: false, showProb: true },
    ...extra,
  };
}

describe('§17 openStore — 새 디렉터리', () => {
  test('§17 빈 디렉터리 → 빈 상태 {v:1, users:{}, sessions:{}}', () => {
    const s = openStore(tmpDir());
    assert.deepEqual(s.state, { v: 1, users: {}, sessions: {} });
  });

  test('§17 secret.key 생성: 32바이트 Buffer, 파일은 64자 hex, 권한 0600', () => {
    const d = tmpDir();
    const s = openStore(d);
    assert.ok(Buffer.isBuffer(s.secret));
    assert.equal(s.secret.length, 32);
    const f = path.join(d, 'secret.key');
    const hex = fs.readFileSync(f, 'utf8').trim();
    assert.match(hex, /^[0-9a-f]{64}$/);
    assert.equal(hex, s.secret.toString('hex'));
    assert.equal(mode(f), 0o600);
  });

  test('§17 secret.key 는 재오픈해도 같은 값(새로 만들지 않음)', () => {
    const d = tmpDir();
    assert.equal(openStore(d).secret.toString('hex'), openStore(d).secret.toString('hex'));
  });

  test('§17 서로 다른 저장소는 서로 다른 secret(무작위 생성)', () => {
    assert.notEqual(openStore(tmpDir()).secret.toString('hex'), openStore(tmpDir()).secret.toString('hex'));
  });

  test('§17 saves/ 디렉터리를 만든다', () => {
    const d = tmpDir();
    openStore(d);
    assert.ok(fs.statSync(path.join(d, 'saves')).isDirectory());
  });

  test('§17 남은 *.tmp 파일(<이름>.<pid>.<seq>.tmp)은 오픈 시 정리된다', () => {
    const d = tmpDir();
    const junk = path.join(d, `${MAIN_NAME}.99999.0.tmp`);
    const junk2 = path.join(d, 'saves', `${UID_A}.json.99999.1.tmp`);
    fs.mkdirSync(path.join(d, 'saves'));
    fs.writeFileSync(junk, '{"half":');
    fs.writeFileSync(junk2, '{"half":');
    openStore(d);
    assert.equal(fs.existsSync(junk), false);
    assert.equal(fs.existsSync(junk2), false);
  });
});

describe('§17 / §20#35 저장 파일 이름', () => {
  test('§17 / §20#35 계정·세션 파일은 STORE_DIR/tripflip.json, 이전본 tripflip.json.prev (rlyeh.json 아님)', async () => {
    const d = tmpDir();
    const s = openStore(d);
    s.state.users[UID_A] = user(UID_A, 'Alpha');
    await s.commit();
    s.state.users[UID_B] = user(UID_B, 'Bravo');
    await s.commit();
    assert.ok(fs.existsSync(path.join(d, MAIN_NAME)), `${MAIN_NAME} 없음: ${fs.readdirSync(d).join(',')}`);
    assert.ok(fs.existsSync(path.join(d, `${MAIN_NAME}.prev`)));
    assert.equal(fs.existsSync(path.join(d, 'rlyeh.json')), false);
  });
});

describe('§17 commit — 원자적 쓰기와 .prev', () => {
  test('§17 commit 후 주 파일은 state 와 같은 JSON, 권한 0600', async () => {
    const d = tmpDir();
    const s = openStore(d);
    s.state.users[UID_A] = user(UID_A, 'Alpha');
    await s.commit();
    const f = mainFile(d);
    assert.deepEqual(readJson(f), s.state);
    assert.equal(mode(f), 0o600);
  });

  test('§17 두 번째 commit 후 .prev 는 직전 커밋 내용, 권한 0600', async () => {
    const d = tmpDir();
    const s = openStore(d);
    s.state.users[UID_A] = user(UID_A, 'Alpha');
    await s.commit();
    const first = structuredClone(s.state);
    s.state.users[UID_B] = user(UID_B, 'Bravo');
    await s.commit();
    assert.deepEqual(readJson(prevFile(d)), first);
    assert.deepEqual(readJson(mainFile(d)), s.state);
    assert.equal(mode(prevFile(d)), 0o600);
  });

  test('§17 동시 commit 3회 → 모두 resolve, 최종 파일 = 최종 state, tmp 잔여 0', async () => {
    const d = tmpDir();
    const s = openStore(d);
    const ps = [];
    for (const [uid, nick] of [[UID_A, 'Alpha'], [UID_B, 'Bravo'], ['00000000000000aa', 'Charlie']]) {
      s.state.users[uid] = user(uid, nick);
      ps.push(s.commit());
    }
    await Promise.all(ps);
    assert.deepEqual(Object.keys(readJson(mainFile(d)).users).sort(), ['00000000000000aa', UID_A, UID_B]);
    assert.deepEqual(fs.readdirSync(d).filter((n) => n.endsWith('.tmp')), []);
  });

  test('§17 flush() 는 대기 중 쓰기가 끝난 뒤 resolve', async () => {
    const d = tmpDir();
    const s = openStore(d);
    s.state.users[UID_A] = user(UID_A, 'Alpha');
    s.commit(); // 일부러 await 하지 않음
    await s.flush();
    assert.equal(readJson(mainFile(d)).users[UID_A].nick, 'Alpha');
  });

  test('§17 재오픈하면 커밋한 상태가 그대로 복원(재시작 지속성)', async () => {
    const d = tmpDir();
    const s = openStore(d);
    s.state.users[UID_A] = user(UID_A, 'Alpha');
    s.state.sessions['a'.repeat(64)] = { uid: UID_A, exp: 1766500000000 };
    await s.commit();
    const expected = structuredClone(s.state);
    assert.deepEqual(openStore(d).state, expected);
  });

  test('§17 purge 없이 삭제 커밋하면 .prev 에는 삭제 전 사용자가 남는다(이전본 의미)', async () => {
    const d = tmpDir();
    const s = openStore(d);
    s.state.users[UID_A] = user(UID_A, 'GoneNick');
    await s.commit();
    delete s.state.users[UID_A];
    await s.commit();
    assert.ok(fs.readFileSync(prevFile(d), 'utf8').includes('GoneNick'));
    assert.ok(!fs.readFileSync(mainFile(d), 'utf8').includes('GoneNick'));
  });

  test('§17 commit({purge:true}) → 주 파일·.prev 모두 삭제 흔적 0, 남은 사용자는 유지', async () => {
    const d = tmpDir();
    const s = openStore(d);
    s.state.users[UID_A] = user(UID_A, 'GoneNick');
    s.state.users[UID_B] = user(UID_B, 'KeepNick');
    await s.commit();
    await s.commit(); // .prev 에도 GoneNick 이 있게 만든다
    delete s.state.users[UID_A];
    await s.commit({ purge: true });
    for (const f of [mainFile(d), prevFile(d)]) {
      const t = fs.readFileSync(f, 'utf8');
      assert.ok(!t.includes('GoneNick'), `${f} 에 삭제된 닉네임`);
      assert.ok(!t.includes(UID_A), `${f} 에 삭제된 uid`);
      assert.ok(t.includes('KeepNick'), `${f} 에 남아야 할 사용자 없음`);
    }
  });
});

describe('§17 손상 복구', () => {
  async function seeded() {
    const d = tmpDir();
    const s = openStore(d);
    s.state.users[UID_A] = user(UID_A, 'Alpha');
    await s.commit();
    const atPrev = structuredClone(s.state);
    s.state.users[UID_B] = user(UID_B, 'Bravo');
    await s.commit();
    return { d, atPrev, main: mainFile(d), prev: prevFile(d) };
  }

  test('§17 주 파일 손상(깨진 JSON) → .prev 로 복원하고 주 파일도 다시 유효한 JSON', async () => {
    const { d, atPrev, main } = await seeded();
    fs.writeFileSync(main, '{"users": broken');
    assert.deepEqual(openStore(d).state, atPrev);
    assert.deepEqual(readJson(main), atPrev);
  });

  test('§17 주 파일이 JSON 이지만 계약 모양이 아님(배열) → 손상으로 보고 .prev 사용', async () => {
    const { d, atPrev, main } = await seeded();
    fs.writeFileSync(main, '[]');
    assert.deepEqual(openStore(d).state, atPrev);
  });

  test('§17 주 파일 없음 + .prev 정상 → .prev 사용(교체 중 중단 복구)', async () => {
    const { d, atPrev, main } = await seeded();
    fs.unlinkSync(main);
    assert.deepEqual(openStore(d).state, atPrev);
  });

  test('§17 주 파일·.prev 둘 다 손상 → throw STORE_CORRUPT, 파일을 덮어쓰지 않음', async () => {
    const { d, main, prev } = await seeded();
    fs.writeFileSync(main, 'garbage');
    fs.writeFileSync(prev, '');
    assert.throws(() => openStore(d), { code: 'STORE_CORRUPT' });
    assert.equal(fs.readFileSync(main, 'utf8'), 'garbage');
  });
});

describe('§17 사용자별 세이브 saves/<uid>.json', () => {
  test('§17 readSave: 세이브가 없으면 null', () => {
    assert.equal(openStore(tmpDir()).readSave(UID_A), null);
  });

  test('§17 writeSave → readSave 깊은 비교 동일, 파일 saves/<uid>.json 권한 0600', async () => {
    const d = tmpDir();
    const s = openStore(d);
    const sv = save(1766500000000);
    await s.writeSave(UID_A, sv);
    assert.deepEqual(s.readSave(UID_A), sv);
    const f = path.join(d, 'saves', `${UID_A}.json`);
    assert.deepEqual(readJson(f), sv);
    assert.equal(mode(f), 0o600);
  });

  test('§17 세이브는 사용자별로 분리된다(A 쓰기가 B 에 영향 없음)', async () => {
    const s = openStore(tmpDir());
    await s.writeSave(UID_A, save(100));
    await s.writeSave(UID_B, save(200, { achievements: { ACH_first_flip: 5 } }));
    assert.equal(s.readSave(UID_A).updatedAt, 100);
    assert.deepEqual(s.readSave(UID_A).achievements, {});
    assert.deepEqual(s.readSave(UID_B).achievements, { ACH_first_flip: 5 });
  });

  test('§17 재오픈 후에도 세이브 유지', async () => {
    const d = tmpDir();
    await openStore(d).writeSave(UID_A, save(321));
    assert.deepEqual(openStore(d).readSave(UID_A), save(321));
  });

  test('§17 세이브 주 파일 손상 → 직전 세이브(.prev) 반환', async () => {
    const d = tmpDir();
    const s = openStore(d);
    await s.writeSave(UID_A, save(1));
    await s.writeSave(UID_A, save(2));
    fs.writeFileSync(path.join(d, 'saves', `${UID_A}.json`), '{"version":');
    assert.deepEqual(s.readSave(UID_A), save(1));
  });

  test('§17 세이브 주 파일·.prev 둘 다 손상 → throw SAVE_CORRUPT', async () => {
    const d = tmpDir();
    const s = openStore(d);
    await s.writeSave(UID_A, save(1));
    await s.writeSave(UID_A, save(2));
    fs.writeFileSync(path.join(d, 'saves', `${UID_A}.json`), 'xx');
    fs.writeFileSync(path.join(d, 'saves', `${UID_A}.json.prev`), 'yy');
    assert.throws(() => s.readSave(UID_A), { code: 'SAVE_CORRUPT' });
  });

  test('§17 손상본은 좋은 .prev 를 덮지 않는다(손상 후 쓰기 → 그다음 손상에도 .prev 가 마지막 정상본)', async () => {
    const d = tmpDir();
    const s = openStore(d);
    const f = path.join(d, 'saves', `${UID_A}.json`);
    await s.writeSave(UID_A, save(1));
    await s.writeSave(UID_A, save(2)); // .prev = 1
    fs.writeFileSync(f, 'broken'); // 주 파일 손상
    await s.writeSave(UID_A, save(3)); // 손상본은 백업하지 않음 → .prev 는 여전히 1
    fs.writeFileSync(f, 'broken again');
    assert.deepEqual(s.readSave(UID_A), save(1));
  });

  test('§17 같은 사용자 writeSave 동시 5회 → 호출 순서대로 직렬화, 마지막 것이 남고 tmp 잔여 0', async () => {
    const d = tmpDir();
    const s = openStore(d);
    await Promise.all([1, 2, 3, 4, 5].map((n) => s.writeSave(UID_A, save(n))));
    assert.equal(s.readSave(UID_A).updatedAt, 5);
    assert.deepEqual(fs.readdirSync(path.join(d, 'saves')).filter((n) => n.endsWith('.tmp')), []);
  });

  for (const bad of ['', '0123456789ABCDEF', '0123456789abcde', '0123456789abcdef0', '../../etc/passwd', '0123456789abcdeg', null, 42]) {
    test(`§17 readSave uid 형식 위반(${JSON.stringify(bad)}) → throw BAD_ARG`, () => {
      assert.throws(() => openStore(tmpDir()).readSave(bad), { code: 'BAD_ARG' });
    });
  }

  test('§17 writeSave·deleteSave 도 uid 형식 위반이면 BAD_ARG 로 reject, 디렉터리 밖에 파일 없음', async () => {
    const d = tmpDir();
    const s = openStore(d);
    await assert.rejects(async () => s.writeSave('../escape', save(1)), { code: 'BAD_ARG' });
    await assert.rejects(async () => s.deleteSave('../escape'), { code: 'BAD_ARG' });
    assert.equal(fs.existsSync(path.join(d, 'escape.json')), false);
  });

  test('§17 deleteSave → 본 파일·.prev 모두 삭제, readSave null', async () => {
    const d = tmpDir();
    const s = openStore(d);
    await s.writeSave(UID_A, save(1));
    await s.writeSave(UID_A, save(2));
    await s.deleteSave(UID_A);
    assert.equal(fs.existsSync(path.join(d, 'saves', `${UID_A}.json`)), false);
    assert.equal(fs.existsSync(path.join(d, 'saves', `${UID_A}.json.prev`)), false);
    assert.deepEqual(fs.readdirSync(path.join(d, 'saves')).filter((n) => n.includes(UID_A)), []);
    assert.equal(s.readSave(UID_A), null);
  });

  test('§17 deleteSave: 세이브가 없어도 성공', async () => {
    const s = openStore(tmpDir());
    await s.deleteSave(UID_A);
    assert.equal(s.readSave(UID_A), null);
  });

  test('§17 deleteSave 는 다른 사용자 세이브를 건드리지 않음', async () => {
    const s = openStore(tmpDir());
    await s.writeSave(UID_A, save(1));
    await s.writeSave(UID_B, save(2));
    await s.deleteSave(UID_A);
    assert.deepEqual(s.readSave(UID_B), save(2));
  });
});
