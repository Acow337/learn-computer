/* 第 7 章：中断 */
(function () {
  'use strict';
  const { $, h, s, seg, slide, btn, plot, fmt, hex, whileVisible, DotScreen, Computer, Stage, FULL_SPEED, KSYM, CAUSE, probe } = LC;

  /* ================= 闹钟 ================= */
  {
    const SECONDS = 4;
    const LANE = 30;
    const ROW = { K: 1, A: 2, B: 3 };
    const FULL = 31; // 内核的缓冲区只装得下这么多

    const machine = new Computer();
    machine.run(3000); // 跳过开机
    const runs = [{ who: machine.owner, from: machine.steps, to: machine.steps }];
    let marks = [];
    machine.onStep = (m, L) => {
      const who = m.owner;
      const last = runs[runs.length - 1];
      last.to = m.steps;
      if (who !== last.who) runs.push({ who, from: m.steps, to: m.steps });
      if (L.pc === KSYM.shown && !L.user) {
        const k = marks.find((x) => !x.shown);
        if (k) k.shown = m.steps;
      }
    };

    const LETTER = { 8: '⌫', 10: '↵', 32: '␣' };
    const held = () => machine.typedAhead + machine.keys.length;
    let alarm = true;
    let lost = false;
    let burst = 0;

    const stage = new Stage($('#stage'), {
      machine,
      hint: true,
      onkey(code) {
        if (held() >= FULL) { lost = true; return; }
        marks.push({ ch: LETTER[code] || String.fromCharCode(code), at: machine.steps, shown: 0 });
      },
      onframe() { trim(); draw(); tell(); }
    });
    stage.speed = 0.1;

    let scale = 0.1;
    const span = () => SECONDS * FULL_SPEED * scale;
    function trim() {
      const old = machine.steps - span();
      while (runs.length > 1 && runs[0].to < old) runs.shift();
      marks = marks.filter((k) => !k.shown || k.shown > old);
    }

    const canvas = $('#lanes');
    canvas.style.height = `${LANE * 5}px`;
    function draw() {
      const dpr = window.devicePixelRatio || 1;
      const w = canvas.clientWidth;
      const W = Math.round(w * dpr);
      const H = Math.round(LANE * 5 * dpr);
      if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
      const g = canvas.getContext('2d');
      const ink = getComputedStyle(canvas).getPropertyValue('--ink').trim();
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, w, LANE * 5);
      g.fillStyle = ink;
      g.globalAlpha = 0.09;
      for (let r = 1; r < 4; r++) g.fillRect(0, r * LANE + 6, w, LANE - 12);
      g.globalAlpha = 1;
      const x = (step) => w - ((machine.steps - step) / span()) * w;
      for (const r of runs) {
        const row = ROW[r.who];
        if (row) g.fillRect(x(r.from), row * LANE + 6, x(r.to) - x(r.from), LANE - 12);
      }
      g.font = '600 16px ui-monospace, Menlo, Consolas, monospace';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      for (const k of marks) {
        g.fillText(k.ch, x(k.at), LANE / 2);
        if (k.shown) g.fillText(k.ch, x(k.shown), LANE * 4.5);
      }
    }

    const verdict = $('#alarm-verdict');
    function tell() {
      const n = held();
      const text = alarm
        ? burst ? `闹钟一响，终于轮到记事程序，压着的 ${burst} 个字一口气全出来了。电脑卡住时乱敲键盘，缓过来以后字一下子全冒出来，就是这么回事。`
          : '每过 1000 条指令，闹钟响一次，内核醒来看看有没有别人在等。没有，就让小球接着跑。'
        : lost ? '缓冲区只装得下 31 个字，后面敲的都丢了。'
          : n ? `内核收到了 ${n} 个字，都压在缓冲区里。可小球从不主动让开，记事程序轮不到，屏幕上什么也没有。`
            : '闹钟关了。小球程序从不主动让开，内核再也没有机会换人。现在打几个字。';
      if (verdict.textContent !== text) verdict.textContent = text;
    }

    $('#alarm').append(
      seg('闹钟', [['on', '闹钟开着'], ['off', '关掉闹钟']], 'on', (v) => {
        const was = held();
        alarm = v === 'on';
        machine.timerEnabled = alarm;
        machine.timerPending = false;
        burst = alarm ? was : 0;
        lost = false;
        tell();
      }),
      stage.speedControl((v) => { if (v) scale = v; }));
    new ResizeObserver(draw).observe(canvas);
    tell();
  }

  /* ================= 换人 ================= */
  {
    const m = new Computer();
    m.run(5200);
    const until = (done) => { for (let i = 0; i < 50000; i++) { m.step(); if (done()) return; } };
    const SAVED = KSYM.trap + 24; // 入口处的 12 条指令把现场抄完

    const PHASES = [
      ['下一步：等闹钟响', '小球正在跑，处理器里的数都是它的。刚才有人按了 X，记事程序想把它显示出来，正等着轮到自己。', () => {
        m.pressKey(88);
        until(() => m.user && m.pcb('A').state === 1);
        // 留出一段路，别让闹钟马上就响
        while (m.timerCount > 700 || m.timerCount < 300 || !m.user || m.owner !== 'B') m.step();
      }],
      ['下一步：抄下来', '闹钟响了。处理器自己先做两件事：记住小球跑到哪里，把 r7 换成小球档案的地址。然后它跳到内核的入口。其余的数还在寄存器里，内核一动手就会盖掉它们。', () => until(() => m.last.trap === CAUSE.TIMER)],
      ['下一步：挑一个', '所以内核醒来先抄写，把寄存器一个个存进小球的档案。现在可以放心用处理器了。', () => until(() => m.pc === SAVED)],
      ['下一步：装回去', '内核翻了一遍档案。记事程序排在小球后面，又正好有事要做，就选它。', () => until(() => m.pc === KSYM.resume)],
      ['下一步：让它跑', '记事程序的档案装进了处理器。从这一刻起，处理器就是它的了。', () => until(() => m.user)],
      ['再来一次', '记事程序显示完 X，又去等键盘，内核把小球装了回来。每一个数都和闹钟响的时候一样，小球不知道自己停过。', () => until(() => m.user && m.owner === 'B')]
    ];
    const NAMES = ['执行到', 'r1', 'r2', 'r3', 'r4', 'r5', 'r6', 'r7'];
    const STATE = { 1: '等着轮到', 2: '在等键盘' };
    const cells = NAMES.map(() => [h('td'), h('td'), h('td')]);
    const who = [h('td'), h('td'), h('td')];
    $('#regtable').append(
      h('thead', {}, h('tr', {}, h('td'), h('th', { scope: 'col' }, '处理器里'), h('th', { scope: 'col' }, '小球的档案'), h('th', { scope: 'col' }, '记事的档案'))),
      h('tbody', {},
        h('tr', { class: 'who' }, h('th', { scope: 'row' }, '现在'), who),
        NAMES.map((n, i) => h('tr', {}, h('th', { scope: 'row' }, n), cells[i]))));

    let phase = -1;
    const next = btn('', go, 'solid');
    $('#switch-controls').append(next);
    function go() {
      phase = (phase + 1) % PHASES.length;
      const [label, text, act] = PHASES[phase];
      act();
      next.textContent = label;
      $('#switch-verdict').textContent = text;
      const col = (pc, regs) => [`0x${hex(pc, 4)}`, ...[...regs].slice(1, 8).map(String)];
      const B = m.pcb('B');
      const A = m.pcb('A');
      const now = [col(m.pc, m.r), col(B.pc, B.regs), col(A.pc, A.regs)];
      cells.forEach((row, i) => row.forEach((td, c) => {
        td.classList.toggle('fresh', phase > 0 && td.textContent !== now[c][i]);
        td.textContent = now[c][i];
      }));
      const owner = m.owner;
      who[0].textContent = { K: '内核在用', A: '记事在用', B: '小球在用' }[owner];
      who[1].textContent = owner === 'B' ? '正在跑' : STATE[B.state];
      who[2].textContent = owner === 'A' ? '正在跑' : STATE[A.state];
    }
    go();
  }

  /* ================= 时间片 ================= */
  {
    const SLICES = [60, 80, 100, 150, 200, 300, 500, 700, 1000, 1500, 2000, 3000, 5000, 7000, 10000, 15000, 20000];
    const KEYS = 24;

    /** 让一台小电脑按这个时间片实际跑一遍 */
    function measure(slice) {
      const c = new Computer();
      c.run(3000);
      c.timerPeriod = slice;
      c.timerCount = 0;
      c.run(slice * 2);
      let kernel = 0;
      const total = Math.max(20000, slice * 20);
      for (let i = 0; i < total; i++) { c.step(); if (!c.last.user) kernel++; }
      let waited = 0;
      for (let k = 0; k < KEYS; k++) {
        c.run(slice * 2 + 1500 + Math.floor((slice * k) / KEYS)); // 按键落在时间片的不同位置
        const t0 = c.steps;
        c.pressKey(97 + k);
        do c.step(); while (c.last.user || c.last.pc !== KSYM.shown);
        waited += c.steps - t0;
      }
      return { slice, wait: (waited / KEYS / FULL_SPEED) * 1000, cost: (kernel / total) * 100 };
    }

    const data = [];
    let at = SLICES.indexOf(1000);
    const X = (w) => (v) => 46 + (Math.log10(v / 50) / Math.log10(20000 / 50)) * (w - 56);

    /** flip(点的横坐标, 图宽)：标签要不要放到点的左边，免得压在线上 */
    function chart(svg, get, max, ticks, unit, flip) {
      return plot($(svg), 230, (w, hgt) => {
        const x = X(w);
        const y = (v) => hgt - 30 - (v / max) * (hgt - 50);
        const p = data.find((d) => d.slice === SLICES[at]);
        const left = p && flip(x(p.slice), w);
        return [
          ticks.map((v) => [
            s('line', { class: 'axis', x1: 46, x2: w, y1: y(v), y2: y(v) }),
            s('text', { class: 'num', x: 38, y: y(v) + 5, 'text-anchor': 'end' }, String(v))]),
          [100, 1000, 10000].map((v) => s('text', { class: 'num', x: x(v), y: hgt - 6, 'text-anchor': 'middle' }, fmt(v))),
          data.length > 1 && s('path', { class: 'line', d: `M${data.map((d) => `${x(d.slice).toFixed(1)} ${y(get(d)).toFixed(1)}`).join('L')}` }),
          p && [
            s('line', { class: 'guide', x1: x(p.slice), x2: x(p.slice), y1: 10, y2: hgt - 30 }),
            s('circle', { class: 'pt', cx: x(p.slice), cy: y(get(p)), r: 6 }),
            s('text', { class: 'lab-ink', x: x(p.slice) + (left ? -12 : 12), y: Math.max(20, y(get(p)) - 12), 'text-anchor': left ? 'end' : 'start' },
              `${get(p) < 10 ? get(p).toFixed(1) : Math.round(get(p))}${unit}`)]
        ];
      });
    }
    const wait = chart('#wait-chart', (d) => d.wait, 400, [0, 100, 200, 300, 400], ' 毫秒', (x) => x > 150);
    const cost = chart('#cost-chart', (d) => d.cost, 100, [0, 25, 50, 75, 100], '%', (x, w) => x > w - 70);

    function tell() {
      wait();
      cost();
      const p = data.find((d) => d.slice === SLICES[at]);
      if (!p) return;
      const n = fmt(p.slice);
      const ms = Math.round(p.wait);
      $('#slice-verdict').textContent = p.cost > 40
        ? `一次只给 ${n} 条，内核就要用掉 ${Math.round(p.cost)}% 的时间来换人。大家都跑得慢，打字反而没有变快。`
        : p.cost > 8 ? `一次给 ${n} 条：等 ${ms} 毫秒，够快了。可处理器有 ${Math.round(p.cost)}% 的时间花在换人上，不划算。`
          : p.wait > 80 ? `一次给 ${n} 条，换人几乎不花时间，可按下一个键，平均要等 ${ms} 毫秒才显示，手已经感觉得到了。`
            : `一次给 ${n} 条：等 ${ms} 毫秒，换人用掉 ${p.cost.toFixed(1)}%。两头都还说得过去。`;
    }
    $('#slice-controls').append(slide('一次给多少条指令', {
      min: 0, max: SLICES.length - 1, value: at, show: (i) => fmt(SLICES[i])
    }, (i) => { at = i; tell(); }));

    // 量完一个画一个，不卡住页面
    let started = false;
    new IntersectionObserver((es, o) => {
      if (started || !es.some((e) => e.isIntersecting)) return;
      started = true;
      o.disconnect();
      let i = 0;
      const more = () => {
        data.push(measure(SLICES[i++]));
        tell();
        if (i < SLICES.length) setTimeout(more, 0);
      };
      more();
    }, { rootMargin: '400px' }).observe($('#wait-chart'));
  }

  /* ================= 霸占两秒 ================= */
  {
    const W = 128;
    const H = 16;
    const SPRITE = [0x00, 0x18, 0x3c, 0x7e, 0x7e, 0x3c, 0x18, 0x00];
    const screen = new DotScreen($('#alive'), W, H);
    let t = 0;
    const fold = (v, n) => { const k = v % (2 * n); return Math.round(k < n ? k : 2 * n - k); };
    whileVisible($('#alive'), (ms) => {
      t += ms / 1000;
      const x = fold(t * 46, W - 8);
      const y = fold(t * 13, H - 8);
      const bytes = new Uint8Array((W * H) / 8);
      SPRITE.forEach((row, i) => {
        const at = (y + i) * (W / 8) + (x >> 3);
        const bits = (row << 8) >> (x & 7);
        bytes[at] |= bits >> 8;
        if ((x >> 3) + 1 < W / 8) bytes[at + 1] |= bits & 255;
      });
      screen.draw(bytes);
    });

    const touch = matchMedia('(pointer: coarse)').matches;
    if (touch) $('#hog-ask').textContent = '趁这时候在下面的框里打几个字。';
    const go = $('#hog');
    const input = $('#typed');
    const out = $('#hog-out');
    const say = (...lines) => out.replaceChildren(...lines.map((l) => h('p', {}, l)));

    go.addEventListener('click', async () => {
      go.disabled = true;
      input.value = '';
      input.focus({ preventScroll: true });
      say('霸占中，快打字……');
      await probe.breathe(150); // 先让浏览器把上面这句话画出来

      const end = performance.now() + 2000;
      const gaps = [];
      let last = performance.now();
      let tick = Infinity; // 浏览器给的表，最细能走多小一格
      for (;;) {
        const now = performance.now();
        const d = now - last;
        if (d > 0) {
          if (d < tick) tick = d;
          if (d > 0.3) gaps.push(d);
          last = now;
        }
        if (now >= end) break;
      }
      await probe.breathe(300); // 压着的按键这时候才送进来

      const n = [...input.value].length;
      const real = gaps.filter((d) => d > tick * 3);
      const cores = navigator.hardwareConcurrency;
      say(
        `网页停了两秒。球不动，${n ? `你打的 ${n} 个字也压着，等它松手才一起冒出来` : '打字也没有反应'}，和上面关掉闹钟的小电脑一模一样。`,
        `可是${touch ? '' : '鼠标还能动，'}别的程序也没停。网页外面还有操作系统，它的闹钟照样在响，随时可以把处理器收回去。`
          + (real.length ? `这两秒里，这段空转至少被打断了 ${real.length} 次，最久的一次停了 ${Math.max(...real).toFixed(1)} 毫秒。` : '')
          + (cores > 1 ? `何况浏览器说你这台机器有 ${cores} 个核心，它占住的只是其中一个。` : ''));
      go.disabled = false;
    });
  }
})();
