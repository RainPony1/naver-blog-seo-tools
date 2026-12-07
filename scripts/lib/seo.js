// 검색 노출 도구 공용 계산(브라우저·네트워크 없음) — rank_check.js · keyword_top.js 가 쓴다.
const squash = (s) => String(s || '').replace(/\s+/g, '');

// 띄어쓰기를 무시한 등장 횟수
function countKeyword(text, kw) {
  const k = squash(kw).toLowerCase();
  return k ? squash(text).toLowerCase().split(k).length - 1 : 0;
}

// 블로그 글 주소 → {blogId, logNo}. 글 주소가 아니면 null
function parsePost(url) {
  const s = String(url || '');
  const m = s.match(/blog\.naver\.com\/([\w-]+)\/(\d{9,})/);
  if (m) return { blogId: m[1], logNo: m[2] };
  const b = s.match(/[?&]blogId=([\w-]+)/);
  const l = s.match(/[?&]logNo=(\d{9,})/);
  return b && l ? { blogId: b[1], logNo: l[1] } : null;
}

// 글 목록에서 중복 글을 빼고 순서를 지킨다
function uniquePosts(urls) {
  const seen = new Set();
  const out = [];
  for (const u of urls) {
    const p = parsePost(u);
    if (!p || seen.has(p.logNo)) continue;
    seen.add(p.logNo);
    out.push(p);
  }
  return out;
}

// 1부터 세는 순위. 없으면 null
function rankOf(posts, logNo) {
  const i = posts.findIndex((p) => p.logNo === String(logNo));
  return i < 0 ? null : i + 1;
}

function median(nums) {
  const a = nums.filter((n) => Number.isFinite(n)).sort((x, y) => x - y);
  if (!a.length) return null;
  const m = a.length >> 1;
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
}

function summarize(rows) {
  const stat = (k) => {
    const v = rows.map((r) => r[k]).filter((n) => Number.isFinite(n));
    return v.length ? { median: median(v), min: Math.min(...v), max: Math.max(...v) } : null;
  };
  return { n: rows.length, chars: stat('chars'), images: stat('images'), kw: stat('kw'), titleKw: rows.filter((r) => r.titleKw).length };
}

// RSS는 최근 글 최대 50개만 준다. 이 글 수와 최근 30일 발행 수로 규모를 짐작할 뿐, 네이버 공식 지수가 아니다.
function blogSize(activity) {
  if (!activity) return 'unknown';
  if (activity.posts >= 50 && activity.last30 >= 20) return 'big';
  if (activity.posts < 30) return 'small';
  return 'mid';
}

function verdict(sizes) {
  const known = sizes.filter((s) => s !== 'unknown');
  if (known.length < 5) return '판단 불가';
  const small = known.filter((s) => s === 'small').length;
  const big = known.filter((s) => s === 'big').length;
  if (small >= 3) return '도전할 만함';
  if (big / known.length >= 0.7) return '어려움';
  return '보통';
}

// 초안 JSON → 본문 글자. 스티커 자리와 《》 기호는 뺀다
function draftText(draft) {
  return (draft.blocks || [])
    .filter((b) => ['text', 'subtitle', 'quote'].includes(b.type) && b.text)
    .map((b) => b.text.replace(/^\[스티커:[^\]]*\]$/gm, '').replace(/[《》]/g, ''))
    .join('\n\n');
}

// 키워드 점검. 메인 5~7회·제목·첫머리·끝부분, 서브 2회 이상, 태그 포함
function checkDraft(draft) {
  const warn = [];
  const main = draft.mainKeyword;
  const subs = draft.subKeywords || [];
  if (!main) return { rows: [], warn: ['초안에 mainKeyword가 없어요 ("mainKeyword": "…", "subKeywords": ["…"])'] };
  const text = draftText(draft);
  const paras = text.split(/\n\s*\n/).map((s) => s.trim()).filter(Boolean);
  const tags = (draft.tags || []).map((t) => squash(t).replace(/^#/, '').toLowerCase());
  const hasTag = (k) => tags.some((t) => t.includes(squash(k).toLowerCase()));
  const n = countKeyword(text, main);
  const rows = [
    { name: '글자 수(공백 제외)', value: squash(text).length, goal: '-' },
    { name: `메인 '${main}' 본문`, value: n, goal: '5~7' },
  ];
  if (n < 5) warn.push(`메인 '${main}' 본문 ${n}회 — 5회 이상`);
  if (n > 7) warn.push(`메인 '${main}' 본문 ${n}회 — 7회 이하`);
  // 모바일 줄바꿈이 키워드 중간에 들어가도 띄어쓰기로 본다
  if (!text.replace(/\s+/g, ' ').includes(main)) warn.push(`메인 '${main}'을 띄어쓰기까지 똑같이 1회 이상`);
  if (!countKeyword(draft.title, main)) warn.push(`제목에 메인 '${main}' 없음`);
  if (paras.length && !countKeyword(paras.slice(0, 2).join('\n'), main)) warn.push(`첫머리(첫 두 묶음)에 메인 '${main}' 없음`);
  if (paras.length && !countKeyword(paras.slice(-3).join('\n'), main)) warn.push(`끝부분(마지막 세 묶음)에 메인 '${main}' 없음`);
  if (!hasTag(main)) warn.push(`태그에 '${squash(main)}' 없음`);
  for (const s of subs) {
    const c = countKeyword(text, s);
    rows.push({ name: `서브 '${s}' 본문`, value: c, goal: '2 이상' });
    if (c < 2) warn.push(`서브 '${s}' 본문 ${c}회 — 2회 이상`);
    if (!hasTag(s)) warn.push(`태그에 '${squash(s)}' 없음`);
  }
  return { rows, warn };
}

module.exports = { squash, countKeyword, parsePost, uniquePosts, rankOf, median, summarize, blogSize, verdict, draftText, checkDraft };
