// 코인 태그 한글 표기(순수). 데이터의 영문 태그 ID 는 그대로 두고 화면에서만 바꾼다.
export const TAG_LABEL = Object.freeze({
  strike: '타격', guard: '방어', luck: '행운', trip: '트립', trick: '속임수', combo: '연계', edge: '가장자리', vision: '예지', curse: '저주',
});

/** 태그 ID → 한글(모르는 태그는 그대로). */
export const tagLabel = (t) => TAG_LABEL[t] || t;

/** 태그 목록 → "#타격 #행운" */
export const tagText = (tags) => (tags || []).map((t) => `#${tagLabel(t)}`).join(' ');
