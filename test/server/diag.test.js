// K9: POST /api/diag — 정상 수신(ndjson append)·크기 초과 413·레이트리밋 429·개인정보 키 제거·2MB 회전.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tf-k9-'));
const proc = spawn(process.execPath, [path.join(REPO, 'src', 'server', 'server.js')], {
  cwd: REPO, env: { ...process.env, PORT: '0', HOST: '127.0.0.1', COOKIE_SECURE: 'false', DEV_MODE: '0', STORE_DIR: dir, BUILD_SHA: 'abc1234' }, stdio: ['ignore', 'pipe', 'pipe'],
});
after(() => { proc.kill('SIGTERM'); fs.rmSync(dir, { recursive: true, force: true }); });
const port = await new Promise((resolve, reject) => {
  let out = '';
  proc.stdout.on('data', (c) => {
    out += c;
    for (const line of out.split('\n')) { try { const o = JSON.parse(line); if (o && o.msg === 'start' && Number.isInteger(o.port)) resolve(o.port); } catch { /* 덜 온 줄 */ } }
  });
  proc.on('exit', () => reject(new Error('서버 종료')));
});

let ipSeq = 0;
const newIp = () => `203.0.${(ipSeq >> 8) & 255}.${ipSeq++ & 255}`;

function post(raw, { ip = newIp(), type = 'application/json' } = {}) {
  return new Promise((resolve, reject) => {
    const payload = typeof raw === 'string' ? raw : JSON.stringify(raw);
    const r = http.request({ host: '127.0.0.1', port, method: 'POST', path: '/api/diag', agent: false, headers: { 'Content-Type': type, 'Content-Length': Buffer.byteLength(payload), 'X-Forwarded-For': ip } }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve({ status: res.statusCode, text: Buffer.concat(chunks).toString('utf8') }));
    });
    r.on('error', reject);
    r.end(payload);
  });
}
const SID = 'a1b2c3d4e5f60718';
const body = (items, extra = {}) => ({ sid: SID, meta: { ua: 'Chrome 120 / Linux', vp: '1280x720@1' }, items, ...extra });
const lines = (f = 'diag.ndjson') => fs.readFileSync(path.join(dir, f), 'utf8').trim().split('\n').map((l) => JSON.parse(l));

test('정상 수신: 204, diag.ndjson 한 줄에 수신 시각·IP 해시 8자·세션·UA·항목', async () => {
  const r = await post(body([{ n: 1, t: 10, tag: 'rest:enter', d: { screen: 'rest', hp: 30 } }, { n: 2, t: 20, tag: 'scene:go', d: { id: 'runMap' } }]));
  assert.equal(r.status, 204);
  const [l] = lines();
  assert.match(l.at, /^\d{4}-\d\d-\d\dT/);
  assert.match(l.ip, /^[0-9a-f]{8}$/);
  assert.equal(l.sid, SID);
  assert.equal(l.ua, 'Chrome 120 / Linux');
  assert.deepEqual(l.items.map((i) => i.tag), ['rest:enter', 'scene:go']);
  assert.equal(l.items[0].d.hp, 30);
});

test('인증 없이도 받고, 잘못된 본문·세션 ID·항목은 400', async () => {
  assert.equal((await post('{nope')).status, 400);
  assert.equal((await post({ sid: 'x', items: [] })).status, 400);
  assert.equal((await post({ sid: SID, items: [{ t: 1 }] })).status, 400);
  assert.equal((await post({ sid: SID, items: new Array(101).fill({ tag: 'x' }) })).status, 400);
  assert.equal((await post(body([]), { type: 'text/plain' })).status, 415);
});

test('개인정보 의심 키(password·nick·recovery)는 버려진다', async () => {
  const r = await post(body([{ tag: 'x', d: { password: 'hunter2hunter2', Nickname: 'zed', recoveryCode: 'AAAA-BBBB', hp: 5, deep: { nick: 'q', ok: 1 } } }], { meta: { ua: 'u', password: 'p', nick: 'n' } }));
  assert.equal(r.status, 204);
  const l = lines().pop();
  const text = JSON.stringify(l).toLowerCase();
  for (const bad of ['hunter2', 'zed', 'aaaa-bbbb', 'password', 'nick', 'recovery']) assert.ok(!text.includes(bad), bad);
  assert.equal(l.items[0].d.hp, 5);
  assert.equal(l.items[0].d.deep.ok, 1);
});

test('긴 문자열은 잘린다', async () => {
  await post(body([{ tag: 't'.repeat(100), d: { s: 'x'.repeat(5000) } }]));
  const it = lines().pop().items[0];
  assert.ok(it.tag.length <= 40);
  assert.ok(it.d.s.length <= 200);
});

test('본문 > 20KB 는 413', async () => {
  const r = await post(body([{ tag: 'x', d: { s: 'y'.repeat(25000) } }]));
  assert.equal(r.status, 413);
});

test('같은 IP 분당 30회 초과 → 429', async () => {
  const ip = newIp();
  let last;
  for (let i = 0; i < 31; i++) last = await post(body([{ tag: 'x' }]), { ip });
  assert.equal(last.status, 429);
});

test('2MB 를 넘으면 diag.1.ndjson 으로 회전하고 최대 2개만 남는다', async () => {
  const big = { tag: 'big', d: Object.fromEntries(Array.from({ length: 18 }, (_, i) => [`k${i}`, 'z'.repeat(200)])) };
  for (let i = 0; i < 400; i++) {
    const r = await post(body(new Array(3).fill(big)));
    assert.equal(r.status, 204);
  }
  const files = fs.readdirSync(dir).filter((f) => f.startsWith('diag'));
  assert.deepEqual(files.sort(), ['diag.1.ndjson', 'diag.ndjson']);
  assert.ok(fs.statSync(path.join(dir, 'diag.1.ndjson')).size > 2 * 1024 * 1024);
  assert.ok(fs.statSync(path.join(dir, 'diag.ndjson')).size < 2.1 * 1024 * 1024);
  assert.ok(lines('diag.1.ndjson').length > 0);
});

test('/api/config 는 BUILD_SHA 를 build 로 노출한다', async () => {
  const j = await new Promise((resolve, reject) => http.get({ host: '127.0.0.1', port, path: '/api/config', agent: false }, (res) => { let t = ''; res.on('data', (c) => { t += c; }); res.on('end', () => resolve(JSON.parse(t))); }).on('error', reject));
  assert.equal(j.build, 'abc1234');
});
