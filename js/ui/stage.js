/* 舞台：让一台小电脑在页面里按实际时间跑起来，接上屏幕和读者的键盘。 */
(function (root) {
  'use strict';
  const LC = (root.LC = root.LC || {});
  const { h, seg, DotScreen, whileVisible, SCREEN } = LC;

  const FULL_SPEED = 30000; // 每秒执行多少条指令
  const SPEEDS = [[1, '原速'], [0.1, '慢 10 倍'], [0.01, '慢 100 倍'], [0, '停']];
  const all = []; // 页面上所有的小电脑。读者敲一个键，大家都收到

  class Stage {
    /**
     * host：放屏幕的元素
     * onkey(code)：读者按了一个键（已经送进机器）
     * onframe(毫秒)：每帧画完之后
     * hint：触屏上提示一句怎么打字
     */
    constructor(host, { machine = new LC.Computer(), onkey, onframe, hint = false } = {}) {
      this.machine = machine;
      this.speed = 1;
      this.debt = 0;
      this.onkey = onkey;
      this.onframe = onframe;

      this.canvas = h('canvas', { role: 'img', 'aria-label': '小电脑的屏幕' });
      this.ghost = h('input', {
        class: 'ghost', type: 'text', 'aria-label': '给小电脑打字',
        autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false'
      });
      this.box = h('div', { class: 'screen' }, this.canvas, this.ghost);
      host.append(this.box);
      if (hint && matchMedia('(pointer: coarse)').matches) host.append(h('p', { class: 'tap' }, '点一下屏幕，就能打字。'));
      this.screen = new DotScreen(this.canvas, SCREEN.W, SCREEN.H);
      this.paint();
      all.push(this);
      this.listen();
      whileVisible(this.box, (ms) => this.frame(ms));
    }

    frame(ms) {
      const m = this.machine;
      this.debt += (ms / 1000) * FULL_SPEED * this.speed;
      while (this.debt >= 1 && !m.halted) { m.step(); this.debt--; }
      if (m.halted) this.debt = 0;
      this.paint();
      if (this.onframe) this.onframe(ms);
    }

    paint() {
      this.screen.draw(this.machine.mem.subarray(SCREEN.ADDR, SCREEN.ADDR + SCREEN.BYTES));
    }

    press(code) {
      if (this.onkey) this.onkey(code);
      this.machine.pressKey(code);
    }

    /* 桌面：在页面任何地方敲键都算；手机：点屏幕会弹出键盘，走输入框 */
    listen() {
      let lastTyped = 0;
      const inField = (t) => t && t !== this.ghost && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) && t.type !== 'range' && t.type !== 'radio';

      window.addEventListener('keydown', (e) => {
        if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing || inField(e.target)) return;
        const typing = document.activeElement === this.ghost || Date.now() - lastTyped < 3000;
        let code = 0;
        if (e.key === 'Enter') code = typing && !/^(BUTTON|A)$/.test(e.target.tagName) ? 10 : 0;
        else if (e.key === 'Backspace') code = 8;
        else if (e.key === ' ') code = typing && !/^(BUTTON|A|INPUT)$/.test(e.target.tagName) || document.activeElement === this.ghost ? 32 : 0;
        else if (e.key.length === 1 && e.key > ' ' && e.key <= '~') code = e.key.charCodeAt(0);
        if (!code) return;
        e.preventDefault();
        lastTyped = Date.now();
        this.press(code);
      });

      // 手机键盘不一定发出能用的 keydown，这里看输入框里多了什么字母
      let seen = '';
      const press = (code) => all.forEach((st) => st.press(code));
      this.ghost.addEventListener('input', (e) => {
        const v = this.ghost.value;
        if (e.inputType === 'deleteContentBackward' && !e.isComposing) press(8);
        for (const c of v.startsWith(seen) ? v.slice(seen.length) : v) {
          if (c >= ' ' && c <= '~') press(c.charCodeAt(0));
        }
        seen = v;
        if (!e.isComposing) { this.ghost.value = ''; seen = ''; }
      });
      this.ghost.addEventListener('compositionend', () => { this.ghost.value = ''; seen = ''; });
    }

    speedControl(onchange) {
      return seg('运行速度', SPEEDS, this.speed, (v) => {
        this.speed = v;
        this.debt = 0;
        if (onchange) onchange(v);
      });
    }
  }

  Object.assign(LC, { Stage, FULL_SPEED });
})(window);
