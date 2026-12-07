#!/usr/bin/env node
// 사용: node scripts/reflow.js drafts/x.json [--limit 20] [--write]
// 초안 JSON의 text 블록을 한 줄 20자 안에서 어절 단위로 꽉 채워 다시 줄바꿈한다(scripts/lib/reflow.js).
// --write 없으면 미리보기만. 굵게·글자색·형광펜 대상 줄이 바뀌면 알려 준다(초안에서 다시 골라야 함).
const fs = require('fs');
const { reflowText } = require('./lib/reflow');
const { checkLines } = require('./lib/linebreak-check');

const file = process.argv[2];
if (!file) { console.error('사용: node scripts/reflow.js drafts/x.json [--limit 20] [--write]'); process.exit(2); }
const argv = process.argv.slice(3);
const limit = argv.includes('--limit') ? Number(argv[argv.indexOf('--limit') + 1]) : 20;
const write = argv.includes('--write');
const d = JSON.parse(fs.readFileSync(file, 'utf8'));

let before = 0, after = 0;
for (const b of d.blocks || []) {
  if (b.type !== 'text') continue;
  before += b.text.split('\n').filter((l) => l.trim()).length;
  b.text = reflowText(b.text, limit);
  after += b.text.split('\n').filter((l) => l.trim()).length;
}
const lines = (d.blocks || []).filter((b) => b.type === 'text').flatMap((b) => b.text.replace(/[《》]/g, '').split('\n'));
const targets = [...(d.bold || []), ...Object.values(d.colors || {}).flat(), ...(d.highlights || [])].map((t) => t.replace(/[《》]/g, ''));
const missing = targets.filter((t) => !lines.includes(t));
const over = checkLines({ ...d, lineLimit: limit }).filter((o) => !/^https?:\/\//.test(o.line));

console.log(`글자 있는 줄 ${before} → ${after} (상한 ${limit}자)`);
if (over.length) console.log('상한 넘는 줄(한 어절이 너무 김):', over.map((o) => `${o.len}자 ${o.line}`));
if (missing.length) console.log('❗ 굵게·글자색·형광펜 대상 줄이 바뀜 — 초안 bold/colors/highlights를 새 줄로 다시 고르세요:', missing);
if (write) {
  fs.writeFileSync(file, JSON.stringify(d, null, 2) + '\n');
  console.log('저장:', file);
} else {
  for (const b of (d.blocks || []).filter((x) => x.type === 'text').slice(0, 2)) console.log('\n' + b.text);
  console.log('\n(미리보기 — 저장하려면 --write)');
}
