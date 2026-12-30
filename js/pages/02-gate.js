/* 第 2 章：与非门 */
(function () {
  'use strict';
  const { $, h, s, seg, btn, bit, setBit, Schematic, transistor, drawNand, clickable } = LC;
  const CASES = [[0, 0], [0, 1], [1, 0], [1, 1]];

  /* ================= 一前一后，并排 ================= */
  {
    let a = 1;
    let b = 0;
    const A = bit(a, { 'aria-label': '甲', onclick: () => { a ^= 1; show(); } });
    const B = bit(b, { 'aria-label': '乙', onclick: () => { b ^= 1; show(); } });
    $('#ab').append(
      h('span', { class: 'named' }, '甲', A),
      h('span', { class: 'named' }, '乙', B),
      h('span', { class: 'soft' }, '点一下就翻'));

    const S = new Schematic($('#series'), 380, 330);
    S.net('top', ['M130 34H290', 'M210 34V62']);
    S.net('mid', ['M210 118V166']);
    S.net('out', ['M210 222V262']);
    S.net('a', ['M62 90H186']);
    S.net('b', ['M62 194H186']);
    const s1 = transistor(S, { x: 210, y: 90, kind: 'n' });
    const s2 = transistor(S, { x: 210, y: 194, kind: 'n' });
    const sa = S.lamp(44, 90, 18);
    const sb = S.lamp(44, 194, 18);
    const so = S.lamp(210, 284, 22);
    S.text(210, 22, '电源', { 'text-anchor': 'middle', class: 't-soft' });
    S.text(44, 60, '甲', { 'text-anchor': 'middle' });
    S.text(44, 164, '乙', { 'text-anchor': 'middle' });

    const P = new Schematic($('#parallel'), 380, 330);
    P.net('top', ['M90 34H290', 'M130 34V92', 'M250 34V92'], [[130, 34], [250, 34]]);
    P.net('out', ['M130 148V212H250V148', 'M190 212V262'], [[190, 212]]);
    P.net('a', ['M44 120H106']);
    P.net('b', ['M336 120H274']);
    const p1 = transistor(P, { x: 130, y: 120, kind: 'n' });
    const p2 = transistor(P, { x: 250, y: 120, side: 1, kind: 'n' });
    const pa = P.lamp(26, 120, 18);
    const pb = P.lamp(354, 120, 18);
    const po = P.lamp(190, 284, 22);
    P.text(190, 22, '电源', { 'text-anchor': 'middle', class: 't-soft' });
    P.text(26, 90, '甲', { 'text-anchor': 'middle' });
    P.text(354, 90, '乙', { 'text-anchor': 'middle' });

    function show() {
      setBit(A, a); setBit(B, b);
      S.light({ top: 1, mid: a, out: a && b, a, b });
      s1.show(a, 1); s2.show(b, a);
      sa.show(a); sb.show(b); so.show(a && b);
      P.light({ top: 1, out: a || b, a, b });
      p1.show(a, 1); p2.show(b, 1);
      pa.show(a); pb.show(b); po.show(a || b);
      $('#series-verdict').textContent = a && b ? '两个都通，灯亮了。' : '断了一处，灯就不亮。';
      $('#parallel-verdict').textContent = a && b ? '两条路都通，灯亮着。' : a || b ? '有一条路通，灯就亮。' : '两条路都断，灯才不亮。';
    }
    show();
  }

  /* ================= 四个晶体管的与非门 ================= */
  {
    let a = 0;
    let b = 1;
    const seen = new Set();
    const view = drawNand($('#nand'), {
      onA: () => { a ^= 1; show(); },
      onB: () => { b ^= 1; show(); }
    });
    const rows = CASES.map(([x, y]) => {
      const out = h('td', {}, '？');
      const tr = h('tr', {}, h('td', {}, bit(x)), h('td', {}, bit(y)), out);
      $('#nand-table').append(tr);
      return { x, y, out, tr };
    });
    function show() {
      view.show(a, b);
      rows.forEach((r) => {
        const now = r.x === a && r.y === b;
        r.tr.classList.toggle('now', now);
        if (now && !seen.has(r)) { seen.add(r); r.out.replaceChildren(bit(a && b ? 0 : 1)); }
      });
      $('#nand-verdict').textContent = seen.size < 4
        ? `试过 ${seen.size} 种，还有 ${4 - seen.size} 种。`
        : '只有两个都是 1 的时候，输出才是 0。正好是“且”反过来，所以叫与非门。';
    }
    show();
  }

  /* ================= 接线板 ================= */
  {
    const GOALS = [
      { key: '非', f: (a) => (a ? 0 : 1), wires: [[0, 0]], ask: '只看甲，把它反过来。', win: '把同一个信号接到两根输入上，与非门就成了反相器。' },
      { key: '且', f: (a, b) => a & b, wires: [[0, 1], [2, 2]], ask: '两个都是 1，才出 1。', win: '“与非”再反过来一次，就是“且”。' },
      { key: '或', f: (a, b) => a | b, wires: [[0, 0], [1, 1], [2, 3]], ask: '有一个是 1，就出 1。', win: '两边先各自反过来，再与非。“不是（甲不行而且乙不行）”，说的就是“甲行或者乙行”。' },
      { key: '异或', f: (a, b) => a ^ b, wires: [[0, 1], [0, 2], [1, 2], [3, 4]], ask: '两个不一样，才出 1。', win: '四个门，16 个晶体管。下一章做加法，靠的就是它。' }
    ];
    const NAMES = ['甲', '乙', '1 号门', '2 号门', '3 号门'];
    const X0 = 58;
    const W = 92;
    const Y0 = 34;
    const DY = 40;
    const svg = $('#puzzle');

    let goal;
    let wires; // wires[门][0 或 1] = 接到哪个信号；null 表示还没接
    let a = 1;
    let b = 0;

    const evaluate = (x, y) => {
      const v = [x, y];
      wires.forEach(([p, q], i) => {
        const l = p === null ? null : v[p];
        const r = q === null ? null : v[q];
        // 有一根是 0，另一根接没接都不影响：与非门必出 1
        v[2 + i] = l === 0 || r === 0 ? 1 : l === null || r === null ? null : 0;
        if (l === undefined || r === undefined) v[2 + i] = null;
      });
      return v;
    };

    function pick(name) {
      goal = GOALS.find((g) => g.key === name);
      wires = goal.wires.map(() => [null, null]);
      draw();
    }

    function draw() {
      const n = wires.length;
      const buses = n + 2;
      const top = Y0 + buses * DY; // 门的平顶在这个高度
      const width = X0 + 4 * W + 46;
      const height = top + 92;
      const c = new Schematic(svg, width, height);
      const y = (k) => Y0 + k * DY;
      const px = (i, side) => X0 + i * W + (side ? 50 : 14);
      const riser = (i) => X0 + i * W + 80;
      const last = n + 1;

      const paths = Array.from({ length: buses }, () => []);
      const dots = Array.from({ length: buses }, () => []);
      for (let k = 0; k < buses; k++) {
        // 每个信号的横线：甲乙从最左边来，门的输出从它自己的门底下绕上来
        const reach = k === last ? width - 40 : px(n - 1, 1) + 16;
        if (k < 2) paths[k].push(`M40 ${y(k)}H${reach}`);
        else {
          const i = k - 2;
          const mid = X0 + i * W + 32;
          paths[k].push(`M${mid} ${top + 60}V${top + 74}H${riser(i)}V${y(k)}H${reach}`);
        }
      }
      wires.forEach((pair, i) => pair.forEach((k, side) => {
        if (k === null) return;
        const x = px(i, side);
        paths[k].push(`M${x} ${y(k)}V${top}`);
        dots[k].push([x, y(k)]);
      }));

      // 还没接上的输入线，画成虚线
      wires.forEach((pair, i) => pair.forEach((k, side) => {
        const x = px(i, side);
        c.wires.append(s('path', { class: 'loose', d: `M${x} ${y(0) - 14}V${top}` }));
      }));
      for (let k = 0; k < buses; k++) c.net(String(k), paths[k], dots[k]);

      // 门朝下画：平的一边在上，接两根输入
      wires.forEach((_, i) => {
        const x = X0 + i * W + 4;
        c.parts.append(s('g', { class: 'gate fixed', id: `g${i}` },
          s('path', { class: 'body', d: `M${x} ${top}h56v18a28 28 0 0 1 -56 0z` }),
          s('circle', { class: 'bubble', cx: x + 28, cy: top + 53, r: 6.5 }),
          s('text', { x: x + 28, y: top + 26 }, String(i + 1))));
      });

      // 可以点的交叉处
      wires.forEach((pair, i) => pair.forEach((now, side) => {
        for (let k = 0; k < 2 + i; k++) {
          const x = px(i, side);
          const join = () => { wires[i][side] = k; draw(); svg.querySelector(`[data-at="${i}-${side}-${k}"]`)?.focus({ preventScroll: true }); };
          c.parts.append(s('g', {
            class: `cross${now === k ? ' joined' : ''}`, 'data-at': `${i}-${side}-${k}`,
            tabindex: 0, role: 'button', 'aria-pressed': now === k,
            'aria-label': `${i + 1} 号门的${side ? '右' : '左'}输入接到${NAMES[k]}`,
            onclick: join,
            onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); join(); } }
          },
            s('rect', { x: x - 18, y: y(k) - DY / 2, width: 36, height: DY }),
            s('circle', { cx: x, cy: y(k), r: 7 })));
        }
      }));

      const la = c.lamp(22, y(0), 17);
      const lb = c.lamp(22, y(1), 17);
      const lo = c.lamp(width - 22, y(last), 17);
      for (const [lamp, flip, name] of [[la, () => { a ^= 1; }, '甲'], [lb, () => { b ^= 1; }, '乙']]) {
        clickable(lamp, () => { flip(); light(); }, `翻转${name}`);
      }
      c.text(22, 10, '甲', { 'text-anchor': 'middle' });
      c.text(22, y(1) + 34, '乙', { 'text-anchor': 'middle' });

      function light() {
        const v = evaluate(a, b);
        c.light(Object.fromEntries(v.map((x, k) => [k, x === 1])));
        wires.forEach((_, i) => svg.querySelector(`#g${i}`).classList.toggle('on', v[2 + i] === 1));
        la.show(a); lb.show(b); lo.show(v[last] === 1);
        lo.lastChild.textContent = v[last] === null ? '?' : v[last];
        table();
      }
      light();
    }

    function table() {
      let wrong = 0;
      const loose = wires.flat().filter((k) => k === null).length;
      $('#puzzle-table').replaceChildren(...CASES.map(([x, y]) => {
        const v = evaluate(x, y);
        const mine = v[v.length - 1];
        const want = goal.f(x, y);
        const ok = mine === want;
        if (!ok) wrong++;
        return h('tr', { class: x === a && y === b ? 'now' : null },
          h('td', {}, bit(x)), h('td', {}, bit(y)),
          h('td', {}, mine === null ? '？' : bit(mine)), h('td', {}, bit(want)),
          h('td', { class: ok ? null : 'wrong' }, mine === null ? '' : ok ? '对' : '错'));
      }));
      $('#puzzle-verdict').textContent = loose ? `${goal.ask}还有 ${loose} 根输入没接。`
        : wrong ? `${goal.ask}四种情况里错了 ${wrong} 种。`
          : `对了。${goal.win}`;
    }

    $('#goal').append(seg('接出哪种判断', GOALS.map((g) => [g.key, g.key]), '非', pick));
    $('#puzzle-buttons').append(
      btn('拆掉重来', () => pick(goal.key)),
      btn('看答案', () => { wires = goal.wires.map((w) => [...w]); draw(); }));
    pick('非');
  }
})();
