/* 第 9 章：文件、恢复、停电和日志 */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { Disk } = require('../js/core/disk.js');

const make = (files) => {
  const d = new Disk();
  for (const [name, text] of files) d.run(d.planCreate(name, text));
  return d;
};
const text = (d, name) => { const f = d.files.find((x) => x.name === name); return f && d.read(f); };

test('存进去什么，读出来就是什么', () => {
  const d = make([['诗', '床前明月光，疑是地上霜。'], ['账', '早饭八元。']]);
  assert.equal(text(d, '诗'), '床前明月光，疑是地上霜。');
  assert.equal(text(d, '账'), '早饭八元。');
  assert.deepEqual(d.check(), []);
});

test('删除只写两格账目，内容一个字没动，还能捞回来', () => {
  const d = make([['诗', '床前明月光，疑是地上霜。']]);
  const file = d.files[0];
  const before = file.blocks.map((b) => [...d.block(b)]);
  const steps = d.planDelete(file);
  assert.equal(steps.length, 2);
  d.run(steps);
  assert.equal(d.files.length, 0);
  assert.deepEqual(file.blocks.map((b) => [...d.block(b)]), before);
  d.run(d.planRestore(d.ghosts[0]));
  assert.equal(text(d, '诗'), '床前明月光，疑是地上霜。');
  assert.deepEqual(d.check(), []);
});

test('直接写：停在中间，要么漏掉几格，要么新文件里混进旧内容', () => {
  const base = make([['诗', '床前明月光，疑是地上霜。']]);
  base.run(base.planDelete(base.files[0]));
  const plan = base.planCreate('雨', '今天下雨，哪里也没去。');
  const cut = (k) => { const d = base.copy(); d.run(plan.slice(0, k)); d.recover(); return d; };
  assert.equal(cut(1).check().length, 3, '占用表标了，目录还没写');
  assert.equal(text(cut(2), '雨'), '床前明月光，疑是地上霜');
  assert.deepEqual(cut(3).check(), [], '账目看着没毛病');
  assert.notEqual(text(cut(3), '雨'), '今天下雨，哪里也没去。');
});

test('先写日志：停在哪一步都只有两种结局，全有或全无', () => {
  const base = make([['诗', '床前明月光，疑是地上霜。']]);
  base.run(base.planDelete(base.files[0]));
  const steps = base.planCreate('雨', '今天下雨，哪里也没去。');
  const plan = base.journaled(steps);
  for (let k = 0; k <= plan.length; k++) {
    const d = base.copy();
    d.run(plan.slice(0, k));
    d.recover();
    assert.equal(text(d, '雨'), k > steps.length ? '今天下雨，哪里也没去。' : undefined, `停在第 ${k} 步`);
    assert.deepEqual(d.check(), []);
  }
});

test('有日志时随机折腾、随机断电，从不留下烂账', () => {
  let s = 7;
  const rnd = (n) => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s % n; };
  let cuts = 0;
  for (let t = 0; t < 150; t++) {
    const d = new Disk();
    for (let i = 0; i < 30; i++) {
      let plan;
      try {
        const files = d.files;
        const name = '甲乙丙丁戊己庚辛'[rnd(8)];
        plan = d.journaled(files.length && rnd(100) < 45 ? d.planDelete(files[rnd(files.length)]) : d.planCreate(name, name.repeat(1 + rnd(18))));
      } catch { continue; } // 满了，或者太大
      d.run(plan.slice(0, rnd(plan.length + 1)));
      d.recover();
      cuts++;
      assert.deepEqual(d.check(), []);
      for (const f of d.files) assert.ok([...d.read(f)].every((c) => c === f.name), '内容不能串');
    }
  }
  assert.ok(cuts > 3000);
});
