/* 第 5 章：处理器和汇编器 */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { Machine, CAUSE, PTE_VALID, PTE_WRITE } = require('../js/core/cpu.js');
const { assemble, load, disasm, explain, fields } = require('../js/core/asm.js');
const { Adder } = require('../js/core/gates.js');

/** 把一段汇编放进空机器里跑到停 */
function run(source, limit = 5000) {
  const m = new Machine({ devices: false });
  load(m.mem, assemble(source));
  while (!m.halted && m.steps < limit) m.step();
  return m;
}

// 固定种子的随机数，出错了能重现
function random(seed) {
  let s = seed;
  return (n) => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s % n; };
}

test('八种运算都和 JavaScript 算的一致', () => {
  const rnd = random(1);
  const want = {
    add: (x, y) => x + y, sub: (x, y) => x - y, and: (x, y) => x & y, or: (x, y) => x | y, xor: (x, y) => x ^ y,
    shl: (x, y) => (y > 15 ? 0 : x << y), shr: (x, y) => (y > 15 ? 0 : x >>> y), slt: (x, y) => (x < y ? 1 : 0)
  };
  for (const [name, f] of Object.entries(want)) {
    for (let i = 0; i < 200; i++) {
      const x = rnd(65536);
      const y = /^sh/.test(name) ? rnd(20) : i % 5 ? rnd(65536) : x;
      const m = run(`la r1, ${x}\nla r2, ${y}\n${name} r3, r1, r2\nhalt`);
      assert.equal(m.r[3], f(x, y) & 0xffff, `${x} ${name} ${y}`);
    }
  }
});

test('处理器里的每次加法，用与非门重算一遍结果相同', () => {
  const m = new Machine({ devices: false });
  load(m.mem, assemble('li r1, 200\nli r2, 0\nloop: add r2, r2, r1\naddi r1, r1, -1\nst r2, [r1+30]\nbne r1, r0, loop\nhalt'));
  const adder = new Adder(16);
  while (!m.halted) {
    m.step();
    const { a, b, cin, sum } = m.last;
    adder.set(a, b, cin);
    adder.settle();
    assert.equal(adder.out, sum);
  }
  assert.equal(m.r[2], 200 * 201 / 2);
});

test('第 5 章的三角形：100 条指令画完，每一行都由上一行得来', () => {
  const m = run(`
        li r1, 1
        li r2, 32
        li r3, 16
loop:   st r1, [r2+0]
        add r4, r1, r1
        xor r1, r1, r4
        addi r2, r2, 2
        addi r3, r3, -1
        bne r3, r0, loop
        halt`);
  assert.equal(m.steps, 100);
  let row = 1;
  for (let y = 0; y < 16; y++) {
    assert.equal(m.read(32 + y * 2), row);
    row = (row ^ (row << 1)) & 0xffff;
  }
});

test('65536 个数，每一个都说得出是什么，字段正好拼满 16 位', () => {
  for (let ir = 0; ir < 65536; ir++) {
    assert.ok(explain(ir, 0x100).length > 1);
    let next = 15;
    for (const f of fields(ir)) {
      assert.equal(f.hi, next);
      assert.ok(f.lo <= f.hi);
      next = f.lo - 1;
    }
    assert.equal(next, -1);
  }
});

test('反汇编出来的文字，再汇编回去还是同一个意思', () => {
  const pc = 0x4000;
  let checked = 0;
  for (let ir = 0; ir < 65536; ir++) {
    const text = disasm(ir, pc);
    if (text.includes('？')) continue;
    const { bytes } = assemble(text, { origin: pc });
    assert.equal(disasm(bytes.get(pc) | (bytes.get(pc + 1) << 8), pc), text);
    checked++;
  }
  assert.ok(checked > 50000);
});

test('文字和解释都不漏说：写得一样的两条指令，做的事也一定一样', () => {
  const pc = 0x4000;
  const m = new Machine({ devices: false });
  /** 换两组寄存器各跑一遍，记下一共改了什么 */
  const effect = (ir) => [3, 11].map((seed) => {
    m.reset();
    for (let i = 1; i < 8; i++) m.r[i] = (i * 0x1111 * seed) & 0xfffe;
    m.sr = { epc: 0x10, cause: 1, tval: 2, ptbr: 3, scratch: 4, status: 0 };
    const before = m.r.slice();
    m.mem[pc] = ir & 255;
    m.mem[pc + 1] = ir >> 8;
    m.pc = pc;
    m.step();
    const L = m.last;
    const wrote = L.memWrite ? [L.memAddr, L.memVal, L.memSize] : [];
    const read = !L.memWrite && L.memAddr >= 0 ? [L.memAddr, L.memSize] : [];
    if (L.memWrite) { m.mem[L.memAddr] = 0; m.mem[(L.memAddr + 1) & 0xffff] = 0; }
    const regs = [...m.r].map((v, i) => (v === before[i] ? '' : v));
    return [regs, m.pc, m.halted, m.waiting, L.trap, Object.values(m.sr), wrote, read].join('|');
  }).join('#');

  for (const say of [disasm, explain]) {
    const said = new Map();
    for (let ir = 0; ir < 65536; ir++) {
      const text = say(ir, pc);
      const does = effect(ir);
      if (text.includes('？') || text.includes('不认识')) { assert.match(does, /不存在的指令/); continue; }
      if (text.includes('什么也')) { assert.equal(does, effect(0)); continue; }
      const first = said.get(text);
      if (first === undefined) said.set(text, does);
      else assert.equal(does, first, `${text}（0x${ir.toString(16)}）`);
    }
  }
});

test('用户程序只能碰页表给它的地方，也碰不了特殊寄存器', () => {
  const start = (source, table) => {
    const m = new Machine({ devices: false });
    load(m.mem, assemble(source, { origin: 0x1000 }), 0x1000); // 虚拟页 1 → 块 2
    for (const [page, entry] of Object.entries(table)) m.write(0x100 + page * 2, entry);
    m.sr.ptbr = 0x100;
    m.user = true;
    m.pc = 0x1000;
    return m;
  };
  const code = 0x2000 | PTE_VALID;
  const trapOf = (m, n) => { for (let i = 0; i < n; i++) { m.step(); if (m.last.trap >= 0) return m.last.trap; } return -1; };

  assert.equal(trapOf(start('la r1, 0x3000\nst r1, [r1+0]', { 1: code }), 3), CAUSE.PAGE, '没给的页');
  assert.equal(trapOf(start('la r1, 0x1000\nst r1, [r1+0]', { 1: code }), 3), CAUSE.PAGE, '只读的页');
  assert.equal(trapOf(start('mts ptbr, r1', { 1: code }), 1), CAUSE.ILLEGAL, '换页表');
  assert.equal(trapOf(start('halt', { 1: code }), 1), CAUSE.ILLEGAL, '停机');

  const ok = start('la r1, 0x3ABC\nli r2, 77\nst r2, [r1+0]', { 1: code, 3: 0x5000 | PTE_VALID | PTE_WRITE });
  assert.equal(trapOf(ok, 4), -1);
  assert.equal(ok.read(0x5abc), 77, '前面一位查表，后面三位照抄');
});
