#!/usr/bin/env node
// 네이버 검색광고 키워드 도구 — 월간 검색수(PC·모바일) + 연관 키워드 조회
// 사용: node scripts/keywords.js "반대매매" "반대매매 유예" [--top 15]
//   - 힌트 키워드 최대 5개. 공백은 API 규칙상 자동 제거해서 보냄("반대매매 유예" → "반대매매유예").
//   - 값은 최근 30일 월간 검색수(10 미만은 "< 10"으로 옴).
// 키는 .env.local 의 SEARCHAD_CUSTOMER_ID / SEARCHAD_API_KEY / SEARCHAD_SECRET_KEY 에서만 읽는다. 키 값은 출력하지 않는다.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ENV = path.join(__dirname, '..', '.env.local');
const BASE = 'https://api.searchad.naver.com';
const URI = '/keywordstool';

function loadKeys() {
  const env = {};
  if (fs.existsSync(ENV)) {
    for (const line of fs.readFileSync(ENV, 'utf8').split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/);
      if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, '');
    }
  }
  if (!ok(env.SEARCHAD_CUSTOMER_ID) || !ok(env.SEARCHAD_API_KEY) || !ok(env.SEARCHAD_SECRET_KEY)) {
    console.error('❌ .env.local 에 SEARCHAD_CUSTOMER_ID / SEARCHAD_API_KEY / SEARCHAD_SECRET_KEY 를 넣어 주세요.');
    process.exit(2);
  }
  return env;
}

const ok = (v) => v && !/^여기에/.test(v);

// 블로그 검색: 전체 글 수(total) + 최신 100개 중 최근 7일 안에 쓴 글 수
async function blogStats(env, query) {
  const qs = new URLSearchParams({ query, display: '100', sort: 'date' });
  const res = await fetch(`https://naverapihub.apigw.ntruss.com/search/v1/blog?${qs}`, {
    headers: { 'X-NCP-APIGW-API-KEY-ID': env.NCP_API_KEY_ID, 'X-NCP-APIGW-API-KEY': env.NCP_API_KEY },
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`HTTP ${res.status} ${json.errorMessage || json.message || ''}`.trim());
  const cutoff = new Date(Date.now() - 7 * 86400000);
  const ymd = `${cutoff.getFullYear()}${String(cutoff.getMonth() + 1).padStart(2, '0')}${String(cutoff.getDate()).padStart(2, '0')}`;
  const week = (json.items || []).filter((it) => (it.postdate || '') >= ymd).length;
  return { total: json.total || 0, week };
}

function num(v) {
  if (typeof v === 'number') return v;
  if (typeof v === 'string' && v.includes('<')) return 5; // "< 10" → 정렬용 근사
  return Number(v) || 0;
}

async function main() {
  const args = process.argv.slice(2);
  let top = 15;
  const hints = [];
  const rawHints = [];
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--top') top = Number(args[++i]);
    else { rawHints.push(args[i].trim()); hints.push(args[i].replace(/\s+/g, '')); }
  }
  if (!hints.length || hints.length > 5) {
    console.error('사용: node scripts/keywords.js "키워드1" "키워드2" [--top 15]  (힌트 1~5개)');
    process.exit(1);
  }
  const env = loadKeys();
  const ts = String(Date.now());
  const sig = crypto.createHmac('sha256', env.SEARCHAD_SECRET_KEY).update(`${ts}.GET.${URI}`).digest('base64');
  const qs = new URLSearchParams({ hintKeywords: hints.join(','), showDetail: '1' });

  const res = await fetch(`${BASE}${URI}?${qs}`, {
    headers: {
      'X-Timestamp': ts,
      'X-API-KEY': env.SEARCHAD_API_KEY,
      'X-Customer': env.SEARCHAD_CUSTOMER_ID,
      'X-Signature': sig,
    },
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    console.error(`❌ HTTP ${res.status}: ${json.title || json.message || JSON.stringify(json)}`);
    process.exit(1);
  }

  const rows = (json.keywordList || []).map((k) => ({
    kw: k.relKeyword,
    pc: k.monthlyPcQcCnt,
    mo: k.monthlyMobileQcCnt,
    total: num(k.monthlyPcQcCnt) + num(k.monthlyMobileQcCnt),
    comp: k.compIdx,
  }));
  const hintSet = new Set(hints.map((h) => h.toLowerCase()));
  const mine = rows.filter((r) => hintSet.has(r.kw.toLowerCase().replace(/\s+/g, '')));
  const rel = rows.filter((r) => !mine.includes(r)).sort((a, b) => b.total - a.total).slice(0, top);

  const fmt = (r) => `${r.kw.padEnd(16)} 합계 ${String(r.total).padStart(8)}  (PC ${r.pc} / 모바일 ${r.mo})  광고경쟁 ${r.comp}`;
  console.log('■ 입력 키워드 (최근 30일 월간 검색수)');
  mine.forEach((r) => console.log('  ' + fmt(r)));

  // 경쟁 블로그 글 수 — NAVER API HUB 블로그 검색(NCP_API_KEY_ID/NCP_API_KEY 있을 때만)
  if (ok(env.NCP_API_KEY_ID) && ok(env.NCP_API_KEY)) {
    console.log('\n■ 경쟁 블로그 글 (네이버 블로그 검색 · 원래 띄어쓰기 그대로 검색)');
    for (let i = 0; i < hints.length; i++) {
      const q = rawHints[i];
      const row = mine.find((r) => r.kw.toLowerCase().replace(/\s+/g, '') === hints[i].toLowerCase());
      try {
        const b = await blogStats(env, q);
        const ratio = row && b.total ? (row.total / b.total).toFixed(2) : '-';
        console.log(`  ${q.padEnd(16)} 전체 ${String(b.total).padStart(9)}건 · 최근 7일 ${b.week}건 · 검색수/글수 ${ratio}`);
      } catch (e) {
        console.log(`  ${q.padEnd(16)} 조회 실패: ${e.message}`);
      }
    }
    console.log('  (최근 7일 = 최신 100개 중 7일 안에 쓴 글 수. 100이면 실제로는 더 많음. 검색수/글수가 클수록 덜 붐비는 키워드)');
  }
  console.log(`\n■ 연관 키워드 Top ${rel.length}`);
  rel.forEach((r, i) => console.log(`  ${String(i + 1).padStart(2)}. ` + fmt(r)));
}

main().catch((e) => {
  console.error('❌', e.message);
  process.exit(1);
});
