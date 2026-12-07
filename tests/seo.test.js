const test = require('node:test');
const assert = require('node:assert');
const s = require('../scripts/lib/seo');

test('countKeyword는 띄어쓰기와 대소문자를 무시한다', () => {
  assert.equal(s.countKeyword('홍대 방탈출, 홍대방탈출 / Kodex 200', '홍대 방탈출'), 2);
  assert.equal(s.countKeyword('KODEX 200 물타기', 'kodex200'), 1);
  assert.equal(s.countKeyword('아무거나', ''), 0);
});

test('parsePost는 글 주소만 받는다', () => {
  assert.deepEqual(s.parsePost('https://m.blog.naver.com/abc_d/224486836374?x=1'), { blogId: 'abc_d', logNo: '224486836374' });
  assert.deepEqual(s.parsePost('https://m.blog.naver.com/PostView.naver?blogId=ab-c&logNo=224486836374'), { blogId: 'ab-c', logNo: '224486836374' });
  assert.equal(s.parsePost('https://blog.naver.com/abc'), null);
});

test('uniquePosts는 중복을 빼고 rankOf는 1부터 센다', () => {
  const p = s.uniquePosts(['https://blog.naver.com/a/111111111', 'https://blog.naver.com/a', 'https://blog.naver.com/a/111111111', 'https://blog.naver.com/b/222222222']);
  assert.equal(p.length, 2);
  assert.equal(s.rankOf(p, 222222222), 2);
  assert.equal(s.rankOf(p, '333333333'), null);
});

test('median과 summarize', () => {
  assert.equal(s.median([3, 1, 2]), 2);
  assert.equal(s.median([1, 2, 3, 4]), 2.5);
  assert.equal(s.median([]), null);
  const r = s.summarize([{ chars: 100, images: 2, kw: 1, titleKw: true }, { chars: 300, images: 4, kw: 3, titleKw: false }]);
  assert.deepEqual(r.chars, { median: 200, min: 100, max: 300 });
  assert.equal(r.titleKw, 1);
});

test('blogSize와 verdict', () => {
  assert.equal(s.blogSize(null), 'unknown');
  assert.equal(s.blogSize({ posts: 50, last30: 25 }), 'big');
  assert.equal(s.blogSize({ posts: 10, last30: 10 }), 'small');
  assert.equal(s.blogSize({ posts: 50, last30: 5 }), 'mid');
  assert.equal(s.verdict(['big', 'unknown']), '판단 불가');
  assert.equal(s.verdict(['small', 'small', 'small', 'big', 'big']), '도전할 만함');
  assert.equal(s.verdict(['big', 'big', 'big', 'big', 'mid']), '어려움');
  assert.equal(s.verdict(['big', 'mid', 'mid', 'mid', 'big']), '보통');
});

test('checkDraft: 키워드 없음 / 통과 / 부족', () => {
  assert.equal(s.checkDraft({ blocks: [] }).warn.length, 1);
  const body = [...Array(5).fill('홍대 방탈출'), '신작 테마', '신작 테마', '홍대\n방탈출'].join('\n\n');
  const ok = s.checkDraft({ title: '홍대 방탈출 후기', mainKeyword: '홍대 방탈출', subKeywords: ['신작 테마'], tags: ['홍대방탈출', '신작테마'], blocks: [{ type: 'text', text: body }, { type: 'image', path: 'x' }] });
  assert.deepEqual(ok.warn, []);
  const bad = s.checkDraft({ title: '후기', mainKeyword: '홍대 방탈출', subKeywords: ['신작 테마'], tags: [], blocks: [{ type: 'text', text: '[스티커: 하이]\n아무 말' }] });
  assert.equal(bad.warn.length, 8);
  assert.equal(bad.rows[0].value, 3);
});
