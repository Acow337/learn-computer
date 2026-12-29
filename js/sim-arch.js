/* ==========================================================================
   Deep Hardware Architecture Animations (sim-arch.js)
   1. Whole-Laptop Live System Architecture Theater (4 real workloads)
   2. 5-Stage CPU Instruction Pipeline & Branch Misprediction Flush
   3. 64B Cache Line & Spatial Locality Race
   4. DMA Engine vs CPU-PIO Transfer Comparison
   ========================================================================== */
(function () {
  const LC = (window.LearnComputer = window.LearnComputer || {});

  function drawArrowPath(ctx, pts, color, width, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p[0], p[1]) : ctx.lineTo(p[0], p[1])));
    ctx.stroke();
    ctx.restore();
  }

  function pointAlongPolyline(pts, t) {
    let total = 0;
    const segs = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const len = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
      segs.push(len);
      total += len;
    }
    let dist = t * total;
    for (let i = 0; i < segs.length; i++) {
      if (dist <= segs[i] || i === segs.length - 1) {
        const ratio = segs[i] > 0 ? dist / segs[i] : 0;
        return [
          pts[i][0] + (pts[i + 1][0] - pts[i][0]) * ratio,
          pts[i][1] + (pts[i + 1][1] - pts[i][1]) * ratio
        ];
      }
      dist -= segs[i];
    }
    return pts[pts.length - 1];
  }
  LC.pointAlongPolyline = pointAlongPolyline;

  /* ------------------------------------------------------------------------
     1. WHOLE-LAPTOP LIVE SYSTEM ARCHITECTURE THEATER
     ------------------------------------------------------------------------ */
  function initWholeArchTheater() {
    const canvas = document.getElementById('wholeArchCanvas');
    if (!canvas) return;
    const W = 1120, H = 430;
    const ctx = LC.setupHiDPI(canvas, W, H);

    const NODES = {
      cpu: { x: 38, y: 34, w: 258, h: 120, title: 'CPU 多核集群 (P核 + E核)', sub: 'L1/L2/L3 缓存 · MMU · 时钟 4.2GHz', color: '#38bdf8' },
      gpu: { x: 342, y: 34, w: 266, h: 120, title: 'GPU 并行阵列 + 视频硬解引擎', sub: '数千着色器核心 · H.265/AV1 解码器', color: '#a78bfa' },
      ram: { x: 656, y: 34, w: 244, h: 120, title: '统一内存控制器 + LPDDR5 RAM', sub: '内核页缓存 · 显存帧缓冲 · App 内存', color: '#10b981' },
      pmic: { x: 930, y: 34, w: 154, h: 120, title: 'PMIC 供电 & 散热', sub: '11.4V→0.9V · 铜管风扇', color: '#f59e0b' },

      ssd: { x: 38, y: 282, w: 235, h: 112, title: 'NVMe 固态硬盘 (SSD)', sub: 'PCIe Gen4 x4 · 闪存颗粒 + 控制器', color: '#c084fc' },
      dma: { x: 318, y: 282, w: 215, h: 112, title: 'DMA 引擎 & PCIe 根复合体', sub: '免 CPU 干预直接读写内存高速桥', color: '#f59e0b' },
      io: { x: 576, y: 282, w: 235, h: 112, title: 'I/O 控制器 (Wi-Fi / USB / 声卡)', sub: '网卡 DMA · 键盘中断 · 音频 DAC', color: '#2dd4bf' },
      disp: { x: 854, y: 282, w: 230, h: 112, title: '显示控制器 → eDP 笔记本屏幕', sub: '60/120Hz 扫描显存 · RGB 子像素', color: '#38bdf8' }
    };

    const SCENES = {
      video: {
        narration:
          '🎬 播放 4K 视频：NVMe SSD 里的视频文件由 DMA 引擎经 PCIe 专线直接灌入内存（几乎不麻烦 CPU！），专用硬件视频解码器将压缩帧解为画面写入显存，最后由显示控制器 60Hz 扫描点亮屏幕，声卡同步解码音频！',
        metrics: '总线带宽: 14.2 GB/s · CPU 11% · 视频硬解 45% · 功耗 11W',
        loads: { cpu: 11, gpu: 45, ram: 48, pmic: 22, ssd: 35, dma: 62, io: 18, disp: 85 },
        flows: [
          { pts: [[155, 282], [155, 256], [425, 256], [425, 282]], color: '#c084fc', tag: '4K流', speed: 0.48 },
          { pts: [[425, 282], [425, 212], [768, 212], [768, 154]], color: '#f59e0b', tag: 'DMA→RAM', speed: 0.52 },
          { pts: [[730, 154], [730, 178], [475, 178], [475, 154]], color: '#a78bfa', tag: '硬解', speed: 0.58 },
          { pts: [[510, 154], [510, 196], [755, 196], [755, 154]], color: '#10b981', tag: '帧缓冲', speed: 0.54 },
          { pts: [[815, 154], [815, 232], [968, 232], [968, 282]], color: '#38bdf8', tag: 'eDP 60Hz', speed: 0.72 },
          { pts: [[785, 154], [785, 258], [692, 258], [692, 282]], color: '#2dd4bf', tag: '音频', speed: 0.42 }
        ]
      },
      web: {
        narration:
          '🌐 打开网页：Wi-Fi 网卡收到无线电数据包后通过 DMA 放进内存并触发 IRQ 中断；CPU 运行操作系统 TCP/IP 协议栈与浏览器 JS 引擎解析排版，再把图层交给 GPU 合成，最终输出到屏幕！',
        metrics: '网络吞吐: 320 Mbps · CPU 42% · GPU 26% · 功耗 16W',
        loads: { cpu: 42, gpu: 26, ram: 56, pmic: 34, ssd: 10, dma: 35, io: 78, disp: 70 },
        flows: [
          { pts: [[692, 282], [692, 252], [760, 252], [760, 154]], color: '#2dd4bf', tag: 'Wi-Fi DMA', speed: 0.6 },
          { pts: [[665, 282], [665, 234], [166, 234], [166, 154]], color: '#fb7185', tag: 'IRQ中断', speed: 0.45 },
          { pts: [[210, 154], [210, 178], [720, 178], [720, 154]], color: '#38bdf8', tag: '解析HTML/JS', speed: 0.54 },
          { pts: [[250, 154], [250, 196], [460, 196], [460, 154]], color: '#a78bfa', tag: '提交图层', speed: 0.62 },
          { pts: [[520, 154], [520, 214], [775, 214], [775, 154]], color: '#10b981', tag: 'GPU合成', speed: 0.58 },
          { pts: [[815, 154], [815, 234], [968, 234], [968, 282]], color: '#38bdf8', tag: '网页画面', speed: 0.7 }
        ]
      },
      game: {
        narration:
          '🎮 大型 3D 游戏：CPU 高速计算角色物理碰撞与 AI，源源不断向 GPU 发送 Draw Call 指令；GPU 数千核心 98% 满载疯狂算光影贴图，统一内存带宽拉满，PMIC 供电飙升至 58W，散热风扇全速排热！',
        metrics: '总线带宽: 96 GB/s · CPU 78% · GPU 98% · 功耗 58W 🔥',
        loads: { cpu: 78, gpu: 98, ram: 88, pmic: 94, ssd: 28, dma: 40, io: 35, disp: 100 },
        flows: [
          { pts: [[220, 154], [220, 176], [440, 176], [440, 154]], color: '#38bdf8', tag: 'Draw Call', speed: 0.78 },
          { pts: [[180, 154], [180, 214], [720, 214], [720, 154]], color: '#10b981', tag: '物理数据', speed: 0.68 },
          { pts: [[510, 154], [510, 192], [755, 192], [755, 154]], color: '#a78bfa', tag: '光追显存', speed: 0.85 },
          { pts: [[815, 154], [815, 234], [968, 234], [968, 282]], color: '#38bdf8', tag: '120Hz帧流', speed: 0.92 },
          { pts: [[995, 154], [995, 176], [565, 176], [565, 154]], color: '#fb7185', tag: '58W供电', speed: 0.7 }
        ]
      },
      save: {
        narration:
          '💾 保存大文件：App 发起 write() 系统调用，CPU 把数据先极速写入 RAM 中的操作系统“内核页缓存 (Page Cache)”即立刻返回让你不卡顿；随后内核向 NVMe 提交写队列，DMA 引擎把整块脏页经 PCIe 批量刷入 SSD 闪存！',
        metrics: '写入速度: 3.4 GB/s · CPU 18% · DMA 92% · SSD 90%',
        loads: { cpu: 18, gpu: 8, ram: 72, pmic: 30, ssd: 90, dma: 92, io: 8, disp: 25 },
        flows: [
          { pts: [[210, 154], [210, 178], [740, 178], [740, 154]], color: '#10b981', tag: '写入页缓存', speed: 0.56 },
          { pts: [[166, 154], [166, 214], [420, 214], [420, 282]], color: '#f59e0b', tag: 'NVMe指令', speed: 0.45 },
          { pts: [[775, 154], [775, 234], [450, 234], [450, 282]], color: '#38bdf8', tag: 'DMA拉脏页', speed: 0.7 },
          { pts: [[390, 282], [390, 258], [180, 258], [180, 282]], color: '#c084fc', tag: 'PCIe刷盘', speed: 0.76 },
          { pts: [[120, 282], [120, 224], [120, 154]], color: '#10b981', tag: 'IRQ确认', speed: 0.38 }
        ]
      }
    };

    let currentKey = 'video';
    let t = 0;

    const btns = document.querySelectorAll('#archScenarioBar .scenario-btn');
    const narText = document.getElementById('archNarrationText');
    const metText = document.getElementById('archMetrics');

    function setScene(key) {
      currentKey = key;
      btns.forEach((b) => b.classList.toggle('active', b.dataset.archScene === key));
      narText.textContent = SCENES[key].narration;
      metText.textContent = SCENES[key].metrics;
    }

    btns.forEach((b) => b.addEventListener('click', () => setScene(b.dataset.archScene)));

    function draw() {
      t += 0.016;
      const sc = SCENES[currentKey];
      ctx.clearRect(0, 0, W, H);

      // Central High-Speed Interconnect Fabric Spine (Middle horizontal bus highway)
      LC.roundRect(ctx, 38, 198, 1046, 46, 10);
      ctx.fillStyle = '#0e192d';
      ctx.fill();
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.38)';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      // Animated subtle pulse grid inside fabric
      ctx.fillStyle = '#38bdf8';
      ctx.font = '700 11px "SF Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText('══════ 高速片上互连网络 (SoC Coherent Fabric) + PCIe Gen4 系统总线主干道 ══════', W / 2, 225);
      ctx.textAlign = 'left';

      // Passive structural connections to spine
      Object.values(NODES).forEach((n) => {
        const cx = n.x + n.w / 2;
        const isTop = n.y < 190;
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(cx, isTop ? n.y + n.h : n.y);
        ctx.lineTo(cx, isTop ? 198 : 244);
        ctx.stroke();
      });

      // Draw Hardware Subsystem Boxes FIRST so packet pills float cleanly on top
      Object.entries(NODES).forEach(([id, n]) => {
        const load = sc.loads[id] || 0;
        const hot = load >= 75;
        const glowColor = hot && id === 'pmic' ? '#fb7185' : n.color;

        LC.roundRect(ctx, n.x, n.y, n.w, n.h, 12);
        ctx.fillStyle = load > 50 ? 'rgba(19, 32, 56, 0.96)' : '#0c1526';
        ctx.fill();
        ctx.strokeStyle = load > 35 ? glowColor : 'rgba(148, 163, 184, 0.24)';
        ctx.lineWidth = load > 60 ? 2.2 : 1.3;
        if (load > 65) {
          ctx.shadowColor = glowColor;
          ctx.shadowBlur = 14;
        }
        ctx.stroke();
        ctx.shadowBlur = 0;

        ctx.fillStyle = glowColor;
        ctx.font = '700 12.5px sans-serif';
        ctx.fillText(n.title, n.x + 12, n.y + 26);

        ctx.fillStyle = '#94a3b8';
        ctx.font = '10.5px sans-serif';
        ctx.fillText(n.sub, n.x + 12, n.y + 46);

        // Live Load Meter Bar inside each chip
        const barW = n.w - 24;
        const barY = n.y + n.h - 26;
        LC.roundRect(ctx, n.x + 12, barY, barW, 10, 5);
        ctx.fillStyle = '#070b14';
        ctx.fill();

        const jitter = Math.sin(t * 4 + n.x) * 3;
        const pct = Math.min(100, Math.max(4, load + jitter));
        LC.roundRect(ctx, n.x + 12, barY, (barW * pct) / 100, 10, 5);
        ctx.fillStyle = load >= 80 ? '#fb7185' : glowColor;
        ctx.fill();

        ctx.fillStyle = '#cbd5e1';
        ctx.font = '700 10px "SF Mono", monospace';
        ctx.fillText(`活跃度 ${Math.round(pct)}%`, n.x + 12, barY - 6);
      });

      // Draw Active Animated Data Flows & Floating Packets ON TOP in open bus lanes
      sc.flows.forEach((fl, idx) => {
        drawArrowPath(ctx, fl.pts, fl.color, 3, 0.34);

        for (let k = 0; k < 2; k++) {
          const p = (t * fl.speed + idx * 0.23 + k * 0.5) % 1;
          const [px, py] = pointAlongPolyline(fl.pts, p);
          ctx.beginPath();
          ctx.arc(px, py, 5, 0, Math.PI * 2);
          ctx.fillStyle = fl.color;
          ctx.shadowColor = fl.color;
          ctx.shadowBlur = 12;
          ctx.fill();
          ctx.shadowBlur = 0;

          if (k === 0 && py > 158 && py < 276) {
            ctx.save();
            ctx.font = '700 9.5px "SF Mono", sans-serif';
            const tw = Math.max(54, ctx.measureText(fl.tag).width + 14);
            LC.roundRect(ctx, px - tw / 2, py - 10, tw, 18, 5);
            ctx.fillStyle = 'rgba(7, 11, 20, 0.94)';
            ctx.fill();
            ctx.strokeStyle = fl.color;
            ctx.lineWidth = 1.2;
            ctx.stroke();
            ctx.fillStyle = '#f8fafc';
            ctx.textAlign = 'center';
            ctx.fillText(fl.tag, px, py + 2.5);
            ctx.restore();
          }
        }
      });

      requestAnimationFrame(draw);
    }

    setScene('video');
    draw();
  }

  /* ------------------------------------------------------------------------
     2. CHAPTER 2B: 5-STAGE CPU PIPELINE & BRANCH MISPREDICTION FLUSH
     ------------------------------------------------------------------------ */
  function initPipelineSim() {
    const canvas = document.getElementById('pipelineCanvas');
    if (!canvas) return;
    const W = 1120, H = 290;
    const ctx = LC.setupHiDPI(canvas, W, H);

    const STAGES = [
      { code: 'IF', name: '1. 取指', color: '#f59e0b' },
      { code: 'ID', name: '2. 译码', color: '#a78bfa' },
      { code: 'EX', name: '3. 执行 ALU', color: '#38bdf8' },
      { code: 'MEM', name: '4. 访存', color: '#10b981' },
      { code: 'WB', name: '5. 写回', color: '#2dd4bf' }
    ];

    const INST_POOL = [
      'LOAD R1, [A]',
      'ADD  R2, R1, 4',
      'SUB  R3, R2, 1',
      'MUL  R4, R3, 2',
      'STORE [B], R4',
      'ADD  R5, R1, R2',
      'CMP  R5, 10'
    ];

    let mode = 'pipeline'; // serial | pipeline
    let playing = true;
    let cycle = 0;
    let completed = 0;
    let nextInstId = 1;
    let slots = [null, null, null, null, null]; // 5 hardware stages
    let flushFlash = 0;
    let pendingMispredict = false;
    let tickAccum = 0;

    // Recent completed / active timeline rows (last 5 instructions)
    let historyRows = [];

    const modeBtns = document.querySelectorAll('#pipeModeControl .seg-btn');
    const btnMis = document.getElementById('btnTriggerMispredict');
    const btnStep = document.getElementById('btnPipeStep');
    const btnPlay = document.getElementById('btnPipePlay');
    const narEl = document.getElementById('pipeNarrationText');
    const statsEl = document.getElementById('pipeStats');

    function resetPipe() {
      cycle = 0;
      completed = 0;
      nextInstId = 1;
      slots = [null, null, null, null, null];
      historyRows = [];
      flushFlash = 0;
      pendingMispredict = false;
      updateStats();
    }

    function updateStats() {
      const ipc = cycle > 0 ? (completed / cycle).toFixed(2) : '0.00';
      statsEl.textContent = `时钟周期: ${cycle} · 已完成指令: ${completed} · 吞吐率 IPC: ${ipc}`;
    }

    function stepCycle() {
      cycle++;

      // Check if a branch instruction in EX (stage 2) is mispredicted!
      if (slots[2] && slots[2].isBadBranch) {
        slots[2].isBadBranch = false;
        // Flush speculative instructions in IF(0) and ID(1)!
        if (slots[0]) slots[0].flushed = true;
        if (slots[1]) slots[1].flushed = true;
        slots[0] = null;
        slots[1] = null;
        flushFlash = 1.0;
        narEl.textContent =
          '💥 分支预测失败 (Branch Misprediction)！执行阶段发现跳转条件与猜测相反，CPU 瞬间“冲刷 (Flush)”掉 IF/ID 阶段猜错的 2 条指令（产生红色空泡），重新从正确目标地址取指！';
      }

      // Advance WB -> Done
      if (slots[4]) {
        completed++;
      }
      // Shift stages right: 4 <- 3 <- 2 <- 1 <- 0
      slots[4] = slots[3];
      slots[3] = slots[2];
      slots[2] = slots[1];
      slots[1] = slots[0];
      slots[0] = null;

      // Decide if we can fetch a new instruction into IF(0)
      const busyAny = slots.some((s) => s !== null);
      if (mode === 'pipeline' || !busyAny) {
        let text = INST_POOL[(nextInstId - 1) % INST_POOL.length];
        let isBadBranch = false;
        let speculative = false;
        if (pendingMispredict) {
          text = 'BNE target (分支!)';
          isBadBranch = true;
          pendingMispredict = false;
        } else if ((slots[1] && slots[1].isBadBranch) || (slots[2] && slots[2].isBadBranch)) {
          text = 'SPEC 猜测指令*';
          speculative = true;
        }
        const inst = {
          id: nextInstId++,
          text,
          isBadBranch,
          speculative,
          flushed: false,
          stagesByCycle: {}
        };
        slots[0] = inst;
        historyRows.push(inst);
        if (historyRows.length > 5) historyRows.shift();
      }

      // Record stage occupation for Gantt visual
      slots.forEach((inst, stageIdx) => {
        if (inst) inst.stagesByCycle[cycle] = stageIdx;
      });

      if (flushFlash <= 0.1) {
        narEl.textContent =
          mode === 'pipeline'
            ? '✅ 5 级流水线满载运行：同一时钟拍内，5 条不同指令分别占据 IF/ID/EX/MEM/WB 五个独立电路工位，每拍都能产出 1 条完工指令（吞吐率接近 5 倍）！'
            : '🐢 关闭流水线（串行模式）：必须等上一条指令走完 5 拍彻底写回，下一条才能进场——有 4/5 的芯片电路每拍都在闲置发呆！';
      }
      updateStats();
    }

    modeBtns.forEach((b) => {
      b.addEventListener('click', () => {
        mode = b.dataset.pipeMode;
        modeBtns.forEach((x) => x.classList.toggle('active', x === b));
        resetPipe();
        stepCycle();
      });
    });

    btnMis.addEventListener('click', () => {
      if (mode !== 'pipeline') {
        mode = 'pipeline';
        modeBtns.forEach((x) => x.classList.toggle('active', x.dataset.pipeMode === 'pipeline'));
        resetPipe();
      }
      pendingMispredict = true;
      narEl.textContent = '⚠️ 已在指令队列注入一条条件分支 (BNE)！观察它进入 EX 执行阶段时，猜错的后续指令被冲刷清空的瞬间……';
    });

    btnStep.addEventListener('click', () => {
      playing = false;
      btnPlay.textContent = '▶ 继续';
      stepCycle();
    });

    btnPlay.addEventListener('click', () => {
      playing = !playing;
      btnPlay.textContent = playing ? '⏸ 暂停' : '▶ 继续';
    });

    function draw() {
      if (playing) {
        tickAccum += 0.015;
        if (tickAccum >= 1) {
          tickAccum = 0;
          stepCycle();
        }
      }
      if (flushFlash > 0) flushFlash = Math.max(0, flushFlash - 0.025);

      ctx.clearRect(0, 0, W, H);

      // Top row: 5 Physical Hardware Pipeline Stages
      const boxW = 196, gap = 22, startX = 28, topY = 18;
      STAGES.forEach((st, idx) => {
        const x = startX + idx * (boxW + gap);
        const inst = slots[idx];
        const isFlushing = flushFlash > 0.05 && idx < 2;

        LC.roundRect(ctx, x, topY, boxW, 82, 10);
        ctx.fillStyle = isFlushing
          ? `rgba(251, 113, 133, ${0.25 + flushFlash * 0.35})`
          : inst
          ? '#122138'
          : '#0a1222';
        ctx.fill();
        ctx.strokeStyle = isFlushing ? '#fb7185' : inst ? st.color : '#22314d';
        ctx.lineWidth = inst || isFlushing ? 2.2 : 1.2;
        ctx.stroke();

        ctx.fillStyle = isFlushing ? '#fda4af' : st.color;
        ctx.font = '700 12px "SF Mono", sans-serif';
        ctx.fillText(`${st.code} · ${st.name}`, x + 12, topY + 24);

        if (isFlushing) {
          ctx.fillStyle = '#fecdd3';
          ctx.font = '700 12px "SF Mono", sans-serif';
          ctx.fillText('✖ FLUSHED 冲刷作废!', x + 12, topY + 54);
        } else if (inst) {
          ctx.fillStyle = inst.isBadBranch ? '#fbbf24' : inst.speculative ? '#fda4af' : '#f8fafc';
          ctx.font = '700 12.5px "SF Mono", monospace';
          ctx.fillText(`I${inst.id}: ${inst.text}`, x + 12, topY + 54);
          ctx.fillStyle = '#94a3b8';
          ctx.font = '10px sans-serif';
          ctx.fillText(inst.speculative ? '分支猜测预执行中…' : '本工位电路满载通电', x + 12, topY + 72);
        } else {
          ctx.fillStyle = '#475569';
          ctx.font = '11px "SF Mono", monospace';
          ctx.fillText('— 空闲气泡 (Bubble) —', x + 12, topY + 54);
        }

        // Arrow to next stage
        if (idx < 4) {
          ctx.fillStyle = '#475569';
          ctx.font = '700 16px sans-serif';
          ctx.fillText('→', x + boxW + 4, topY + 47);
        }
      });

      // Bottom area: Live Space-Time Pipeline Matrix
      LC.roundRect(ctx, 28, 118, 1064, 156, 10);
      ctx.fillStyle = '#080e1c';
      ctx.fill();
      ctx.strokeStyle = '#1e2c45';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      ctx.fillStyle = '#94a3b8';
      ctx.font = '700 11px "SF Mono", sans-serif';
      ctx.fillText('指令时空重叠图 (每列=1拍)', 44, 140);

      const minCycle = Math.max(1, cycle - 10);
      const colW = 74;
      for (let c = minCycle; c <= minCycle + 10; c++) {
        const cx = 252 + (c - minCycle) * colW;
        ctx.fillStyle = c === cycle ? '#38bdf8' : '#64748b';
        ctx.font = '700 10px "SF Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`T${c}`, cx + (colW - 8) / 2, 140);
      }
      ctx.textAlign = 'left';

      historyRows.forEach((inst, rIdx) => {
        const ry = 152 + rIdx * 23;
        ctx.fillStyle = inst.flushed ? '#fb7185' : '#cbd5e1';
        ctx.font = '600 10.5px "SF Mono", monospace';
        ctx.fillText(`I${inst.id} ${inst.text}`, 44, ry + 14);

        for (let c = minCycle; c <= minCycle + 10; c++) {
          const stIdx = inst.stagesByCycle[c];
          if (stIdx !== undefined) {
            const cx = 252 + (c - minCycle) * colW;
            LC.roundRect(ctx, cx, ry, colW - 8, 18, 4);
            ctx.fillStyle = inst.flushed ? 'rgba(251, 113, 133, 0.35)' : STAGES[stIdx].color;
            ctx.fill();
            ctx.fillStyle = inst.flushed ? '#fecdd3' : '#070b14';
            ctx.font = '700 10px "SF Mono", monospace';
            ctx.textAlign = 'center';
            ctx.fillText(inst.flushed ? 'FLUSH' : STAGES[stIdx].code, cx + (colW - 8) / 2, ry + 13);
            ctx.textAlign = 'left';
          }
        }
      });

      requestAnimationFrame(draw);
    }

    resetPipe();
    stepCycle();
    draw();
  }

  /* ------------------------------------------------------------------------
     3. CHAPTER 3B: 64B CACHE LINE & SPATIAL LOCALITY RACE
     ------------------------------------------------------------------------ */
  function initCacheLineSim() {
    const canvas = document.getElementById('cacheLineCanvas');
    if (!canvas) return;
    const W = 1120, H = 245;
    const ctx = LC.setupHiDPI(canvas, W, H);

    // 4 Cache Lines x 8 elements = 32 array items
    const LINE_COLORS = ['#38bdf8', '#10b981', '#f59e0b', '#a78bfa'];
    let l1Lines = []; // max 2 cache line IDs
    let accessQueue = [];
    let currentTarget = -1;
    let lastOutcome = ''; // HIT | MISS
    let totalNs = 0;
    let hits = 0;
    let totalOps = 0;
    let animPulse = 0;
    let stepTimer = null;

    const btnSeq = document.getElementById('btnCacheSeq');
    const btnRand = document.getElementById('btnCacheRand');
    const textEl = document.getElementById('cacheLineText');
    const statsEl = document.getElementById('cacheLineStats');

    function startRun(isSequential) {
      if (stepTimer) clearInterval(stepTimer);
      l1Lines = [];
      totalNs = 0;
      hits = 0;
      totalOps = 0;
      currentTarget = -1;
      accessQueue = isSequential
        ? [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]
        : [0, 19, 9, 28, 3, 21, 14, 30, 1, 25, 11, 17, 6, 29, 8, 23];

      textEl.innerHTML = isSequential
        ? '🚀 <strong>顺序访问启动：</strong>读 arr[0] 未命中时，硬件一次顺手搬回整条 64B Cache Line (arr[0..7])——接下来连续 7 次全部 <strong>1 ns 瞬间命中</strong>！'
        : '🐢 <strong>随机跳跃访问启动：</strong>每次跳到不同内存页，刚辛辛苦苦搬进 L1 的 64B 整行只用了 1 个元素就被新行挤出去，几乎每次都付出 <strong>60 ns 慢速 RAM 代价</strong>！';

      let idx = 0;
      stepTimer = setInterval(() => {
        if (idx >= accessQueue.length) {
          clearInterval(stepTimer);
          stepTimer = null;
          return;
        }
        const elem = accessQueue[idx++];
        const lineId = Math.floor(elem / 8);
        currentTarget = elem;
        totalOps++;
        animPulse = 1.0;

        if (l1Lines.includes(lineId)) {
          hits++;
          totalNs += 1;
          lastOutcome = 'HIT';
          l1Lines = [lineId, ...l1Lines.filter((x) => x !== lineId)];
        } else {
          totalNs += 60;
          lastOutcome = 'MISS';
          l1Lines = [lineId, ...l1Lines].slice(0, 2);
        }
        statsEl.textContent = `总耗时: ${totalNs} ns · L1 命中: ${hits} / ${totalOps} (${Math.round(
          (hits / totalOps) * 100
        )}%)`;
      }, 420);
    }

    btnSeq.addEventListener('click', () => startRun(true));
    btnRand.addEventListener('click', () => startRun(false));

    function draw() {
      if (animPulse > 0) animPulse = Math.max(0, animPulse - 0.04);
      ctx.clearRect(0, 0, W, H);

      // Top: L1 Cache (2 Cache Line Slots)
      ctx.fillStyle = '#94a3b8';
      ctx.font = '700 11.5px sans-serif';
      ctx.fillText('CPU 内部 L1 缓存（仅能放 2 条 64B Cache Line，访问仅需 1 ns！）', 28, 24);

      for (let slot = 0; slot < 2; slot++) {
        const sx = 28 + slot * 540;
        const lineId = l1Lines[slot];
        LC.roundRect(ctx, sx, 36, 518, 66, 10);
        ctx.fillStyle = lineId !== undefined ? '#0f2036' : '#0a1220';
        ctx.fill();
        ctx.strokeStyle = lineId !== undefined ? LINE_COLORS[lineId] : '#22314d';
        ctx.lineWidth = lineId !== undefined ? 2 : 1.2;
        ctx.stroke();

        ctx.fillStyle = lineId !== undefined ? LINE_COLORS[lineId] : '#475569';
        ctx.font = '700 10.5px "SF Mono", monospace';
        ctx.fillText(
          lineId !== undefined ? `L1 槽位 #${slot} ← 缓存着 RAM Line #${lineId}` : `L1 槽位 #${slot} (空)`,
          sx + 12,
          55
        );

        if (lineId !== undefined) {
          for (let j = 0; j < 8; j++) {
            const elemIdx = lineId * 8 + j;
            const ex = sx + 12 + j * 62;
            const isCur = elemIdx === currentTarget;
            LC.roundRect(ctx, ex, 64, 56, 28, 5);
            ctx.fillStyle = isCur
              ? lastOutcome === 'HIT'
                ? '#10b981'
                : '#f59e0b'
              : 'rgba(255,255,255,0.06)';
            ctx.fill();
            ctx.fillStyle = isCur ? '#052e16' : '#e2e8f0';
            ctx.font = '700 10.5px "SF Mono", monospace';
            ctx.textAlign = 'center';
            ctx.fillText(`a[${elemIdx}]`, ex + 28, 82);
            ctx.textAlign = 'left';
          }
        }
      }

      // Middle: Hit / Miss Badge (radius cleanly clamped to 14)
      if (currentTarget >= 0) {
        const isHit = lastOutcome === 'HIT';
        LC.roundRect(ctx, 410, 114, 300, 28, 14);
        ctx.fillStyle = isHit ? 'rgba(16, 185, 129, 0.18)' : 'rgba(251, 113, 133, 0.2)';
        ctx.fill();
        ctx.strokeStyle = isHit ? '#10b981' : '#fb7185';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.fillStyle = isHit ? '#6ee7b7' : '#fecdd3';
        ctx.font = '700 11.5px "SF Mono", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(
          isHit
            ? `⚡ a[${currentTarget}] L1 命中! (+1 ns)`
            : `🐢 a[${currentTarget}] 未命中 → 整行批发 (+60 ns)`,
          560,
          132
        );
        ctx.textAlign = 'left';
      }

      // Bottom: Main RAM divided into 4 x 64B Cache Lines
      ctx.fillStyle = '#94a3b8';
      ctx.font = '700 11.5px sans-serif';
      ctx.fillText('主内存 RAM（按每 8 个元素 = 64 字节划为一条 Cache Line 整块搬运）', 28, 160);

      for (let line = 0; line < 4; line++) {
        const lx = 28 + line * 270;
        const inL1 = l1Lines.includes(line);
        LC.roundRect(ctx, lx, 170, 256, 62, 9);
        ctx.fillStyle = inL1 ? 'rgba(56, 189, 248, 0.08)' : '#0a1220';
        ctx.fill();
        ctx.strokeStyle = inL1 ? LINE_COLORS[line] : '#1f2d47';
        ctx.lineWidth = inL1 ? 2 : 1.2;
        ctx.stroke();

        ctx.fillStyle = LINE_COLORS[line];
        ctx.font = '700 10px "SF Mono", monospace';
        ctx.fillText(`RAM Line #${line} (64B)`, lx + 10, 186);

        for (let j = 0; j < 8; j++) {
          const elemIdx = line * 8 + j;
          const ex = lx + 8 + j * 30;
          const isCur = elemIdx === currentTarget;
          LC.roundRect(ctx, ex, 194, 27, 28, 4);
          ctx.fillStyle = isCur ? LINE_COLORS[line] : '#131f36';
          ctx.fill();
          ctx.fillStyle = isCur ? '#070b14' : '#cbd5e1';
          ctx.font = '700 9.5px "SF Mono", monospace';
          ctx.textAlign = 'center';
          ctx.fillText(String(elemIdx), ex + 13.5, 212);
          ctx.textAlign = 'left';
        }
      }

      requestAnimationFrame(draw);
    }

    draw();
  }

  /* ------------------------------------------------------------------------
     4. CHAPTER 4C: DMA ENGINE VS CPU-PIO TRANSFER ANIMATION
     ------------------------------------------------------------------------ */
  function initDmaSim() {
    const canvas = document.getElementById('dmaCanvas');
    if (!canvas) return;
    const W = 1120, H = 250;
    const ctx = LC.setupHiDPI(canvas, W, H);

    let mode = 'dma'; // pio | dma
    let active = false;
    let progress = 0; // 0..100
    let desktopAngle = 0;
    let irqFlash = 0;
    let t = 0;

    const modeBtns = document.querySelectorAll('#dmaModeControl .seg-btn');
    const btnStart = document.getElementById('btnStartDma');
    const textEl = document.getElementById('dmaText');
    const metEl = document.getElementById('dmaMetrics');

    modeBtns.forEach((b) => {
      b.addEventListener('click', () => {
        mode = b.dataset.dmaMode;
        modeBtns.forEach((x) => x.classList.toggle('active', x === b));
        active = false;
        progress = 0;
        irqFlash = 0;
        if (mode === 'pio') {
          textEl.textContent =
            '⚠️ 传统 PIO 模式：没有 DMA 帮忙，CPU 必须亲自把 512MB 视频逐字从 SSD 读进寄存器再写到 RAM——传输期间右侧的“桌面动画”会彻底卡顿！点击右侧按钮测试。';
          metEl.textContent = 'CPU 算力释放: 0% (传输时卡死)';
          metEl.className = 'mono text-rose';
        } else {
          textEl.textContent =
            '✅ 现代 DMA 模式：CPU 仅花 1 微秒向 DMA 控制器下发一条任务单，随后全程自由渲染桌面；DMA 控制器走 PCIe 专线直灌 RAM，送完敲响中断通知 CPU！';
          metEl.textContent = 'CPU 算力释放: 96% (极其流畅)';
          metEl.className = 'mono text-cyan';
        }
      });
    });

    btnStart.addEventListener('click', () => {
      active = true;
      progress = 0;
      irqFlash = 0;
    });

    function draw() {
      t += 0.03;
      if (irqFlash > 0) irqFlash = Math.max(0, irqFlash - 0.025);

      if (active) {
        progress += mode === 'dma' ? 0.9 : 0.55;
        if (progress >= 100) {
          progress = 100;
          active = false;
          if (mode === 'dma') irqFlash = 1.0;
        }
      }

      // Desktop animation inside CPU: freezes/stutters in PIO mode while copying!
      const cpuStalled = active && mode === 'pio';
      if (!cpuStalled) desktopAngle += 0.08;
      else if (Math.random() < 0.08) desktopAngle += 0.03; // laggy stutter

      ctx.clearRect(0, 0, W, H);

      // 4 Hardware Blocks: CPU (Top Left), RAM (Top Right), SSD (Bottom Left), DMA (Bottom Center)
      // 1. CPU
      LC.roundRect(ctx, 36, 22, 310, 92, 12);
      ctx.fillStyle = cpuStalled ? 'rgba(251, 113, 133, 0.16)' : '#0f1c33';
      ctx.fill();
      ctx.strokeStyle = cpuStalled ? '#fb7185' : irqFlash > 0.1 ? '#f59e0b' : '#38bdf8';
      ctx.lineWidth = 2.2;
      ctx.stroke();

      ctx.fillStyle = cpuStalled ? '#fda4af' : '#38bdf8';
      ctx.font = '700 13px sans-serif';
      ctx.fillText('CPU 处理器核心', 52, 46);
      ctx.fillStyle = '#cbd5e1';
      ctx.font = '11px sans-serif';
      ctx.fillText(
        cpuStalled
          ? '🔥 正在死命搬运 SSD 字节… 画面卡死!'
          : irqFlash > 0.1
          ? '⚡ 收到 DMA IRQ：512MB 全部到齐！'
          : '✅ 自由运行桌面 UI 与其他 App',
        52,
        68
      );

      // Mini spinning smooth/stuttering wheel inside CPU representing user experience
      const wx = 310, wy = 68;
      ctx.save();
      ctx.translate(wx, wy);
      ctx.rotate(desktopAngle);
      ctx.strokeStyle = cpuStalled ? '#fb7185' : '#10b981';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(0, 0, 16, 0, Math.PI * 1.45);
      ctx.stroke();
      ctx.restore();
      ctx.fillStyle = '#94a3b8';
      ctx.font = '9.5px "SF Mono", monospace';
      ctx.fillText(cpuStalled ? 'FPS: 4' : 'FPS: 120', 284, 102);

      // 2. RAM
      LC.roundRect(ctx, 760, 22, 322, 92, 12);
      ctx.fillStyle = '#0d221d';
      ctx.fill();
      ctx.strokeStyle = '#10b981';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#10b981';
      ctx.font = '700 13px sans-serif';
      ctx.fillText('RAM 主内存接收缓冲区', 778, 46);
      // Fill bar inside RAM
      LC.roundRect(ctx, 778, 64, 286, 22, 6);
      ctx.fillStyle = '#070b14';
      ctx.fill();
      LC.roundRect(ctx, 778, 64, (286 * progress) / 100, 22, 6);
      ctx.fillStyle = '#10b981';
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 11px "SF Mono", monospace';
      ctx.fillText(`已接收视频数据: ${Math.round((512 * progress) / 100)} / 512 MB`, 788, 79);

      // 3. NVMe SSD
      LC.roundRect(ctx, 36, 152, 265, 76, 12);
      ctx.fillStyle = '#1a142e';
      ctx.fill();
      ctx.strokeStyle = '#c084fc';
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.fillStyle = '#c084fc';
      ctx.font = '700 13px sans-serif';
      ctx.fillText('NVMe SSD 固态硬盘', 52, 178);
      ctx.fillStyle = '#cbd5e1';
      ctx.font = '11px "SF Mono", monospace';
      ctx.fillText('源文件: 4K_Movie.mp4 (512MB)', 52, 202);

      // 4. DMA Controller
      LC.roundRect(ctx, 430, 152, 260, 76, 12);
      ctx.fillStyle = mode === 'dma' ? '#1f1a0d' : '#0d1320';
      ctx.fill();
      ctx.strokeStyle = mode === 'dma' ? '#f59e0b' : '#334155';
      ctx.lineWidth = mode === 'dma' ? 2.2 : 1.2;
      ctx.stroke();
      ctx.fillStyle = mode === 'dma' ? '#fbbf24' : '#475569';
      ctx.font = '700 13px sans-serif';
      ctx.fillText('DMA 控制器 (专职搬运硬件)', 448, 178);
      ctx.fillStyle = mode === 'dma' ? '#fde68a' : '#475569';
      ctx.font = '10.5px sans-serif';
      ctx.fillText(
        mode === 'dma'
          ? active
            ? '🚚 正在免 CPU 高速直传 RAM…'
            : '待命：等待 CPU 下发快递单'
          : '（已禁用：传统 PIO 模式）',
        448,
        202
      );

      // Draw Transfer Paths & Animated Packets!
      if (mode === 'pio') {
        const seg1 = [[168, 152], [168, 114]];
        const seg2 = [[346, 68], [760, 68]];
        drawArrowPath(ctx, seg1, '#fb7185', 4, active ? 0.65 : 0.25);
        drawArrowPath(ctx, seg2, '#fb7185', 4, active ? 0.65 : 0.25);
        if (active) {
          for (let k = 0; k < 2; k++) {
            const p1 = (t * 0.8 + k * 0.5) % 1;
            const [x1, y1] = pointAlongPolyline(seg1, p1);
            ctx.beginPath();
            ctx.arc(x1, y1, 5.5, 0, Math.PI * 2);
            ctx.fillStyle = '#fb7185';
            ctx.fill();
          }
          for (let k = 0; k < 3; k++) {
            const p2 = (t * 0.65 + k * 0.33) % 1;
            const [x2, y2] = pointAlongPolyline(seg2, p2);
            ctx.beginPath();
            ctx.arc(x2, y2, 6, 0, Math.PI * 2);
            ctx.fillStyle = '#fb7185';
            ctx.shadowColor = '#fb7185';
            ctx.shadowBlur = 12;
            ctx.fill();
            ctx.shadowBlur = 0;
          }
        }
        ctx.fillStyle = '#fda4af';
        ctx.font = '700 10.5px sans-serif';
        ctx.fillText('PIO 慢速路径：每字节先读进 CPU 寄存器，再由 CPU 写进 RAM！', 385, 50);
      } else {
        // Control line: Clean L-elbow CPU -> DMA (avoids crossing text!)
        const ctrlPath = [[346, 86], [468, 86], [468, 152]];
        drawArrowPath(ctx, ctrlPath, '#f59e0b', 2.4, 0.5);
        ctx.fillStyle = '#fbbf24';
        ctx.font = '600 10px sans-serif';
        ctx.fillText('① 下发1条DMA快递单 / ③ 完工IRQ中断', 480, 118);

        // High-speed bypass highway: SSD -> DMA -> RAM!
        const dmaPath = [
          [301, 190],
          [430, 190],
          [690, 190],
          [920, 190],
          [920, 114]
        ];
        drawArrowPath(ctx, dmaPath, '#38bdf8', 5, active ? 0.6 : 0.25);
        ctx.fillStyle = '#38bdf8';
        ctx.font = '700 11px sans-serif';
        ctx.fillText('② PCIe DMA 直达专线（完全绕开 CPU！）', 715, 214);

        if (active) {
          for (let k = 0; k < 5; k++) {
            const p = (t * 0.7 + k * 0.2) % 1;
            const [px, py] = pointAlongPolyline(dmaPath, p);
            LC.roundRect(ctx, px - 10, py - 6, 20, 12, 4);
            ctx.fillStyle = '#38bdf8';
            ctx.shadowColor = '#38bdf8';
            ctx.shadowBlur = 12;
            ctx.fill();
            ctx.shadowBlur = 0;
          }
        }
        if (irqFlash > 0.05) {
          const [ix, iy] = pointAlongPolyline([[468, 152], [468, 86], [346, 86]], 1 - irqFlash);
          ctx.beginPath();
          ctx.arc(ix, iy, 8, 0, Math.PI * 2);
          ctx.fillStyle = '#f59e0b';
          ctx.shadowColor = '#f59e0b';
          ctx.shadowBlur = 16;
          ctx.fill();
          ctx.shadowBlur = 0;
        }
      }

      requestAnimationFrame(draw);
    }

    draw();
  }

  document.addEventListener('DOMContentLoaded', () => {
    initWholeArchTheater();
    initPipelineSim();
    initCacheLineSim();
    initDmaSim();
  });
})();
