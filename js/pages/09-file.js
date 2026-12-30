/* 第 9 章：文件 */
(function () {
  'use strict';
  const { $, h, seg, slide, btn, Disk, DISK } = LC;
  const { SIZE, DIR, DATA, LOG, BLOCKS } = DISK;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const dec = new TextDecoder('utf-8');

  /* ================= 画硬盘 ================= */

  /** rows：画前几行。返回 paint(硬盘, {hot 正在写的, pick 选中的, bad 出错的, log 日志里每格抄的是什么}) */
  function diskView(host, rows) {
    const cells = Array.from({ length: rows * 8 }, (_, b) => {
      const kind = b < DATA ? 'sys' : b >= LOG ? 'log' : 'data';
      const body = b === 0
        ? h('div', { class: 'bits8' }, Array.from({ length: 64 }, () => h('i')))
        : h('span');
      return { b, kind, body, el: h('div', { class: `blk ${kind}` }, h('small', {}, String(b)), body) };
    });
    host.append(...cells.map((c) => c.el));

    return (disk, { hot = -1, pick = [], bad = [], log = [] } = {}) => {
      for (const { b, kind, body, el } of cells) {
        const used = !!disk.used(b);
        el.classList.toggle('used', used);
        el.classList.toggle('hot', b === hot);
        el.classList.toggle('pick', pick.includes(b));
        el.classList.toggle('bad', bad.includes(b));
        if (b === 0) {
          [...body.children].forEach((i, k) => i.classList.toggle('on', !!disk.used(k)));
          continue;
        }
        const bytes = disk.block(b);
        let text = '';
        if (kind === 'data') text = dec.decode(bytes).replace(/\0/g, '').replace(/\uFFFD/g, '·');
        else if (kind === 'sys') {
          const e = disk.entry(b - DIR);
          text = e.size ? e.name : '';
          el.classList.toggle('gone', !!e.size && !e.live);
        } else if (b === LOG) text = bytes[0] ? '✓' : '';
        else text = log[b - LOG - 1] || '';
        if (body.textContent !== text) body.textContent = text;
      }
    };
  }

  const POEM = '床前明月光，疑是地上霜。举头望明月，低头思故乡。';
  /** 一块已经用了一阵子的硬盘：内容东一格西一格 */
  function usedDisk() {
    const d = new Disk();
    d.run(d.planCreate('旧', '一'.repeat(20)));
    d.run(d.planCreate('诗', POEM));
    const old = d.files[0];
    d.run(d.planDelete(old));
    d.apply({ block: DIR + old.slot, data: new Uint8Array(SIZE) });
    d.run(d.planCreate('信', '见信好。这边下了三天雨，路上全是水，过几天再去看你。'));
    d.run(d.planCreate('账', '早饭八元，车票四元，买书三十五元。'));
    return d;
  }

  /* ================= 建、读、删、捞 ================= */
  {
    const disk = usedDisk();
    const paint = diskView($('#disk'), 7);
    let pick = [];
    let busy = false;
    const say = (t) => { $('#disk-verdict').textContent = t; };

    /** 一步一步写给人看 */
    function play(steps, done) {
      busy = true;
      list();
      pick = [];
      const rows = steps.map((st) => h('li', { class: 'todo' }, st.what));
      $('#disk-steps').replaceChildren(...rows);
      say('');
      let i = 0;
      const next = () => {
        if (i === steps.length) { busy = false; paint(disk, { pick }); done(); list(); return; }
        disk.apply(steps[i]);
        rows[i].className = '';
        paint(disk, { hot: steps[i].block });
        i++;
        setTimeout(next, calm ? 0 : 650);
      };
      next();
    }

    const open = (f) => {
      pick = f.blocks;
      paint(disk, { pick });
      $('#disk-steps').replaceChildren();
      say(`目录说“${f.name}”的内容依次在 ${f.blocks.join('、')} 号。照这个顺序拼起来：“${disk.read(f)}”`);
    };

    const remove = (f) => play(disk.planDelete(f), () => {
      say(`只写了两格，都是账目。${f.blocks.length} 格内容一个字没动，还躺在原处，只是没人认领了。`);
    });

    const restore = (g) => {
      const taken = g.blocks.filter((b) => disk.used(b));
      if (taken.length) {
        pick = taken;
        paint(disk, { pick });
        $('#disk-steps').replaceChildren();
        say(`捞不回来了。${taken.join('、')} 号已经归别的文件用，原来的内容被盖掉了。`);
        return;
      }
      play(disk.planRestore(g), () => {
        pick = g.blocks;
        paint(disk, { pick });
        say(`把那两格账目改回来，文件就回来了：“${disk.read(g)}”。恢复软件干的就是这件事。`);
      });
    };

    function list() {
      const row = (f, live) => h('li', { class: live ? '' : 'gone' }, h('b', {}, f.name),
        live
          ? [btn('打开', () => open(f)), btn('删除', () => remove(f))]
          : btn('捞回来', () => restore(f)));
      $('#files').replaceChildren(
        ...disk.files.map((f) => row(f, true)),
        ...disk.ghosts.map((f) => row(f, false)));
      for (const b of document.querySelectorAll('#files button, #new-file button')) b.disabled = busy;
    }

    $('#new-file').addEventListener('submit', (e) => {
      e.preventDefault();
      const input = $('#new-text');
      // 目录里的名字只有 3 个字节，放得下一个汉字
      const text = [...input.value.trim()].filter((c) => c.codePointAt(0) <= 0xffff && c !== '\0').join('');
      if (busy || !text) { input.focus(); return; }
      try {
        const steps = disk.planCreate([...text][0], text);
        const blocks = steps.slice(2).map((st) => st.block);
        const buried = blocks.filter((b) => disk.block(b).some(Boolean));
        play(steps, () => {
          pick = blocks;
          paint(disk, { pick });
          say(`一共写了 ${steps.length} 格：两格账目，${blocks.length} 格内容。`
            + (buried.length ? `${buried.join('、')} 号里原来有别人删掉的旧内容，这回才真的没了。` : ''));
        });
        input.value = '';
      } catch (err) {
        say(`存不下：${err.message}。先删掉一个再试。`);
      }
    });

    paint(disk);
    list();
    say('现在有三个文件。“信”的内容分在两处，因为它存进来的时候，前面只剩那几格空着。');
  }

  /* ================= 停电 ================= */
  {
    const TEXT = '今天下雨，哪里也没去。';
    const before = usedDisk();
    before.run(before.planDelete(before.files.find((f) => f.name === '诗')));
    const direct = before.planCreate('雨', TEXT);
    const blocks = direct.slice(2).map((st) => st.block);
    const PLANS = { direct, log: before.journaled(direct) };
    const logText = direct.map((st) => (st.block === 0 ? '占用表' : st.block < DATA ? '目录' : dec.decode(st.data).replace(/\0/g, '')));

    const paint = diskView($('#cut-disk'), BLOCKS / 8);
    let mode = 'direct';
    let cut = 3;
    const wrap = h('div', { class: 'slide-slot' });

    function show() {
      const plan = PLANS[mode];
      const d = before.copy();
      d.run(plan.slice(0, cut));
      const redo = d.recover();
      const file = d.files.find((f) => f.name === '雨');
      const read = file ? d.read(file) : '';
      const leak = d.check().map((p) => p.block);
      const stale = file ? file.blocks.filter((b, i) => dec.decode(d.block(b)) !== dec.decode(direct[2 + i].data)) : [];
      paint(d, {
        bad: [...leak, ...stale],
        pick: file && !stale.length ? file.blocks : [],
        log: mode === 'log' ? logText.slice(0, Math.min(cut, direct.length)) : []
      });

      $('#cut-steps').replaceChildren(...plan.map((st, i) => h('li', { class: i < cut ? '' : 'todo' }, st.what)));
      $('#cut-verdict').textContent =
        cut === 0 ? '还没动手就停电了。什么都没变，也什么都没丢。'
          : cut === plan.length ? '全办完了才停电，没事。'
            : mode === 'log'
              ? redo.length ? `日志打了勾。开机以后照着它把这 ${redo.length} 步重做一遍，文件完完整整。`
                : '日志还没抄全，没有打勾。开机一看，就当这件事没发生过。文件没存上，但账目是对的，重存一次就好。'
              : leak.length ? `${leak.join('、')} 号标着“有人用”，可哪个文件都没提到它们。这 ${leak.length} 格从此白白占着，谁也用不了。`
                : `目录里已经有了“雨”，打开却是“${read}”。${cut === 2 ? '这是别人早就删掉的诗。' : '前面是新写的，后面是别人早就删掉的诗。'}账目看着没毛病，系统根本不知道内容错了。`;
    }

    function slider() {
      const n = PLANS[mode].length;
      cut = Math.min(cut, n);
      wrap.replaceChildren(slide('写完第几步停电', { min: 0, max: n, value: cut, show: (v) => (v ? `第 ${v} 步` : '还没开始') }, (v) => { cut = v; show(); }));
    }
    $('#cut-controls').append(
      seg('怎么写', [['direct', '直接写'], ['log', '先写日志']], 'direct', (v) => { mode = v; cut = v === 'log' ? 8 : 3; slider(); show(); }),
      wrap);
    slider();
    show();
  }

  /* ================= 留一句话 ================= */
  {
    const KEY = 'learn-computer.note';
    const text = $('#keep-text');
    const say = (t) => { $('#keep-out').textContent = t; };
    const load = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } };
    const ago = (ms) => {
      const min = Math.round(ms / 60000);
      if (min < 1) return '刚刚';
      if (min < 60) return `${min} 分钟前`;
      const hours = Math.round(min / 60);
      return hours < 24 ? `${hours} 小时前` : `${Math.round(hours / 24)} 天前`;
    };

    const kept = load();
    if (kept && kept.text) {
      text.value = kept.text;
      say(`这句话是你${ago(Date.now() - kept.at)}留下的。这个网页什么都不记得，是它从你的硬盘上某几个格子里读回来的。`);
    }
    $('#keep').addEventListener('submit', (e) => {
      e.preventDefault();
      if (!text.value.trim()) { text.focus(); return; }
      try {
        localStorage.setItem(KEY, JSON.stringify({ text: text.value, at: Date.now() }));
        say('存好了。刷新一下，或者关掉再回来，它还在。');
      } catch {
        say('你的浏览器不让这个网页存东西，可能开着无痕模式。');
      }
    });
    $('#keep-clear').addEventListener('click', () => {
      try { localStorage.removeItem(KEY); } catch { /* 本来就没存 */ }
      text.value = '';
      say('擦掉了。准确地说，是标成了“没人用”。');
    });
  }
})();
