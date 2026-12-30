/* 门电路模拟器。只有一种零件：与非门。
 *
 * 每个门的输出比输入晚一拍（一个 “门延迟”），所以信号是一级一级传过去的，
 * 没传到之前，后面的输出就是错的。第 3、4 章的现象全都来自这一条规则。
 */
(function (root) {
  'use strict';

  class Circuit {
    constructor() {
      this.v = [];      // 每根线上现在的值
      this.gates = [];  // { a, b, out }，都是线的编号
      this.flips = 0;   // 累计有多少次翻转（翻转要耗电）
    }

    wire(value = 0) {
      return this.v.push(value) - 1;
    }

    nand(a, b) {
      const out = this.wire(1);
      this.gates.push({ a, b, out });
      return out;
    }

    /** 过一个门延迟。返回这一拍里有几个输出变了。 */
    step() {
      const { v, gates } = this;
      const next = gates.map((g) => (v[g.a] & v[g.b] ? 0 : 1));
      let changed = 0;
      gates.forEach((g, i) => {
        if (v[g.out] !== next[i]) { v[g.out] = next[i]; changed++; }
      });
      this.flips += changed;
      return changed;
    }

    /** 等到全部稳定。返回用了几拍；一直不稳定就返回 -1。 */
    settle(limit = 1000) {
      for (let t = 0; t < limit; t++) if (!this.step()) return t;
      return -1;
    }
  }

  /** 9 个与非门搭成的全加器：a + b + 进位 → 和、进位。 */
  function fullAdder(c, a, b, cin) {
    const first = c.gates.length;
    const n1 = c.nand(a, b);
    const n2 = c.nand(a, n1);
    const n3 = c.nand(b, n1);
    const n4 = c.nand(n2, n3);   // a 异或 b
    const n5 = c.nand(n4, cin);
    const n6 = c.nand(n4, n5);
    const n7 = c.nand(cin, n5);
    const sum = c.nand(n6, n7);
    const cout = c.nand(n1, n5);
    return { a, b, cin, sum, cout, first, wires: { a, b, cin, n1, n2, n3, n4, n5, n6, n7, sum, cout } };
  }

  /** 把全加器首尾相接：低位的进位出，就是高位的进位入。下标 0 是最低位。 */
  class Adder {
    constructor(bits) {
      const c = (this.circuit = new Circuit());
      this.bits = bits;
      this.A = Array.from({ length: bits }, () => c.wire());
      this.B = Array.from({ length: bits }, () => c.wire());
      this.carryIn = c.wire();
      this.cells = [];
      let carry = this.carryIn;
      for (let i = 0; i < bits; i++) {
        const cell = fullAdder(c, this.A[i], this.B[i], carry);
        this.cells.push(cell);
        carry = cell.cout;
      }
      this.carryOut = carry;
      c.settle();
      c.flips = 0;
    }

    set(a, b, cin = 0) {
      const v = this.circuit.v;
      for (let i = 0; i < this.bits; i++) {
        v[this.A[i]] = (a >> i) & 1;
        v[this.B[i]] = (b >> i) & 1;
      }
      v[this.carryIn] = cin;
    }

    /** 此刻输出端读到的数，不管它稳没稳定。 */
    get out() {
      return this.cells.reduce((n, c, i) => n + this.circuit.v[c.sum] * 2 ** i, 0);
    }

    get carry() {
      return this.circuit.v[this.carryOut];
    }

    step() { return this.circuit.step(); }
    settle() { return this.circuit.settle(); }
  }

  /**
   * 计数器：寄存器 + 加法器绕成一圈，每来一次时钟就加一。
   * 时钟周期 period 以门延迟计。周期太短，寄存器就会在结果传到之前把它存下来。
   */
  class Counter {
    constructor(bits, period) {
      this.adder = new Adder(bits);
      this.period = period;
      this.reset();
    }

    reset() {
      this.value = 0;
      this.expected = 0;
      this.phase = 0;
      this.adder.set(0, 1);
      this.adder.settle();
    }

    /** 过一个门延迟。返回 true 表示刚好赶上一次时钟沿。 */
    tick() {
      this.adder.step();
      if (++this.phase < this.period) return false;
      this.phase = 0;
      const mask = 2 ** this.adder.bits - 1;
      this.value = this.adder.out;
      this.expected = (this.expected + 1) & mask;
      this.adder.set(this.value, 1);
      return true;
    }

    /** 走完一整个时钟周期。 */
    cycle() {
      while (!this.tick());
      return this.value;
    }
  }

  /**
   * 切成几段的加法器最短要多长的时钟周期：每一段各自传完最长的进位即可。
   * 直接把每段的电路搭出来，灌进最坏的输入去量。
   */
  function shortestPeriod(bits, stages) {
    const width = Math.ceil(bits / stages);
    const a = new Adder(width);
    let worst = 0;
    const all = 2 ** width - 1;
    for (const [from, to] of [[[0, 0, 0], [all, 1, 0]], [[all, 0, 0], [all, 0, 1]], [[0, all, 0], [1, all, 0]]]) {
      a.set(...from); a.settle();
      a.set(...to);
      worst = Math.max(worst, a.settle());
    }
    return worst;
  }

  const api = { Circuit, fullAdder, Adder, Counter, shortestPeriod };
  root.LC = Object.assign(root.LC || {}, api);
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
