/* 第 8 章：地址 */
(function () {
  'use strict';
  const { $, h, s, btn, hex, Computer, Stage, FRAMES, KSYM, PTE_VALID, PTE_WRITE, probe } = LC;

  /* ================= 对照表 ================= */
  {
    const machine = new Computer();
    machine.run(3000);

    // 两个程序用到的每一页。at 是这一行在内存里的地址
    const PAGES = [
      { who: 'A', page: 1, name: '代码', at: KSYM.note_pt + 2, frame: 2, flags: PTE_VALID },
      { who: 'A', page: 2, name: '数据', at: KSYM.note_pt + 4, frame: 3, flags: PTE_VALID | PTE_WRITE },
      { who: 'B', page: 1, name: '代码', at: KSYM.ball_pt + 2, frame: 4, flags: PTE_VALID },
      { who: 'B', page: 2, name: '数据', at: KSYM.ball_pt + 4, frame: 5, flags: PTE_VALID | PTE_WRITE },
      { who: 'B', page: 14, name: '屏幕', at: KSYM.ball_pt + 28, frame: 14, flags: PTE_VALID | PTE_WRITE }
    ];
    const NAME = { A: '记事程序', B: '小球程序' };
    const say = (t) => { $('#map-verdict').textContent = t; };
    const goes = (p) => { const e = machine.word(p.at); return e & PTE_VALID ? e >> 12 : -1; };

    /* 哪几页正在用：每执行一步记一笔，过一小会儿就淡掉 */
    machine.onStep = (m, L) => {
      if (!L.user) return;
      const mine = m.sr.ptbr === KSYM.note_pt ? 'A' : 'B';
      touch(mine, L.pc >> 12);
      if (L.memAddr >= 0) touch(mine, L.sum >> 12);
    };
    function touch(who, page) {
      for (const p of PAGES) if (p.who === who && p.page === page) p.busy = 160;
    }

    /* 画：左边是页，右边是块，中间连线 */
    const map = $('#map');
    const wires = s('svg', { class: 'map-wires', 'aria-hidden': 'true' });
    const frames = Array.from({ length: 16 }, (_, i) => h('li', {}, h('b', {}, String(i)), h('span', {}, FRAMES[i].replace(' · ', '的'))));
    for (const p of PAGES) {
      p.pick = h('select', { 'aria-label': `${NAME[p.who]}的 0x${hex(p.page * 4096, 4)} 落在哪一块`, onchange: () => {
        set(p, Number(p.pick.value));
        say(p.pick.value === '-1' ? `${NAME[p.who]}的 0x${hex(p.page * 4096, 4)} 现在没有着落，一碰就撞墙。`
          : `${NAME[p.who]}再说 0x${hex(p.page * 4096, 4)}，处理器就会去第 ${p.pick.value} 块。`);
      } },
      h('option', { value: -1 }, '没有'), Array.from({ length: 16 }, (_, i) => h('option', { value: i }, `第 ${i} 块`)));
      p.row = h('div', { class: 'page' }, h('span', {}, h('b', {}, `0x${hex(p.page * 4096, 4)}`), p.name), p.pick);
      p.line = s('line');
      p.dot = s('circle', { r: 4 });
      wires.append(p.line, p.dot);
    }
    const group = (who, rest) => h('div', { class: 'pages' }, h('h3', {}, `${NAME[who]}说`), PAGES.filter((p) => p.who === who).map((p) => p.row), h('p', { class: 'rest' }, rest));
    map.append(
      h('div', { class: 'map-left' }, group('A', '其余 14 页：没有'), group('B', '其余 13 页：没有')),
      h('div', {}, h('h3', {}, '真正的内存'), h('ol', { class: 'frames' }, frames)),
      wires);

    function set(p, frame) {
      machine.setWord(p.at, frame < 0 ? 0 : (frame << 12) | p.flags);
      layout();
    }
    function layout() {
      const box = map.getBoundingClientRect();
      if (!box.width) return;
      wires.setAttribute('viewBox', `0 0 ${box.width} ${box.height}`);
      const used = new Set();
      for (const p of PAGES) {
        const f = goes(p);
        p.pick.value = f;
        const on = f >= 0;
        p.line.style.display = p.dot.style.display = on ? '' : 'none';
        if (!on) continue;
        used.add(f);
        const a = p.pick.getBoundingClientRect();
        const b = frames[f].getBoundingClientRect();
        const x1 = a.right - box.left;
        const y1 = a.top + a.height / 2 - box.top;
        const x2 = b.left - box.left;
        const y2 = b.top + b.height / 2 - box.top;
        for (const [k, v] of Object.entries({ x1, y1, x2, y2 })) p.line.setAttribute(k, v);
        p.dot.setAttribute('cx', x2);
        p.dot.setAttribute('cy', y2);
      }
      frames.forEach((el, i) => el.classList.toggle('used', used.has(i)));
    }
    new ResizeObserver(layout).observe(map);

    const stage = new Stage($('#stage'), {
      machine,
      hint: true,
      onframe(ms) {
        for (const p of PAGES) {
          p.busy = Math.max(0, (p.busy || 0) - ms);
          p.line.classList.toggle('busy', p.busy > 0);
        }
      }
    });

    const find = (who, page) => PAGES.find((p) => p.who === who && p.page === page);
    function restart() {
      machine.powerOn();
      machine.run(3000);
      stage.debt = 0;
      layout();
    }
    $('#tricks').append(
      btn('让记事写到小球头上', () => {
        restart();
        set(find('A', 2), 5);
        say('记事程序每收到一个字，都会先记在自己的 0x2000。现在那里正是小球存横坐标的地方。打几个字，看小球怎么跳。屏幕上留下的影子，是它没来得及擦掉的。');
      }),
      btn('收走小球的屏幕', () => {
        restart();
        set(find('B', 14), -1);
        say('小球一画图就撞了墙：表里没有这一页。处理器把它交给内核，内核把它停掉，在屏幕上留了一句话。记事程序照常能用。');
      }),
      btn('给小球一块假屏幕', () => {
        restart();
        set(find('B', 14), 6);
        say('小球还在跑，也以为自己画在屏幕上。其实它画进了没人看的第 6 块，屏幕上只剩它最后一次的样子。');
      }),
      btn('恢复原样', () => { restart(); say('两张表都改回来了。'); }));
    say('现在两个程序的 0x2000 分别落在第 3 块和第 5 块。');
    layout();
  }

  /* ================= 捣乱 ================= */
  {
    const make = (id) => {
      const machine = new Computer();
      machine.run(3000);
      const stage = new Stage($(id), { machine });
      return { machine, stage };
    };
    const open = make('#open');
    const shut = make('#shut');
    const both = [open, shut];
    let loose = false;
    let slow = 0;

    const idle = '一切正常。放进去之前，可以先打几个字，两边都收得到。';
    const texts = () => {
      const crash = open.machine.halted;
      $('#open-verdict').textContent = !loose ? idle
        : crash ? '死机了。条纹一路涂到了内核自己的指令上。闹钟一响，处理器跳到内核的入口，那里已经不是指令了。现在谁也救不了它，只能断电重来。'
          : '它正把别人的内存涂成条纹。';
      $('#shut-verdict').textContent = !loose ? idle
        : shut.machine.pcb('B').state === 3 ? '第一笔就没写成。它的页表里没有屏幕这一页，一写就撞墙，内核把它停掉了。你打的字都还在，接着打也没问题。' : '';
    };
    both[0].stage.onframe = both[1].stage.onframe = () => { if (loose) texts(); };

    const go = btn('放进去', () => {
      clearTimeout(slow);
      loose = !loose;
      go.textContent = loose ? '断电重来' : '放进去';
      if (loose) {
        // 先放慢，看清条纹怎么爬下来，再恢复原速
        for (const x of both) { x.machine.runRogue(x === open); x.stage.debt = 0; x.stage.speed = 0.06; }
        slow = setTimeout(() => both.forEach((x) => { x.stage.speed = 1; }), 1300);
      } else {
        for (const x of both) { x.machine.powerOn(); x.machine.run(3000); x.stage.speed = 1; }
      }
      texts();
    }, 'solid');
    $('#rogue-controls').append(go);
    texts();
  }

  /* ================= 撞墙 ================= */
  {
    const go = $('#crash');
    go.addEventListener('click', async () => {
      go.disabled = true;
      $('#crash-out').hidden = false;
      $('#crash-text').textContent = '正在反复撞……';
      await probe.breathe(60);
      const { wall, plain, message } = await probe.pageFault();
      const extra = wall - plain;
      const us = (v) => (v < 10 ? v.toFixed(1) : Math.round(v));
      $('#crash-time').replaceChildren(us(wall), h('small', {}, '微秒'));
      $('#crash-text').textContent = `撞上去了，你和你的电脑都没事。网页只收到一句话：“${message}”。`
        + (extra > plain * 0.4
          ? `从撞墙到收到这句话，大约 ${us(wall)} 微秒。同样是报错，但不碰内存的话只要 ${us(plain)} 微秒，多出来的时间，就花在处理器、操作系统和浏览器之间的来回上。`
          : '它和不碰内存的普通报错差不多快。看来你的浏览器会自己先检查地址，没有真的让处理器去撞。');
      go.disabled = false;
      go.textContent = '再撞一次';
    });
  }
})();
