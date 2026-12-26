// 콘텐츠 로더 (Node 전용, 계약서 §19). data/*.json 을 RawContent(계약서 §4.1) 모양으로 읽는다.
// src 는 동적 import 만 한다(content.js 가 아직 없어도 이 모듈은 로드된다).
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { fixtureRaw } from './fixtures.js';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const DATA_DIR = join(ROOT, 'data');
export const REQUIRED_FILES = Object.freeze(['coins', 'species', 'relics', 'items', 'enemies', 'bosses', 'events', 'acts']);

function err(code, msg) {
  const e = new Error(msg);
  e.code = code;
  return e;
}

function readJson(file) {
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch (cause) {
    throw err('BAD_JSON', `JSON 읽기 실패: ${file}: ${cause.message}`);
  }
}

export function missingRealFiles() {
  return REQUIRED_FILES.filter((k) => !existsSync(join(DATA_DIR, `${k}.json`)));
}

export function hasRealContent() {
  return missingRealFiles().length === 0;
}

// data/ 최상위 *.json 전부(필수 8개 + achievements·assets_manifest·constants·flavor·lore 등)를 파일 이름 키로.
export function loadRealRaw() {
  const missing = missingRealFiles();
  if (missing.length) {
    throw err(
      'NO_REAL_CONTENT',
      `실제 콘텐츠 없음: ${missing.map((k) => `data/${k}.json`).join(', ')} 이(가) 없다. ` +
        '콘텐츠 작업(data/*.json)이 끝난 뒤 실행하거나 hasRealContent() 로 skip 할 것.',
    );
  }
  const raw = {};
  for (const name of readdirSync(DATA_DIR).sort()) {
    if (!name.endsWith('.json')) continue;
    raw[name.slice(0, -5)] = readJson(join(DATA_DIR, name));
  }
  return raw;
}

async function importContentModule() {
  try {
    return await import('../../src/shared/content.js');
  } catch (cause) {
    if (cause && cause.code === 'ERR_MODULE_NOT_FOUND' && String(cause.message).includes('content.js')) {
      throw err('NOT_IMPLEMENTED_YET', 'src/shared/content.js 가 아직 없다(구현 전).');
    }
    throw cause;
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
