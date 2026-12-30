/* 第 5 章：指令 */
(function () {
  'use strict';
  const { $, h, seg, btn, bit, setBit, hex, bin, fmt, Machine, assemble, load, disasm, explain, fields, probe } = LC;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const ROWS = 32;
  const PICTURE = 16; // 画面从第几行开始
  const LIMIT = 3000;

  const DRAW = (first, start, change) => `
        li r1, ${first}
        li r2, ${start}
        li r3, 16
loop:   st r1, [r2+0]
        ${change}
        addi r2, r2, 2
        addi r3, r3, -1
        bne r3, r0, loop
        halt`;
  const TRIANGLE = 'add r4, r1, r1\n        xor r1, r1, r4';
  const PROGRAMS = [
    { key: 'tri', name: '三角形', code: DRAW(1, 32, TRIANGLE),
      say: '每一行都由上一行算出来：左移一位，再和原来的异或。10 条指令，画出一个能无限套下去的三角形。' },
    { key: 'count', name: '数数', code: DRAW(0, 32, 'addi r1, r1, 1'),
      say: '每行加 1，从 0 数到 15。二进制的样子一眼就看出来了：最右一列每行都翻，往左每一列慢一半。' },
    { key: 'self', name: '涂掉自己', code: DRAW(1, 0, TRIANGLE),
      say: '和三角形只差一个数：它从地址 0 开始涂。涂到第 4 下，正好把负责涂的那条指令自己涂掉了，后面的圈全是白转，画面一行也没画出来。' }
  ];

  const m = new Machine({ devices: false });
  let program = PROGRAMS[0];
  let length = 0;      // 程序占几行
  let ran = 0;
  let timer = 0;
  let edited = false;

  /* ---------- 内存 ---------- */
  const word = (row) => m.mem[row * 2] | (m.mem[row * 2 + 1] << 8);
  const rows = Array.from({ length: ROWS }, (_, r) => {
    const bits = Array.from({ length: 16 }, (_, i) => bit(0, {
      'aria-label': `第 ${r + 1} 行第 ${15 - i} 位`,
      onclick: () => flip(r, 15 - i)
    }));
    const asm = h('span', { class: 'asm' });
    const el = h('div', { class: `memrow${r === PICTURE ? ' first' : ''}` },
      h('span', { class: 'addr' }, hex(r * 2, 2)), h('span', { class: 'word' }, bits), asm);
    return { el, bits, asm };
  });
  $('#mem').append(...rows.map((r) => r.el));

  function flip(r, k) {
    stop();
    m.write(r * 2, word(r) ^ (1 << k));
    edited = true;
    paint();
    say(r < length ? `你把一条指令改成了“${explain(word(r), r * 2)}”。再跑一遍看看。`
      : r < PICTURE ? '这里原本是空的，处理器会把 0 当成“什么也不做”。' : '你直接改了画面，跟程序写进去的没有两样。');
  }

  function paint() {
    const pc = m.halted ? m.last.pc : m.pc; // 停机以后，pc 已经指向下一条了
    rows.forEach((row, r) => {
      const w = word(r);
      row.bits.forEach((b, i) => setBit(b, (w >> (15 - i)) & 1));
      row.el.classList.toggle('now', r * 2 === pc);
      row.asm.textContent = r < length ? disasm(w, r * 2) : r === PICTURE ? '画面从这里开始' : '';
    });
    const ir = m.read(pc);
    $('#next-title').textContent = m.halted ? '停在这一条' : '下一条要执行的';
    $('#fields').replaceChildren(...fields(ir).map((f) => {
      const cells = [];
      for (let b = f.hi; b >= f.lo; b--) cells.push(bit((ir >> b) & 1));
      return h('div', { class: 'field' }, h('div', {}, cells), h('dt', {}, f.label), h('dd', {}, f.text));
    }));
    $('#meaning').textContent = `${explain(ir, pc)}。`;
    $('#regs').replaceChildren(...[1, 2, 3, 4].map((r) => h('div', {}, h('small', {}, `r${r}`), String(m.r[r]))));
  }

  const say = (t) => { $('#run-verdict').textContent = t; };

  /* ---------- 执行 ---------- */
  function boot(fresh) {
    stop();
    if (fresh) {
      m.mem.fill(0);
      const p = assemble(program.code);
      load(m.mem, p);
      length = p.lines.size;
      edited = false;
    } else {
      m.mem.fill(0, PICTURE * 2); // 只擦画面，留着你改过的指令
    }
    m.reset();
    ran = 0;
    paint();
  }

  function step() {
    const at = m.pc;
    m.step();
    ran++;
    if (!m.halted && !m.waiting && ran < LIMIT) return true;
    if (m.halted === '程序执行完毕') say(`跑完了，一共执行了 ${fmt(ran)} 条指令。${edited ? '' : program.say}`);
    else if (m.halted) say(`停住了：地址 ${hex(at, 2)} 上的这个数，处理器不认识。`);
    else if (m.waiting) say('它读到一条“睡觉”的指令，睡过去了，这里没有谁会叫醒它。');
    else say(`跑了 ${fmt(LIMIT)} 条还没停，它大概出不来了，先把它按住。`);
    m.halted ||= '按住了';
    return false;
  }

  function stop() {
    clearInterval(timer);
    timer = 0;
  }

  function runAll() {
    boot(false);
    say('');
    if (calm) { while (step()); paint(); return; }
    timer = setInterval(() => {
      // 前面慢一点看得清，后面越跑越快
      for (let i = 0; i < 1 + Math.floor(ran / 60); i++) if (!step()) { stop(); break; }
      paint();
    }, 34);
  }

  $('#programs').append(seg('哪个程序', PROGRAMS.map((p) => [p.key, p.name]), 'tri', (k) => {
    program = PROGRAMS.find((p) => p.key === k);
    boot(true);
    runAll();
  }));
  $('#run').append(
    btn('跑一遍', runAll, 'solid'),
    btn('只走一步', () => { stop(); if (m.halted) boot(false); step(); paint(); }),
    btn('恢复原样', () => { boot(true); say('程序和画面都回到了最初的样子。'); }));
  boot(true);
  say('程序已经放进内存，画面还是空的。');

  /* ================= 你的处理器 ================= */
  $('#ask-cpu').addEventListener('click', async () => {
    const { bits, name } = await probe.family();
    const x86 = name === 'x86';
    $('#cpu-name').textContent = name;
    $('#cpu-why').textContent = `它交出来的记号是 0x${hex(bits, 8)}，第一位是 ${bits >>> 31}。这是 ${name} 的习惯。`;
    const parts = x86
      ? [['00000001', '做什么', '把一个寄存器加到另一个上'], ['11', '两边', '都是寄存器'], ['110', '加数', 'esi'], ['000', '加到', 'eax']]
      : [['0', '多宽', '32 位'], ['0', '加还是减', '加'], ['0', '留不留记号', '不留'], ['01011', '哪一类', '寄存器运算'],
        ['000', '没用上', '–'], ['00001', '第二个数', 'w1'], ['000000', '没用上', '–'], ['00000', '第一个数', 'w0'], ['00000', '结果放进', 'w0']];
    $('#cpu-add').replaceChildren(...parts.map(([b, dt, dd]) => h('div', { class: 'field' },
      h('div', {}, [...b].map((c) => bit(c === '1'))), h('dt', {}, dt), h('dd', {}, dd))));
    $('#cpu-text').textContent = `这是它的一条加法指令，${x86 ? '写成十六进制是 01 F0，16 位' : '写成十六进制是 0B010000，32 位'}。`
      + '同一件事，换一家处理器就得换一串数。所以下载软件时才要分版本；而网页不用分，是因为浏览器会当场翻译成你这台机器的指令。';
    $('#cpu-out').hidden = false;
  });
})();
