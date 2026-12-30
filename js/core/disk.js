/* 一块很小的磁盘，和一个很小的文件系统。
 *
 * 64 块，每块 12 字节（UTF-8 正好 4 个汉字），8 块一行：
 *   0      占用表：每块一位，1 表示有人用
 *   1–7    目录：每块一个文件
 *            0      1 = 在用，0 = 空位（或已删除）
 *            1–3    文件名（一个汉字）
 *            4      内容有多少字节
 *            5–11   内容依次在哪几块，0 表示没有了
 *   8–55   内容
 *   56–63  日志：56 号是封面（1 = 打了勾，写了几步，每步要写到哪一块），57 号起是副本
 *
 * 每个操作都拆成一串 “写某一块”，这样就能在任意两步之间拔电源。
 */
(function (root) {
  'use strict';

  const BLOCKS = 64;
  const SIZE = 12;
  const DIR = 1;
  const SLOTS = 7;
  const DATA = DIR + SLOTS;
  const LOG = 56;
  const MAX_BLOCKS = 7;
  const LOG_ROOM = BLOCKS - LOG - 1; // 日志里最多放得下几步

  const enc = new TextEncoder();
  const dec = new TextDecoder('utf-8');
  const list = (blocks) => blocks.join('、');

  class Disk {
    constructor() {
      this.bytes = new Uint8Array(BLOCKS * SIZE);
      let map = this.block(0);
      for (let b = 0; b < BLOCKS; b++) if (b < DATA || b >= LOG) map = this.withBit(b, 1, map);
      this.apply({ block: 0, data: map });
    }

    copy() {
      const d = new Disk();
      d.bytes.set(this.bytes);
      return d;
    }

    block(n) {
      return this.bytes.slice(n * SIZE, (n + 1) * SIZE);
    }

    apply({ block, data }) {
      this.bytes.set(data, block * SIZE);
    }

    /* ---------- 占用表 ---------- */

    used(n) {
      return (this.bytes[n >> 3] >> (n & 7)) & 1;
    }

    withBit(n, on, base = this.block(0)) {
      const map = base.slice();
      if (on) map[n >> 3] |= 1 << (n & 7);
      else map[n >> 3] &= ~(1 << (n & 7));
      return map;
    }

    /* ---------- 目录 ---------- */

    entry(slot) {
      const e = this.block(DIR + slot);
      return {
        slot,
        live: e[0] === 1,
        name: dec.decode(e.slice(1, 4)).replace(/\0/g, ''),
        size: e[4],
        blocks: [...e.slice(5)].filter((b) => b)
      };
    }

    get files() {
      const out = [];
      for (let s = 0; s < SLOTS; s++) {
        const f = this.entry(s);
        if (f.live) out.push(f);
      }
      return out;
    }

    /** 目录里标成已删除、但名字和位置还留着的文件 */
    get ghosts() {
      const out = [];
      for (let s = 0; s < SLOTS; s++) {
        const f = this.entry(s);
        if (!f.live && f.size) out.push(f);
      }
      return out;
    }

    read(file) {
      const all = new Uint8Array(MAX_BLOCKS * SIZE);
      file.blocks.forEach((b, i) => all.set(this.block(b), i * SIZE));
      return dec.decode(all.slice(0, file.size)).replace(/\0/g, '');
    }

    /* ---------- 操作：只给出步骤，不直接动磁盘 ---------- */

    /** 先记账，再写内容。这个顺序很常见，也正好能看清断电会惹出什么麻烦。 */
    planCreate(name, text) {
      const data = enc.encode(text);
      const need = Math.max(1, Math.ceil(data.length / SIZE));
      if (need > MAX_BLOCKS) throw new Error('内容太长，目录里记不下这么多块');
      let slot = -1;
      for (let s = 0; s < SLOTS && slot < 0; s++) if (!this.entry(s).live && !this.entry(s).size) slot = s;
      for (let s = 0; s < SLOTS && slot < 0; s++) if (!this.entry(s).live) slot = s;
      if (slot < 0) throw new Error('目录满了');

      const free = [];
      for (let b = DATA; b < LOG && free.length < need; b++) if (!this.used(b)) free.push(b);
      if (free.length < need) throw new Error('磁盘满了');

      let map = this.block(0);
      free.forEach((b) => { map = this.withBit(b, 1, map); });

      const e = new Uint8Array(SIZE);
      e[0] = 1;
      e.set(enc.encode(name).slice(0, 3), 1);
      e[4] = data.length;
      e.set(free, 5);

      return [
        { block: 0, data: map, what: `在占用表里把 ${list(free)} 号标成“有人用”` },
        { block: DIR + slot, data: e, what: `在目录里记下“${name}”，内容在 ${list(free)} 号` },
        ...free.map((b, i) => {
          const chunk = new Uint8Array(SIZE);
          chunk.set(data.slice(i * SIZE, (i + 1) * SIZE));
          return { block: b, data: chunk, what: `把第 ${i + 1} 段内容写进 ${b} 号` };
        })
      ];
    }

    planDelete(file) {
      const e = this.block(DIR + file.slot);
      e[0] = 0;
      let map = this.block(0);
      file.blocks.forEach((b) => { map = this.withBit(b, 0, map); });
      return [
        { block: DIR + file.slot, data: e, what: `在目录里把“${file.name}”标成已删除` },
        { block: 0, data: map, what: `在占用表里把 ${list(file.blocks)} 号标成“空着”` }
      ];
    }

    planRestore(ghost) {
      const e = this.block(DIR + ghost.slot);
      e[0] = 1;
      let map = this.block(0);
      ghost.blocks.forEach((b) => { map = this.withBit(b, 1, map); });
      return [
        { block: 0, data: map, what: `在占用表里把 ${list(ghost.blocks)} 号重新标成“有人用”` },
        { block: DIR + ghost.slot, data: e, what: `在目录里把“${ghost.name}”重新标成在用` }
      ];
    }

    run(steps) {
      steps.forEach((s) => this.apply(s));
    }

    /* ---------- 日志 ---------- */

    /** 把一串步骤改成 “先抄进日志，打勾，再动手” */
    journaled(steps) {
      if (steps.length > LOG_ROOM) throw new Error('这件事太大，日志里放不下');
      const cover = new Uint8Array(SIZE);
      cover[0] = 1;
      cover[1] = steps.length;
      cover.set(steps.map((s) => s.block), 2);
      return [
        ...steps.map((s, i) => ({ block: LOG + 1 + i, data: s.data, what: `抄进日志：${s.what}` })),
        { block: LOG, data: cover, what: '日志写全了，打个勾', commit: true },
        ...steps,
        { block: LOG, data: new Uint8Array(SIZE), what: '都办完了，把勾擦掉' }
      ];
    }

    /** 开机时先看日志：打了勾就照着重做一遍，没打勾就当没发生过。返回重做的步骤。 */
    recover() {
      const cover = this.block(LOG);
      if (cover[0] !== 1) return [];
      const redo = Array.from({ length: cover[1] }, (_, i) => ({ block: cover[2 + i], data: this.block(LOG + 1 + i) }));
      this.run(redo);
      this.apply({ block: LOG, data: new Uint8Array(SIZE) });
      return redo;
    }

    /** 重新上电后检查：占用表和目录说的对得上吗？ */
    check() {
      const claimed = new Map();
      const problems = [];
      for (const f of this.files) {
        for (const b of f.blocks) {
          if (claimed.has(b)) problems.push({ block: b, what: `“${claimed.get(b)}”和“${f.name}”都说 ${b} 号是自己的` });
          claimed.set(b, f.name);
          if (!this.used(b)) problems.push({ block: b, what: `“${f.name}”在用 ${b} 号，占用表却说它空着` });
        }
      }
      for (let b = DATA; b < LOG; b++) {
        if (this.used(b) && !claimed.has(b)) problems.push({ block: b, what: `${b} 号标着“有人用”，可哪个文件都没提到它` });
      }
      return problems;
    }
  }

  const api = { Disk, DISK: { BLOCKS, SIZE, DIR, SLOTS, DATA, LOG, MAX_BLOCKS } };
  root.LC = Object.assign(root.LC || {}, api);
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
