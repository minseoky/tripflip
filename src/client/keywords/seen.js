// 키워드 사전 「만난 것만 밝힘」(순수): 본 기록은 settings.tutorialSeen 에 'kw' + 키워드 id(밑줄 제거)로 남긴다(키 규칙 /^[A-Za-z][A-Za-z0-9]{0,23}$/).
// 키워드 패널이 한 번이라도 화면에 뜨면(또는 튜토리얼 문구에 나오면) 만난 것으로 친다.
export const kwSeenKey = (id) => `kw${String(id).replace(/[^A-Za-z0-9]/g, '')}`.slice(0, 24);
export const isKwSeen = (settings, id) => !!(settings && settings.tutorialSeen && settings.tutorialSeen[kwSeenKey(id)] === true);
/** ids 중 아직 못 본 것만 "봄" 으로 기록하는 patch. 새로 볼 게 없으면 null. */
export function kwSeenPatch(settings, ids) {
  const cur = (settings && settings.tutorialSeen) || {};
  const add = {};
  for (const id of ids) { const k = kwSeenKey(id); if (cur[k] !== true) add[k] = true; }
  return Object.keys(add).length ? { tutorialSeen: { ...cur, ...add } } : null;
}
