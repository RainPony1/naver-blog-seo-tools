#!/usr/bin/env node
// 키워드 상위 글 분석(읽기 전용, 로그인·키 없음). 검색으로 들어오는 글(방탈출·정책·이벤트)용.
// 사용: node scripts/keyword_top.js "키워드" ["키워드2" …최대 3개]
//   블로그 탭 상위 10개 글의 글자·사진·키워드 수, 블로그 규모(공개 RSS로 짐작), 자동완성·관련 검색어를 본다.
//   남의 글 본문은 저장하지 않고 숫자만 data/keyword-top/ 에 남긴다. 월간 검색수·글 수는 scripts/keywords.js(키 필요).
const fs = require('fs');
const path = require('path');
const { squash, countKeyword, summarize, blogSize, verdict } = require('./lib/seo');
const { openBrowser, blogTab, integrated, autocomplete, gap, sleep, MOBILE_UA } = require('./lib/naver-search');

const DIR = path.join(__dirname, '..', 'data', 'keyword-top');
const SIZE = { big: '활발한 큰 블로그', mid: '중간', small: '작은 블로그', unknown: '확인 불가' };

// 모바일 글 화면에서 숫자만 센다
async function postStats(browser, p, kw) {
  const ctx = await browser.newContext({ userAgent: MOBILE_UA, javaScriptEnabled: false, viewport: { width: 390, height: 844 } });
  try {
    const page = await ctx.newPage();
    await page.route('**/*', (r) => (r.request().resourceType() === 'document' ? r.continue() : r.abort()));
    await page.goto(`https://m.blog.naver.com/PostView.naver?blogId=${p.blogId}&logNo=${p.logNo}`, { waitUntil: 'domcontentloaded', timeout: 30000 });
    const d = await page.evaluate(() => {
      const box = document.querySelector('.se-main-container');
      if (!box) return null;
      const body = [...box.querySelectorAll('.se-component')].filter((c) => !c.classList.contains('se-oglink') && !c.classList.contains('se-documentTitle'));
      const heads = body.filter((c) => c.classList.contains('se-quotation') || c.classList.contains('se-sectionTitle')).length;
      return { text: body.map((c) => c.textContent).join(' '), images: box.querySelectorAll('img.se-image-resource').length, heads };
    });
    if (!d || !squash(d.text)) return null;
    return { chars: squash(d.text).length, images: d.images, heads: d.heads, kw: countKeyword(d.text, kw), titleKw: countKeyword(p.title, kw) > 0 };
  } finally { await ctx.close(); }
}

async function activity(blogId) {
  try {
    const res = await fetch(`https://rss.blog.naver.com/${blogId}.xml`, { headers: { 'User-Agent': 'Mozilla/5.0' } });
    if (!res.ok) return null;
    const dates = [...(await res.text()).matchAll(/<item>[\s\S]*?<pubDate>(.*?)<\/pubDate>/g)].map((m) => Date.parse(m[1]));
    if (!dates.length) return null; // RSS를 막아 둔 블로그는 글 0개로 나옴
    return { posts: dates.length, last30: dates.filter((t) => Date.now() - t <= 30 * 86400e3).length };
  } catch (e) { return null; }
}

async function analyze(browser, kw) {
  const tab = (await blogTab(browser, kw)).slice(0, 10);
  if (!tab.length) throw new Error('블로그 탭 결과를 못 읽음(화면 구조 변경 가능)');
  await gap();
  const mo = await integrated(browser, kw, true);
  const auto = await autocomplete(kw);
  const rows = [];
  for (const [i, p] of tab.entries()) {
    const st = await postStats(browser, p, kw).catch(() => null);
    const act = await activity(p.blogId);
    rows.push({ rank: i + 1, blogId: p.blogId, logNo: p.logNo, title: p.title, size: blogSize(act), activity: act, ...(st || { error: '본문 구조를 못 읽음' }) });
    await sleep(1000);
  }
  const ok = rows.filter((r) => !r.error);
  return { kw, at: new Date().toISOString(), verdict: verdict(rows.map((r) => r.size)), hasAi: mo.hasAi, auto, related: mo.related.filter((x) => x !== kw && countKeyword(x, kw.split(/s+/)[0])), summary: summarize(ok), heads: summarize(ok.map((r) => ({ chars: r.heads }))).chars, rows };
}

function print(r) {
  console.log(`\n■ ${r.kw} — ${r.verdict}  (AI 브리핑 ${r.hasAi ? '있음' : '없음'})`);
  for (const x of r.rows) {
    const a = x.activity ? `글 ${x.activity.posts}${x.activity.posts >= 50 ? '+' : ''}·30일 ${x.activity.last30}` : '-';
    console.log(`  ${String(x.rank).padStart(2)}. ${x.error ? x.error : `${x.chars}자 · 사진 ${x.images} · 소제목 ${x.heads} · 키워드 ${x.kw}`} | ${SIZE[x.size]}(${a}) | ${x.title.slice(0, 34)}`);
  }
  const s = r.summary;
  const f = (v) => (v ? `${Math.round(v.median)} (${v.min}~${v.max})` : '-');
  console.log(`  중앙값(범위): 글자 ${f(s.chars)} · 사진 ${f(s.images)} · 소제목 ${f(r.heads)} · 키워드 ${f(s.kw)} · 제목에 키워드 ${s.titleKw}/${s.n}`);
  console.log(`  자동완성: ${r.auto.join(' / ') || '없음'}`);
  console.log(`  화면 속 검색어: ${r.related.slice(0, 12).join(' / ') || '없음'}`);
}

async function main() {
  const kws = process.argv.slice(2).map((s) => s.trim()).filter(Boolean);
  if (!kws.length || kws.length > 3) { console.error('사용: node scripts/keyword_top.js "키워드" ["키워드2"]  (1~3개)'); process.exit(1); }
  fs.mkdirSync(DIR, { recursive: true });
  const browser = await openBrowser();
  try {
    for (const kw of kws) {
      const r = await analyze(browser, kw);
      print(r);
      const day = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
      fs.writeFileSync(path.join(DIR, `${day}-${kw.replace(/[\\/:*?"<>|\s]+/g, '_')}.json`), JSON.stringify(r, null, 1));
      await gap();
    }
  } finally { await browser.close(); }
  console.log('\n※ 블로그 규모는 공개 RSS(최근 글 최대 50개)로 짐작한 참고값이고 네이버 공식 지수가 아닙니다.');
}

main().catch((e) => { console.error('❌', e.message.split('\n')[0]); process.exit(1); });
