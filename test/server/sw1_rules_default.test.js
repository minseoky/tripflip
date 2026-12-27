// SW1: v2 기본 전환 뒤 호환 — 서버 PUT/GET 이 run.rulesVersion·settings.rulesVersion·tutorialV2Seen 을 보존하고,
// 일일 도전 날짜 경계·구세이브(스냅샷에 rulesVersion 없음)는 v1 로 남으며, 첫 v2 전투 안내 조건이 한 번만 켜지는지 본다.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createSave, setSettings, withRun, validateSave } from '../../src/shared/save.js';
import { DEFAULT_RULES_VERSION, DAILY_V2_FROM, dailyRulesVersion, rulesVersionOf } from '../../src/shared/rules.js';
import { needsV2Prompt } from '../../src/client/tutorial/progress.js';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tf-sw1-'));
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

async function roundTrip(nick, mutate) {
  const reg = await R('POST', '/api/auth/register', { json: { nick, password: 'heads-or-tails-9', ageConfirmed: true } });
  assert.equal(reg.status, 201, reg.text);
  const cookie = String(reg.headers['set-cookie'] || '').split(';')[0];
  const save = mutate(createSave({ nick, now: 0, ageConfirmed: true }));
  assert.equal(validateSave(save).ok, true);
  const put = await R('PUT', '/api/save', { json: { save }, cookie });
  assert.equal(put.status, 200, put.text);
  const got = await R('GET', '/api/save', { cookie });
  assert.equal(got.status, 200);
  return got.json.save;
}

const runOf = (rulesVersion) => ({ v: 1, seed: 'sw1-seed', speciesId: 'SP_glim', ...(rulesVersion ? { rulesVersion } : {}) });

test('PUT/GET: 진행 중 v1 런(키 없음·1)과 v2 런이 rulesVersion 그대로 돌아온다', async () => {
  const old = await roundTrip('Sw1_old', (s) => withRun(s, runOf(0), 5));
  assert.equal('rulesVersion' in old.run, false);
  assert.equal(rulesVersionOf(old.run), 1);
  const v1 = await roundTrip('Sw1_v1', (s) => withRun(s, runOf(1), 5));
  assert.equal(v1.run.rulesVersion, 1);
  const v2 = await roundTrip('Sw1_v2', (s) => withRun(s, runOf(2), 5));
  assert.equal(v2.run.rulesVersion, 2);
});

test('PUT/GET: settings.rulesVersion(1|2)·tutorialV2Seen 보존, 잘못된 값은 거부', async () => {
  const got = await roundTrip('Sw1_set', (s) => setSettings(s, { rulesVersion: 1, tutorialDone: true, tutorialV2Seen: true }, 5));
  assert.deepEqual([got.settings.rulesVersion, got.settings.tutorialDone, got.settings.tutorialV2Seen], [1, true, true]);
  const bad = setSettings(createSave({ nick: 'x', now: 0, ageConfirmed: true }), { tutorialV2Seen: true }, 5);
  bad.settings.tutorialV2Seen = 'yes';
  assert.equal(validateSave(bad).ok, false);
  assert.ok(JSON.stringify(validateSave(bad).errors).includes('settings.tutorialV2Seen'));
});

test('새 런 기본 규칙 = v2, 구세이브(키 없음)는 v1', () => {
  assert.equal(DEFAULT_RULES_VERSION, 2);
  assert.equal(rulesVersionOf({}), 1);
});

test('일일 도전 날짜 경계: 12-27 은 v1, 12-28 부터 v2(모두 같은 날 같은 규칙)', () => {
  assert.equal(DAILY_V2_FROM, '2026-12-28');
  assert.equal(dailyRulesVersion('2026-12-27'), 1);
  assert.equal(dailyRulesVersion('2026-12-28'), 2);
  assert.equal(dailyRulesVersion('2027-01-01'), 2);
});

test('첫 v2 전투 안내: v1 튜토리얼을 본 사용자에게만, tutorialV2Seen 이면 다시 묻지 않는다', () => {
  assert.equal(needsV2Prompt({ tutorialDone: true }), true);
  assert.equal(needsV2Prompt({ tutorialDone: true, tutorialV2Seen: true }), false);
  assert.equal(needsV2Prompt({}), false); // 처음 오는 사용자는 허브 첫 접속 모달이 맡는다
  assert.equal(needsV2Prompt(undefined), false);
});
