/* 量一量读者自己的电脑。所有测量都在本机完成，不联网。
 *
 * 要量到单条指令的快慢，JavaScript 太粗，所以这里手工拼出一个很小的
 * WebAssembly 模块，浏览器会把它几乎一一对应地翻译成处理器的指令。
 */
(function (root) {
  'use strict';

  const PAGE = 65536;

  /* ---------- 拼模块 ---------- */

  const uleb = (n) => {
    const out = [];
    do { let b = n & 127; n >>>= 7; if (n) b |= 128; out.push(b); } while (n);
    return out;
  };
  const vec = (items) => [...uleb(items.length), ...items.flat()];
  const section = (id, body) => [id, ...uleb(body.length), ...body];
  const str = (s) => vec([...s].map((c) => c.charCodeAt(0)));

  const I32 = 0x7f;
  const F32 = 0x7d;
  const get = (i) => [0x20, i];
  const set = (i) => [0x21, i];
  const LOAD = [0x28, 2, 0];
  const repeat = (n, code) => Array.from({ length: n }, () => code).flat();
  /** 循环体执行 local[0] 次 */
  const loop = (body) => [0x03, 0x40, ...body, ...get(0), 0x41, 1, 0x6b, 0x22, 0, 0x0d, 0, 0x0b];

  const CHAIN_OPS = 128;
  const CHASE_OPS = 32;

  function buildModule() {
    const funcs = [
      // chain(n, x, y, z)：每一步都要等上一步的结果，处理器没法同时做几步
      { type: 0, name: 'chain', code: [...loop(repeat(CHAIN_OPS / 2, [...get(1), ...get(2), 0x6a, ...get(3), 0x73, ...set(1)])), ...get(1)] },
      // chase(n, p)：每次读出来的数，就是下一次要读的地址
      { type: 1, name: 'chase', code: [...loop(repeat(CHASE_OPS, [...get(1), ...LOAD, ...set(1)])), ...get(1)] },
      // peek(p)：读一个地址。越界时由处理器的页表拦下
      { type: 2, name: 'peek', code: [...get(0), ...LOAD] },
      // stop()：同样抛出一个错误，但不碰内存。拿来做对照
      { type: 3, name: 'stop', code: [0x00] },
      // add(a, b)：正好一条 32 位加法指令
      { type: 1, name: 'add', code: [...get(0), ...get(1), 0x6a] },
      // nan(a, b)：a 减 b，把结果的 32 位原样拿出来
      { type: 4, name: 'nan', code: [...get(0), ...get(1), 0x93, 0xbc] }
    ];
    const sig = (n) => [0x60, ...vec(Array(n).fill([I32])), 1, I32];
    return new Uint8Array([
      0, 0x61, 0x73, 0x6d, 1, 0, 0, 0,
      ...section(1, vec([sig(4), sig(2), sig(1), sig(0), [0x60, 2, F32, F32, 1, I32]])),
      ...section(3, vec(funcs.map((f) => [f.type]))),
      ...section(5, [1, 0x00, 1]),
      ...section(7, vec([
        ...funcs.map((f, i) => [...str(f.name), 0x00, i]),
        [...str('memory'), 0x02, 0]
      ])),
      ...section(10, vec(funcs.map((f) => {
        const body = [0, ...f.code, 0x0b];
        return [...uleb(body.length), ...body];
      })))
    ]);
  }

  let ready = null;
  const instance = () => (ready ||= WebAssembly.instantiate(buildModule()).then((r) => r.instance.exports));

  const now = () => performance.now();
  const breathe = (ms = 0) => new Promise((r) => setTimeout(r, ms));

  /** 反复跑 fn(n)，加大 n 直到一轮够久，返回每次的最短耗时（毫秒）。 */
  function timed(fn, { min = 8, rounds = 3, start = 64 } = {}) {
    let n = start;
    let t;
    for (;;) {
      const t0 = now();
      fn(n);
      t = now() - t0;
      if (t >= min) break;
      n = Math.ceil(n * (t < min / 16 ? 8 : (min / Math.max(t, 0.05)) * 1.2));
    }
    let best = t / n;
    for (let i = 1; i < rounds; i++) {
      const t0 = now();
      fn(n);
      best = Math.min(best, (now() - t0) / n);
    }
    return best;
  }

  /** 时钟频率（赫兹）：一串互相依赖的加法和异或，每步正好占一个周期。 */
  async function clock(onSample) {
    const w = await instance();
    let best = 0;
    for (let i = 0; i < 12; i++) {
      const perLoop = timed((n) => w.chain(n, 1, 0x9e3779b9 | 0, 0x5bd1e995), { min: 25, rounds: 2, start: 20000 });
      const hz = (CHAIN_OPS / perLoop) * 1000;
      best = Math.max(best, hz);
      if (onSample) onSample(hz, i, 12);
      await breathe();
    }
    return best;
  }

  /** 读一次内存要多久：数据占的地方越大，越常常要去更远的一级去拿。 */
  async function latency(onPoint, { from = 13, to = 27, perOctave = 2 } = {}) {
    const w = await instance();
    const need = 2 ** to / PAGE;
    const have = w.memory.buffer.byteLength / PAGE;
    if (have < need) {
      try { w.memory.grow(need - have); } catch { to = Math.floor(Math.log2(w.memory.buffer.byteLength)); }
    }
    const mem = new Int32Array(w.memory.buffer);
    const LINE = 128;

    let at = 0;
    // 每一轮都从上一轮停下的地方接着走。要是总从头走，走到的永远是刚刚才读过的那一段
    const go = (n) => { at = w.chase(n, at); };
    ring(mem, 8192, LINE);
    timed(go, { min: 20 }); // 先跑热

    const points = [];
    for (let i = 0; i <= (to - from) * perOctave; i++) {
      const bytes = Math.round(2 ** (from + i / perOctave) / LINE) * LINE;
      ring(mem, bytes, LINE);
      at = 0;
      go(Math.min(Math.ceil(bytes / LINE / CHASE_OPS), 20000));
      const ns = (timed(go, { min: 8 }) / CHASE_OPS) * 1e6;
      const point = { bytes, ns };
      points.push(point);
      if (onPoint) onPoint(point, points);
      await breathe();
    }
    return points;
  }

  /** 把一段内存串成一个随机的大圈，处理器猜不到下一站在哪。 */
  function ring(mem, bytes, line) {
    const n = bytes / line;
    const step = line / 4;
    const order = new Uint32Array(n);
    for (let i = 0; i < n; i++) order[i] = i;
    for (let i = n - 1; i > 0; i--) {
      const j = (Math.random() * i) | 0;
      const t = order[i]; order[i] = order[j]; order[j] = t;
    }
    for (let i = 0; i < n; i++) mem[i * step] = order[i] * line;
  }

  /** 同一张大表，按行加一遍、按列加一遍。返回两个耗时（毫秒）。 */
  async function rowVsColumn(size = 4096) {
    const t = new Int32Array(size * size).fill(1);
    const byRow = () => {
      let s = 0;
      for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) s = (s + t[r * size + c]) | 0;
      return s;
    };
    const byCol = () => {
      let s = 0;
      for (let c = 0; c < size; c++) for (let r = 0; r < size; r++) s = (s + t[r * size + c]) | 0;
      return s;
    };
    let row = Infinity;
    let col = Infinity;
    for (let i = 0; i < 4; i++) {
      let t0 = now(); byRow(); row = Math.min(row, now() - t0);
      await breathe();
      t0 = now(); byCol(); col = Math.min(col, now() - t0);
      await breathe();
    }
    return { row, col, cells: size * size };
  }

  /**
   * 撞一次页表的墙要多久（微秒）。
   * 抛错本身也要花时间，所以减去一个不碰内存、只抛错的对照组。
   */
  async function pageFault() {
    const w = await instance();
    const bump = (fn) => (n) => { for (let i = 0; i < n; i++) try { fn(); } catch { /* 正是要它出错 */ } };
    const wall = bump(() => w.peek(0x7ffffff0));
    const plain = bump(() => w.stop());
    let a = Infinity;
    let b = Infinity;
    for (let i = 0; i < 5; i++) {
      a = Math.min(a, timed(wall, { min: 12, rounds: 2 }));
      b = Math.min(b, timed(plain, { min: 12, rounds: 2 }));
      await breathe();
    }
    let message = '';
    try { w.peek(0x7ffffff0); } catch (e) { message = e.message.replace(/\s*\(evaluating .*$/, ''); } // Safari 会附上一截代码
    return { wall: a * 1000, plain: b * 1000, message };
  }

  /** 让处理器真的做一次 32 位加法 */
  async function add32(a, b) {
    return (await instance()).add(a, b);
  }

  /**
   * 认一认处理器属于哪一家。
   * 无穷大减无穷大没有答案，处理器会给出一个 “不是数” 的记号。
   * 这个记号的最高位，x86 填 1，ARM 填 0。
   */
  async function family() {
    const bits = (await instance()).nan(Infinity, Infinity) >>> 0;
    return { bits, name: bits >>> 31 ? 'x86' : 'ARM' };
  }

  /** 屏幕每秒叫醒页面几次 */
  function refreshRate(ms = 1000) {
    return new Promise((done) => {
      const gaps = [];
      let last = 0;
      let begin = 0;
      const tick = (t) => {
        if (!begin) begin = t;
        if (last) gaps.push(t - last);
        last = t;
        if (t - begin < ms) requestAnimationFrame(tick);
        else {
          gaps.sort((x, y) => x - y);
          done({ hz: 1000 / gaps[gaps.length >> 1], frames: gaps.length });
        }
      };
      requestAnimationFrame(tick);
    });
  }

  const api = { probe: { clock, latency, rowVsColumn, pageFault, add32, family, refreshRate, breathe } };
  root.LC = Object.assign(root.LC || {}, api);
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
