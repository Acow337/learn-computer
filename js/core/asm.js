/* 汇编器与反汇编器：在人写的文字和处理器认的 16 位数之间来回翻译。 */
(function (root) {
  'use strict';

  const cpu = typeof module !== 'undefined' ? require('./cpu.js') : root.LC;
  const { OP, ALU_FN, SREG, decode } = cpu;

  const CTL = ['iret', 'wfi', 'halt'];
  const MEM = { ld: OP.LD, st: OP.ST, ldb: OP.LDB, stb: OP.STB };
  const BRANCH = { beq: OP.BEQ, bne: OP.BNE, blt: OP.BLT };

  /** 伪指令：一行写法对应一条或两条真指令。 */
  const SIZE = { la: 4 };

  function assemble(source, { origin = 0, symbols = {} } = {}) {
    const syms = Object.assign(Object.create(null), symbols);
    const items = [];
    let pc = origin;

    const fail = (line, msg) => {
      throw new Error(`第 ${line + 1} 行：${msg}`);
    };

    /* 第一遍：认出标号，算出每一行的地址 */
    source.split('\n').forEach((raw, line) => {
      const cut = raw.indexOf(';');
      const comment = cut < 0 ? '' : raw.slice(cut + 1).trim();
      let text = (cut < 0 ? raw : raw.slice(0, cut)).trim();

      let m;
      while ((m = /^([A-Za-z_]\w*):\s*/.exec(text))) {
        if (m[1] in syms) fail(line, `标号 ${m[1]} 重复了`);
        syms[m[1]] = pc;
        text = text.slice(m[0].length);
      }
      if (!text) return;

      const [, name, rest = ''] = /^(\S+)\s*(.*)$/.exec(text);
      const args = rest ? rest.split(',').map((s) => s.trim()) : [];

      if (name === '.org') { pc = evaluate(args[0], syms, line); return; }
      if (name === '.equ') { syms[args[0]] = evaluate(args[1], syms, line); return; }

      items.push({ line, pc, name, args, text, comment });
      if (name === '.word') pc += args.length * 2;
      else if (name === '.byte') pc += args.length;
      else if (name === '.space') pc += evaluate(args[0], syms, line);
      else pc += SIZE[name] || 2;
    });

    function evaluate(expr, table, line) {
      if (/^'.'$/.test(expr)) return expr.charCodeAt(1);
      const parts = String(expr).match(/[^+\-*\s]+|[+\-*]/g) || [];
      let value = 0;
      let op = '+';
      for (const p of parts) {
        if (p === '+' || p === '-' || p === '*') { op = p; continue; }
        let n;
        if (/^(0x[\da-f]+|0b[01]+|\d+)$/i.test(p)) n = Number(p);
        else if (p in table) n = table[p];
        else fail(line, `不认识 “${p}”`);
        value = op === '+' ? value + n : op === '-' ? value - n : value * n;
      }
      return value;
    }

    /* 第二遍：翻译成数 */
    const bytes = new Map();
    const lines = new Map(); // 地址 → 这条指令的原文和注释

    for (const it of items) {
      const { line, name, args } = it;
      const val = (s) => evaluate(s, syms, line);
      const reg = (s) => {
        const m = /^r([0-7])$/.exec(s || '');
        if (!m) fail(line, `这里应该是寄存器，写的却是 “${s}”`);
        return Number(m[1]);
      };
      const small = (v, bits, what) => {
        const lim = 1 << (bits - 1);
        if (v < -lim || v >= lim) fail(line, `${what} ${v} 放不进 ${bits} 位`);
        return v & ((1 << bits) - 1);
      };
      const mem = (s) => {
        const m = /^\[\s*(r[0-7])\s*(.*)\]$/.exec(s || '');
        if (!m) fail(line, `内存地址要写成 [r1+4] 这样`);
        return (reg(m[1]) << 6) | small(m[2] ? val(m[2]) : 0, 6, '偏移');
      };

      let at = it.pc;
      const word = (v) => {
        bytes.set(at, v & 255);
        bytes.set(at + 1, (v >>> 8) & 255);
        at += 2;
      };
      const emit = (v) => {
        lines.set(at, { text: it.text, comment: it.comment });
        word(v);
      };
      const far = (label, bits) => {
        const d = val(label) - (it.pc + 2);
        if (d & 1) fail(line, '跳转目标没有对齐');
        return small(d >> 1, bits, '跳转距离');
      };

      if (name === '.word') { args.forEach((a) => word(val(a))); continue; }
      if (name === '.byte') { args.forEach((a) => bytes.set(at++, val(a) & 255)); continue; }
      if (name === '.space') { for (let i = val(args[0]); i > 0; i--) bytes.set(at++, 0); continue; }

      const [x, y, z] = args;
      if (ALU_FN.includes(name)) {
        emit((reg(x) << 9) | (reg(y) << 6) | (reg(z) << 3) | ALU_FN.indexOf(name));
      } else if (name === 'addi') {
        emit((OP.ADDI << 12) | (reg(x) << 9) | (reg(y) << 6) | small(val(z), 6, '常数'));
      } else if (name in MEM) {
        emit((MEM[name] << 12) | (reg(x) << 9) | mem(y));
      } else if (name === 'li' || name === 'lih') {
        const v = val(y);
        if (v < 0 || v > 255) fail(line, `${v} 放不进 8 位`);
        emit((OP.LI << 12) | (reg(x) << 9) | (name === 'lih' ? 256 : 0) | v);
      } else if (name === 'la') {
        const v = val(y) & 0xffff;
        emit((OP.LI << 12) | (reg(x) << 9) | (v & 255));
        emit((OP.LI << 12) | (reg(x) << 9) | 256 | (v >>> 8));
      } else if (name in BRANCH) {
        emit((BRANCH[name] << 12) | (reg(x) << 9) | (reg(y) << 6) | far(z, 6));
      } else if (name === 'jal') {
        emit((OP.JAL << 12) | (reg(x) << 9) | far(y, 9));
      } else if (name === 'jmp') {
        emit((OP.JAL << 12) | far(x, 9));
      } else if (name === 'call') {
        emit((OP.JAL << 12) | (6 << 9) | far(x, 9));
      } else if (name === 'jr') {
        // jr r1、jr r1+4、jr r6, r1+4（r6 记下回程地址）
        const [link, to] = args.length > 1 ? [reg(x), y] : [0, x];
        const m = /^(r[0-7])\s*([+-].*)?$/.exec(to || '');
        if (!m) fail(line, `跳转地址要写成 r1 或 r1+4 这样`);
        emit((OP.JR << 12) | (link << 9) | (reg(m[1]) << 6) | small(m[2] ? val(m[2]) : 0, 6, '偏移'));
      } else if (name === 'ret') {
        emit((OP.JR << 12) | (6 << 6));
      } else if (name === 'mov') {
        emit((OP.ADDI << 12) | (reg(x) << 9) | (reg(y) << 6));
      } else if (name === 'nop') {
        emit(0);
      } else if (name === 'sys') {
        emit((OP.SYS << 12) | (val(x) & 255));
      } else if (name === 'mfs') {
        emit((OP.CSR << 12) | (reg(x) << 9) | (sreg(y, line) << 3));
      } else if (name === 'mts') {
        emit((OP.CSR << 12) | (reg(y) << 6) | (sreg(x, line) << 3) | 1);
      } else if (CTL.includes(name)) {
        emit((OP.CTL << 12) | CTL.indexOf(name));
      } else {
        fail(line, `没有 “${name}” 这条指令`);
      }
    }

    function sreg(s, line) {
      const i = SREG.indexOf(s);
      if (i < 0) fail(line, `没有 “${s}” 这个特殊寄存器`);
      return i;
    }

    return { bytes, lines, symbols: syms };
  }

  /** 把汇编结果写进一段内存；base 用来把虚拟地址搬到物理地址。 */
  function load(mem, program, base = 0) {
    for (const [addr, b] of program.bytes) mem[(addr + base) & 0xffff] = b;
  }

  const hex = (v, n = 4) => (v >>> 0).toString(16).toUpperCase().padStart(n, '0');
  const signed = (v) => (v < 0 ? `-${-v}` : `+${v}`);

  /** 反汇编：数 → 助记符。 */
  function disasm(ir, pc = 0) {
    const d = decode(ir);
    const r = (n) => `r${n}`;
    const at = `[${r(d.ra)}${d.imm6 ? signed(d.imm6) : ''}]`;
    const to = (off) => `0x${hex((pc + 2 + off * 2) & 0xffff)}`;
    switch (d.op) {
      case OP.ALU:
        if (ir === 0) return 'nop';
        return `${ALU_FN[d.fn]} ${r(d.rd)}, ${r(d.ra)}, ${r(d.rb)}`;
      case OP.ADDI:
        return d.imm6 ? `addi ${r(d.rd)}, ${r(d.ra)}, ${d.imm6}` : `mov ${r(d.rd)}, ${r(d.ra)}`;
      case OP.LD: return `ld ${r(d.rd)}, ${at}`;
      case OP.ST: return `st ${r(d.rd)}, ${at}`;
      case OP.LDB: return `ldb ${r(d.rd)}, ${at}`;
      case OP.STB: return `stb ${r(d.rd)}, ${at}`;
      case OP.LI: return `${d.high ? 'lih' : 'li'} ${r(d.rd)}, ${d.high ? `0x${hex(d.imm8, 2)}` : d.imm8}`;
      case OP.BEQ: return `beq ${r(d.rd)}, ${r(d.ra)}, ${to(d.imm6)}`;
      case OP.BNE: return `bne ${r(d.rd)}, ${r(d.ra)}, ${to(d.imm6)}`;
      case OP.BLT: return `blt ${r(d.rd)}, ${r(d.ra)}, ${to(d.imm6)}`;
      case OP.JAL: return d.rd ? `jal ${r(d.rd)}, ${to(d.off9)}` : `jmp ${to(d.off9)}`;
      case OP.JR:
        if (d.ra === 6 && !d.rd && !d.imm6) return 'ret';
        return `jr ${d.rd ? `${r(d.rd)}, ` : ''}${r(d.ra)}${d.imm6 ? signed(d.imm6) : ''}`;
      case OP.SYS: return `sys ${d.imm8}`;
      case OP.CSR: {
        const s = SREG[d.rb];
        if (!s) return '？？？';
        return ir & 1 ? `mts ${s}, ${r(d.ra)}` : `mfs ${r(d.rd)}, ${s}`;
      }
      case OP.CTL: return CTL[d.fn] || '？？？';
      default: return '？？？';
    }
  }

  /** 用一句中文说清这条指令在干什么。 */
  function explain(ir, pc = 0) {
    const d = decode(ir);
    const r = (n) => (n ? `r${n}` : '0');
    const at = d.imm6 ? `${r(d.ra)}${signed(d.imm6)}` : r(d.ra);
    const to = (off) => `0x${hex((pc + 2 + off * 2) & 0xffff)}`;
    const cond = { [OP.BEQ]: '相等', [OP.BNE]: '不相等', [OP.BLT]: '前者更小' };
    const link = d.rd ? `把回来的地址记在 r${d.rd}，` : '';
    if (ir === 0) return '什么也不做';
    const result = d.op === OP.ALU || d.op === OP.ADDI || d.op === OP.LI || (d.op === OP.CSR && !(ir & 1) && SREG[d.rb]);
    if (result && !d.rd) return '算完要放进 r0，可 r0 永远是 0，等于什么也没做';
    switch (d.op) {
      case OP.ALU: {
        const sign = ['+', '−', '与', '或', '异或', '左移', '右移'][d.fn];
        if (d.fn === 7) return `r${d.rd} = ${r(d.ra)} 比 ${r(d.rb)} 小吗`;
        return `r${d.rd} = ${r(d.ra)} ${sign} ${r(d.rb)}`;
      }
      case OP.ADDI:
        if (!d.imm6) return `r${d.rd} = ${r(d.ra)}`;
        return `r${d.rd} = ${r(d.ra)} ${d.imm6 < 0 ? '−' : '+'} ${Math.abs(d.imm6)}`;
      case OP.LD: return `从内存地址 ${at} 读两个字节${d.rd ? `到 r${d.rd}` : '，读完就扔'}`;
      case OP.LDB: return `从内存地址 ${at} 读一个字节${d.rd ? `到 r${d.rd}` : '，读完就扔'}`;
      case OP.ST: return `把 ${r(d.rd)} 写到内存地址 ${at}`;
      case OP.STB: return `把 ${r(d.rd)} 的低 8 位写到内存地址 ${at}`;
      case OP.LI: return d.high ? `r${d.rd} 的高 8 位 = 0x${hex(d.imm8, 2)}` : `r${d.rd} = ${d.imm8}`;
      case OP.BEQ:
      case OP.BNE:
      case OP.BLT:
        return `比较 ${r(d.rd)} 和 ${r(d.ra)}，${cond[d.op]}就跳到 ${to(d.imm6)}`;
      case OP.JAL: return `${link}跳到 ${to(d.off9)}`;
      case OP.JR:
        return link + (d.ra && !d.imm6 ? `跳到 r${d.ra} 里存的地址` : `跳到地址 ${at}`);
      case OP.SYS: return `请内核办 ${d.imm8} 号事`;
      case OP.CSR: {
        const s = SREG[d.rb];
        if (!s) return '处理器不认识这个数';
        return ir & 1 ? `特殊寄存器 ${s} = ${r(d.ra)}` : `r${d.rd} = 特殊寄存器 ${s}`;
      }
      case OP.CTL: return ['离开内核，回到被打断的地方', '没事可做，睡到下一次中断', '停机'][d.fn] || '处理器不认识这个数';
      default: return '处理器不认识这个数';
    }
  }

  /** 16 位里哪几位管什么。给界面画 “拆开一条指令” 用。 */
  function fields(ir) {
    const d = decode(ir);
    const f = (hi, lo, label, text) => ({ hi, lo, label, text: String(text) });
    const op = (t) => f(15, 12, '做什么', t);
    const r = (n) => `r${n}`;
    const n = (v) => (v > 0 ? `+${v}` : String(v).replace('-', '−'));
    const jump = (v) => (v < 0 ? `往回 ${-v} 条` : `往后 ${v} 条`);
    switch (d.op) {
      case OP.ALU:
        return [op('两数运算'), f(11, 9, '结果放进', r(d.rd)), f(8, 6, '第一个数', r(d.ra)), f(5, 3, '第二个数', r(d.rb)),
          f(2, 0, '哪种运算', ['加', '减', '与', '或', '异或', '左移', '右移', '比小'][d.fn])];
      case OP.ADDI:
        return [op('加常数'), f(11, 9, '结果放进', r(d.rd)), f(8, 6, '哪个数', r(d.ra)), f(5, 0, '加多少', n(d.imm6))];
      case OP.LD:
      case OP.LDB:
        return [op(d.op === OP.LD ? '读两字节' : '读一字节'), f(11, 9, '读到', r(d.rd)), f(8, 6, '地址在', r(d.ra)), f(5, 0, '再往后', n(d.imm6))];
      case OP.ST:
      case OP.STB:
        return [op(d.op === OP.ST ? '写两字节' : '写一字节'), f(11, 9, '写什么', r(d.rd)), f(8, 6, '地址在', r(d.ra)), f(5, 0, '再往后', n(d.imm6))];
      case OP.LI:
        return [op('装常数'), f(11, 9, '放进', r(d.rd)), f(8, 8, '哪一半', d.high ? '高位' : '低位'), f(7, 0, '数值', d.imm8)];
      case OP.BEQ:
      case OP.BNE:
      case OP.BLT:
        return [op({ [OP.BEQ]: '相等就跳', [OP.BNE]: '不等就跳', [OP.BLT]: '更小就跳' }[d.op]),
          f(11, 9, '比较', r(d.rd)), f(8, 6, '和', r(d.ra)), f(5, 0, '跳多远', jump(d.imm6))];
      case OP.JAL:
        return [op('跳转'), f(11, 9, '回程地址', d.rd ? r(d.rd) : '不记'), f(8, 0, '跳多远', jump(d.off9))];
      case OP.JR:
        return [op('跳到地址'), f(11, 9, '回程地址', d.rd ? r(d.rd) : '不记'), f(8, 6, '地址在', r(d.ra)), f(5, 0, '再往后', n(d.imm6))];
      case OP.SYS:
        return [op('叫内核'), f(11, 8, '没用上', '–'), f(7, 0, '办几号事', d.imm8)];
      case OP.CSR:
        return [op('特殊寄存器'), f(11, 9, '放进', ir & 1 ? '–' : r(d.rd)), f(8, 6, '取自', ir & 1 ? r(d.ra) : '–'),
          f(5, 3, '哪一个', SREG[d.rb] || '？'), f(2, 0, '方向', ir & 1 ? '写' : '读')];
      case OP.CTL:
        return [op('控制'), f(11, 3, '没用上', '–'), f(2, 0, '哪一种', ['离开内核', '睡觉', '停机'][d.fn] || '？')];
      default:
        return [op('不认识'), f(11, 0, '', '')];
    }
  }

  const api = { assemble, load, disasm, explain, fields, hex };
  root.LC = Object.assign(root.LC || {}, api);
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
