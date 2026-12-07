const test = require('node:test');
const assert = require('node:assert');
const { checkLines, LIMITS } = require('../scripts/lib/linebreak-check');

const d = (kind, text, type = 'text') => ({ kind, blocks: [{ type, text }] });

test('limits', () => assert.deepStrictEqual(LIMITS, { economy: 20, escape: 18, review: 18 }));
test('escape 19 chars → warn', () => {
  const r = checkLines(d('escape', '가'.repeat(19)));
  assert.strictEqual(r.length, 1);
  assert.strictEqual(r[0].severity, 'warn');
  assert.strictEqual(r[0].len, 19);
});
test('escape 23 chars → error', () => {
  assert.strictEqual(checkLines(d('escape', '가'.repeat(23)))[0].severity, 'error');
});
test('sticker line excluded', () => {
  assert.deepStrictEqual(checkLines(d('escape', '[스티커: 자물쇠 : 장치]\n' + '가'.repeat(18))), []);
});
test('economy 20 ok', () => assert.deepStrictEqual(checkLines(d('economy', '가'.repeat(20))), []));
test('economy 21 chars → warn', () => {
  const r = checkLines(d('economy', '가'.repeat(21)));
  assert.strictEqual(r.length, 1);
  assert.strictEqual(r[0].severity, 'warn');
});
test('emoji counted by code point', () => {
  assert.deepStrictEqual(checkLines(d('escape', '👍' + '가'.repeat(17))), []);
});
test('quote blocks checked, subtitle not', () => {
  assert.strictEqual(checkLines(d('escape', '가'.repeat(19), 'quote')).length, 1);
  assert.strictEqual(checkLines(d('escape', '가'.repeat(30), 'subtitle')).length, 0);
});
test('reports block index', () => {
  const r = checkLines({ kind: 'escape', blocks: [{ type: 'divider' }, { type: 'text', text: '짧음\n' + '가'.repeat(20) }] });
  assert.strictEqual(r[0].block, 1);
});

test('lineLimit 지정 시 kind 기본 상한 대신 사용', () => {
  const draft = { kind: 'economy', lineLimit: 45, blocks: [{ type: 'text', text: '가'.repeat(45) + '\n' + '가'.repeat(46) }] };
  const r = checkLines(draft);
  assert.strictEqual(r.length, 1);
  assert.strictEqual(r[0].limit, 45);
  assert.strictEqual(r[0].severity, 'warn');
});
