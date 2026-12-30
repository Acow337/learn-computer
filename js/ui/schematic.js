/* 电路图：会亮的导线、与非门、晶体管。
 * 导线画两层，黑色外皮和黄色芯子；通电时芯子才出现。
 */
(function (root) {
  'use strict';
  const LC = (root.LC = root.LC || {});
  const { s } = LC;

  const press = (fn) => ({
    onclick: fn,
    onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fn(); } }
  });

  class Schematic {
    constructor(svg, w, h) {
      this.svg = svg;
      svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
      svg.classList.add('schematic');
      svg.replaceChildren();
      this.wires = s('g');
      this.parts = s('g');
      svg.append(this.wires, this.parts);
      this.nets = new Map();
      this.gates = new Map();
    }

    /** 一根网线，可以有几段；dots 是接点 */
    net(name, paths, dots = []) {
      const g = s('g', { class: 'net' },
        paths.map((d) => s('path', { class: 'case', d })),
        paths.map((d) => s('path', { class: 'core', d })),
        dots.map(([x, y]) => s('circle', { cx: x, cy: y, r: 4.5 })));
      this.wires.append(g);
      this.nets.set(name, g);
      return g;
    }

    /** 与非门。x 是左边缘，y 是中线。输出点在 x+62。 */
    gate(name, x, y, label, onpick) {
      const g = s('g', {
        class: `gate${onpick ? '' : ' fixed'}`,
        ...(onpick ? { tabindex: 0, role: 'button', 'aria-label': `与非门 ${label}`, ...press(() => onpick(name)) } : {})
      },
        s('path', { class: 'body', d: `M${x} ${y - 24}h24a24 24 0 0 1 0 48h-24z` }),
        s('circle', { class: 'bubble', cx: x + 55, cy: y, r: 6.5 }),
        s('text', { x: x + 21, y: y + 5 }, label));
      this.parts.append(g);
      this.gates.set(name, g);
      return g;
    }

    text(x, y, str, attrs = {}) {
      const t = s('text', { x, y, ...attrs }, str);
      this.parts.append(t);
      return t;
    }

    /** 端点上的灯：显示 0 或 1 */
    lamp(x, y, r = 17) {
      const t = s('text', { x, y: y + 6 }, '0');
      const g = s('g', { class: 'lamp' }, s('circle', { cx: x, cy: y, r }), t);
      this.parts.append(g);
      g.show = (v) => { g.classList.toggle('on', !!v); t.textContent = v ? '1' : '0'; };
      return g;
    }

    light(levels) {
      for (const [name, g] of this.nets) if (name in levels) g.classList.toggle('on', !!levels[name]);
      for (const [name, g] of this.gates) if (name in levels) g.classList.toggle('on', !!levels[name]);
    }

    pick(name) {
      for (const [n, g] of this.gates) {
        g.classList.toggle('picked', n === name);
        if (g.getAttribute('role')) g.setAttribute('aria-pressed', n === name);
      }
    }
  }

  /** 让一盏灯可以点 */
  function clickable(lamp, fn, label) {
    lamp.setAttribute('tabindex', 0);
    lamp.setAttribute('role', 'button');
    lamp.setAttribute('aria-label', label);
    lamp.style.cursor = 'pointer';
    const ev = press(fn);
    lamp.addEventListener('click', ev.onclick);
    lamp.addEventListener('keydown', ev.onkeydown);
  }

  /** 9 个与非门的全加器。levels 是各根线上的值（见 gates.js 的 fullAdder）。 */
  function drawFullAdder(svg, { onpick, oninput } = {}) {
    const c = new Schematic(svg, 880, 350);
    const lampA = c.lamp(24, 62);
    const lampB = c.lamp(24, 182);
    const lampC = c.lamp(24, 242);
    if (oninput) {
      clickable(lampA, () => oninput('a'), '翻转甲');
      clickable(lampB, () => oninput('b'), '翻转乙');
      clickable(lampC, () => oninput('cin'), '翻转右边来的进位');
    }
    c.net('a', ['M41 62H236', 'M96 62V108H116'], [[96, 62]]);
    c.net('b', ['M41 182H236', 'M96 182V134H116'], [[96, 182]]);
    c.net('cin', ['M41 242H606', 'M450 242V193H476'], [[450, 242]]);
    c.net('n1', ['M178 121H208', 'M208 121V88H236', 'M208 121V158H236', 'M208 158V318H716'], [[208, 121], [208, 158]]);
    c.net('n2', ['M298 75H322V108H346']);
    c.net('n3', ['M298 170H322V134H346']);
    c.net('n4', ['M408 121H606', 'M430 121V167H476'], [[430, 121]]);
    c.net('n5', ['M538 180H572', 'M572 180V146H606', 'M572 180V217H606', 'M572 217V292H716'], [[572, 180], [572, 217]]);
    c.net('n6', ['M668 133H692V167H716']);
    c.net('n7', ['M668 230H692V193H716']);
    c.net('sum', ['M778 180H838']);
    c.net('cout', ['M778 305H838']);
    const at = {
      n1: [116, 121], n2: [236, 75], n3: [236, 170], n4: [346, 121], n5: [476, 180],
      n6: [606, 133], n7: [606, 230], sum: [716, 180], cout: [716, 305]
    };
    Object.entries(at).forEach(([n, [x, y]], i) => c.gate(n, x, y, String(i + 1), onpick));
    const lampS = c.lamp(856, 180);
    const lampO = c.lamp(856, 305);
    c.text(24, 34, '甲', { 'text-anchor': 'middle' });
    c.text(24, 154, '乙', { 'text-anchor': 'middle' });
    c.text(24, 282, '进位', { 'text-anchor': 'middle' });
    c.text(856, 152, '和', { 'text-anchor': 'middle' });
    c.text(856, 343, '进位', { 'text-anchor': 'middle' });
    return {
      order: Object.keys(at),
      show(levels, picked) {
        c.light(levels);
        c.pick(picked);
        lampA.show(levels.a); lampB.show(levels.b); lampC.show(levels.cin);
        lampS.show(levels.sum); lampO.show(levels.cout);
      }
    };
  }

  /**
   * 一个晶体管，画成开关。上下两端接在一条竖线上，控制端在左或右。
   * kind 为 'p' 时，给 0 才接通。
   */
  function transistor(c, { x, y, side = -1, kind, name, onpick }) {
    const top = y - 34;
    const bot = y + 34;
    const px = x + side * 24;
    const arm = s('line', { class: 'arm', x1: x, y1: top + 6, x2: x, y2: bot - 6 });
    const core = s('line', { class: 'arm-core', x1: x, y1: top + 6, x2: x, y2: bot - 6 });
    const g = s('g', {
      class: 'tr', ...(onpick ? { tabindex: 0, role: 'button', ...press(() => onpick(name)) } : {})
    },
      s('rect', { class: 'hit', x: Math.min(x, px) - 26, y: top - 8, width: 76, height: 84 }),
      s('line', { class: 'plate', x1: px, y1: y - 22, x2: px, y2: y + 22 }),
      kind === 'p' ? s('circle', { class: 'inv', cx: px + side * 8, cy: y, r: 6 }) : null,
      arm, core);
    c.parts.append(g);
    return {
      show(closed, lit, picked) {
        const swing = closed ? '' : `rotate(${side * -26}deg)`;
        for (const el of [arm, core]) {
          el.style.transformOrigin = `${x}px ${bot - 6}px`;
          el.style.transform = swing;
        }
        g.classList.toggle('lit', !!(closed && lit));
        g.classList.toggle('picked', !!picked);
        if (onpick) {
          g.setAttribute('aria-label', `晶体管 ${name}，${closed ? '接通' : '断开'}`);
          g.setAttribute('aria-pressed', !!picked);
        }
      }
    };
  }

  /** 四个晶体管搭成的与非门。 */
  function drawNand(svg, { onpick, onA, onB } = {}) {
    const c = new Schematic(svg, 640, 430);
    c.net('vdd', ['M150 34H430', 'M210 34V74', 'M370 34V74'], [[210, 34], [370, 34]]);
    c.net('gnd', ['M290 372V398', 'M250 398H330', 'M264 407H316', 'M278 416H302']);
    c.net('out', ['M210 130V164H370', 'M370 130V164', 'M290 164V206', 'M370 164H470'], [[290, 164], [370, 164]]);
    c.net('mid', ['M290 262V316']);
    c.net('a', ['M66 102H172', 'M104 102V234H266'], [[104, 102]]);
    c.net('b', ['M594 102H408', 'M548 102V344H314'], [[548, 102]]);
    const t = {
      '左上': transistor(c, { x: 210, y: 102, side: -1, kind: 'p', name: '左上', onpick }),
      '右上': transistor(c, { x: 370, y: 102, side: 1, kind: 'p', name: '右上', onpick }),
      '中': transistor(c, { x: 290, y: 234, side: -1, kind: 'n', name: '中', onpick }),
      '下': transistor(c, { x: 290, y: 344, side: 1, kind: 'n', name: '下', onpick })
    };
    const A = c.lamp(46, 102, 20);
    const B = c.lamp(614, 102, 20);
    const O = c.lamp(490, 164, 20);
    c.text(290, 22, '电源，永远是 1', { 'text-anchor': 'middle', class: 't-soft' });
    c.text(344, 412, '地，永远是 0', { class: 't-soft' });
    c.text(490, 212, '输出', { 'text-anchor': 'middle' });
    c.text(46, 66, '甲', { 'text-anchor': 'middle' });
    c.text(614, 66, '乙', { 'text-anchor': 'middle' });
    if (onA) clickable(A, onA, '翻转甲');
    if (onB) clickable(B, onB, '翻转乙');
    return {
      names: Object.keys(t),
      /** 各个晶体管此刻通不通 */
      closed: (a, b) => ({ '左上': !a, '右上': !b, '中': !!a, '下': !!b }),
      show(a, b, picked) {
        const out = a && b ? 0 : 1;
        c.light({ vdd: 1, gnd: 0, out, mid: a ? out : 0, a, b });
        t['左上'].show(!a, 1, picked === '左上');
        t['右上'].show(!b, 1, picked === '右上');
        t['中'].show(a, a && out, picked === '中');
        t['下'].show(b, 0, picked === '下');
        A.show(a); B.show(b); O.show(out);
      }
    };
  }

  Object.assign(LC, { Schematic, drawFullAdder, drawNand, transistor, clickable });
})(window);
