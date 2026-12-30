/* 第 6 章：缓存 */
(function () {
  'use strict';
  const { $, h, s, seg, btn, plot, fmt, Cache, walk, probe } = LC;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const HIT = 4;
  const MISS = 300;

  /* ================= 等一等 ================= */
  {
    const PLACES = [
      ['寄存器', 1, '1 跳'], ['一级缓存', 4, '约 4 跳'], ['二级缓存', 15, '约 15 跳'], ['内存', 300, '约 300 跳'],
      ['固态硬盘', 0, '约 30 万跳', '要等将近一小时'], ['机械硬盘', 0, '约 3000 万跳', '要等三天半']
    ];
    $('#fetch').append(...PLACES.map(([name, cycles, cost, instead]) => {
      const fill = h('i');
      const text = h('span', { class: 'mono' }, cost);
      const ask = cycles ? btn('要一个数', () => {
        const ms = cycles * 10;
        ask.disabled = true;
        text.textContent = '……';
        fill.style.transition = 'none';
        fill.style.width = '0';
        const t0 = performance.now();
        const tick = (t) => {
          const f = Math.min(1, (t - t0) / ms);
          fill.style.width = `${f * 100}%`;
          if (f < 1) { requestAnimationFrame(tick); return; }
          ask.disabled = false;
          text.textContent = `${cost}，等了 ${(ms / 1000).toFixed(2)} 秒`;
        };
        requestAnimationFrame(tick);
      }) : h('span', { class: 'soft' }, instead);
      return h('div', {}, h('b', {}, name), ask, h('span', { class: 'track' }, fill), text);
    }));
  }

  /* ================= 横着走，竖着走 ================= */
  {
    const N = 16;
    const SPEED = 8000; // 每秒演多少跳
    const make = (canvas, byColumn, verdict) => {
      const el = $(canvas);
      const g = el.getContext('2d');
      const path = walk(N, N, byColumn);
      const st = { cache: null, at: 0, time: 0, busyUntil: 0, done: false };
      const css = (name) => getComputedStyle(el).getPropertyValue(name).trim();
      st.reset = () => { st.cache = new Cache({ lines: 4, width: 8 }); st.at = -1; st.time = 0; st.busyUntil = 0; st.done = false; };
      st.next = () => {
        const { hit } = st.cache.read(path[++st.at]);
        st.busyUntil += hit ? HIT : MISS;
      };
      st.advance = (cycles) => {
        if (st.done) return;
        st.time += cycles;
        while (st.busyUntil <= st.time) {
          if (st.at === path.length - 1) { st.done = true; st.time = st.busyUntil; break; }
          st.next();
        }
      };
      st.paint = () => {
        const k = Math.round((el.clientWidth * devicePixelRatio) / N);
        if (!k) return;
        if (el.width !== k * N) el.width = el.height = k * N;
        const ink = css('--ink');
        const gap = Math.max(1, Math.round(k * 0.08));
        g.clearRect(0, 0, el.width, el.height);
        const seen = new Set(path.slice(0, st.at + 1));
        for (let i = 0; i < N * N; i++) {
          const x = (i % N) * k;
          const y = Math.floor(i / N) * k;
          g.fillStyle = st.cache.has(i) ? ink : seen.has(i) ? css('--done') : css('--paper');
          g.fillRect(x, y, k - gap, k - gap);
        }
        if (st.at >= 0 && !st.done) {
          const i = path[st.at];
          const x = (i % N) * k;
          const y = Math.floor(i / N) * k;
          g.fillStyle = css('--paper');
          g.beginPath();
          g.arc(x + (k - gap) / 2, y + (k - gap) / 2, k * 0.22, 0, 7);
          g.fill();
        }
        const { hits, misses } = st.cache;
        $(verdict).textContent = st.at < 0 ? '还没开始。'
          : `手边拿到 ${hits} 次，跑去内存 ${misses} 次，用了 ${fmt(st.time)} 跳。`;
      };
      st.reset();
      new ResizeObserver(st.paint).observe(el);
      return st;
    };
    const row = make('#walk-row', false, '#row-verdict');
    const col = make('#walk-col', true, '#col-verdict');
    let raf = 0;
    const go = btn('一起走一遍', () => {
      cancelAnimationFrame(raf);
      row.reset(); col.reset();
      $('#race-verdict').textContent = '';
      let last = 0;
      const frame = (t) => {
        const dt = calm ? Infinity : last ? Math.min(t - last, 60) : 16;
        last = t;
        for (const r of [row, col]) { r.advance(calm ? 1e6 : (dt / 1000) * SPEED); r.paint(); }
        if (!row.done || !col.done) { raf = requestAnimationFrame(frame); return; }
        $('#race-verdict').textContent = `竖着走慢了 ${(col.time / row.time).toFixed(1)} 倍。同一张表，同样 256 个数，芯片和算法都没换，换的只是走路的顺序。`;
        go.textContent = '再走一遍';
      };
      raf = requestAnimationFrame(frame);
    }, 'solid');
    $('#race-controls').append(go);
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { row.paint(); col.paint(); });
  }

  /* ================= 你这台：横与竖 ================= */
  {
    const GUESSES = [['same', '差不多'], ['two', '慢一倍左右'], ['more', '慢三倍以上']];
    const buttons = GUESSES.map(([k, text]) => btn(text, () => measure(k)));
    $('#guess').append(...buttons);

    async function measure(guess) {
      buttons.forEach((b, i) => { b.disabled = true; b.classList.toggle('solid', GUESSES[i][0] === guess); });
      $('#rowcol').hidden = false;
      $('#rowcol-text').textContent = '正在加，每个方向各走四遍……';
      await probe.breathe(60);
      const { row, col } = await probe.rowVsColumn();
      const top = Math.max(row, col);
      $('#rowcol-bars').replaceChildren(...[['横着走', row], ['竖着走', col]].map(([name, ms]) => h('div', {},
        h('span', {}, name), h('i', { style: { width: `${(ms / top) * 100}%` } }), h('b', {}, `${ms.toFixed(ms < 20 ? 1 : 0)} 毫秒`))));
      const k = col / row;
      const truth = k < 1.5 ? 'same' : k < 3 ? 'two' : 'more';
      $('#rowcol-text').textContent = `${k < 1.15 ? '几乎没有差别' : `竖着走慢了 ${k.toFixed(1)} 倍`}，${truth === guess ? '你猜对了' : '和你猜的不一样'}。`
        + (k > 1.5 ? '两边做的加法一次不多、一次不少，差别全在等内存。' : '你的缓存大概很大，或者处理器很会提前去拿。');
      buttons.forEach((b) => { b.disabled = false; });
    }
  }

  /* ================= 你这台：台阶 ================= */
  {
    const size = (b) => (b >= 2 ** 20 ? `${+(b / 2 ** 20).toFixed(1)} MB` : `${+(b / 1024).toFixed(1)} KB`);
    const phone = matchMedia('(pointer: coarse)').matches;
    const TO = phone ? 26 : 27;
    let points = [];
    let at = -1;
    const svg = $('#stairs-chart');
    const LEFT = 68;
    const X = (w) => (b) => LEFT + ((Math.log2(b) - 13) / (TO - 13)) * (w - LEFT - 14);
    const Y = (hgt) => (ns) => hgt - 34 - (Math.log10(Math.max(0.5, ns) / 0.5) / Math.log10(1000)) * (hgt - 60);

    const draw = plot(svg, 340, (w, hgt) => {
      const x = X(w);
      const y = Y(hgt);
      const ticks = w < 560 ? [13, 17, 21, 25] : [13, 15, 17, 19, 21, 23, 25, 27].filter((p) => p <= TO);
      const p = points[at];
      return [
        [1, 10, 100].map((v) => [
          s('line', { class: 'axis', x1: LEFT, x2: w, y1: y(v), y2: y(v) }),
          s('text', { x: LEFT - 10, y: y(v) + 5, 'text-anchor': 'end' }, `${v} 纳秒`)]),
        ticks.map((e) => s('text', { x: e === TO ? w : x(2 ** e), y: hgt - 8, 'text-anchor': e === 13 ? 'start' : e === TO ? 'end' : 'middle' }, size(2 ** e))),
        points.length > 1 && s('path', { class: 'line', d: `M${points.map((q) => `${x(q.bytes).toFixed(1)} ${y(q.ns).toFixed(1)}`).join('L')}` }),
        points.map((q) => s('circle', { class: 'pt', cx: x(q.bytes), cy: y(q.ns), r: 3 })),
        p && [
          s('line', { class: 'guide', x1: x(p.bytes), x2: x(p.bytes), y1: 10, y2: hgt - 34 }),
          s('circle', { class: 'pt', cx: x(p.bytes), cy: y(p.ns), r: 6 }),
          s('text', { class: 'lab-ink', x: x(p.bytes) + (x(p.bytes) > w * 0.7 ? -10 : 10), y: 22, 'text-anchor': x(p.bytes) > w * 0.7 ? 'end' : 'start' },
            `${size(p.bytes)}：${p.ns.toFixed(1)} 纳秒`)]
      ];
    });

    const point = (e) => {
      if (!points.length) return;
      const box = svg.getBoundingClientRect();
      const x = X(box.width);
      const px = e.clientX - box.left;
      let best = 0;
      points.forEach((p, i) => { if (Math.abs(x(p.bytes) - px) < Math.abs(x(points[best].bytes) - px)) best = i; });
      at = best;
      draw();
    };
    svg.addEventListener('pointermove', point);
    svg.addEventListener('pointerdown', point);
    svg.addEventListener('pointerleave', () => { at = -1; draw(); });
    svg.setAttribute('tabindex', 0);
    svg.addEventListener('keydown', (e) => {
      const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
      if (!d || !points.length) return;
      e.preventDefault();
      at = Math.max(0, Math.min(points.length - 1, at + d));
      draw();
      $('#stairs-text').textContent = `${size(points[at].bytes)}：读一次 ${points[at].ns.toFixed(1)} 纳秒。`;
    });

    const go = $('#stairs');
    go.addEventListener('click', async () => {
      go.disabled = true;
      $('#stairs-out').hidden = false;
      $('#stairs-text').textContent = '正在量……';
      points = [];
      await probe.breathe(60);
      await probe.latency((p, all) => { points = all; draw(); }, { to: TO });
      const lo = points[0].ns;
      const hi = points[points.length - 1].ns;
      $('#stairs-text').textContent = `数据只有 8 KB 的时候，读一次 ${lo.toFixed(1)} 纳秒；大到 ${size(points[points.length - 1].bytes)}，读一次 ${hi.toFixed(0)} 纳秒，慢了 ${Math.round(hi / lo)} 倍。`
        + '平的地方是还装得下，往上爬的地方是装不下了，得去更远的地方拿。'
        + (phone ? '点一下图，能看到那一点的数。' : '把指针移上去，能看到每个点的数。');
      go.disabled = false;
      go.textContent = '再画一次';
    });
  }
})();
