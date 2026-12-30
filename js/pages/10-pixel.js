/* 第 10 章：像素 */
(function () {
  'use strict';
  const { $, h, btn, bit, setBit, fmt, zh, probe } = LC;
  const hex2 = (v) => v.toString(16).toUpperCase().padStart(2, '0');

  /* ================= 24 位 ================= */
  {
    const YELLOW = [255, 216, 0];
    const NAMES = ['红', '绿', '蓝'];
    let rgb = [...YELLOW];
    const rows = NAMES.map((name, c) => {
      const bits = Array.from({ length: 8 }, (_, i) => bit(0, { 'aria-label': `${name}，第 ${7 - i} 位`, onclick: () => flip(c, 7 - i) }));
      const val = h('span', { class: 'val' });
      return { bits, val, el: h('div', { class: 'line' }, h('span', { class: 'name' }, name), h('span', { class: 'eight' }, bits), val) };
    });
    $('#rgb').append(...rows.map((r) => r.el));
    const code = h('p', { class: 'code' });
    $('#rgb').append(code);

    function paint() {
      const root = document.documentElement.style;
      const [r, g, b] = rgb;
      const text = `#${rgb.map(hex2).join('')}`;
      root.setProperty('--on', text);
      // 底色太暗的时候，上面的 “1” 换成白字
      root.setProperty('--on-ink', r * 0.299 + g * 0.587 + b * 0.114 > 110 ? '#151513' : '#fff');
      rows.forEach((row, c) => {
        row.bits.forEach((el, i) => setBit(el, (rgb[c] >> (7 - i)) & 1));
        row.val.textContent = rgb[c];
        $('#lamps').children[c].style.background = `rgb(${rgb.map((v, k) => (k === c ? v : 0)).join(',')})`;
      });
      code.textContent = `写成十六进制：${text}`;
      window.dispatchEvent(new Event('recolor'));
    }
    const say = (t) => { $('#rgb-verdict').textContent = t; };
    function flip(c, k) {
      const was = rgb[c];
      rgb[c] ^= 1 << k;
      paint();
      const d = 1 << k;
      say(`${NAMES[c]}灯从 ${was} 变成了 ${rgb[c]}，差 ${d}。${d >= 64 ? '越靠左的位越要紧，这一下谁都看得出来。' : d <= 4 ? '最右边这几位只管一点点，眼睛几乎分辨不出。照片能压得很小，靠的就是先扔掉眼睛分辨不出的东西。' : ''}`);
    }
    $('#rgb-back').addEventListener('click', () => { rgb = [...YELLOW]; paint(); say('换回来了。'); });
    paint();
    say('红灯全亮，绿灯亮八成多，蓝灯不亮，就是这种黄色。');
  }

  /* ================= 处理器和显卡 ================= */
  {
    const MAX = 600;
    const SPAN = 3.1; // 图的横向范围
    const LEFT = -2.3;
    const cpu = $('#by-cpu');
    const gpu = $('#by-gpu');

    /** 算出从 y0 到 y1 这些行，写进 data */
    function rowsByCpu(data, w, hgt, y0, y1) {
      const step = SPAN / w;
      for (let y = y0; y < y1; y++) {
        const ci = (y + 0.5 - hgt / 2) * step;
        for (let x = 0; x < w; x++) {
          const cr = LEFT + (x + 0.5) * step;
          let zr = 0;
          let zi = 0;
          let n = 0;
          while (n < MAX) {
            const r2 = zr * zr;
            const i2 = zi * zi;
            if (r2 + i2 > 4) break;
            zi = 2 * zr * zi + ci;
            zr = r2 - i2 + cr;
            n++;
          }
          const v = n === MAX ? 0 : Math.pow(n / MAX, 0.24) * 255;
          const at = ((y - y0) * w + x) * 4;
          data[at] = data[at + 1] = data[at + 2] = v;
          data[at + 3] = 255;
        }
      }
    }

    /** 同一个公式，写给显卡看。main 对每个点各跑一遍 */
    const SHADER = `
      precision highp float;
      uniform vec2 size;
      void main() {
        float step = ${SPAN.toFixed(1)} / size.x;
        vec2 c = vec2(${LEFT.toFixed(1)} + gl_FragCoord.x * step, (gl_FragCoord.y - size.y / 2.0) * step);
        vec2 z = vec2(0.0);
        float n = 0.0;
        for (int i = 0; i < ${MAX}; i++) {
          if (dot(z, z) > 4.0) break;
          z = vec2(z.x * z.x - z.y * z.y, 2.0 * z.x * z.y) + c;
          n += 1.0;
        }
        float v = n >= ${MAX}.0 ? 0.0 : pow(n / ${MAX}.0, 0.24);
        gl_FragColor = vec4(v, v, v, 1.0);
      }`;

    let gl = null;
    let size = null;
    function setupGpu() {
      gl = gpu.getContext('webgl', { antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
      if (!gl) return false;
      const make = (type, src) => { const sh = gl.createShader(type); gl.shaderSource(sh, src); gl.compileShader(sh); return sh; };
      const p = gl.createProgram();
      gl.attachShader(p, make(gl.VERTEX_SHADER, 'attribute vec2 at; void main() { gl_Position = vec4(at, 0.0, 1.0); }'));
      gl.attachShader(p, make(gl.FRAGMENT_SHADER, SHADER));
      gl.bindAttribLocation(p, 0, 'at');
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return false;
      gl.useProgram(p);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      size = gl.getUniformLocation(p, 'size');
      return true;
    }
    /** 画一遍，再读回一个点，逼着显卡真的画完。返回毫秒 */
    const one = new Uint8Array(4);
    function drawByGpu() {
      const t0 = performance.now();
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, one);
      return performance.now() - t0;
    }

    const show = (ms) => (ms < 10 ? ms.toFixed(1) : fmt(ms));
    const go = btn('一起开始画', async () => {
      go.disabled = true;
      $('#paint-verdict').textContent = '';
      const w = Math.min(1200, Math.round(cpu.clientWidth * (window.devicePixelRatio || 1)));
      const hgt = Math.round(w * 0.62);
      for (const c of [cpu, gpu]) { c.width = w; c.height = hgt; }
      $('#cpu-verdict').textContent = '正在画……';
      $('#gpu-verdict').textContent = '正在画……';

      let fast = 0;
      if (gl || setupGpu()) {
        gl.viewport(0, 0, w, hgt);
        gl.uniform2f(size, w, hgt);
        drawByGpu(); // 头一遍要现翻译程序，不算
        fast = Infinity;
        for (let i = 0; i < 6; i++) fast = Math.min(fast, drawByGpu());
        $('#gpu-verdict').textContent = `画完了，${show(fast)} 毫秒。`;
      } else {
        $('#gpu-verdict').textContent = '这个浏览器没有打开显卡加速，这一份画不了。';
      }

      // 处理器一次算几行，算完让页面喘口气，好让人看见进度。只累计真正在算的时间
      const g = cpu.getContext('2d');
      let slow = 0;
      let lines = 2;
      for (let y = 0; y < hgt;) {
        const y1 = Math.min(hgt, y + lines);
        const img = g.createImageData(w, y1 - y);
        const t0 = performance.now();
        rowsByCpu(img.data, w, hgt, y, y1);
        const t = performance.now() - t0;
        slow += t;
        g.putImageData(img, 0, y);
        y = y1;
        if (t < 6) lines = Math.min(64, lines + 2);
        else if (t > 14) lines = Math.max(1, lines >> 1);
        await probe.breathe();
      }
      $('#cpu-verdict').textContent = `画完了，${show(slow)} 毫秒。`;
      if (fast) {
        const k = slow / fast;
        $('#paint-verdict').textContent = k > 1.5
          ? `显卡快了 ${fmt(k)} 倍。单拿一个小单元出来，它比处理器的核心慢得多，赢在人多：${zh(w * hgt)}个点套的是同一个公式，谁也不用等谁，正好分头去算。要是后一步得等前一步的结果，人再多也帮不上忙。`
          : '两边差不多。浏览器多半没有真的用上显卡，是处理器在两边干活。';
      }
      go.disabled = false;
      go.textContent = '再画一次';
    }, 'solid');
    $('#race-controls').append(go);
  }

  /* ================= 这块屏幕 ================= */
  {
    const go = $('#count-dots');
    go.addEventListener('click', async () => {
      go.disabled = true;
      $('#dots-out').hidden = false;
      $('#dots-text').textContent = '正在数它一秒刷新几次……';
      const { hz: raw } = await probe.refreshRate(1500);
      go.disabled = false;
      go.textContent = '再数一次';
      const dpr = window.devicePixelRatio || 1;
      const w = Math.round(screen.width * dpr);
      const hgt = Math.round(screen.height * dpr);
      // 屏幕的刷新率就那么几档，量出来的零头是误差
      const hz = [24, 30, 48, 50, 60, 72, 75, 90, 100, 120, 144, 165, 180, 240, 360].find((n) => Math.abs(n - raw) / n < 0.04) || Math.round(raw);
      if (raw < 20) { $('#dots-text').textContent = '这个页面没有在屏幕最前面，浏览器放慢了它，数不准。切回来再试一次。'; return; }
      const total = w * hgt * hz;
      const ns = 1e9 / total;
      $('#dots-big').replaceChildren(zh(total), h('small', {}, '个颜色'));
      $('#dots-text').textContent = `浏览器说这块屏幕有 ${fmt(w)} × ${fmt(hgt)} 个点，现在每秒刷新 ${hz} 次。`
        + `摊到每个点上，只有 ${ns < 10 ? ns.toFixed(1) : Math.round(ns)} 纳秒。处理器的一个核心就算每秒跳 40 亿下，一个点也只分到 ${Math.max(1, Math.round(ns * 4))} 下，连去一趟内存都不够。所以这活得交给显卡。`;
    });
  }
})();
