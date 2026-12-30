/* 首页：敲一个键，把这一次按键从屏幕上的字一路拆到一个晶体管。
 *
 * 每一层都从同一份记录（KeyTrace）里取数，上一层选中了什么，下一层就放大什么。
 */
(function () {
  'use strict';
  const { $, $$, h, fmt, bit, setBit, btn, hex, disasm, explain, fields } = LC;
  const { Stage, KeyTrace, Adder, Schematic, transistor, drawFullAdder, drawNand, CAUSE, KSYM, SCREEN, FONT } = LC;

  const state = { trace: null, byReader: false, row: 4, step: 0, col: 4, gate: 'n1', tr: '下', control: 1 };
  const adder = new Adder(16);
  let recording = null;
  let mark = null;

  /* ================= 小电脑 ================= */

  const stage = new Stage($('#stage'), {
    onkey(code) {
      if (code <= 32 || code >= 127) return; // 空格和回车没有形状可看
      byReader = true;
      startTrace(code, true);
    },
    onframe() {
      if (recording && recording.done) finishTrace();
      else if (recording && stage.speed < 1) {
        prompt.textContent = `处理器正在处理这次按键，已经执行 ${fmt(recording.steps.length)} 条指令。`;
      }
    }
  });
  const machine = stage.machine;
  const prompt = $('#prompt');
  let byReader = false;

  if (matchMedia('(pointer: coarse)').matches) prompt.textContent = '点一下屏幕，敲一个键试试。';

  $('#controls').append(
    stage.speedControl(),
    btn('断电重启', () => {
      recording = null;
      machine.onStep = null;
      machine.powerOn();
      mark.hidden = true;
      layout();
    })
  );

  mark = h('div', { class: 'mark', hidden: true });
  stage.box.append(mark);

  function startTrace(code, mine) {
    if (recording || machine.keys.length || machine.typedAhead) return; // 上一个字还在路上
    const t = new KeyTrace(code);
    t.mine = mine;
    t.begin(machine);
    recording = t;
    machine.onStep = (m, L) => t.record(m, L);
    // 屏幕滚出视野时机器是停着的，直接替它把这一段跑完
    const box = stage.box.getBoundingClientRect();
    if (box.bottom < 0 || box.top > innerHeight) {
      queueMicrotask(() => {
        for (let i = 0; i < 200000 && !t.done; i++) machine.step();
        stage.paint();
        if (t.done) finishTrace();
      });
    }
  }

  function finishTrace() {
    const t = recording;
    recording = null;
    machine.onStep = null;
    // 点亮的 8 行必须正好是这个字的字形，不然就是记串了，丢掉
    if (t.rows.length !== 8 || t.rows.some((i, r) => t.steps[i].memVal !== FONT[(t.code - 32) * 8 + r])) return;
    state.trace = t;
    if (t.mine) prompt.textContent = '再敲几个。往下看这个字是怎么亮起来的。';

    // 默认挑下半截有点亮的一行：往下数 4 行以上，地址加起来才有进位
    const lit = (r) => t.steps[t.rows[r]].memVal !== 0;
    state.row = [4, 5, 6, 7, 3, 2, 1, 0].find(lit) ?? 4;
    state.step = t.rows[state.row] - 1;

    const at = t.steps[t.rows[0]].memAddr - SCREEN.ADDR;
    Object.assign(mark.style, {
      left: `${((at % SCREEN.STRIDE) * 800) / SCREEN.W}%`,
      top: `${(Math.floor(at / SCREEN.STRIDE) * 100) / SCREEN.H}%`,
      width: `${800 / SCREEN.W}%`,
      height: `${800 / SCREEN.H}%`
    });
    mark.hidden = false;

    const ch = String.fromCharCode(t.code);
    $$('[data-char]').forEach((el) => { el.textContent = ch; });
    $('#count-who').textContent = t.mine
      ? `从你按下 ${ch}，到它亮起来，处理器执行了`
      : `刚才替你敲了一个 ${ch}。从按下到它亮起来，处理器执行了`;
    $('#count').textContent = fmt(t.steps.length);
    $('#flips').textContent = fmt(t.flips);
    drawPixels();
    drawStream();
    chooseColumn();
    renderFromStep();
  }

  // 没人敲键时，先自己敲两个，让下面有东西可看
  setTimeout(() => {
    if (byReader || state.trace) return;
    machine.pressKey(79); // O
    const k = setInterval(() => {
      if (byReader || recording) { clearInterval(k); return; }
      if (machine.keys.length || machine.typedAhead || machine.pcb('A').state !== 2) return; // O 还没写完
      clearInterval(k);
      startTrace(75, false); // K
      machine.pressKey(75);
    }, 350);
  }, 600);

  /* ================= 一个字，64 个点 ================= */

  function drawPixels() {
    const t = state.trace;
    $('#pixels').replaceChildren(...t.rows.map((i, r) => {
      const st = t.steps[i];
      return h('button', {
        type: 'button', 'aria-label': `第 ${r + 1} 行`, onclick: () => pickStep(t.rows[r] - 1)
      },
        Array.from({ length: 8 }, (_, x) => h('i', { class: st.memVal & (128 >> x) ? 'on' : null })),
        h('span', { class: 'where' }, `0x${hex(st.memAddr)}`, h('small', {}, `存着 0x${hex(st.memVal, 2)}`)));
    }));
  }

  /* ================= 一长串指令 ================= */

  let here = null;
  let scrubber = null;

  function drawStream() {
    const t = state.trace;
    const n = t.steps.length;
    const at = (i) => `${(i * 100) / n}%`;
    here = h('i', { class: 'here' });
    scrubber = h('input', {
      type: 'range', min: 0, max: n - 1, value: state.step, 'aria-label': '第几条指令',
      oninput: () => pickStep(Number(scrubber.value))
    });
    $('#scrub').replaceChildren(
      h('div', { class: 'stream' },
        t.episodes.map((e) => h('i', { class: `own-${e.owner}`, style: { left: at(e.from), width: at(e.count) } })),
        t.rows.map((i) => h('i', { class: 'lit', style: { left: at(i + 0.5) } })),
        here),
      scrubber);
    $('#episodes').replaceChildren(...t.episodes.map((e) => h('button', {
      type: 'button', onclick: () => pickStep(e.kind === 'show' ? t.rows[state.row ?? 4] - 1 : e.from)
    }, h('i', { class: `own-${e.owner}` }), h('span', {}, e.title), h('b', {}, `${fmt(e.count)} 条`))));
    $('#stepper').replaceChildren(
      btn('上一条', () => pickStep(state.step - 1)),
      btn('下一条', () => pickStep(state.step + 1)));
  }

  function line(st) {
    if (st.trap === CAUSE.TIMER || st.trap === CAUSE.KEY) {
      return ['', '（中断）', st.trap === CAUSE.KEY ? '键盘来了信号，处理器停下手里的事，跳进内核' : '定时器响了，处理器停下手里的事，跳进内核'];
    }
    return [`0x${hex(st.pc)}`, disasm(st.ir, st.pc), (st.source && st.source.comment) || explain(st.ir, st.pc)];
  }

  function drawListing() {
    const t = state.trace;
    const from = Math.max(0, Math.min(state.step - 3, t.steps.length - 7));
    $('#listing').replaceChildren(...t.steps.slice(from, from + 7).map((st) =>
      h('div', { class: st.i === state.step ? 'now' : null }, line(st).map((x) => h('span', {}, x)))));
    here.style.left = `${((state.step + 0.5) * 100) / t.steps.length}%`;
    scrubber.value = state.step;
    scrubber.setAttribute('aria-valuetext', `第 ${state.step + 1} 条：${line(t.steps[state.step])[2]}`);
    $$('#episodes button').forEach((b, i) => {
      b.setAttribute('aria-current', t.episodes[i] === t.steps[state.step].episode);
    });
  }

  function pickStep(i) {
    const t = state.trace;
    state.step = Math.max(0, Math.min(t.steps.length - 1, i));
    const row = t.rows.findIndex((r) => r === state.step || r - 1 === state.step);
    state.row = row < 0 ? null : row;
    chooseColumn();
    renderFromStep();
  }

  /* ================= 一条指令 ================= */

  function drawInstruction() {
    const st = state.trace.steps[state.step];
    const isIrq = st.trap === CAUSE.TIMER || st.trap === CAUSE.KEY;
    $('#fields').replaceChildren(...(isIrq ? [] : fields(st.ir).map((f) => {
      const cells = [];
      for (let b = f.hi; b >= f.lo; b--) cells.push(bit((st.ir >> b) & 1));
      return h('div', { class: 'field' }, h('div', {}, cells), h('dt', {}, f.label), h('dd', {}, f.text));
    })));
    $('#meaning').textContent = isIrq
      ? '这一拍没有执行指令。处理器发现有中断，自己记下执行到了哪里，跳进内核。'
      : explain(st.ir, st.pc).replace(/。?$/, '。');
    $('#regs').replaceChildren(...[...st.after].map((v, r) => {
      const was = st.before[r];
      return h('div', { class: v !== was ? 'new' : null },
        h('small', {}, `r${r}`), hex(v), v !== was && h('small', {}, `原来 ${hex(was)}`));
    }));
  }

  /* ================= 16 位加法 ================= */

  const WHY = {
    pc: '这条指令本身不用加法器。可是每执行一条，处理器都要把当前地址加 2，才知道下一条在哪：',
    add: '这条指令要算的就是一次加法：',
    addr: '读写内存之前，要先把地址算出来：',
    jump: '往别处跳，也要先算出跳到哪里：',
    sub: '减法用的也是加法器：把减数的每一位反过来，再多加 1：',
    cmp: '比大小就是减一下看看，减法又是把减数的每一位反过来再加 1：'
  };

  const cols = [];
  const side = {};
  (function buildSum() {
    side.a = h('span'); side.b = h('span'); side.s = h('span');
    for (let i = 15; i >= 0; i--) {
      const c = { carry: bit(0, { class: 'carry' }), a: bit(0), b: bit(0), out: bit(0, { class: 'out' }) };
      c.el = h('button', { type: 'button', 'aria-label': `第 ${i} 位`, onclick: () => { state.col = i; state.gate = null; renderFromColumn(); } },
        c.carry, c.a, c.b, c.out);
      cols[i] = c;
    }
    $('#sum').append(
      h('div', { class: 'side' }, h('span', { class: 'soft' }, '进位'), side.a, side.b, side.s),
      h('div', { class: 'cols' }, [...cols].reverse().map((c) => c.el)));
  })();

  const v = () => adder.circuit.v;

  function drawAdder() {
    const st = state.trace.steps[state.step];
    adder.set(st.a, st.b, st.cin);
    adder.settle();
    const onRow = state.row !== null && st.adds === 'add' && !st.user && st.pc === KSYM.rowaddr;
    $('#adder-why').textContent = onRow
      ? '这 8 个像素存在内存的哪里，要先算出来：这个字左上角的地址，加上往下数了几行。屏幕每行占 16 个字节。'
      : WHY[st.adds] || '这一拍没有做加法，加法器还停在上一次的结果上：';
    side.a.textContent = hex(st.a);
    side.b.textContent = hex(st.b);
    side.s.textContent = hex(adder.out);
    adder.cells.forEach((c, i) => {
      setBit(cols[i].carry, v()[c.cin]);
      setBit(cols[i].a, v()[c.a]);
      setBit(cols[i].b, v()[c.b]);
      setBit(cols[i].out, v()[c.sum]);
    });
    $('#sum-text').textContent = `0x${hex(st.a)} + 0x${hex(st.b)}${st.cin ? ' + 1' : ''} = 0x${hex(adder.out)}`;
  }

  /** 默认放大一位有戏的：最好两个数都是 1，或者有进位进来 */
  function chooseColumn() {
    const st = state.trace.steps[state.step];
    adder.set(st.a, st.b, st.cin);
    adder.settle();
    const score = (i) => {
      const c = adder.cells[i];
      return v()[c.a] + v()[c.b] * 2 + v()[c.cin] * 2;
    };
    let best = 0;
    for (let i = 1; i < 16; i++) if (score(i) > score(best)) best = i;
    state.col = best;
    state.gate = null;
  }

  /* ================= 一位加法 → 一个门 → 一个开关 ================= */

  const cellView = drawFullAdder($('#cell'), { onpick: (g) => { state.gate = g; state.tr = null; renderFromGate(); } });
  const nandView = drawNand($('#nand'), { onpick: (t) => { state.tr = t; state.control = null; renderBottom(); } });

  function cellLevels() {
    const w = adder.cells[state.col].wires;
    return Object.fromEntries(Object.entries(w).map(([k, i]) => [k, v()[i]]));
  }

  function drawCell() {
    const L = cellLevels();
    const total = L.a + L.b + L.cin;
    if (!state.gate) {
      const g = adder.cells[state.col].first;
      const ins = (k) => v()[adder.circuit.gates[g + k].a] + v()[adder.circuit.gates[g + k].b];
      state.gate = cellView.order[[0, 4, 7, 1, 2].find((k) => ins(k) === 2) ?? 0];
      state.tr = null;
    }
    $('#cell-text').textContent = `这是第 ${state.col} 位：${L.a} 加 ${L.b}，再加右边传来的进位 ${L.cin}，得 ${total}。`
      + `写成二进制是 ${total.toString(2).padStart(2, '0')}，所以这一位写 ${L.sum}，向左${L.cout ? '进 1' : '不进位'}。`;
    cellView.show(L, state.gate);
  }

  function gateInputs() {
    const k = cellView.order.indexOf(state.gate);
    const g = adder.circuit.gates[adder.cells[state.col].first + k];
    return [v()[g.a], v()[g.b]];
  }

  function drawGate() {
    const [a, b] = gateInputs();
    if (!state.tr) { state.tr = a ? '中' : '下'; state.control = null; }
    const k = cellView.order.indexOf(state.gate) + 1;
    $('#nand-text').textContent = a && b
      ? `你选的是 ${k} 号门。它的两个输入都是 1，下面两个开关都接通，输出就连到了地，是 0。`
      : `你选的是 ${k} 号门。它的输入是 ${a} 和 ${b}，下面断着，上面${a ? '右边那个' : b ? '左边那个' : '两个'}接通，输出连到电源，是 1。`;
    nandView.show(a, b, state.tr);
  }

  const big = (function () {
    const svg = $('#switch');
    const c = new Schematic(svg, 460, 300);
    c.net('wire', ['M250 20V66', 'M250 174V280'], []);
    c.net('ctl', ['M90 120H214']);
    const g = LC.s('g', { transform: 'translate(250 120) scale(1.6) translate(-250 -120)' });
    const t = {};
    for (const kind of ['n', 'p']) t[kind] = transistor({ parts: g }, { x: 250, y: 120, side: -1, kind, name: '' });
    c.parts.append(g);
    const lamp = c.lamp(68, 120, 24);
    c.text(68, 76, '控制端', { 'text-anchor': 'middle' });
    return {
      show(kind, control) {
        const closed = kind === 'p' ? !control : !!control;
        [...g.children].forEach((el, i) => { el.style.display = (i === 0) === (kind === 'n') ? '' : 'none'; });
        t[kind].show(closed, 0, false);
        c.light({ ctl: control, wire: 0 });
        lamp.show(control);
        return closed;
      }
    };
  })();

  function renderBottom() {
    const [a, b] = gateInputs();
    const input = state.tr === '左上' || state.tr === '中' ? a : b;
    if (state.control === null) state.control = input;
    const kind = state.tr === '左上' || state.tr === '右上' ? 'p' : 'n';
    const closed = big.show(kind, state.control);
    $('#bottom').classList.toggle('on', !!state.control);
    $('#bottom-state').textContent = closed ? '通' : '断';
    $('#bottom-text').textContent = (kind === 'p' ? '这种开关脾气相反：' : '这是一个晶体管：')
      + `控制端是 ${state.control}，上下两头就${closed ? '接通' : '断开'}。`
      + '这条横幅的底色，就是控制端上的那一位。';
    nandView.show(a, b, state.tr);
    layout();
  }
  $('#bottom-flip').addEventListener('click', () => { state.control = state.control ? 0 : 1; renderBottom(); });

  /* ================= 一层牵着一层 ================= */

  function renderFromStep() {
    $$('#pixels button').forEach((b, r) => b.setAttribute('aria-pressed', r === state.row));
    $('#stream-no').textContent = fmt(state.trace.rows[state.row ?? 4]);
    drawListing();
    drawInstruction();
    drawAdder();
    renderFromColumn();
  }
  function renderFromColumn() {
    cols.forEach((c, i) => c.el.setAttribute('aria-pressed', i === state.col));
    drawCell();
    renderFromGate();
  }
  function renderFromGate() {
    drawCell();
    drawGate();
    renderBottom();
  }

  /* 光束：从选中的东西，照到下一层的整块面板 */
  const beams = $('#beams');
  const heroBeam = LC.s('svg', { class: 'beams', 'aria-hidden': 'true' });
  $('.hero').prepend(heroBeam);

  const links = [
    [() => $('#pixels [aria-pressed="true"]') || $('#f-pixel .panel'), () => here],
    [() => $('#listing .now'), () => $('#f-instr .panel')],
    [() => $('#fields'), () => $('#f-adder .panel')],
    [() => cols[state.col].el, () => $('#f-cell .panel')],
    [() => $('#cell .gate.picked'), () => $('#f-nand .panel')],
    [() => $('#nand .tr.picked .hit'), () => $('#bottom')]
  ];

  function layout() {
    if (!state.trace) return;
    const box = beams.getBoundingClientRect();
    const quad = (p, q, o, y0 = p.bottom) => {
      // 从 p 的下沿到 q 的上沿；y0 之上的部分裁掉
      const f = (y0 - p.bottom) / (q.top - p.bottom || 1);
      const l = p.left + (q.left - p.left) * f;
      const r = p.right + (q.right - p.right) * f;
      const x = (n) => (n - o.left).toFixed(1);
      const y = (n) => (n - o.top).toFixed(1);
      return `M${x(l)} ${y(y0)}L${x(r)} ${y(y0)}L${x(q.right)} ${y(q.top)}L${x(q.left)} ${y(q.top)}Z`;
    };
    const rect = (el) => el.getBoundingClientRect();
    const ds = [];

    const hero = rect($('.hero'));
    const first = rect($('#f-pixel .panel'));
    if (!mark.hidden) {
      const m = rect(mark);
      ds.push(quad(m, first, box, hero.bottom));
      const hb = rect(heroBeam);
      heroBeam.replaceChildren(LC.s('path', { d: quad(m, first, hb) }));
    } else {
      heroBeam.replaceChildren();
    }
    for (const [from, to] of links) {
      const p = from();
      const q = to();
      if (p && q) ds.push(quad(rect(p), rect(q), box));
    }
    beams.replaceChildren(...ds.map((d) => LC.s('path', { d })));
  }
  new ResizeObserver(layout).observe($('#descent'));
  window.addEventListener('resize', layout);

  /* ================= 十章目录 ================= */

  $('#toc').append(...LC.CHAPTERS.map((c, i) => h('a', { href: `chapters/${c.file}` },
    h('span', {}, String(i + 1)), h('b', {}, c.name), h('span', {}, c.ask))));
})();
