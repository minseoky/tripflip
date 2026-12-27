// K6: 서버가 새 설정 키(tutorialDone·tutorialHints·tutorialSeen)를 실제 HTTP 로 받아 저장·돌려주고, 잘못된 값은 거부한다.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createSave, setSettings } from '../../src/shared/save.js';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tf-k6-'));
const proc = spawn(process.execPath, [path.join(REPO, 'src', 'server', 'server.js')], {
  cwd: REPO, env: { ...process.env, PORT: '0', HOST: '127.0.0.1', COOKIE_SECURE: 'false', DEV_MODE: '0', STORE_DIR: dir }, stdio: ['ignore', 'pipe', 'pipe'],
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

function R(method, p, { json, cookie } = {}) {
  return new Promise((resolve, reject) => {
    const payload = json === undefined ? undefined : JSON.stringify(json);
    const h = {};
    if (payload !== undefined) { h['Content-Type'] = 'application/json'; h['Content-Length'] = Buffer.byteLength(payload); }
    if (cookie) h.Cookie = cookie;
    const r = http.request({ host: '127.0.0.1', port, method, path: p, headers: h, agent: false }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => { const t = Buffer.concat(chunks).toString('utf8'); let j = null; try { j = JSON.parse(t); } catch { /* JSON 아님 */ } resolve({ status: res.statusCode, headers: res.headers, json: j, text: t }); });
    });
    r.on('error', reject);
    if (payload !== undefined) r.write(payload);
    r.end();
  });
}

test('PUT /api/save: tutorialDone·tutorialHints·tutorialSeen 이 통과해 GET 으로 그대로 돌아온다', async () => {
  const reg = await R('POST', '/api/auth/register', { json: { nick: 'Tut_k6', password: 'heads-or-tails-9', ageConfirmed: true } });
  assert.equal(reg.status, 201, reg.text);
  const cookie = String(reg.headers['set-cookie'] || '').split(';')[0];
  const base = createSave({ nick: 'Tut_k6', now: 0, ageConfirmed: true });
  const save = setSettings(base, { tutorialDone: true, tutorialHints: false, tutorialSeen: { map: true, reward: true } }, Date.now());
  const put = await R('PUT', '/api/save', { json: { save }, cookie });
  assert.equal(put.status, 200, put.text);
  const got = await R('GET', '/api/save', { cookie });
  assert.equal(got.status, 200);
  assert.deepEqual([got.json.save.settings.tutorialDone, got.json.save.settings.tutorialHints, got.json.save.settings.tutorialSeen], [true, false, { map: true, reward: true }]);
});

test('PUT /api/save: 잘못된 tutorialSeen·알 수 없는 설정 키는 400', async () => {
  const reg = await R('POST', '/api/auth/register', { json: { nick: 'Tut_k6b', password: 'heads-or-tails-9', ageConfirmed: true } });
  const cookie = String(reg.headers['set-cookie'] || '').split(';')[0];
  const base = createSave({ nick: 'Tut_k6b', now: 0, ageConfirmed: true });
  const now = Date.now();
  for (const settings of [{ ...base.settings, tutorialSeen: { map: 'x' } }, { ...base.settings, tutorialDone: 'yes' }, { ...base.settings, tutorialEver: true }]) {
    const r = await R('PUT', '/api/save', { json: { save: { ...base, updatedAt: now, settings } }, cookie });
    assert.equal(r.status, 400, JSON.stringify(settings));
  }
});
