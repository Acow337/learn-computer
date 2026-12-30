/* 缓存模拟器：放得下几行，满了就扔掉最久没用过的那一行。 */
(function (root) {
  'use strict';

  class Cache {
    /** lines：能放几行；width：一行有几个格子 */
    constructor({ lines, width }) {
      this.lines = lines;
      this.width = width;
      this.reset();
    }

    reset() {
      this.held = []; // 行号，最近用过的排在最后
      this.hits = 0;
      this.misses = 0;
    }

    /** 读第 index 个格子。返回是否命中，以及被扔掉的行号。 */
    read(index) {
      const line = Math.floor(index / this.width);
      const at = this.held.indexOf(line);
      if (at >= 0) {
        this.held.splice(at, 1);
        this.held.push(line);
        this.hits++;
        return { hit: true, line, dropped: -1 };
      }
      this.misses++;
      this.held.push(line);
      const dropped = this.held.length > this.lines ? this.held.shift() : -1;
      return { hit: false, line, dropped };
    }

    has(index) {
      return this.held.includes(Math.floor(index / this.width));
    }
  }

  /** 按行或按列走一遍 rows × cols 的表，给出依次访问的格子编号。 */
  function walk(rows, cols, byColumn) {
    const out = [];
    if (byColumn) {
      for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) out.push(r * cols + c);
    } else {
      for (let i = 0; i < rows * cols; i++) out.push(i);
    }
    return out;
  }

  const api = { Cache, walk };
  root.LC = Object.assign(root.LC || {}, api);
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
