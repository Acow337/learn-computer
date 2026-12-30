/* 第 1 章：开关 */
(function () {
  'use strict';
  const { $, s, slide, btn, plot, gauss, zh, fmt, Schematic, transistor } = LC;

  /* ================= 分几档 ================= */
  {
    const N = 200;
    let levels = 10;
    let noise = 0.06;
    let sent = [];

    const fresh = () => { sent = Array.from({ length: N }, () => ({ pick: Math.random(), shake: gauss() })); };

    const draw = plot($('#levels'), 300, (w, hgt) => {
      const x = (i) => 34 + ((i + 0.5) * (w - 40)) / N;
      const y = (v) => hgt / 2 - (v - 0.5) * (hgt * 0.68);
      let bad = 0;
      const out = [];
      for (let k = 0; k < levels; k++) {
        const at = y(k / (levels - 1));
        out.push(s('line', { class: 'axis', x1: 34, x2: w, y1: at, y2: at }),
          s('text', { x: 0, y: at + 5, class: 'num' }, String(k)));
      }
      sent.forEach(({ pick, shake }, i) => {
        const k = Math.min(levels - 1, Math.floor(pick * levels));
        const v = k / (levels - 1) + shake * noise;
        const read = Math.max(0, Math.min(levels - 1, Math.round(v * (levels - 1))));
        const cx = x(i).toFixed(1);
        const cy = Math.max(6, Math.min(hgt - 6, y(v))).toFixed(1);
        if (read === k) out.push(s('circle', { class: 'pt', cx, cy, r: 2.6 }));
        else { bad++; out.push(s('path', { class: 'miss', d: `M${cx} ${cy}m-4.5-4.5l9 9m0-9l-9 9` })); }
      });
      tell(bad);
      return out;
    });

    function tell(bad) {
      $('#level-verdict').textContent = bad
        ? `200 次里认错了 ${bad} 次。`
        : levels === 2
          ? '200 次，一次都没认错。只分两档，记一位十进制数要用 4 根线，可每一根都靠得住。'
          : '200 次都认对了。把噪声调大一点再看。';
      $('#levels').setAttribute('aria-label', `分 ${levels} 档，200 次里认错 ${bad} 次`);
    }

    fresh();
    $('#level-controls').append(
      slide('分成几档', { min: 2, max: 10, value: levels, show: (v) => `${v} 档` }, (v) => { levels = v; draw(); }),
      slide('噪声', { min: 0, max: 0.2, step: 0.01, value: noise, show: (v) => `±${v.toFixed(2)} 伏` }, (v) => { noise = v; draw(); }),
      btn('重新发 200 次', () => { fresh(); draw(); }));
  }

  /* ================= 照抄与重新判断 ================= */
  {
    const STAGES = 20;
    const LINES = 30;
    let noise = 0.14;
    let shakes = [];
    const fresh = () => {
      shakes = Array.from({ length: LINES }, (_, i) => ({
        from: i % 2, by: Array.from({ length: STAGES }, gauss)
      }));
    };

    function chart(sel, clean, verdict) {
      return plot($(sel), 230, (w, hgt) => {
        const x = (i) => 2 + (i * (w - 4)) / STAGES;
        const y = (v) => hgt / 2 - (v - 0.5) * (hgt * 0.36);
        let bad = 0;
        const lines = shakes.map(({ from, by }) => {
          let v = from;
          const pts = [[x(0), y(v)]];
          by.forEach((n, i) => {
            v = (clean ? (v > 0.5 ? 1 : 0) : v) + n * noise;
            pts.push([x(i + 1), Math.max(2, Math.min(hgt - 2, y(v)))]);
          });
          const wrong = (v > 0.5 ? 1 : 0) !== from;
          bad += wrong;
          return s('path', { class: wrong ? 'trace bad' : 'trace', d: `M${pts.map((p) => p.map((n) => n.toFixed(1)).join(' ')).join('L')}` });
        });
        $(verdict).textContent = bad ? `30 个里有 ${bad} 个变了样。` : '30 个都还是原来的样子。';
        return [s('line', { class: 'axis', x1: 0, x2: w, y1: y(0.5), y2: y(0.5) }), lines];
      });
    }

    fresh();
    const copy = chart('#copy', false, '#copy-verdict');
    const judge = chart('#judge', true, '#judge-verdict');
    const both = () => { copy(); judge(); };
    $('#chain-controls').append(
      slide('每一级掺进的噪声', { min: 0, max: 0.4, step: 0.01, value: noise, show: (v) => `±${v.toFixed(2)} 伏` }, (v) => { noise = v; both(); }),
      btn('再走一遍', () => { fresh(); both(); }));
  }

  /* ================= 反相器 ================= */
  {
    // 长沟道晶体管的电流公式，两个管子对称
    const VT = 0.25;
    const current = (vgs, vds) => {
      const over = vgs - VT;
      if (over <= 0) return 1e-7 * vds;
      const base = vds < over ? over * vds - (vds * vds) / 2 : (over * over) / 2;
      return base * (1 + 0.12 * vds);
    };
    /** 输出停在哪：上面流进来的电流，正好等于下面流走的 */
    const invert = (vin) => {
      let lo = 0;
      let hi = 1;
      for (let i = 0; i < 40; i++) {
        const mid = (lo + hi) / 2;
        if (current(vin, mid) > current(1 - vin, 1 - mid)) hi = mid; else lo = mid;
      }
      return (lo + hi) / 2;
    };

    let vin = 0.8;
    const c = new Schematic($('#inverter'), 420, 330);
    c.net('vdd', ['M170 36H290', 'M230 36V66']);
    c.net('gnd', ['M230 254V284', 'M196 284H264', 'M208 293H252', 'M220 302H240']);
    c.net('out', ['M230 122V198', 'M230 160H330'], [[230, 160]]);
    c.net('in', ['M71 160H130', 'M130 160V94H192', 'M130 160V226H206'], [[130, 160]]);
    const up = transistor(c, { x: 230, y: 94, side: -1, kind: 'p', name: '上' });
    const down = transistor(c, { x: 230, y: 226, side: -1, kind: 'n', name: '下' });
    const lampIn = c.lamp(50, 160, 21);
    const lampOut = c.lamp(351, 160, 21);
    c.text(230, 24, '电源', { 'text-anchor': 'middle', class: 't-soft' });
    c.text(276, 306, '地', { class: 't-soft' });
    c.text(50, 124, '输入', { 'text-anchor': 'middle' });
    c.text(351, 124, '输出', { 'text-anchor': 'middle' });

    const curve = plot($('#curve'), 330, (w, hgt) => {
      const side = hgt - 70;
      const x = (v) => 46 + v * Math.min(w - 60, 400);
      const y = (v) => 16 + (1 - v) * side;
      const pts = Array.from({ length: 101 }, (_, i) => `${x(i / 100).toFixed(1)} ${y(invert(i / 100)).toFixed(1)}`);
      const out = invert(vin);
      return [
        s('path', { class: 'axis', d: `M${x(0)} ${y(1)}V${y(0)}H${x(1)}` }),
        s('path', { class: 'guide', d: `M${x(vin)} ${y(0)}V${y(out)}H${x(0)}` }),
        s('path', { class: 'line', d: `M${pts.join('L')}` }),
        s('circle', { class: 'pt', cx: x(vin), cy: y(out), r: 6 }),
        s('text', { x: x(0) - 8, y: y(1) + 5, 'text-anchor': 'end' }, '1'),
        s('text', { x: x(0) - 8, y: y(0) + 5, 'text-anchor': 'end' }, '0'),
        s('text', { x: x(1), y: y(0) + 24, 'text-anchor': 'middle' }, '1'),
        s('text', { x: x(0.5), y: y(0) + 24, 'text-anchor': 'middle' }, '输入电压'),
        s('text', { x: x(0) - 14, y: y(0.5), 'text-anchor': 'middle', transform: `rotate(-90 ${x(0) - 14} ${y(0.5)})` }, '输出电压')
      ];
    });

    function show() {
      const out = invert(vin);
      const a = vin > 0.5 ? 1 : 0;
      const b = out > 0.5 ? 1 : 0;
      c.light({ vdd: 1, gnd: 0, in: a, out: b });
      up.show(!a, 1);
      down.show(a, 0);
      lampIn.show(a);
      lampOut.show(b);
      const off = Math.min(vin, 1 - vin);
      $('#inv-verdict').textContent = `输入 ${vin.toFixed(2)} 伏，输出 ${out.toFixed(2)} 伏。`
        + (off > 0.42 ? '正好卡在中间，它拿不定主意。电路得避开这里。'
          : off > 0.04 ? `输入歪了 ${off.toFixed(2)} 伏，输出只歪了 ${Math.min(out, 1 - out).toFixed(2)} 伏。` : '');
      curve();
    }
    $('#inv-controls').append(slide('输入电压', { min: 0, max: 1, step: 0.01, value: vin, show: (v) => `${v.toFixed(2)} 伏` }, (v) => { vin = v; show(); }));
    show();
  }

  /* ================= 你的屏幕 ================= */
  {
    const k = window.devicePixelRatio || 1;
    const w = Math.round(screen.width * k);
    const hgt = Math.round(screen.height * k);
    const n = w * hgt * 3;
    $('#screen-count').textContent = `${zh(n)}个`;
    $('#screen-text').textContent = `浏览器说你的屏幕有 ${fmt(w)} × ${fmt(hgt)} 个像素。每个像素分成红、绿、蓝几个小点，`
      + '每个小点背后至少有一个晶体管，管它亮多少。乘以 3，大约就是这个数。系统做过缩放的话，和面板的真实像素会有些出入。';
  }
})();
