// 모바일 가독성용 줄바꿈 — 음절 중간에서 접히지 않게 어절 단위로 미리 엔터를 친다.
// 묶음(빈 줄로 구분) 안의 이어지는 줄을 한 문단으로 보고, 한 줄 limit자(공백 포함) 안에서 어절 단위로 꽉 채워 다시 끊는다.
// 폰이 글자 중간에서 접기 전에 우리가 먼저 엔터를 치는 셈 — 20자는 360px 폰에서도 안 접힘(실측, 25자까지 한 줄)
// 그대로 두는 줄: ✔ ※ ▶ ( 자료: URL [스티커: …] 로 시작하는 줄. 《 … 》 강조 구간은 그 안에서만 다시 채운다(기호 포함 상한).
const FIXED = /^(✔|※|▶|\(|자료:|https?:\/\/|\[스티커:)/;
const len = (s) => [...s].length;

// 어절로 나누되 두 줄로 갈리면 읽기 어색한 숫자 덩어리는 붙인다:
//   69만 6,000원 / 2007년 12월 31일 / 19일 16시 13분 / 오후 4시 / 약 12만 엔 / 5천만 원
const NUM_UNIT_END = /\d(천|백)?(만|억|조)$|\d천$/; // 12만, 5천만, 3억, 2천
function glued(prev, w) {
  if (NUM_UNIT_END.test(prev) && /^\d/.test(w)) return true; // 69만 6,000원
  if (/\d(년|월)$/.test(prev) && /^\d+(월|일)/.test(w)) return true; // 2007년 12월, 12월 31일
  if (/\d일$/.test(prev) && /^\d+시/.test(w)) return true; // 19일 16시
  if (/\d시$/.test(prev) && /^\d+분/.test(w)) return true; // 4시 13분
  if (/^(오전|오후|약|총|최대|최소|연|월|매달|매년)$/.test(prev) && /^\d/.test(w)) return true; // 오후 4시, 약 12만
  if (NUM_UNIT_END.test(prev) && /^(원|엔|달러|명|개|주|건|평|톤)/.test(w)) return true; // 12만 엔, 5천만 원
  return false;
}

function tokenize(text) {
  const out = [];
  for (const w of String(text).split(/\s+/).filter(Boolean)) {
    const prev = out[out.length - 1];
    if (prev && glued(prev, w)) out[out.length - 1] = `${prev} ${w}`;
    else out.push(w);
  }
  return out;
}

// 다음 어절이 limit를 넘길 때만 줄을 바꾼다. limit보다 긴 어절은 혼자 한 줄
function pack(text, limit) {
  const lines = [];
  let cur = '';
  for (const w of tokenize(text)) {
    if (!cur) cur = w;
    else if (len(cur) + 1 + len(w) <= limit) cur += ` ${w}`;
    else { lines.push(cur); cur = w; }
  }
  if (cur) lines.push(cur);
  return lines;
}

function packMarked(inner, limit) {
  for (let l = limit; l >= limit - 2; l--) {
    const lines = pack(inner, l);
    lines[0] = `《${lines[0]}`;
    lines[lines.length - 1] += '》';
    if (lines.every((x) => len(x) <= limit) || l === limit - 2) return lines;
  }
  return [];
}

function reflowBundle(bundle, limit) {
  const src = bundle.split('\n');
  const out = [];
  let buf = [];
  const flush = () => { if (buf.length) out.push(...pack(buf.join(' '), limit)); buf = []; };
  for (let i = 0; i < src.length; i++) {
    const line = src[i].trim();
    if (!line) continue;
    if (line.startsWith('《')) {
      flush();
      const seg = [line];
      while (!seg[seg.length - 1].endsWith('》') && i + 1 < src.length) seg.push(src[++i].trim());
      out.push(...packMarked(seg.join(' ').replace(/^《/, '').replace(/》$/, ''), limit));
    } else if (FIXED.test(line)) {
      flush();
      out.push(line);
    } else buf.push(line);
  }
  flush();
  return out.join('\n');
}

function reflowText(text, limit = 20) {
  return String(text).split(/\n\s*\n/).map((b) => reflowBundle(b, limit)).join('\n\n');
}

module.exports = { reflowText, reflowBundle, pack, tokenize, FIXED };
