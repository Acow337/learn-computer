/* 首页和第 7、8 章：整台小电脑，连同它的操作系统 */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { Computer, SCREEN, TEXT, KSYM, PROGRAMS } = require('../js/core/kernel.js');
const { KeyTrace } = require('../js/core/trace.js');
const { CAUSE } = require('../js/core/cpu.js');
const { FONT } = require('../js/core/rom.js');

const boot = (n = 3000) => { const c = new Computer(); c.run(n); return c; };
/** 屏幕上第 row 行第 col 个字的 8 个字节 */
const cell = (c, col, row = 0) => Array.from({ length: 8 }, (_, y) => c.mem[TEXT.ADDR + (row * 8 + y) * SCREEN.STRIDE + col]);
const glyph = (ch) => [...FONT.slice((ch.charCodeAt(0) - 32) * 8, (ch.charCodeAt(0) - 31) * 8)];
const type = (c, text) => { for (const ch of text) { c.pressKey(ch.charCodeAt(0)); c.run(4000); } };

test('打什么，屏幕上就是什么；退格和回车也管用', () => {
  const c = boot();
  type(c, 'Hi');
  assert.deepEqual(cell(c, 0), glyph('H'));
  assert.deepEqual(cell(c, 1), glyph('i'));
  type(c, '\b');
  assert.notDeepEqual(cell(c, 1), glyph('i'));
  type(c, '\nK');
  assert.deepEqual(cell(c, 0, 1), glyph('K'));
  assert.equal(c.halted, '');
});

test('写满以后整屏往上滚，最后一行还是刚打的字', () => {
  const c = boot();
  type(c, 'abcdefghijklmnop'.repeat(TEXT.ROWS) + 'Z');
  assert.deepEqual(cell(c, 0, TEXT.ROWS - 1), glyph('Z'));
  assert.equal(c.halted, '');
});

test('一次按键的跟踪：八条指令点亮八行，门电路重算全部加法都相符', () => {
  for (const ch of 'KgW~!') {
    const c = boot(3000 + ch.charCodeAt(0) * 37);
    const t = new KeyTrace(ch.charCodeAt(0));
    t.begin(c);
    c.onStep = (m, L) => t.record(m, L);
    c.pressKey(ch.charCodeAt(0));
    c.run(20000);
    assert.ok(t.done);
    assert.equal(t.rows.length, 8);
    assert.deepEqual(t.rows.map((i) => t.steps[i].memVal), glyph(ch));
    assert.equal(t.steps[0].trap, CAUSE.KEY);
    assert.equal(t.episodes.reduce((n, e) => n + e.count, 0), t.steps.length);
    assert.ok(t.flips > 1000); // 算得不一样时会抛错
  }
});

test('换人前后，被打断的程序一个寄存器都不差', () => {
  const c = boot(5200);
  const until = (f) => { for (let i = 0; i < 40000; i++) { c.step(); if (f()) return; } assert.fail('没等到'); };
  const now = () => [...c.r.slice(1), c.pc].join();
  for (let round = 0; round < 20; round++) {
    c.pressKey(65 + round);
    until(() => c.pcb('A').state === 1 && c.owner === 'B');
    let saved = now();
    until(() => { if (c.last.trap === CAUSE.TIMER) return true; saved = now(); return false; });
    until(() => c.owner === 'A');
    until(() => c.owner === 'B');
    assert.equal(now(), saved);
    c.run(311);
  }
});

test('关掉闹钟，字就等着；打开以后一个不丢', () => {
  const c = boot();
  c.timerEnabled = false;
  for (const ch of 'wait') c.pressKey(ch.charCodeAt(0));
  c.run(30000);
  assert.equal(c.typedAhead, 4);
  c.timerEnabled = true;
  c.run(20000);
  assert.equal(c.typedAhead, 0);
  [...'wait'].forEach((ch, i) => assert.deepEqual(cell(c, i), glyph(ch)));
});

test('捣乱程序：页表不拦就死机；拦着，别的程序照常', () => {
  assert.equal(PROGRAMS.rogue.lines.size, 7);
  for (let warm = 3000; warm < 9000; warm += 173) {
    const open = boot(warm);
    open.runRogue(true);
    open.run(60000);
    assert.equal(open.halted, '内核执行到了一条不存在的指令');

    const shut = boot(warm);
    shut.runRogue(false);
    shut.run(20000);
    assert.equal(shut.halted, '');
    assert.equal(shut.pcb('B').state, 3);
    const at = shut.cursor;
    type(shut, 'o');
    assert.equal(shut.cursor, at + 1);
  }
});

test('随便怎么改两张页表，内核都不会死', () => {
  const pages = [[KSYM.note_pt, 1], [KSYM.note_pt, 2], [KSYM.ball_pt, 1], [KSYM.ball_pt, 2], [KSYM.ball_pt, 14]];
  for (const [table, page] of pages) {
    for (const block of [-1, 2, 3, 4, 5, 6, 9, 13, 14]) {
      const c = boot();
      const at = table + page * 2;
      c.setWord(at, block < 0 ? 0 : (block << 12) | (c.word(at) & 3 || 1));
      type(c, 'ab');
      c.run(20000);
      assert.equal(c.halted, '', `页 ${page} → 块 ${block}`);
    }
  }
});
