// ART1 정적 서빙: 텍스트 계열 gzip, ETag/304(no-cache 파일 재방문 비용), PNG 는 압축 안 함, 본문은 동일.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
let proc;
let port;
let store;

function get(p, headers = {}) {
  return new Promise((resolve, reject) => {
    http.get({ host: '127.0.0.1', port, path: p, headers }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) }));
    }).on('error', reject);
  });
}

before(async () => {
  store = fs.mkdtempSync(path.join(os.tmpdir(), 'tf-static-'));
  proc = spawn(process.execPath, [path.join(REPO, 'src/server/server.js')], { cwd: REPO, env: { ...process.env, PORT: '0', HOST: '127.0.0.1', STORE_DIR: store, COOKIE_SECURE: 'false', DEV_MODE: '0' }, stdio: ['ignore', 'pipe', 'ignore'] });
  port = await new Promise((resolve, reject) => {
    let out = '';
    const t = setTimeout(() => reject(new Error('server start timeout')), 10000);
    proc.stdout.on('data', (c) => {
      out += c;
      for (const l of out.split('\n')) { try { const o = JSON.parse(l); if (o.msg === 'start') { clearTimeout(t); resolve(o.port); } } catch { /* 부분 줄 */ } }
    });
  });
});
after(() => { if (proc) proc.kill(); if (store) fs.rmSync(store, { recursive: true, force: true }); });

test('JSON: Accept-Encoding gzip 이면 gzip 으로, 압축 해제 본문은 원본과 같다', async () => {
  const { gunzipSync } = await import('node:zlib');
  const r = await get('/data/assets_manifest.json', { 'Accept-Encoding': 'gzip' });
  assert.equal(r.status, 200);
  assert.equal(r.headers['content-encoding'], 'gzip');
  assert.ok(Number(r.headers['content-length']) === r.body.length);
  assert.deepEqual(gunzipSync(r.body), fs.readFileSync(path.join(REPO, 'data/assets_manifest.json')));
  assert.match(r.headers.vary || '', /Accept-Encoding/i);
});

test('Accept-Encoding 이 없으면 원본 그대로(Content-Encoding 없음)', async () => {
  const r = await get('/data/assets_manifest.json');
  assert.equal(r.headers['content-encoding'], undefined);
  assert.deepEqual(r.body, fs.readFileSync(path.join(REPO, 'data/assets_manifest.json')));
});

test('ETag 로 재요청하면 304(본문 없음), 파일이 같으면 Cache-Control 은 그대로', async () => {
  const a = await get('/src/client/main.js', { 'Accept-Encoding': 'gzip' });
  assert.ok(a.headers.etag);
  assert.equal(a.headers['cache-control'], 'no-cache');
  const b = await get('/src/client/main.js', { 'Accept-Encoding': 'gzip', 'If-None-Match': a.headers.etag });
  assert.equal(b.status, 304);
  assert.equal(b.body.length, 0);
});

test('PNG 는 압축하지 않고 ETag 와 max-age 를 준다', async () => {
  const r = await get('/assets/species/species_glim.png', { 'Accept-Encoding': 'gzip' });
  assert.equal(r.status, 200);
  assert.equal(r.headers['content-encoding'], undefined);
  assert.match(r.headers['cache-control'], /max-age=3600/);
  assert.ok(r.headers.etag);
});

test('없는 파일·디렉터리는 404', async () => {
  assert.equal((await get('/assets/relics/nope_nope.png')).status, 404);
  assert.equal((await get('/assets/relics/')).status, 404);
});
