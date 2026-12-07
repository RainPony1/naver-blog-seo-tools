#!/usr/bin/env node
// 발행 글 검색 순위 확인(읽기 전용, 로그인 없음)
// 사용: node scripts/rank_check.js --blog 블로그아이디 [--days 14] [--min 3] [--max 20] [--post 글번호]
//   블로그 아이디는 --blog 또는 환경 변수 NAVER_BLOG_ID 로 준다(blog.naver.com/<아이디>).
//   발행 3일 지난 글부터 최근 14일 글까지, 키워드마다 블로그 탭(30위까지)·통합검색(PC·모바일)·AI 브리핑 출처를 본다.
//   키워드 = data/rank/keywords.json {"글번호": ["메인", "서브"]} → 없으면 같은 제목 초안의 mainKeyword/subKeywords.
//   둘 다 없으면 추측하지 않고 건너뛴다(목록으로 알려 줌). 결과는 data/rank/<날짜>.json, 직전 기록과 비교해 보여 준다.
const fs = require('fs');
const path = require('path');
const { rankOf } = require('./lib/seo');
const { openBrowser, blogTab, integrated, gap } = require('./lib/naver-search');

let BLOG = process.env.NAVER_BLOG_ID || '';
const ROOT = path.join(__dirname, '..');
const DIR = path.join(ROOT, 'data', 'rank');
const kst = (t) => new Date(t + 9 * 3600e3).toISOString().slice(0, 10);
const read = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { if (e.code === 'ENOENT') return d; throw e; } };

async function posts(sinceMs) {
  const out = [];
  for (let p = 1; p <= 5; p++) {
    const res = await fetch(`https://m.blog.naver.com/api/blogs/${BLOG}/post-list?categoryNo=0&itemCount=30&page=${p}`, { headers: { 'User-Agent': 'Mozilla/5.0', Referer: `https://m.blog.naver.com/${BLOG}` } });
    const items = ((await res.json()).result || {}).items || [];
    if (!items.length) break;
    out.push(...items.map((i) => ({ logNo: String(i.logNo), title: i.titleWithInspectMessage, at: i.addDate })));
    if (items[items.length - 1].addDate < sinceMs) break;
  }
  return out;
}

function draftKeywords(title) {
  const dir = path.join(ROOT, 'drafts');
  if (!fs.existsSync(dir)) return null;
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.json'))) {
    let d;
    try { d = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); } catch (e) { continue; }
    if (d.title === title && d.mainKeyword) return [d.mainKeyword, ...(d.subKeywords || [])];
  }
  return null;
}

function lastRecord(today) {
  const f = fs.existsSync(DIR) ? fs.readdirSync(DIR).filter((x) => /^\d{4}-\d\d-\d\d\.json$/.test(x) && x.slice(0, 10) < today).sort().pop() : null;
  return f ? read(path.join(DIR, f), null) : null;
}

const show = (n, cut) => (n ? `${n}위` : cut);

async function main() {
  const opt = { blog: BLOG, days: 14, min: 3, max: 20, post: null };
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i++) {
    const k = args[i].replace(/^--/, '');
    if (!(k in opt)) { console.error(`모르는 옵션: ${args[i]}`); process.exit(1); }
    opt[k] = k === 'post' || k === 'blog' ? args[++i] : Number(args[++i]);
  }
  BLOG = opt.blog;
  if (!/^[\w-]+$/.test(BLOG || '')) { console.error('블로그 아이디가 필요해요: --blog 아이디 또는 NAVER_BLOG_ID=아이디'); process.exit(1); }
  const now = Date.now();
  const today = kst(now);
  const all = await posts(now - opt.days * 86400e3);
  const targets = opt.post ? all.filter((p) => p.logNo === opt.post)
    : all.filter((p) => now - p.at >= opt.min * 86400e3 && now - p.at <= opt.days * 86400e3);
  const map = read(path.join(DIR, 'keywords.json'), {});
  const noKw = [];
  const jobs = [];
  for (const p of targets) {
    const kws = map[p.logNo] || draftKeywords(p.title);
    if (!kws) { noKw.push(p); continue; }
    kws.forEach((kw, i) => jobs.push({ ...p, kw, main: i === 0 }));
  }
  // 메인 키워드부터, 한 번에 max개까지만
  jobs.sort((a, b) => Number(b.main) - Number(a.main));
  const run = jobs.slice(0, opt.max);
  console.log(`■ 검색 순위 (${today}, 로그인 없는 화면 기준 — 내 화면과 조금 다를 수 있음)\n  글 ${targets.length}개 · 키워드 ${jobs.length}개 중 ${run.length}개 확인`);

  const prev = lastRecord(today);
  const rows = [];
  let stopped = null;
  const browser = await openBrowser();
  try {
    for (const j of run) {
      const r = { logNo: j.logNo, title: j.title, published: kst(j.at), kw: j.kw, main: j.main, at: new Date().toISOString() };
      try {
        const tab = await blogTab(browser, j.kw); await gap();
        const pc = await integrated(browser, j.kw, false); await gap();
        const mo = await integrated(browser, j.kw, true); await gap();
        Object.assign(r, {
          blogTab: rankOf(tab, j.logNo), tabCount: tab.length,
          pc: rankOf(pc.organic, j.logNo), pcCount: pc.organic.length,
          mo: rankOf(mo.organic, j.logNo), moCount: mo.organic.length,
          hasAi: pc.hasAi || mo.hasAi,
          aiUnread: (pc.hasAi && !pc.aiBoxFound) || (mo.hasAi && !mo.aiBoxFound),
          aiCited: !!(rankOf(pc.ai, j.logNo) || rankOf(mo.ai, j.logNo)),
          // 같은 블로그의 다른 글이 대신 잡혔는지
          otherMine: tab.findIndex((p) => p.blogId === BLOG && p.logNo !== j.logNo) + 1 || null,
        });
        if (!tab.length) r.error = '블로그 탭 결과를 못 읽음(화면 구조 변경 가능)';
      } catch (e) {
        r.error = e.message.split('\n')[0];
        if (e.blocked) stopped = r.error;
      }
      rows.push(r);
      const before = prev && (prev.rows || []).find((x) => x.logNo === r.logNo && x.kw === r.kw && !x.error);
      const diff = before ? ` (직전 ${prev.date.slice(5)} ${show(before.blogTab, '30위 밖')})` : '';
      console.log(r.error ? `✖ ${r.kw} — ${r.error}`
        : `${r.main ? '●' : '○'} ${r.kw} | 블로그탭 ${show(r.blogTab, `${r.tabCount}위 안 없음`)}${diff} | PC ${show(r.pc, '없음')} | 모바일 ${show(r.mo, '없음')} | AI ${r.aiCited ? '인용됨' : r.aiUnread ? '확인 불가' : r.hasAi ? '보이는 출처에 없음' : '브리핑 없음'}${r.otherMine ? ` | 내 다른 글 ${r.otherMine}위` : ''}  ← ${j.title}`);
      if (stopped) break;
    }
  } finally { await browser.close(); }

  for (const p of noKw) console.log(`- 키워드 없음(건너뜀): ${p.logNo} ${p.title}`);
  if (jobs.length > run.length) console.log(`- 한도로 남김: ${jobs.slice(opt.max).map((j) => j.kw).join(', ')}`);
  if (rows.length) {
    fs.mkdirSync(DIR, { recursive: true });
    const file = path.join(DIR, `${today}.json`);
    // 같은 날 다시 돌리면 같은 글·키워드만 새 값으로 바꾼다
    const old = (read(file, { rows: [] }).rows || []).filter((o) => !rows.some((r) => r.logNo === o.logNo && r.kw === o.kw));
    fs.writeFileSync(file, JSON.stringify({ date: today, rows: [...old, ...rows] }, null, 1));
    const good = rows.filter((r) => !r.error);
    console.log(`■ 블로그탭 10위 안 ${good.filter((r) => r.blogTab && r.blogTab <= 10).length} · 30위 안 ${good.filter((r) => r.blogTab).length} · AI 인용 ${good.filter((r) => r.aiCited).length} / 확인 ${good.length}개 · 저장 data/rank/${today}.json`);
  }
  if (stopped) process.exitCode = 1;
}

main().catch((e) => { console.error('❌', e.message); process.exit(1); });
