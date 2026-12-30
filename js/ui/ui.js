/* 全站共用的界面零件：建元素、控件、点阵屏、章节导航。 */
(function (root) {
  'use strict';
  const LC = (root.LC = root.LC || {});

  const CHAPTERS = [
    { file: '01-switch.html', name: '开关', ask: '拿什么来代表 0 和 1？' },
    { file: '02-gate.html', name: '与非门', ask: '开关怎么会做判断？' },
    { file: '03-adder.html', name: '加法', ask: '判断怎么变成算数？' },
    { file: '04-clock.html', name: '时钟', ask: '怎么知道结果已经算好了？' },
    { file: '05-instruction.html', name: '指令', ask: '焊死的电路，怎么什么都能做？' },
    { file: '06-cache.html', name: '缓存', ask: '处理器太快，内存太远，怎么办？' },
    { file: '07-interrupt.html', name: '中断', ask: '一个程序不肯停，谁来把处理器抢回来？' },
    { file: '08-address.html', name: '地址', ask: '程序之间怎么互不踩踏？' },
    { file: '09-file.html', name: '文件', ask: '一断电全没了，怎么留下来？' },
    { file: '10-pixel.html', name: '像素', ask: '几百万个点，怎么来得及一个个算？' }
  ];

  const $ = (sel, from = document) => from.querySelector(sel);
  const $$ = (sel, from = document) => [...from.querySelectorAll(sel)];

  function fill(el, attrs, kids) {
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v === false || v === null || v === undefined) continue;
      if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
      else if (k === 'style' && typeof v === 'object') for (const [p, x] of Object.entries(v)) el.style.setProperty(p, x);
      else el.setAttribute(k, v === true ? '' : v);
    }
    el.append(...kids.flat().filter((x) => x !== null && x !== undefined && x !== false));
    return el;
  }
  const h = (tag, attrs, ...kids) => fill(document.createElement(tag), attrs, kids);
  const s = (tag, attrs, ...kids) => fill(document.createElementNS('http://www.w3.org/2000/svg', tag), attrs, kids);

  const fmt = (n) => Math.round(n).toLocaleString('en-US');
  /** 大数用万、亿来念 */
  const zh = (n) => (n >= 1e8 ? `${(n / 1e8).toPrecision(3)} 亿` : n >= 1e4 ? `${fmt(n / 1e4)} 万` : fmt(n));
  const bin = (v, n) => (v >>> 0).toString(2).padStart(n, '0').slice(-n);

  /** 一位。给了 onclick 就是可以拨的开关。 */
  function bit(v, attrs = {}) {
    const el = h(attrs.onclick ? 'button' : 'span', { ...attrs, class: `bit ${attrs.class || ''}` });
    if (attrs.onclick) el.type = 'button';
    setBit(el, v);
    return el;
  }
  function setBit(el, v) {
    el.classList.toggle('on', !!v);
    if (el.textContent !== (v ? '1' : '0')) el.textContent = v ? '1' : '0';
    if (el.tagName === 'BUTTON') el.setAttribute('aria-pressed', v ? 'true' : 'false');
  }

  let groupId = 0;
  /** 几选一。options: [[值, 文字], …] */
  function seg(label, options, value, onchange) {
    const name = `seg${++groupId}`;
    return h('div', { class: 'seg', role: 'radiogroup', 'aria-label': label },
      options.map(([v, text]) => h('label', {},
        h('input', { type: 'radio', name, value: v, checked: v === value, onchange: () => onchange(v) }),
        h('span', {}, text))));
  }

  /** 滑块。show(v) 返回右侧显示的文字。 */
  function slide(label, { min, max, step = 1, value, show = String }, oninput) {
    const out = h('output', {}, show(value));
    const input = h('input', {
      type: 'range', min, max, step, value, 'aria-label': label,
      oninput: () => {
        const v = Number(input.value);
        out.textContent = show(v);
        input.setAttribute('aria-valuetext', show(v));
        oninput(v);
      }
    });
    const el = h('div', { class: 'slide' }, h('span', {}, label, out), input);
    el.input = input;
    el.set = (v) => { input.value = v; out.textContent = show(v); };
    return el;
  }

  const btn = (text, onclick, cls = '') => h('button', { class: `btn ${cls}`, type: 'button', onclick }, text);

  /** 只在元素看得见的时候逐帧运行 fn(毫秒数)。 */
  function whileVisible(el, fn) {
    let raf = 0;
    let last = 0;
    let seen = false;
    const tick = (t) => {
      const dt = last ? Math.min(t - last, 100) : 16;
      last = t;
      fn(dt);
      raf = requestAnimationFrame(tick);
    };
    const sync = () => {
      const run = seen && !document.hidden;
      if (run && !raf) { last = 0; raf = requestAnimationFrame(tick); }
      if (!run && raf) { cancelAnimationFrame(raf); raf = 0; }
    };
    new IntersectionObserver((es) => { seen = es[es.length - 1].isIntersecting; sync(); }).observe(el);
    document.addEventListener('visibilitychange', sync);
  }

  /** 按实际像素宽度画图，宽度变了就重画。draw(宽, 高) 返回要放进去的元素。 */
  function plot(svg, height, draw) {
    svg.classList.add('chart');
    let w = 0;
    const redraw = () => {
      if (!w) return;
      const hgt = typeof height === 'function' ? height(w) : height;
      svg.setAttribute('viewBox', `0 0 ${w} ${hgt}`);
      svg.style.height = `${hgt}px`;
      svg.replaceChildren(...draw(w, hgt).flat(9).filter(Boolean));
    };
    const fit = () => {
      const now = Math.round(svg.getBoundingClientRect().width);
      if (now === w) return;
      w = now;
      redraw();
    };
    // 重画会改高度，放到下一帧再做，免得观察器在同一帧里又被自己叫醒
    new ResizeObserver(() => requestAnimationFrame(fit)).observe(svg);
    return redraw;
  }

  /** 全站那种黄色。第 10 章会改它，改完发一个 recolor 事件 */
  const lit = () => getComputedStyle(document.documentElement).getPropertyValue('--on').trim();

  /** 正态分布的随机数，用来模拟噪声 */
  const gauss = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random());

  /** 点阵屏：把内存里的一段位图画成一格格的亮点。 */
  class DotScreen {
    constructor(canvas, w = 128, hgt = 64) {
      this.canvas = canvas;
      this.w = w;
      this.h = hgt;
      this.bytes = new Uint8Array((w * hgt) / 8);
      this.shown = null;
      canvas.style.aspectRatio = `${w} / ${hgt}`;
      const fit = () => {
        const px = Math.max(1, Math.round(canvas.clientWidth * (window.devicePixelRatio || 1)));
        const k = Math.max(1, Math.round(px / w));
        if (k === this.k) return;
        this.k = k;
        canvas.width = w * k;
        canvas.height = hgt * k;
        this.shown = null;
        this.draw(this.bytes);
      };
      new ResizeObserver(fit).observe(canvas);
      window.addEventListener('recolor', () => { this.shown = null; this.draw(this.bytes); });
      fit();
    }

    draw(bytes) {
      const { k, w } = this;
      const g = this.canvas.getContext('2d');
      const fresh = !this.shown;
      if (fresh) {
        this.on = lit();
        this.shown = new Uint8Array(this.bytes.length);
        g.fillStyle = '#0d0d0c';
        g.fillRect(0, 0, this.canvas.width, this.canvas.height);
      }
      const dot = Math.max(1, k - Math.max(1, Math.round(k * 0.16)));
      const stride = w / 8;
      for (let i = 0; i < bytes.length; i++) {
        const now = bytes[i];
        const was = this.shown[i];
        if (now === was && !fresh) continue;
        const y = Math.floor(i / stride) * k;
        const x0 = (i % stride) * 8;
        for (let b = 0; b < 8; b++) {
          const on = now & (128 >> b);
          if (!fresh && on === (was & (128 >> b))) continue;
          g.fillStyle = on ? this.on : '#21211e';
          g.fillRect((x0 + b) * k, y, dot, dot);
        }
        this.shown[i] = now;
      }
      this.bytes = bytes.slice();
    }
  }

  /** 章节页开头的大字 */
  function dotTitle(canvas, word) {
    const chars = [...word];
    const w = chars.length * 16 + (chars.length - 1) * 2 + 1;
    const draw = () => {
      const dpr = window.devicePixelRatio || 1;
      const css = Math.min(9, Math.max(4, Math.floor(Math.min(window.innerWidth * 0.42, 420) / w)));
      const k = Math.round(css * dpr);
      canvas.width = w * k;
      canvas.height = 17 * k;
      canvas.style.width = `${(w * k) / dpr}px`;
      const g = canvas.getContext('2d');
      const dot = k - Math.max(1, Math.round(k * 0.16));
      const yellow = lit();
      for (let y = 0; y < 17; y++) {
        for (let x = 0; x < w; x++) {
          const i = Math.floor(x / 18);
          const on = LC.GLYPHS[chars[i]][y]?.[x - i * 18] === '#';
          g.fillStyle = on ? yellow : '#21211e';
          g.fillRect(x * k, y * k, dot, dot);
        }
      }
    };
    draw();
    window.addEventListener('resize', draw);
    window.addEventListener('recolor', draw);
  }

  /** 章节页的公共部分：顶栏、标题、下一章 */
  function chapterFrame() {
    const no = Number(document.body.dataset.chapter);
    if (!no) return;
    const me = CHAPTERS[no - 1];
    const tower = $('.tower');
    CHAPTERS.forEach((c, i) => tower.append(h('a', {
      href: c.file, title: `${i + 1} ${c.name}`, 'aria-label': `第 ${i + 1} 章 ${c.name}`,
      'aria-current': i === no - 1 ? 'page' : null
    }, String(i + 1))));
    dotTitle($('.opening canvas'), me.name);
  }

  document.addEventListener('DOMContentLoaded', chapterFrame);

  Object.assign(LC, {
    CHAPTERS, $, $$, h, s, fmt, zh, bin, bit, setBit, seg, slide, btn, plot, gauss, whileVisible, DotScreen
  });
})(window);
