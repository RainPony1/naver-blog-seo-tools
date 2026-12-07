// 네이버 검색 화면 읽기(로그인 없는 새 브라우저, 읽기 전용). 확인·제한 화면이 뜨면 우회하지 않고 멈춘다.
const { chromium } = require('playwright');
const { uniquePosts } = require('./seo');

const MOBILE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
const gap = () => sleep(3000 + Math.random() * 3000);

async function openBrowser() {
  return chromium.launch({ channel: 'chrome' }).catch(() => chromium.launch());
}

async function load(browser, url, mobile) {
  const ctx = await browser.newContext(mobile
    ? { viewport: { width: 390, height: 844 }, userAgent: MOBILE_UA, locale: 'ko-KR' }
    : { viewport: { width: 1300, height: 1000 }, locale: 'ko-KR' });
  const page = await ctx.newPage();
  const res = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.waitForTimeout(3000);
  for (let i = 0; i < 2; i++) { await page.mouse.wheel(0, 3000); await page.waitForTimeout(800); }
  const body = await page.evaluate(() => document.body.innerText.slice(0, 1500));
  if ((res && res.status() >= 400) || /비정상적인 (접근|검색)|자동입력 ?방지|일시적으로 제한|서비스 이용이 제한/.test(body)) {
    await ctx.close();
    const e = new Error(`네이버 확인·제한 화면(HTTP ${res ? res.status() : '?'}) — 우회하지 않고 멈춥니다`);
    e.blocked = true;
    throw e;
  }
  return { ctx, page };
}

// 블로그 탭 상위 글(기본 30위까지)
async function blogTab(browser, keyword, limit = 30) {
  const { ctx, page } = await load(browser, `https://search.naver.com/search.naver?ssc=tab.blog.all&query=${encodeURIComponent(keyword)}`, false);
  try {
    const items = await page.evaluate(() => [...document.querySelectorAll('[data-template-id="ugcItem"]')].map((el) => {
      const a = [...el.querySelectorAll('a[href*="blog.naver.com/"]')].find((x) => /blog\.naver\.com\/[\w-]+\/\d{9,}/.test(x.href) && x.innerText.trim());
      return a ? { href: a.href, title: a.innerText.trim().split('\n')[0] } : null;
    }).filter(Boolean));
    const posts = uniquePosts(items.map((u) => u.href)).slice(0, limit);
    for (const p of posts) p.title = (items.find((u) => u.href.includes(p.logNo)) || {}).title || '';
    return posts;
  } finally { await ctx.close(); }
}

// 통합검색: AI 브리핑 출처 블로그 + 그 밖의 블로그 글(화면 순서) + 관련 검색어
async function integrated(browser, keyword, mobile) {
  const host = mobile ? 'https://m.search.naver.com' : 'https://search.naver.com';
  const { ctx, page } = await load(browser, `${host}/search.naver?query=${encodeURIComponent(keyword)}`, mobile);
  try {
    const r = await page.evaluate(() => {
      const head = [...document.querySelectorAll('h2,h3')].find((h) => h.innerText.trim().startsWith('AI 브리핑'));
      const box = head && head.closest('[id^="fdr-"]');
      const ai = [];
      const organic = [];
      for (const a of document.querySelectorAll('a[href*="blog.naver.com/"]')) (box && box.contains(a) ? ai : organic).push(a.href);
      const related = [...document.querySelectorAll('#main_pack a[href*="query="], #ct a[href*="query="]')]
        .map((a) => a.innerText.trim().replace(/\s+/g, ' ')).filter((t) => t.length >= 2 && t.length <= 30);
      return { hasAi: !!head, aiBoxFound: !!box, ai, organic, related: [...new Set(related)] };
    });
    return { hasAi: r.hasAi, aiBoxFound: r.aiBoxFound, ai: uniquePosts(r.ai), organic: uniquePosts(r.organic), related: r.related };
  } finally { await ctx.close(); }
}

async function autocomplete(keyword) {
  const res = await fetch(`https://ac.search.naver.com/nx/ac?con=1&frm=nv&ans=2&r_format=json&r_enc=UTF-8&r_unicode=0&t_koreng=1&run=2&rev=4&q_enc=UTF-8&st=100&q=${encodeURIComponent(keyword)}`);
  const j = await res.json().catch(() => ({}));
  return ((j.items || [])[0] || []).map((x) => x[0]);
}

module.exports = { openBrowser, blogTab, integrated, autocomplete, gap, sleep, MOBILE_UA };
