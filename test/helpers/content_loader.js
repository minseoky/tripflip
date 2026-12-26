// 콘텐츠 로더 (Node 전용, 계약서 §17). data/*.json 을 RawContent(계약서 §4.1) 모양으로 읽는다.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { fixtureRaw } from './fixtures.js';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const DATA_DIR = join(ROOT, 'data');
const REQUIRED = ['cards', 'decks', 'packs', 'enemies', 'bosses', 'relics'];
const OPTIONAL = ['events', 'story', 'assets_manifest', 'constants'];

function noContent(missing) {
  const e = new Error(`실제 콘텐츠 없음: ${missing.map((k) => `data/${k}.json`).join(', ')} 이(가) 없다. 콘텐츠 작업(data/*.json)이 끝난 뒤 실행하거나 hasRealContent() 로 skip 할 것.`);
  e.code = 'NO_REAL_CONTENT';
  return e;
}

function readJson(file) {
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch (err) {
    const e = new Error(`JSON 읽기 실패: ${file}: ${err.message}`);
    e.code = 'BAD_JSON';
    throw e;
  }
}

export function hasRealContent() {
  return REQUIRED.every((k) => existsSync(join(DATA_DIR, `${k}.json`)));
}

export function loadRealRaw() {
  const missing = REQUIRED.filter((k) => !existsSync(join(DATA_DIR, `${k}.json`)));
  if (missing.length) throw noContent(missing);
  const raw = {};
  for (const k of [...REQUIRED, ...OPTIONAL]) {
    const f = join(DATA_DIR, `${k}.json`);
    if (existsSync(f)) raw[k] = readJson(f);
  }
  const mapsDir = join(DATA_DIR, 'maps');
  if (existsSync(mapsDir)) {
    raw.maps = {};
    for (const name of readdirSync(mapsDir).sort()) {
      if (!name.endsWith('.json')) continue;
      raw.maps[name.slice(0, -5)] = readJson(join(mapsDir, name));
    }
  }
  return raw;
}

async function importContentModule() {
  try {
    return await import('../../src/shared/content.js');
  } catch (err) {
    if (err && err.code === 'ERR_MODULE_NOT_FOUND') {
      const e = new Error('src/shared/content.js 가 아직 없다(구현 전).');
      e.code = 'NOT_IMPLEMENTED';
      throw e;
    }
    throw err;
  }
}

export async function loadRealContent() {
  const raw = loadRealRaw();
  const { createContent } = await importContentModule();
  return createContent(raw);
}

// overrides(raw) 로 픽스처를 고친 뒤 createContent. overrides 가 값을 반환하면 그것을 raw 로 쓴다.
export async function fixtureContent(overrides) {
  let raw = fixtureRaw();
  if (typeof overrides === 'function') {
    const r = overrides(raw);
    if (r) raw = r;
  }
  const { createContent } = await importContentModule();
  return createContent(raw);
}
