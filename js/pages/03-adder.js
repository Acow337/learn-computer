/* 第 3 章：加法 */
(function () {
  'use strict';
  const { $, h, seg, slide, bit, setBit, bin, fmt, Circuit, fullAdder, Adder, drawFullAdder, probe } = LC;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ================= 一位 ================= */
  {
    const c = new Circuit();
    const at = { a: c.wire(1), b: c.wire(1), cin: c.wire(0) };
    const cell = fullAdder(c, at.a, at.b, at.cin);
    const view = drawFullAdder($('#cell'), { oninput: (k) => { c.v[at[k]] ^= 1; show(); } });
    function show() {
      c.settle();
      const L = Object.fromEntries(Object.entries(cell.wires).map(([k, i]) => [k, c.v[i]]));
      view.show(L);
      const n = L.a + L.b + L.cin;
      $('#cell-verdict').textContent = `1 有 ${n} 个。${L.sum ? '是单数，这一位写 1' : '不是单数，这一位写 0'}；${L.cout ? '满两个了，向左进 1。' : '没满两个，不进位。'}`;
    }
    show();
  }

  /* ================= 一行：名字、九位、数值 ================= */
  function row(name, { onflip } = {}) {
    const cells = Array.from({ length: 9 }, (_, i) => {
      const k = 8 - i;
      return bit(0, onflip && k < 8 ? { onclick: () => onflip(k), 'aria-label': `${name}的第 ${k} 位` } : {});
    });
    const label = h('span', { class: 'name' }, name);
    const value = h('span', { class: 'val' });
    const el = h('div', { class: 'line' }, label, h('span', { class: 'nine' }, cells), value);
    return {
      el, label, value,
      show(n, text = fmt(n), wrong = 0, ninth = true) {
        cells.forEach((b, i) => {
          const k = 8 - i;
          setBit(b, (n >> k) & 1);
          b.classList.toggle('off', (wrong >> k) & 1);
          b.style.visibility = k === 8 && !ninth ? 'hidden' : '';
        });
        value.textContent = text;
      }
    };
  }

  /* ================= 一格一格传 ================= */
  {
    const PRESETS = [['255+1', '255 + 1'], ['100+58', '100 + 58'], ['1+1', '1 + 1'], ['170+86', '170 + 86']];
    let a = 255;
    let b = 1;
    let timer = 0;
    const box = $('#wave');
    const A = row('甲', { onflip: (k) => { a ^= 1 << k; compute(); } });
    const B = row('乙', { onflip: (k) => { b ^= 1 << k; compute(); } });
    const history = h('div', { class: 'history' });
    box.append(A.el, B.el, history);

    function compute() {
      clearInterval(timer);
      A.show(a, fmt(a), 0, false);
      B.show(b, fmt(b), 0, false);
      const adder = new Adder(8);
      adder.set(a, b);
      const read = () => adder.carry * 256 + adder.out;
      const seen = [read()];
      while (adder.step()) seen.push(read());
      const want = a + b;
      const rows = seen.map((n, t) => {
        const r = row(`第 ${t} 个`);
        r.label.append(h('span', { class: 'long' }, '门延迟')); // 窄屏放不下，只留个数
        r.show(n, fmt(n), n ^ want);
        r.value.classList.toggle('wrong', n !== want);
        r.el.classList.toggle('right', n === want);
        return r;
      });
      history.replaceChildren(...rows.map((r) => r.el));

      const wrongs = [...new Set(seen.slice(1).filter((n) => n !== want && n !== seen[0]))];
      const last = seen.length - 1;
      $('#wave-verdict').textContent = `第 ${last} 个门延迟之后才对。`
        + (wrongs.length ? `在那之前，它先后输出过 ${wrongs.slice(0, 6).map(fmt).join('、')}${wrongs.length > 6 ? '……' : ''}，个个都像真的。` : '');

      if (calm) return;
      rows.forEach((r) => { r.el.style.visibility = 'hidden'; });
      let t = 0;
      timer = setInterval(() => {
        rows[t].el.style.visibility = '';
        if (++t === rows.length) clearInterval(timer);
      }, 70);
    }
    $('#wave-controls').append(seg('加哪两个数', PRESETS, '255+1', (v) => { [a, b] = v.split('+').map(Number); compute(); }));
    compute();
  }

  /* ================= 减法 ================= */
  {
    let a = 100;
    let b = 58;
    const rows = ['甲', '乙', '乙反过来', '相加，再加 1'].map((n) => row(n));
    $('#sub').append(...rows.map((r) => r.el));
    const adder = new Adder(8);
    function show() {
      const inv = ~b & 255;
      adder.set(a, inv, 1);
      adder.settle();
      const out = adder.out;
      rows[0].show(a, fmt(a), 0, false);
      rows[1].show(b, fmt(b), 0, false);
      rows[2].show(inv, fmt(inv), 0, false);
      rows[3].show(adder.carry * 256 + out, fmt(out));
      rows[3].el.querySelector('.bit').classList.toggle('dropped', true);
      const signed = out > 127 ? out - 256 : out;
      $('#sub-verdict').textContent = a >= b
        ? `${a} − ${b} = ${out}。最左边那个进位扔掉。`
        : `不够减。这八位当成普通的数读是 ${out}${signed < 0 ? `，按带正负号的读法是 ${String(signed).replace('-', '−')}，正好是 ${a} − ${b}` : ''}。`;
    }
    $('#sub-controls').append(
      slide('甲', { min: 0, max: 127, value: a }, (v) => { a = v; show(); }),
      slide('乙', { min: 0, max: 127, value: b }, (v) => { b = v; show(); }));
    show();
  }

  /* ================= 32 位 ================= */
  {
    const cells = Array.from({ length: 32 }, () => bit(0));
    $('#bits32').append(...cells);
    const paint = (n) => bin(n, 32).split('').forEach((c, i) => setBit(cells[i], c === '1'));
    const MAX = 2147483647;
    paint(MAX);
    const go = $('#add-one');
    let over = false;
    go.addEventListener('click', async () => {
      over = !over;
      const n = over ? await probe.add32(MAX, 1) : MAX;
      paint(n);
      $('#overflow').textContent = fmt(n).replace('-', '−');
      go.textContent = over ? '换回来' : '让处理器加 1';
      $('#overflow-text').hidden = !over;
    });
  }
})();
