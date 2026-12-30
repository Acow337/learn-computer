/* 第 2–4 章：只用与非门搭出来的加法器和计数器 */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { Circuit, fullAdder, Adder, Counter, shortestPeriod } = require('../js/core/gates.js');

test('全加器：9 个与非门，八种输入全对', () => {
  for (let n = 0; n < 8; n++) {
    const c = new Circuit();
    const [a, b, cin] = [n & 1, (n >> 1) & 1, n >> 2];
    const f = fullAdder(c, c.wire(a), c.wire(b), c.wire(cin));
    assert.equal(c.gates.length, 9);
    assert.ok(c.settle() >= 0, '电路应该会稳定下来');
    assert.equal(c.v[f.cout] * 2 + c.v[f.sum], a + b + cin);
  }
});

test('八位加法器：每一对输入都和真正的加法一致', () => {
  const adder = new Adder(8);
  for (let a = 0; a < 256; a++) {
    for (let b = a % 3; b < 256; b += 3) { // 每个 a 配三分之一的 b，合起来覆盖所有余数
      adder.set(a, b);
      adder.settle();
      assert.equal(adder.carry * 256 + adder.out, a + b);
    }
  }
});

test('255 + 1 的进位要走 17 个门延迟，中途读到的都是错的', () => {
  const adder = new Adder(8);
  adder.set(255, 1);
  const seen = [];
  while (adder.step()) seen.push(adder.carry * 256 + adder.out);
  assert.equal(seen.length, 17);
  assert.equal(seen.at(-1), 256);
  assert.ok(seen.slice(0, -1).every((n) => n !== 256));
});

test('时钟周期不短于最长的进位，计数器就不会数错；再快一点就会', () => {
  const least = shortestPeriod(8, 1);
  assert.equal(least, 17);
  const slow = new Counter(8, least);
  for (let i = 0; i < 600; i++) { slow.cycle(); assert.equal(slow.value, slow.expected); }

  const fast = new Counter(8, 11);
  let first = 0;
  while (fast.value === fast.expected) { fast.cycle(); first++; }
  assert.equal(first, 29);          // 页面上写着：数到 28 就错了
  assert.equal(fast.value, 61);     // 该是 29，收进来 61
});

test('切段能让时钟变快，但到 5 个门延迟就到头了，再切也没用', () => {
  assert.deepEqual([1, 2, 4, 8].map((n) => shortestPeriod(8, n)), [17, 9, 5, 5]);
});
