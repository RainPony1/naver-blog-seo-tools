const test = require('node:test');
const assert = require('node:assert');
const { reflowText, pack, tokenize } = require('../scripts/lib/reflow');

const len = (s) => [...s].length;

test('pack: 어절 단위로 상한까지 꽉 채운다(다음 어절이 넘칠 때만 엔터)', () => {
  const src = '엔화 환율이 18년 만에 가장 낮아졌어요. 오늘 오후 4시 13분 하나은행 고시 기준 100엔이 833.46원이에요.';
  const lines = pack(src, 20);
  assert.ok(lines.every((l) => len(l) <= 20), lines.join('|'));
  assert.strictEqual(lines.join(' '), src);
  for (let i = 0; i < lines.length - 1; i++) {
    const next = tokenize(lines[i + 1])[0];
    assert.ok(len(lines[i]) + 1 + len(next) > 20, `${i}번째 줄에 "${next}"가 더 들어갈 수 있음: ${lines[i]}`);
  }
});

test('tokenize: 숫자+만/억/조 다음 숫자는 한 덩어리', () => {
  assert.deepStrictEqual(tokenize('가격이 69만 6,000원이에요'), ['가격이', '69만 6,000원이에요']);
  assert.deepStrictEqual(tokenize('1만 3,082엔 더'), ['1만 3,082엔', '더']);
  const lines = pack('오늘 순금 한 돈은 살 때 가격이 69만 6,000원이에요.', 20);
  assert.ok(!lines.some((l) => /69만$/.test(l)), lines.join('|'));
});

test('tokenize: 날짜·시각·약/오후+숫자·숫자+단위는 한 덩어리', () => {
  assert.deepStrictEqual(tokenize('2007년 12월 31일 832.14원 이후'), ['2007년 12월 31일', '832.14원', '이후']);
  assert.deepStrictEqual(tokenize('하나은행이 오후 4시 13분에 낸'), ['하나은행이', '오후 4시 13분에', '낸']);
  assert.deepStrictEqual(tokenize('11월 19일 16시 13분'), ['11월 19일 16시 13분']);
  assert.deepStrictEqual(tokenize('이제 약 12만 엔이에요.'), ['이제', '약 12만 엔이에요.']);
  assert.deepStrictEqual(tokenize('약 14만 원 덜 들어요.'), ['약 14만 원', '덜', '들어요.']);
  assert.deepStrictEqual(tokenize('5천만 원 이하 벌금'), ['5천만 원', '이하', '벌금']);
});

test('reflowText: 묶음(빈 줄)과 고정 줄(✔·※·▶·괄호·자료·URL)은 그대로', () => {
  const src = '첫 줄\n둘째 줄\n\n✔ 오늘 833.46원\n(11월 19일 16시 13분)\n\n※ 이 글은 개인적인 기록이며\n투자 권유가 아닙니다.\n\n▶ 금시세 글\nhttps://blog.naver.com/example_blog/224483401071';
  const out = reflowText(src, 20);
  const bundles = out.split('\n\n');
  assert.strictEqual(bundles.length, 4);
  assert.strictEqual(bundles[0], '첫 줄 둘째 줄');
  assert.strictEqual(bundles[1], '✔ 오늘 833.46원\n(11월 19일 16시 13분)');
  assert.ok(bundles[2].startsWith('※ 이 글은 개인적인 기록이며'), bundles[2]);
  assert.strictEqual(bundles[3], '▶ 금시세 글\nhttps://blog.naver.com/example_blog/224483401071');
});

test('reflowText: 《》 강조 구간은 그 안에서만 채우고 기호 포함 상한을 지킨다', () => {
  const src = '앞 문장이에요.\n《100만 원을 바꾸면\n이제 약 12만 엔이에요.》\n뒤 문장이에요.';
  const out = reflowText(src, 20).split('\n');
  const s = out.findIndex((l) => l.startsWith('《'));
  const e = out.findIndex((l) => l.endsWith('》'));
  assert.ok(s >= 1 && e >= s, out.join('|'));
  assert.ok(out.every((l) => len(l) <= 20), out.join('|'));
  assert.strictEqual(out.slice(s, e + 1).join(' '), '《100만 원을 바꾸면 이제 약 12만 엔이에요.》');
  assert.strictEqual(out[0], '앞 문장이에요.');
  assert.strictEqual(out[out.length - 1], '뒤 문장이에요.');
});

test('pack: 상한보다 긴 어절은 혼자 한 줄(무한 반복 없음)', () => {
  assert.deepStrictEqual(pack('짧음 아주아주아주아주아주아주아주긴단어입니다 끝', 10), ['짧음', '아주아주아주아주아주아주아주긴단어입니다', '끝']);
});
