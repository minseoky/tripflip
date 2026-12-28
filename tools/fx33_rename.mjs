// FX33 일회용(멱등): faceText 문자열 호출부를 faceTextPlain 으로 바꾼다.
import fs from 'node:fs';
const jobs = [
  ['src/shared/v2/migrate.js', (s) => s.split('\n').map((l, i) => (i >= 400 && i <= 640 ? l.replace(/= faceText\(/g, '= faceTextPlain(') : l)).join('\n')],
  ['src/shared/v2/index.js', (s) => (s.includes('faceTextPlain') ? s : s.replace('export const faceText = M.faceText;', 'export const faceText = M.faceText;\nexport const faceTextPlain = M.faceTextPlain;\nexport const faceLines = M.faceLines;'))],
  ...['tools/d2_apply_spec.mjs', 'tools/d4_apply_job.mjs', 'tools/bal3_patch.mjs', 'tools/term_apply.mjs', 'test/shared/v2/coin_pool.test.js', 'test/shared/v2/job_weights.test.js', 'test/shared/v2/glossary_terms.test.js']
    .map((f) => [f, (s) => s.replace(/\bfaceText\b/g, 'faceTextPlain')]),
  ['tools/v2_text_check.mjs', (s) => s.replace(/V2\.faceText\(/g, 'V2.faceTextPlain(')],
  ['test/shared/v2/migrate.test.js', (s) => s.replace(/V\.faceText\(/g, 'V.faceTextPlain(')],
];
for (const [f, fn] of jobs) {
  const a = fs.readFileSync(f, 'utf8');
  const b = fn(a);
  if (a !== b) { fs.writeFileSync(f, b); console.log('수정', f); }
}
