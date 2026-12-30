/* 第 6 章：缓存 */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { Cache, walk } = require('../js/core/cache.js');

test('16 × 16 的表：横着走 32 次去内存，竖着走次次都去', () => {
  const count = (byColumn) => {
    const c = new Cache({ lines: 4, width: 8 });
    const order = walk(16, 16, byColumn);
    assert.equal(new Set(order).size, 256);
    order.forEach((i) => c.read(i));
    return [c.hits, c.misses, c.hits * 4 + c.misses * 300];
  };
  assert.deepEqual(count(false), [224, 32, 10496]);
  assert.deepEqual(count(true), [0, 256, 76800]);
});

test('放满以后，扔掉的是最久没用过的那一排', () => {
  const c = new Cache({ lines: 2, width: 4 });
  c.read(0); c.read(4); c.read(1);
  assert.deepEqual(c.read(8), { hit: false, line: 2, dropped: 1 });
  assert.ok(c.has(0) && c.has(8) && !c.has(4));
});
