// 모바일 줄바꿈 규칙: 한 줄 상한(공백 포함). 상한 초과 = warn, 상한+4 초과 = error.
// 글 종류(kind)별 기본 상한: economy 20자(22자는 모바일에서 잘림), escape·review 18자.
const LIMITS = { economy: 20, escape: 18, review: 18 };
const ERROR_MARGIN = 4;
const STICKER_LINE = /^\[스티커:.*\]$/;

// 초안에 "lineLimit"을 주면 kind 기본값 대신 그 상한을 쓴다(왼쪽 정렬·긴 문단 글용).
function checkLines(draft) {
  const limit = Number(draft.lineLimit) > 0 ? Number(draft.lineLimit) : (LIMITS[draft.kind] || LIMITS.review);
  const out = [];
  (draft.blocks || []).forEach((b, block) => {
    if (b.type !== 'text' && b.type !== 'quote') return;
    for (const raw of String(b.text || '').split('\n')) {
      const line = raw.trim();
      if (!line || STICKER_LINE.test(line)) continue;
      const len = [...line].length;
      if (len > limit) out.push({ block, line, len, limit, severity: len > limit + ERROR_MARGIN ? 'error' : 'warn' });
    }
  });
  return out;
}

module.exports = { checkLines, LIMITS, STICKER_LINE };
