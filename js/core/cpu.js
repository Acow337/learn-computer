/* 小电脑的处理器。
 *
 * 16 位字，8 个寄存器（r0 恒为 0，r7 当栈指针用），64 KB 内存，小端。
 * 每条指令 16 位，高 4 位是操作码：
 *
 *   15..12  11..9  8..6  5..3  2..0
 *   op      rd     ra    rb    fn       寄存器运算
 *   op      rd     ra    imm6           带小常数的运算、读写内存、分支、jr
 *   op      rd     h     imm8           li / lih（h 位选低字节还是高字节）
 *   op      rd     off9                 jal
 *
 * 内核态直接用物理地址；用户态的每次访问都要先查页表。
 */
(function (root) {
  'use strict';

  const OP = {
    ALU: 0, ADDI: 1, LD: 2, ST: 3, LDB: 4, STB: 5, LI: 6,
    BEQ: 8, BNE: 9, BLT: 10, JAL: 11, JR: 12, SYS: 13, CSR: 14, CTL: 15
  };
  const ALU_FN = ['add', 'sub', 'and', 'or', 'xor', 'shl', 'shr', 'slt'];
  const SREG = ['epc', 'cause', 'tval', 'ptbr', 'scratch', 'status'];

  const CAUSE = { TIMER: 0, KEY: 1, SYSCALL: 2, PAGE: 3, ILLEGAL: 4 };
  const TRAP_VECTOR = 0x0010;

  // 设备寄存器，挂在物理地址的最高处
  const DEV = { BASE: 0xff00, KEY: 0xff00, TIMER_ACK: 0xff02, TIMER_PERIOD: 0xff04 };

  const PTE_VALID = 1;
  const PTE_WRITE = 2;

  const sext = (v, bits) => (v << (32 - bits)) >> (32 - bits);

  /** 把一个 16 位的数拆成指令的各个字段。 */
  function decode(ir) {
    return {
      ir,
      op: ir >>> 12,
      rd: (ir >>> 9) & 7,
      ra: (ir >>> 6) & 7,
      rb: (ir >>> 3) & 7,
      fn: ir & 7,
      high: (ir >>> 8) & 1,
      imm6: sext(ir & 63, 6),
      imm8: ir & 255,
      off9: sext(ir & 511, 9)
    };
  }

  class Machine {
    constructor({ devices = true } = {}) {
      this.mem = new Uint8Array(65536);
      this.devices = devices;
      this.onStep = null;
      this.reset();
    }

    /** 上电：寄存器清零，从地址 0 开始执行。内存内容不动。 */
    reset() {
      this.r = new Uint16Array(8);
      this.pc = 0;
      this.user = false;
      this.ie = false;
      this.sr = { epc: 0, cause: 0, tval: 0, ptbr: 0, scratch: 0, status: 0 };
      this.waiting = false;
      this.halted = '';
      this.steps = 0;

      this.keys = [];
      this.timerPending = false;
      this.timerPeriod = 0;
      this.timerCount = 0;
      this.timerEnabled = true;

      // 刚执行完的这一步，供界面查看。对象会复用，要留存请拷贝。
      this.last = {
        pc: 0, ir: 0, user: false, trap: -1,
        a: 0, b: 0, cin: 0, sum: 0, adds: '',
        rd: 0, rdVal: 0, memAddr: -1, memVal: 0, memSize: 0, memWrite: false
      };
    }

    pressKey(code) {
      this.keys.push(code & 0xff);
    }

    /* ---------- 内存 ---------- */

    readByte(pa) {
      return this.mem[pa & 0xffff];
    }

    read(pa) {
      pa &= 0xfffe;
      if (this.devices && pa >= DEV.BASE) {
        if (pa === DEV.KEY) return this.keys.length ? this.keys.shift() : 0;
        if (pa === DEV.TIMER_PERIOD) return this.timerPeriod;
        return 0;
      }
      return this.mem[pa] | (this.mem[pa + 1] << 8);
    }

    writeByte(pa, v) {
      pa &= 0xffff;
      if (this.devices && pa >= DEV.BASE) return;
      this.mem[pa] = v;
    }

    write(pa, v) {
      pa &= 0xfffe;
      if (this.devices && pa >= DEV.BASE) {
        if (pa === DEV.TIMER_ACK) this.timerPending = false;
        if (pa === DEV.TIMER_PERIOD) { this.timerPeriod = v; this.timerCount = 0; }
        return;
      }
      this.mem[pa] = v & 255;
      this.mem[pa + 1] = v >>> 8;
    }

    /** 查页表。返回物理地址；不允许访问时返回 -1。 */
    translate(va, write) {
      if (!this.user) return va;
      const at = (this.sr.ptbr + (va >>> 12) * 2) & 0xfffe;
      const pte = this.mem[at] | (this.mem[at + 1] << 8);
      if (!(pte & PTE_VALID) || (write && !(pte & PTE_WRITE))) return -1;
      return (pte & 0xf000) | (va & 0x0fff);
    }

    /* ---------- 陷入与返回 ---------- */

    /** 中断、异常、系统调用都走这里：记下现场，切到内核态，跳到固定入口。 */
    trap(cause, tval, epc) {
      if (!this.user && cause >= CAUSE.PAGE) {
        // 内核自己出了错，没有人能再兜底
        this.halted = cause === CAUSE.PAGE ? '内核访问了非法地址' : '内核执行到了一条不存在的指令';
        return;
      }
      const s = this.sr;
      s.epc = epc;
      s.cause = cause;
      s.tval = tval;
      s.status = (this.user ? 1 : 0) | (this.ie ? 2 : 0);
      this.user = false;
      this.ie = false;
      const sp = this.r[7];
      this.r[7] = s.scratch;
      s.scratch = sp;
      this.pc = TRAP_VECTOR;
    }

    leaveTrap() {
      const s = this.sr;
      this.user = !!(s.status & 1);
      this.ie = !!(s.status & 2);
      this.pc = s.epc;
      const sp = this.r[7];
      this.r[7] = s.scratch;
      s.scratch = sp;
    }

    /* ---------- 一步 ---------- */

    step() {
      if (this.halted) return false;
      this.steps++;

      if (this.timerPeriod && this.timerEnabled && ++this.timerCount >= this.timerPeriod) {
        this.timerCount = 0;
        this.timerPending = true;
      }

      const L = this.last;
      L.trap = -1;
      L.memAddr = -1;
      L.memWrite = false;
      L.rd = 0;
      L.adds = '';

      const irq = this.timerPending ? CAUSE.TIMER : this.keys.length ? CAUSE.KEY : -1;
      if (irq >= 0) {
        this.waiting = false;
        if (this.ie) {
          L.pc = this.pc;
          L.user = this.user;
          L.trap = irq;
          this.trap(irq, 0, this.pc);
          if (this.onStep) this.onStep(this, L);
          return true;
        }
      }
      if (this.waiting) return true;

      const pc = this.pc;
      L.pc = pc;
      L.user = this.user;

      const at = this.translate(pc, false);
      if (at < 0) return this.fault(CAUSE.PAGE, pc, pc);

      const ir = this.read(at);
      L.ir = ir;
      this.execute(ir, pc);
      if (this.onStep) this.onStep(this, L);
      return !this.halted;
    }

    fault(cause, tval, pc) {
      this.last.trap = cause;
      this.trap(cause, tval, pc);
      if (this.onStep) this.onStep(this, this.last);
      return !this.halted;
    }

    /** 加法器。所有加减、算地址、比大小都从这一个地方过。 */
    add(a, b, cin, what) {
      const L = this.last;
      L.a = a;
      L.b = b;
      L.cin = cin;
      L.adds = what;
      return (L.sum = (a + b + cin) & 0xffff);
    }

    setReg(rd, v) {
      if (rd) this.r[rd] = v;
      this.last.rd = rd;
      this.last.rdVal = v & 0xffff;
    }

    execute(ir, pc) {
      const r = this.r;
      const L = this.last;
      const op = ir >>> 12;
      const rd = (ir >>> 9) & 7;
      const ra = (ir >>> 6) & 7;
      const rb = (ir >>> 3) & 7;
      const imm6 = sext(ir & 63, 6);
      let next = this.add(pc, 2, 0, 'pc');

      switch (op) {
        case OP.ALU: {
          const x = r[ra];
          const y = r[rb];
          let v;
          switch (ir & 7) {
            case 0: v = this.add(x, y, 0, 'add'); break;
            case 1: v = this.add(x, ~y & 0xffff, 1, 'sub'); break;
            case 2: v = x & y; break;
            case 3: v = x | y; break;
            case 4: v = x ^ y; break;
            case 5: v = y > 15 ? 0 : x << y; break;
            case 6: v = y > 15 ? 0 : x >>> y; break;
            default: this.add(x, ~y & 0xffff, 1, 'cmp'); v = x < y ? 1 : 0;
          }
          this.setReg(rd, v);
          break;
        }
        case OP.ADDI:
          this.setReg(rd, this.add(r[ra], imm6 & 0xffff, 0, 'add'));
          break;
        case OP.LD:
        case OP.LDB: {
          const va = this.add(r[ra], imm6 & 0xffff, 0, 'addr');
          const pa = this.translate(va, false);
          if (pa < 0) { L.trap = CAUSE.PAGE; this.trap(CAUSE.PAGE, va, pc); return; }
          const v = op === OP.LD ? this.read(pa) : this.readByte(pa);
          L.memAddr = pa; L.memVal = v; L.memSize = op === OP.LD ? 2 : 1;
          this.setReg(rd, v);
          break;
        }
        case OP.ST:
        case OP.STB: {
          const va = this.add(r[ra], imm6 & 0xffff, 0, 'addr');
          const pa = this.translate(va, true);
          if (pa < 0) { L.trap = CAUSE.PAGE; this.trap(CAUSE.PAGE, va, pc); return; }
          const v = op === OP.ST ? r[rd] : r[rd] & 255;
          if (op === OP.ST) this.write(pa, v); else this.writeByte(pa, v);
          L.memAddr = pa; L.memVal = v; L.memSize = op === OP.ST ? 2 : 1; L.memWrite = true;
          break;
        }
        case OP.LI:
          this.setReg(rd, ir & 256 ? ((ir & 255) << 8) | (r[rd] & 255) : ir & 255);
          break;
        case OP.BEQ:
        case OP.BNE:
        case OP.BLT: {
          const x = r[rd];
          const y = r[ra];
          this.add(x, ~y & 0xffff, 1, 'cmp');
          const take = op === OP.BEQ ? x === y : op === OP.BNE ? x !== y : x < y;
          if (take) next = (pc + 2 + imm6 * 2) & 0xffff;
          break;
        }
        case OP.JAL:
          this.setReg(rd, (pc + 2) & 0xffff);
          next = this.add((pc + 2) & 0xffff, (sext(ir & 511, 9) * 2) & 0xffff, 0, 'jump');
          break;
        case OP.JR: {
          const to = this.add(r[ra], imm6 & 0xffff, 0, 'jump');
          this.setReg(rd, (pc + 2) & 0xffff);
          next = to;
          break;
        }
        case OP.SYS:
          L.trap = CAUSE.SYSCALL;
          this.trap(CAUSE.SYSCALL, ir & 255, next);
          return;
        case OP.CSR:
        case OP.CTL:
          // 能改页表、能开关中断的指令，用户程序一概不许碰
          if (this.user || !this.privileged(op, ir, rd, ra)) {
            L.trap = CAUSE.ILLEGAL;
            this.trap(CAUSE.ILLEGAL, ir, pc);
            return;
          }
          if (op === OP.CTL && (ir & 7) === 0) return; // iret 自己设好了 pc
          break;
        default:
          L.trap = CAUSE.ILLEGAL;
          this.trap(CAUSE.ILLEGAL, ir, pc);
          return;
      }
      this.pc = next;
    }

    privileged(op, ir, rd, ra) {
      if (op === OP.CSR) {
        const name = SREG[(ir >>> 3) & 7];
        if (!name) return false;
        if (ir & 1) this.sr[name] = this.r[ra];
        else this.setReg(rd, this.sr[name]);
        return true;
      }
      switch (ir & 7) {
        case 0: this.leaveTrap(); return true;
        case 1: this.waiting = true; return true;
        case 2: this.halted = '程序执行完毕'; return true;
        default: return false;
      }
    }
  }

  const api = { Machine, decode, OP, ALU_FN, SREG, CAUSE, DEV, PTE_VALID, PTE_WRITE, TRAP_VECTOR };
  root.LC = Object.assign(root.LC || {}, api);
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
