/* 跟踪一次按键：从按下到字亮起来，把处理器执行过的每一条指令都记下来。 */
(function (root) {
  'use strict';

  const node = typeof module !== 'undefined';
  const { CAUSE } = node ? require('./cpu.js') : root.LC;
  const { KSYM } = node ? require('./kernel.js') : root.LC;
  const { Adder } = node ? require('./gates.js') : root.LC;

  /** 一段连续的执行：要么是内核在办一件事，要么是某个程序在跑。 */
  const TITLES = {
    key: '键盘打断了正在跑的程序，内核收下这个字符',
    tick: '定时器响了，内核换人',
    getc: '记事程序再要一次字符，内核交给它',
    wait: '记事程序又要字符，这回没有，内核让它睡下',
    show: '内核把字形抄到屏幕内存，字亮了',
    A: '记事程序在跑',
    B: '小球程序在跑，它的时间还没用完',
    I: '处理器闲着'
  };

  class KeyTrace {
    constructor(code) {
      this.code = code;
      this.steps = [];
      this.rows = [];      // 点亮 8 行像素的那 8 条指令的序号
      this.done = false;
      this.regs = null;
    }

    /** 接在 machine.onStep 上 */
    record(m, L) {
      if (this.done) return;
      const owner = L.user ? (this.ptbr === KSYM.note_pt ? 'A' : 'B') : 'K';
      const step = {
        i: this.steps.length,
        pc: L.pc, ir: L.ir, user: L.user, owner,
        trap: L.trap, a: L.a, b: L.b, cin: L.cin, sum: L.sum, adds: L.adds,
        memAddr: L.memAddr, memVal: L.memVal, memSize: L.memSize, memWrite: L.memWrite,
        rd: L.rd, rdVal: L.rdVal,
        before: this.regs || m.r.slice(),
        source: L.trap === CAUSE.TIMER || L.trap === CAUSE.KEY ? null : m.sourceAt(L.pc, L.user, this.ptbr),
        episode: null
      };
      step.after = m.r.slice();
      this.regs = step.after;
      this.ptbr = m.sr.ptbr;
      this.steps.push(step);
      if (!L.user && L.trap < 0) {
        if (L.pc === KSYM.rowlit) this.rows.push(step.i);
        if (L.pc === KSYM.shown) this.done = true;
      }
    }

    begin(m) {
      this.regs = m.r.slice();
      this.ptbr = m.sr.ptbr;
    }

    /** 把几百条指令归成几段，每段说清在干什么 */
    get episodes() {
      if (this._episodes) return this._episodes;
      const out = [];
      let cur = null;
      const open = (kind, i) => { cur = { kind, from: i, to: i }; out.push(cur); };
      for (const s of this.steps) {
        if (s.trap === CAUSE.TIMER) open('tick', s.i);
        else if (s.trap === CAUSE.KEY) open('key', s.i);
        else if (s.trap === CAUSE.SYSCALL) open((s.ir & 255) === 1 ? 'getc' : 'show', s.i);
        else if (s.user && (!cur || cur.kind !== s.owner)) open(s.owner, s.i);
        else if (!cur) open('tick', s.i);
        if (!s.user && s.pc === KSYM.getc && cur.kind === 'getc') cur.kind = 'wait'; // 先当没有
        if (!s.user && s.pc === KSYM.have) cur.kind = 'getc';
        cur.to = s.i;
        s.episode = cur;
      }
      for (const e of out) {
        e.title = TITLES[e.kind];
        e.count = e.to - e.from + 1;
        e.owner = e.kind === 'A' || e.kind === 'B' ? e.kind : 'K';
      }
      return (this._episodes = out);
    }

    /** 这些指令里的每一次加法，都拿与非门搭的加法器重算一遍，数一数门翻转了多少次。 */
    get flips() {
      if (this._flips !== undefined) return this._flips;
      const adder = new Adder(16);
      for (const s of this.steps) {
        if (!s.adds) continue;
        adder.set(s.a, s.b, s.cin);
        adder.settle();
        if (adder.out !== s.sum) throw new Error('门电路和处理器算得不一样');
      }
      return (this._flips = adder.circuit.flips);
    }
  }

  const api = { KeyTrace };
  root.LC = Object.assign(root.LC || {}, api);
  if (node) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
