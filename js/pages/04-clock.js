/* 第 4 章：时钟 */
(function () {
  'use strict';
  const { $, h, s, seg, slide, btn, plot, fmt, Circuit, Counter, shortestPeriod, Schematic, probe } = LC;

  /* ================= 互相咬住的两个门 ================= */
  {
    const c = new Circuit();
    const one = c.wire(1);   // 平时是 1，按住 “存 1” 时变成 0
    const zero = c.wire(1);
    const q = c.nand(one, one);
    const nq = c.nand(zero, q);
    c.gates[0].b = nq;       // 互相接上
    c.v[zero] = 0; c.settle(); c.v[zero] = 1; c.settle(); // 开机时先存个 0

    const S = new Schematic($('#latch'), 470, 300);
    S.net('one', ['M60 77H200']);
    S.net('zero', ['M60 223H200']);
    S.net('q', ['M262 90H392', 'M300 90V128L168 172V197H200'], [[300, 90]]);
    S.net('nq', ['M262 210H300V172L168 128V103H200']);
    S.gate('q', 200, 90, '');
    S.gate('nq', 200, 210, '');
    const l1 = S.lamp(42, 77, 18);
    const l0 = S.lamp(42, 223, 18);
    const out = S.lamp(414, 90, 22);
    S.text(42, 46, '存 1', { 'text-anchor': 'middle' });
    S.text(42, 262, '存 0', { 'text-anchor': 'middle' });
    S.text(414, 54, '输出', { 'text-anchor': 'middle' });

    function show(held) {
      c.settle();
      const v = c.v;
      S.light({ one: v[one], zero: v[zero], q: v[q], nq: v[nq] });
      l1.show(v[one]); l0.show(v[zero]); out.show(v[q]);
      $('#latch-verdict').textContent = held === undefined ? '现在存着 0。'
        : held ? `按着：上面${held === 'one' ? '那根' : '不动，下面那根'}输入是 0，输出被逼成 ${v[q]}。`
          : `松手了，两根输入都回到了 1，可它还记得是 ${v[q]}。`;
    }
    function hold(text, wire, name) {
      const b = btn(text, () => {});
      const down = () => { c.v[wire] = 0; show(name); };
      const up = () => { if (c.v[wire] === 0) { c.v[wire] = 1; show(null); } };
      b.addEventListener('pointerdown', down);
      b.addEventListener('keydown', (e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) down(); });
      b.addEventListener('keyup', up);
      b.addEventListener('blur', up);
      window.addEventListener('pointerup', up);
      window.addEventListener('pointercancel', up);
      return b;
    }
    $('#latch-controls').append(hold('存 1', one, 'one'), hold('存 0', zero, 'zero'));
    show();
  }

  /* ================= 把计数器的时钟调快 ================= */
  {
    const TICKS = 300;
    const run = (period) => {
      const c = new Counter(8, period);
      const got = [0];
      const want = [0];
      for (let i = 0; i < TICKS; i++) { c.cycle(); got.push(c.value); want.push(c.expected); }
      return { got, want, bad: got.findIndex((v, i) => v !== want[i]) };
    };
    const known = new Map();
    const get = (p) => known.get(p) || known.set(p, run(p)).get(p);
    let period = 20;

    const draw = plot($('#count'), 300, (w, hgt) => {
      const { got, want, bad } = get(period);
      const x = (i) => 40 + (i * (w - 48)) / TICKS;
      const y = (v) => hgt - 30 - (v * (hgt - 48)) / 255;
      const line = (list, from, to) => {
        let d = '';
        for (let i = from; i <= to; i++) d += `${i === from || list[i] < list[i - 1] - 200 ? 'M' : 'L'}${x(i).toFixed(1)} ${y(list[i]).toFixed(1)}`;
        return d;
      };
      const good = bad < 0 ? TICKS : bad - 1;
      return [
        [0, 64, 128, 192, 255].map((v) => [
          s('line', { class: 'axis', x1: 40, x2: w, y1: y(v), y2: y(v) }),
          s('text', { x: 32, y: y(v) + 5, 'text-anchor': 'end', class: 'num' }, String(v))]),
        [0, 100, 200, 300].map((v) => s('text', { x: x(v), y: hgt - 6, 'text-anchor': v === 300 ? 'end' : v ? 'middle' : 'start', class: 'num' }, String(v))),
        bad >= 0 && s('path', { class: 'guide', d: line(want, good, TICKS) }),
        s('path', { class: 'line', d: line(got, 0, good) }),
        bad >= 0 && s('path', { class: 'line bad', d: line(got, good, TICKS) }),
        bad >= 0 && s('circle', { class: 'pt bad', cx: x(good), cy: y(got[good]), r: 5 })
      ];
    });

    function tell() {
      const { got, want, bad } = get(period);
      $('#count-verdict').textContent = bad < 0
        ? period > 17 ? '300 下全对。最慢的一次进位要 17 个门延迟，还有富余。' : '300 下全对，一点富余都没有了。最慢的一次进位，正好要 17 个门延迟。'
        : `数到 ${want[bad - 1]} 就错了：下一个该是 ${want[bad]}，寄存器收进来的却是 ${got[bad]}。低位连着一串 1，进位得走很远，还没走到，时钟就跳了。`;
      draw();
    }
    $('#clock-controls').append(slide('时钟多久跳一下', { min: 4, max: 24, value: period, show: (v) => `${v} 个门延迟` }, (v) => { period = v; tell(); }));
    tell();

    const c = new Counter(8, 20);
    for (let i = 0; i < 255; i++) c.cycle();
    $('#flips').textContent = fmt(c.adder.circuit.flips);
  }

  /* ================= 流水线 ================= */
  {
    const JOBS = 12;
    const PERIOD = Object.fromEntries([1, 2, 4, 8].map((n) => [n, shortestPeriod(8, n)]));
    const total = (n) => (JOBS + n - 1) * PERIOD[n];
    let stages = 1;
    const draw = plot($('#pipe'), (w) => (w < 520 ? 270 : 330), (w, hgt) => {
      const T = total(1);
      const x = (t) => (t * w) / T;
      const top = 6;
      const rowH = (hgt - 34) / JOBS;
      const p = PERIOD[stages];
      const out = [];
      for (let t = 0; t <= T; t += p) out.push(s('line', { class: 'axis', x1: x(t), x2: x(t), y1: 0, y2: hgt - 26 }));
      for (let j = 0; j < JOBS; j++) {
        for (let k = 0; k < stages; k++) {
          out.push(s('rect', {
            class: 'job', x: x((j + k) * p) + 1, y: top + j * rowH, width: Math.max(1, x(p) - 2), height: rowH - 4
          }));
        }
      }
      const end = total(stages);
      out.push(s('line', { class: 'finish', x1: x(end), x2: x(end), y1: 0, y2: hgt - 26 }),
        s('text', { class: 'lab-ink', x: x(end) - (end > T * 0.8 ? 0 : -6), y: hgt - 6, 'text-anchor': end > T * 0.8 ? 'end' : 'start' }, `${end} 个门延迟，全部做完`));
      return out;
    });
    function tell() {
      const p = PERIOD[stages];
      $('#pipe-verdict').textContent = stages === 1 ? `不切：时钟最快 ${p} 个门延迟跳一下，做完 12 次要 ${total(1)}。`
        : stages === 8 ? `切成 8 段：时钟还是 ${p}，快不起来了，路却长了一倍。12 次要 ${total(8)}，比切 4 段还慢。`
          : `切成 ${stages} 段：时钟能快到 ${p} 个门延迟跳一下，12 次只要 ${total(stages)}。`;
      draw();
    }
    $('#pipe-controls').append(seg('切成几段', [[1, '不切'], [2, '2 段'], [4, '4 段'], [8, '8 段']], 1, (v) => { stages = v; tell(); }));
    tell();
  }

  /* ================= 你的处理器 ================= */
  {
    const go = $('#measure');
    go.addEventListener('click', async () => {
      go.disabled = true;
      $('#clock-out').hidden = false;
      $('#ghz-text').textContent = '正在量，大约一秒。';
      const put = (hz) => $('#ghz').replaceChildren((hz / 1e9).toFixed(2), h('small', {}, 'GHz'));
      let best = 0;
      const hz = await probe.clock((v) => { best = Math.max(best, v); put(best); });
      put(hz);
      const cm = 29979245800 / hz;
      $('#ghz-text').textContent = `一秒大约 ${Math.round(hz / 1e8)} 亿下。跳一下的工夫，光也只能走 ${cm.toFixed(1)} 厘米。`
        + '这个数不是固定的：插着电、机器凉快的时候高，省电或者发热的时候低。过一会儿再量，多半不一样。';
      go.disabled = false;
      go.textContent = '再量一次';
    });
  }
})();
