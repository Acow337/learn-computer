/* ==========================================================================
   Part II: Operating System Interactive Simulations (Ch 5 - Ch 8) (sim-os.js)
   ========================================================================== */
(function () {
  const LC = (window.LearnComputer = window.LearnComputer || {});

  /* ------------------------------------------------------------------------
     CHAPTER 5: Interactive Laptop Boot Sequence
     ------------------------------------------------------------------------ */
  function initBootSim() {
    const listEl = document.getElementById('bootStepsList');
    const screenEl = document.getElementById('bootScreenContent');
    const stageTagEl = document.getElementById('bootStageTag');
    const flowEl = document.getElementById('bootHardwareFlow');
    const btnAuto = document.getElementById('btnBootAuto');
    const btnReset = document.getElementById('btnBootReset');
    const btnPowerBig = document.getElementById('btnPowerBig');
    if (!listEl) return;

    const STAGES = [
      {
        title: '1. 供电稳压 & CPU 硬件复位 (Reset Vector)',
        desc: '按下电源键，PMIC 稳压输出 Power Good 信号；CPU 硬件写死把 PC 指向主板 ROM 固定地址。',
        tag: 'STAGE 1 · POWER & RESET',
        hwFlow: '电池 11.4V → PMIC 稳压 → CPU PC=0xFFFFFFF0',
        screen:
          '[0.00s] PMIC: 供电轨稳定 (0.9V CPU / 1.1V RAM / 3.3V SSD)\n' +
          '[0.02s] CLOCK: 晶振锁定 4.0 GHz 主频\n' +
          '[0.03s] CPU RESET: 内存此刻全为空白，强制跳转只读固件 ROM...'
      },
      {
        title: '2. 固件自检 (UEFI / BIOS POST)',
        desc: '焊在主板上的只读芯片苏醒：检测内存条、点亮屏幕、扫描 PCIe 上的 NVMe 固态硬盘。',
        tag: 'STAGE 2 · UEFI FIRMWARE',
        hwFlow: 'UEFI ROM 接管 → 初始化 DRAM 内存控制器 → 发现 SSD',
        screen:
          '==============================================\n' +
          '  UEFI FIRMWARE v3.4  —  硬件开机自检 (POST)\n' +
          '==============================================\n' +
          '  [OK] CPU: 10-Core Silicon SoC\n' +
          '  [OK] RAM: 16384 MB LPDDR5 初始化完成\n' +
          '  [OK] NVMe SSD: 发现 EFI 系统引导分区\n' +
          '  >> 正在将控制权移交给 Bootloader...'
      },
      {
        title: '3. 引导加载程序 (Bootloader)',
        desc: 'UEFI 从 SSD 的 EFI 分区读取 Bootloader，把几百 MB 的操作系统内核镜像搬进 RAM！',
        tag: 'STAGE 3 · BOOTLOADER',
        hwFlow: 'SSD (EFI 分区) ══PCIe══▶ RAM 内存加载 Kernel',
        screen:
          '  [BOOTLOADER] 读取 /EFI/BOOT/kernel.img\n' +
          '  ████████████████████████████ 100%\n\n' +
          '  • 已将操作系统内核搬运至物理内存 0x00100000\n' +
          '  • 关闭实模式，开启 64 位分页与保护模式\n' +
          '  >> 跳转执行 Kernel 入口点 start_kernel()!'
      },
      {
        title: '4. 操作系统内核初始化 (Kernel Init)',
        desc: '内核夺取最高权限 (Ring 0)：建立虚拟内存页表、注册中断处理表、加载键盘/显卡/Wi-Fi 驱动。',
        tag: 'STAGE 4 · OS KERNEL RING 0',
        hwFlow: 'OS 内核驻留内存 → 接管中断表 / 调度器 / 全部驱动',
        screen:
          '[0.68s] kernel: 建立 MMU 页表与虚拟内存空间\n' +
          '[0.81s] kernel: 注册时钟中断 (1000Hz) 与键盘 IRQ\n' +
          '[0.95s] kernel: 挂载 SSD 根文件系统 (/)\n' +
          '[1.12s] kernel: 加载 GPU、声卡、触控板与 Wi-Fi 驱动\n' +
          '[1.24s] kernel: 启动 1 号进程 (init / launchd)...'
      },
      {
        title: '5. 桌面环境诞生 (Window Server & GUI)',
        desc: '用户态图形服务接管屏幕显存，画出壁纸、任务栏与登录界面——你的笔记本彻底“活”过来了！',
        tag: 'STAGE 5 · DESKTOP READY',
        hwFlow: '窗口服务 → GPU 合成桌面 → 60Hz 画面点亮屏幕!',
        htmlScreen: `
          <div style="border:1px solid rgba(16,185,129,0.45); border-radius:10px; overflow:hidden; background:linear-gradient(145deg,#0a2239,#0f172a); font-family:var(--font-sans);">
            <div style="display:flex; justify-content:space-between; padding:6px 12px; background:rgba(255,255,255,0.08); font-size:0.74rem; color:#e2e8f0;">
              <span>💻 OS Desktop</span>
              <span>Wi-Fi ● &nbsp; 🔋 98%</span>
            </div>
            <div style="padding:26px 14px; text-align:center;">
              <div style="font-size:1.1rem; font-weight:700; color:#6ee7b7; margin-bottom:6px;">✨ 欢迎回来，学习者！</div>
              <div style="font-size:0.78rem; color:#94a3b8; margin-bottom:18px;">硬件自检 → 引导 → 内核 → 桌面全链路完成 (~2.8s)</div>
              <div style="display:inline-flex; gap:10px; padding:6px 14px; border-radius:10px; background:rgba(255,255,255,0.07); border:1px solid rgba(255,255,255,0.12); font-size:0.76rem; color:#e2e8f0;">
                <span>🌐 浏览器</span>
                <span>📝 笔记</span>
                <span>🎵 音乐</span>
                <span>⚙️ 终端</span>
              </div>
            </div>
          </div>`
      }
    ];

    let currentStep = -1;
    let timer = null;

    function render() {
      listEl.innerHTML = '';
      STAGES.forEach((st, idx) => {
        const div = document.createElement('div');
        let cls = 'boot-step-item';
        if (idx === currentStep) cls += ' active';
        else if (idx < currentStep) cls += ' done';
        div.className = cls;
        div.innerHTML = `
          <div class="boot-step-num">${idx < currentStep ? '✓' : idx + 1}</div>
          <div>
            <div style="font-weight:700; font-size:0.88rem; color:var(--text-primary)">${st.title}</div>
            <div style="font-size:0.78rem; color:var(--text-secondary); margin-top:0.15rem">${st.desc}</div>
          </div>
        `;
        div.addEventListener('click', () => {
          stopAuto();
          currentStep = idx;
          render();
        });
        listEl.appendChild(div);
      });

      if (currentStep < 0) {
        stageTagEl.textContent = 'POWER OFF';
        stageTagEl.style.color = '#64748b';
        screenEl.style.color = '#475569';
        screenEl.textContent =
          '\n\n          [ 屏幕漆黑 · 内存一片空白 ]\n\n' +
          '    点击右下角 ⏻ 电源键，观察笔记本如何从零苏醒';
        flowEl.textContent = '当前状态：关机断电（只有 SSD 与主板 UEFI ROM 保留数据）';
      } else {
        const st = STAGES[currentStep];
        stageTagEl.textContent = st.tag;
        stageTagEl.style.color = currentStep === 4 ? '#10b981' : '#38bdf8';
        screenEl.style.color = currentStep === 4 ? '#a7f3d0' : '#cbd5e1';
        if (st.htmlScreen) {
          screenEl.innerHTML = st.htmlScreen;
        } else {
          screenEl.textContent = st.screen;
        }
        flowEl.textContent = '硬件/系统接力：' + st.hwFlow;
      }
    }

    function stopAuto() {
      if (timer) {
        clearInterval(timer);
        timer = null;
      }
    }

    function startColdBoot() {
      stopAuto();
      currentStep = 0;
      render();
      timer = setInterval(() => {
        if (currentStep < STAGES.length - 1) {
          currentStep++;
          render();
        } else {
          stopAuto();
        }
      }, 1500);
    }

    btnAuto.addEventListener('click', startColdBoot);
    btnPowerBig.addEventListener('click', startColdBoot);
    btnReset.addEventListener('click', () => {
      stopAuto();
      currentStep = -1;
      render();
    });

    render();
  }

  /* ------------------------------------------------------------------------
     CHAPTER 6: Live OS Process & Time-Slicing CPU Scheduler
     ------------------------------------------------------------------------ */
  function initSchedulerSim() {
    const canvas = document.getElementById('schedulerCanvas');
    if (!canvas) return;
    const W = 1120, H = 230;
    const ctx = LC.setupHiDPI(canvas, W, H);

    const apps = [
      { id: 0, name: '🎵 音乐播放', color: '#38bdf8', state: 'RUNNING', pc: 0x1040, progress: 15, ioTimer: 0 },
      { id: 1, name: '🌐 浏览器', color: '#10b981', state: 'READY', pc: 0x22a0, progress: 8, ioTimer: 0 },
      { id: 2, name: '💬 聊天软件', color: '#f59e0b', state: 'READY', pc: 0x3b10, progress: 12, ioTimer: 0 },
      { id: 3, name: '🎬 视频渲染', color: '#a78bfa', state: 'READY', pc: 0x4f00, progress: 5, ioTimer: 0 }
    ];

    let activeIdx = 0;
    let quantum = 4; // ticks
    let sliceTick = 0;
    let switchCount = 0;
    let paused = false;
    let fastMode = false;
    let tickAccum = 0;

    // Rolling Gantt bar history (array of { appIdx or -1 for Context Switch / -2 for Idle })
    const history = [];
    const MAX_HIST = 90;

    const appsBar = document.getElementById('schedAppsBar');
    const switchEl = document.getElementById('schedSwitchCount');
    const logEl = document.getElementById('schedStatusLog');
    const quantumSlider = document.getElementById('quantumSlider');
    const quantumLabel = document.getElementById('quantumLabel');
    const btnPause = document.getElementById('btnSchedPause');
    const speedBtns = document.querySelectorAll('#schedSpeedMode .seg-btn');

    function renderCards() {
      appsBar.innerHTML = '';
      apps.forEach((app) => {
        const card = document.createElement('div');
        card.className =
          'app-pcb-card' +
          (app.state === 'RUNNING' ? ' running' : app.state === 'WAITING' ? ' blocked' : '');
        card.innerHTML = `
          <div class="pcb-head">
            <span style="color:${app.color}">${app.name}</span>
            <span class="state-pill ${app.state}">${app.state}</span>
          </div>
          <div style="height:6px; background:#1e293b; border-radius:99px; overflow:hidden; margin:0.35rem 0;">
            <div style="height:100%; width:${app.progress}%; background:${app.color}; transition:width 0.12s;"></div>
          </div>
          <div class="pcb-regs">PCB现场 · PC: 0x${app.pc.toString(16).toUpperCase()}</div>
          <button class="btn btn-sm" style="width:100%" data-io-app="${app.id}">
            ${app.state === 'WAITING' ? '⏳ 等待磁盘/网络中…' : '💾 触发 I/O 等待'}
          </button>
        `;
        appsBar.appendChild(card);
      });

      appsBar.querySelectorAll('[data-io-app]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const idx = Number(btn.dataset.ioApp);
          const a = apps[idx];
          if (a.state === 'WAITING') return;
          a.state = 'WAITING';
          a.ioTimer = 14;
          if (activeIdx === idx) {
            logEl.textContent = `⚡ ${a.name} 正在等磁盘/网络 I/O！操作系统立刻剥夺 CPU，毫不浪费地切给下一个就绪进程！`;
            scheduleNext();
          } else {
            logEl.textContent = `⏳ ${a.name} 进入阻塞队列 (WAITING)，I/O 完成后将由中断唤醒回到就绪队列。`;
          }
          renderCards();
        });
      });
    }

    function scheduleNext() {
      // Find next READY app round-robin
      let found = -1;
      for (let step = 1; step <= apps.length; step++) {
        const cand = (activeIdx + step) % apps.length;
        if (apps[cand].state === 'READY' || apps[cand].state === 'RUNNING') {
          found = cand;
          break;
        }
      }
      if (activeIdx >= 0 && apps[activeIdx].state === 'RUNNING') {
        apps[activeIdx].state = 'READY';
      }
      if (found >= 0) {
        if (found !== activeIdx) {
          switchCount++;
          switchEl.textContent = `上下文切换: ${switchCount} 次`;
          history.push(-1); // Context Switch slice marker
          if (history.length > MAX_HIST) history.shift();
        }
        activeIdx = found;
        apps[activeIdx].state = 'RUNNING';
        sliceTick = 0;
      } else {
        activeIdx = -1;
      }
    }

    function stepScheduler() {
      // Decrement waiting I/O timers
      apps.forEach((a) => {
        if (a.state === 'WAITING') {
          a.ioTimer--;
          if (a.ioTimer <= 0) {
            a.state = 'READY';
            if (activeIdx === -1) scheduleNext();
          }
        }
      });

      if (activeIdx >= 0 && apps[activeIdx].state === 'RUNNING') {
        const cur = apps[activeIdx];
        cur.pc += 4;
        cur.progress = (cur.progress + 1.8) % 100;
        history.push(activeIdx);
        if (history.length > MAX_HIST) history.shift();
        sliceTick++;

        if (sliceTick >= quantum) {
          scheduleNext();
          if (!fastMode && activeIdx >= 0) {
            logEl.textContent = `🔄 时钟中断触发！OS 保存旧进程寄存器到 PCB，切换至「${apps[activeIdx].name}」继续执行。`;
          }
        }
      } else {
        history.push(-2); // Idle
        if (history.length > MAX_HIST) history.shift();
        scheduleNext();
      }
      renderCards();
    }

    quantumSlider.addEventListener('input', () => {
      quantum = Number(quantumSlider.value);
      quantumLabel.textContent = quantum + ' ms';
    });

    btnPause.addEventListener('click', () => {
      paused = !paused;
      btnPause.textContent = paused ? '▶ 继续' : '⏸ 暂停';
    });

    speedBtns.forEach((b) => {
      b.addEventListener('click', () => {
        fastMode = b.dataset.mode === 'fast';
        speedBtns.forEach((x) => x.classList.toggle('active', x === b));
        if (fastMode) {
          logEl.textContent = '🚀 真实高速视角：单核 CPU 在 4 个任务间极速切换，下方 4 条进度条看起来就像“完全同时在推进”！';
        } else {
          logEl.textContent = '🔍 慢动作透视：你可以清晰看到同一瞬间其实只有 1 个程序占据 CPU，亮白色竖条即“上下文切换”开销！';
        }
      });
    });

    function draw() {
      if (!paused) {
        tickAccum += fastMode ? 0.55 : 0.085;
        while (tickAccum >= 1) {
          tickAccum -= 1;
          stepScheduler();
        }
      }

      ctx.clearRect(0, 0, W, H);

      // Left: Active CPU Core Indicator Box
      LC.roundRect(ctx, 20, 22, 230, 186, 12);
      ctx.fillStyle = '#0d172b';
      ctx.fill();
      const curApp = activeIdx >= 0 ? apps[activeIdx] : null;
      ctx.strokeStyle = curApp ? curApp.color : '#334155';
      ctx.lineWidth = 2.2;
      ctx.stroke();

      ctx.fillStyle = '#94a3b8';
      ctx.font = '700 11px "SF Mono", monospace';
      ctx.fillText('SINGLE CPU CORE #0', 36, 46);

      if (curApp) {
        ctx.fillStyle = curApp.color;
        ctx.font = '700 20px sans-serif';
        ctx.fillText(curApp.name, 36, 90);
        ctx.fillStyle = '#e2e8f0';
        ctx.font = '600 12px "SF Mono", monospace';
        ctx.fillText(`当前执行指令: 0x${curApp.pc.toString(16).toUpperCase()}`, 36, 122);
        ctx.fillStyle = '#94a3b8';
        ctx.fillText(`本时间片剩余: ${Math.max(0, quantum - sliceTick)} / ${quantum} ms`, 36, 146);

        // Slice countdown bar
        ctx.fillStyle = '#1e293b';
        LC.roundRect(ctx, 36, 162, 196, 14, 7);
        ctx.fill();
        ctx.fillStyle = curApp.color;
        LC.roundRect(ctx, 36, 162, 196 * (1 - sliceTick / quantum), 14, 7);
        ctx.fill();
      } else {
        ctx.fillStyle = '#64748b';
        ctx.font = '700 18px sans-serif';
        ctx.fillText('CPU 空闲休眠中', 36, 108);
      }

      // Right: Live Scrolling Gantt Timeline
      LC.roundRect(ctx, 270, 22, 830, 186, 12);
      ctx.fillStyle = '#080e1c';
      ctx.fill();
      ctx.strokeStyle = '#1e2c45';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      ctx.fillStyle = '#cbd5e1';
      ctx.font = '700 12px sans-serif';
      ctx.fillText('CPU 实时时间片切片图（每一瞬间只执行 1 个进程，白色细缝 = 内核上下文切换）', 290, 46);

      // Legend
      apps.forEach((a, i) => {
        const lx = 290 + i * 135;
        ctx.fillStyle = a.color;
        ctx.fillRect(lx, 60, 11, 11);
        ctx.fillStyle = '#94a3b8';
        ctx.font = '11px sans-serif';
        ctx.fillText(a.name, lx + 16, 70);
      });
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(840, 60, 4, 11);
      ctx.fillStyle = '#94a3b8';
      ctx.fillText('上下文切换', 850, 70);

      // Draw scrolling slices
      const barX = 290, barY = 92, barW = 790, barH = 74;
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(barX, barY, barW, barH);

      const slotW = barW / MAX_HIST;
      history.forEach((val, idx) => {
        const x = barX + idx * slotW;
        if (val === -1) {
          // Context Switch spike!
          ctx.fillStyle = '#f8fafc';
          ctx.fillRect(x, barY - 6, Math.max(2, slotW * 0.55), barH + 12);
        } else if (val === -2) {
          ctx.fillStyle = '#1e293b';
          ctx.fillRect(x, barY, slotW - 1, barH);
        } else {
          ctx.fillStyle = apps[val].color;
          ctx.fillRect(x, barY + 4, slotW - 0.8, barH - 8);
        }
      });

      ctx.fillStyle = '#64748b';
      ctx.font = '10.5px "SF Mono", monospace';
      ctx.fillText('← 过去时间                                                                      现在 (Now) →', 290, 192);

      requestAnimationFrame(draw);
    }

    renderCards();
    draw();
  }

  /* ------------------------------------------------------------------------
     CHAPTER 7: Virtual Memory MMU Page Table + Page Fault + Syscall
     ------------------------------------------------------------------------ */
  function initVirtualMemorySim() {
    const canvas = document.getElementById('vmCanvas');
    if (!canvas) return;
    const W = 360, H = 250;
    const ctx = LC.setupHiDPI(canvas, W, H);

    // Virtual pages for Process A and Process B
    const pages = {
      A: [
        { pid: 'A', vaddr: '0x0000', label: '网页代码', loc: 'RAM', frame: 2 },
        { pid: 'A', vaddr: '0x1000', label: '图片缓存', loc: 'RAM', frame: 5 },
        { pid: 'A', vaddr: '0x2000', label: '后台标签', loc: 'SWAP', frame: 0 }
      ],
      B: [
        { pid: 'B', vaddr: '0x0000', label: '笔记正文', loc: 'RAM', frame: 0 },
        { pid: 'B', vaddr: '0x1000', label: '撤销历史', loc: 'RAM', frame: 3 },
        { pid: 'B', vaddr: '0x2000', label: '旧附件', loc: 'SWAP', frame: 1 }
      ]
    };

    const physicalRam = [
      { id: 0, addr: '0x8000', owner: 'B:0x0000 (笔记正文)' },
      { id: 1, addr: '0x9000', owner: 'OS 内核常驻代码' },
      { id: 2, addr: '0xA000', owner: 'A:0x0000 (网页代码)' },
      { id: 3, addr: '0xB000', owner: 'B:0x1000 (撤销历史)' },
      { id: 4, addr: '0xC000', owner: '空闲物理帧 (Free)' },
      { id: 5, addr: '0xD000', owner: 'A:0x1000 (图片缓存)' }
    ];

    const swapDisk = [
      { id: 0, label: 'SSD-Swap #0 · A:0x2000' },
      { id: 1, label: 'SSD-Swap #1 · B:0x2000' }
    ];

    let selectedPage = pages.A[0];
    let beamAnim = 0;
    let isFaulting = false;

    const elPagesA = document.getElementById('vmPagesA');
    const elPagesB = document.getElementById('vmPagesB');
    const elPhys = document.getElementById('vmPhysicalFrames');
    const elSwap = document.getElementById('vmSwapFrames');
    const explainEl = document.getElementById('vmExplainBox');
    const btnSyscall = document.getElementById('btnSyscallDemo');
    const syscallLbl = document.getElementById('syscallAnimLabel');

    function renderAll() {
      const renderProc = (container, list, color) => {
        container.innerHTML = '';
        list.forEach((p) => {
          const btn = document.createElement('button');
          btn.className = 'vm-page-btn' + (selectedPage === p ? ' selected' : '');
          btn.innerHTML = `
            <span style="color:${color}">${p.vaddr} · ${p.label}</span>
            <span class="${p.loc === 'SWAP' ? 'text-rose' : 'text-emerald'}">${
              p.loc === 'SWAP' ? 'SWAP' : 'RAM#' + p.frame
            }</span>
          `;
          btn.addEventListener('click', () => selectPage(p));
          container.appendChild(btn);
        });
      };

      renderProc(elPagesA, pages.A, '#38bdf8');
      renderProc(elPagesB, pages.B, '#a78bfa');

      elPhys.innerHTML = physicalRam
        .map((f) => {
          const active = selectedPage && selectedPage.loc === 'RAM' && selectedPage.frame === f.id;
          return `<div class="vm-frame ${active ? 'mapped-active' : ''}">
            <span class="text-amber">帧#${f.id} (${f.addr})</span>
            <span style="color:${active ? '#a7f3d0' : '#94a3b8'}">${f.owner}</span>
          </div>`;
        })
        .join('');

      elSwap.innerHTML = swapDisk
        .map((s) => {
          const active = selectedPage && selectedPage.loc === 'SWAP' && selectedPage.frame === s.id;
          return `<div class="vm-frame ${active ? 'swap-fault' : ''}">
            <span class="text-rose">${s.label}</span>
            <span>${active ? '⚠ 缺页调入中' : '硬盘暂存'}</span>
          </div>`;
        })
        .join('');
    }

    function selectPage(p) {
      selectedPage = p;
      beamAnim = 0;

      if (p.loc === 'SWAP') {
        isFaulting = true;
        explainEl.innerHTML = `<strong class="text-rose">🚨 触发缺页中断 (Page Fault)！</strong>进程 ${p.pid} 的虚拟页 <code class="mono">${p.vaddr}</code> 之前被挪去了 SSD 交换区。操作系统立刻暂停该进程，从 SSD 把数据搬进空闲物理帧 <strong>#4 (0xC000)</strong> 并更新页表！`;
        renderAll();

        // After 1.1s, swap it into physical frame 4 automatically!
        setTimeout(() => {
          const prevSwapId = p.frame;
          p.loc = 'RAM';
          p.frame = 4;
          physicalRam[4].owner = `${p.pid}:${p.vaddr} (${p.label} · 刚调入!)`;
          swapDisk[prevSwapId].label = `SSD-Swap #${prevSwapId} · (已调回 RAM)`;
          isFaulting = false;
          beamAnim = 0;
          explainEl.innerHTML = `<strong class="text-emerald">✅ 缺页修复完成！</strong>现在 <code class="mono">${p.pid}:${p.vaddr}</code> 已驻留在真实物理内存 <strong>帧#4 (0xC000)</strong>，应用程序完全察觉不到刚才发生了磁盘搬运！`;
          renderAll();
        }, 1250);
      } else {
        isFaulting = false;
        const phys = physicalRam[p.frame];
        explainEl.innerHTML = `<strong class="text-emerald">⚡ MMU 硬件极速翻译成功！</strong>进程 ${p.pid} 以为自己访问的是 <code class="mono">${p.vaddr}</code>，MMU 查页表瞬间将其映射到真实物理地址 <strong class="mono text-amber">${phys.addr} (帧#${p.frame})</strong>——即便进程 A 和 B 都写 <code class="mono">0x0000</code>，底层也完全隔离！`;
        renderAll();
      }
    }

    // Syscall mini animation button
    let syscallStep = 0;
    btnSyscall.addEventListener('click', () => {
      if (syscallStep > 0) return;
      const msgs = [
        '1/4 [Ring 3] App 执行 read() → 触发软中断陷入内核',
        '2/4 [Ring 0] 内核校验文件权限 → 合法放行！',
        '3/4 [Ring 0] 驱动读取 SSD 数据写入内核缓冲区',
        '4/4 [Ring 3] 数据复制回 App 虚拟内存，返回继续运行 ✓'
      ];
      syscallStep = 1;
      syscallLbl.style.color = '#10b981';
      syscallLbl.textContent = msgs[0];
      let i = 1;
      const iv = setInterval(() => {
        if (i < msgs.length) {
          syscallLbl.textContent = msgs[i++];
        } else {
          clearInterval(iv);
          syscallStep = 0;
        }
      }, 900);
    });

    function drawMMU() {
      beamAnim = Math.min(1, beamAnim + 0.04);
      ctx.clearRect(0, 0, W, H);

      const p = selectedPage;
      const accent = isFaulting ? '#fb7185' : '#10b981';

      // Input Virtual Address Box
      LC.roundRect(ctx, 18, 22, 324, 52, 9);
      ctx.fillStyle = '#131d31';
      ctx.fill();
      ctx.strokeStyle = p.pid === 'A' ? '#38bdf8' : '#a78bfa';
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.fillStyle = '#94a3b8';
      ctx.font = '600 10px sans-serif';
      ctx.fillText(`输入：进程 ${p.pid} 看到的虚拟地址`, 32, 42);
      ctx.fillStyle = '#f8fafc';
      ctx.font = '700 14px "SF Mono", monospace';
      ctx.fillText(`PID ${p.pid === 'A' ? '102' : '205'} · VAddr ${p.vaddr} (${p.label})`, 32, 63);

      // Animated vertical arrow to MMU
      ctx.strokeStyle = accent;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(180, 74);
      ctx.lineTo(180, 74 + 34 * beamAnim);
      ctx.stroke();

      // Middle: MMU Hardware + TLB Box
      LC.roundRect(ctx, 38, 108, 284, 56, 10);
      ctx.fillStyle = isFaulting ? 'rgba(251, 113, 133, 0.16)' : 'rgba(16, 185, 129, 0.14)';
      ctx.fill();
      ctx.strokeStyle = accent;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = accent;
      ctx.font = '700 12px "SF Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(isFaulting ? '⚠ MMU 发现页不在内存 (Page Fault!)' : '⚡ MMU 查页表 + TLB 快表翻译', 180, 132);
      ctx.fillStyle = '#cbd5e1';
      ctx.font = '10.5px sans-serif';
      ctx.fillText(isFaulting ? '陷入操作系统内核 → 从 SSD 调页' : '虚拟页号 → 物理帧号 (硬件电路单周期完成)', 180, 152);

      // Animated arrow down to Physical Output
      ctx.strokeStyle = accent;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(180, 164);
      ctx.lineTo(180, 164 + 28 * beamAnim);
      ctx.stroke();

      // Output Physical Address Box
      LC.roundRect(ctx, 18, 192, 324, 46, 9);
      ctx.fillStyle = '#131d31';
      ctx.fill();
      ctx.strokeStyle = isFaulting ? '#fb7185' : '#f59e0b';
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.fillStyle = isFaulting ? '#fda4af' : '#fbbf24';
      ctx.font = '700 13px "SF Mono", monospace';
      const targetStr = isFaulting
        ? `SSD Swap #${p.frame} ──▶ 正在搬入 RAM 帧#4`
        : `真实物理内存 RAM 帧#${p.frame} (${physicalRam[p.frame].addr})`;
      ctx.fillText(targetStr, 180, 220);

      ctx.textAlign = 'left';
      requestAnimationFrame(drawMMU);
    }

    renderAll();
    drawMMU();
  }

  /* ------------------------------------------------------------------------
     CHAPTER 8A: Polling vs Hardware Interrupt Power Simulation
     ------------------------------------------------------------------------ */
  function initIrqSim() {
    const canvas = document.getElementById('irqCanvas');
    if (!canvas) return;
    const W = 520, H = 225;
    const ctx = LC.setupHiDPI(canvas, W, H);

    let mode = 'interrupt'; // polling | interrupt
    let t = 0;
    let irqSpike = 0;
    const wave = new Array(130).fill(0.05);

    const modeBtns = document.querySelectorAll('#irqModeControl .seg-btn');
    const btnTrigger = document.getElementById('btnTriggerIrq');
    const statusEl = document.getElementById('irqStatusText');
    const usageEl = document.getElementById('irqCpuUsage');

    modeBtns.forEach((b) => {
      b.addEventListener('click', () => {
        mode = b.dataset.mode;
        modeBtns.forEach((x) => x.classList.toggle('active', x === b));
        if (mode === 'polling') {
          statusEl.textContent = '🔥 轮询模式：CPU 死循环狂问“按了吗？按了吗？”，哪怕你一动不动也白白烧掉 100% 算力与电池！';
          usageEl.textContent = 'CPU 占用: 100% (狂掉电!)';
          usageEl.className = 'mono text-rose';
        } else {
          statusEl.textContent = '🍃 中断模式：CPU 平时处于低功耗 C-State 休眠，只在按键电信号抵达瞬间唤醒处理！';
          usageEl.textContent = 'CPU 占用: 2% (超省电)';
          usageEl.className = 'mono text-emerald';
        }
      });
    });

    btnTrigger.addEventListener('click', () => {
      irqSpike = 1.0;
      if (mode === 'interrupt') {
        statusEl.textContent = '⚡ IRQ 中断脉冲抵达！CPU 瞬间从休眠中醒来，执行中断服务程序 (ISR) 读取按键，1微秒后继续省电休眠！';
      } else {
        statusEl.textContent = '🔥 轮询模式下虽然也读到了按键，但其余 99.9% 的时间 CPU 都在疯狂空转烧电！';
      }
    });

    function draw() {
      t += 0.08;
      if (irqSpike > 0) irqSpike = Math.max(0, irqSpike - 0.055);

      // Push CPU activity sample
      if (mode === 'polling') {
        wave.push(0.82 + Math.sin(t * 7) * 0.14);
      } else {
        wave.push(irqSpike > 0.1 ? 0.92 * irqSpike : 0.05 + Math.random() * 0.02);
      }
      wave.shift();

      ctx.clearRect(0, 0, W, H);

      // Top diagram: CPU <-> Keyboard Wire
      LC.roundRect(ctx, 22, 18, 128, 56, 10);
      ctx.fillStyle = mode === 'polling' ? 'rgba(251, 113, 133, 0.18)' : irqSpike > 0.1 ? 'rgba(245, 158, 11, 0.22)' : '#101d32';
      ctx.fill();
      ctx.strokeStyle = mode === 'polling' ? '#fb7185' : irqSpike > 0.1 ? '#f59e0b' : '#10b981';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#f8fafc';
      ctx.font = '700 12px sans-serif';
      ctx.fillText('CPU 处理器', 52, 42);
      ctx.fillStyle = mode === 'polling' ? '#fda4af' : irqSpike > 0.1 ? '#fbbf24' : '#6ee7b7';
      ctx.font = '600 10px "SF Mono", monospace';
      ctx.fillText(mode === 'polling' ? '忙等空转中!' : irqSpike > 0.1 ? '⚡ 响应 IRQ!' : '💤 低功耗休眠', 46, 61);

      LC.roundRect(ctx, 370, 18, 128, 56, 10);
      ctx.fillStyle = '#131d31';
      ctx.fill();
      ctx.strokeStyle = irqSpike > 0.1 ? '#f59e0b' : '#38bdf8';
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.fillStyle = '#f8fafc';
      ctx.font = '700 12px sans-serif';
      ctx.fillText('⌨️ 键盘控制器', 392, 42);
      ctx.fillStyle = '#94a3b8';
      ctx.font = '10px "SF Mono", monospace';
      ctx.fillText(irqSpike > 0.1 ? '发送中断信号!' : '安静等待按键', 398, 61);

      // Wire between CPU and Keyboard
      ctx.strokeStyle = '#293954';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(150, 46);
      ctx.lineTo(370, 46);
      ctx.stroke();

      if (mode === 'polling') {
        // Spamming arrows left->right constantly
        for (let k = 0; k < 4; k++) {
          const px = 156 + ((t * 40 + k * 55) % 208);
          ctx.beginPath();
          ctx.arc(px, 46, 4.2, 0, Math.PI * 2);
          ctx.fillStyle = '#fb7185';
          ctx.fill();
        }
        ctx.fillStyle = '#fda4af';
        ctx.font = '600 10px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('“按了吗？” “按了吗？” “按了吗？” →', 260, 34);
      } else if (irqSpike > 0.05) {
        // Single golden IRQ bolt travelling right -> left!
        const px = 366 - (1 - irqSpike) * 212;
        ctx.beginPath();
        ctx.arc(px, 46, 7, 0, Math.PI * 2);
        ctx.fillStyle = '#f59e0b';
        ctx.shadowColor = '#f59e0b';
        ctx.shadowBlur = 16;
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.fillStyle = '#fbbf24';
        ctx.font = '700 10.5px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('← ⚡ IRQ 硬件中断脉冲！', 260, 34);
      } else {
        ctx.fillStyle = '#64748b';
        ctx.font = '10px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('总线静默（零耗电，等待外设主动敲门）', 260, 35);
      }
      ctx.textAlign = 'left';

      // Bottom: Live CPU Power / Activity Oscilloscope
      LC.roundRect(ctx, 22, 92, 476, 116, 10);
      ctx.fillStyle = '#070c17';
      ctx.fill();
      ctx.strokeStyle = '#1e2c45';
      ctx.stroke();

      ctx.fillStyle = '#94a3b8';
      ctx.font = '600 10.5px sans-serif';
      ctx.fillText('实时 CPU 功耗与唤醒波形图', 34, 112);

      const gx = 32, gy = 196, gw = 456, gh = 74;
      ctx.beginPath();
      wave.forEach((v, i) => {
        const x = gx + (i / (wave.length - 1)) * gw;
        const y = gy - v * gh;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.strokeStyle = mode === 'polling' ? '#fb7185' : '#10b981';
      ctx.lineWidth = 2.2;
      ctx.stroke();

      // Fill under curve
      ctx.lineTo(gx + gw, gy);
      ctx.lineTo(gx, gy);
      ctx.closePath();
      ctx.fillStyle = mode === 'polling' ? 'rgba(251, 113, 133, 0.16)' : 'rgba(16, 185, 129, 0.15)';
      ctx.fill();

      requestAnimationFrame(draw);
    }

    draw();
  }

  /* ------------------------------------------------------------------------
     CHAPTER 8B: File System Inode -> Scattered SSD Blocks Visualizer
     ------------------------------------------------------------------------ */
  function initFileSystemSim() {
    const gridEl = document.getElementById('ssdBlocksGrid');
    const detailEl = document.getElementById('fsInodeDetail');
    const fileBtns = document.querySelectorAll('#fsFileList .vm-page-btn');
    if (!gridEl) return;

    const FILES = {
      a: {
        name: '/Desktop/笔记.txt',
        inode: '#104',
        size: '16 KB (4 块)',
        cls: 'file-a',
        blocks: [2, 6, 15, 19],
        note: '你以为文件是连续存放的，实际操作系统把它拆成 4 块 4KB 离散存入 SSD！'
      },
      b: {
        name: '/Photos/旅行.jpg',
        inode: '#219',
        size: '28 KB (7 块)',
        cls: 'file-b',
        blocks: [0, 3, 9, 11, 18, 25, 29],
        note: '删除旧文件留下的空位会被新文件见缝插针，靠 Inode 记录完整块清单。'
      },
      c: {
        name: '/Music/晴天.mp3',
        inode: '#388',
        size: '24 KB (6 块)',
        cls: 'file-c',
        blocks: [5, 8, 12, 22, 26, 30],
        note: '点播放时，文件系统驱动按 Inode 顺序依次向 SSD 发出 NVMe 读请求拼回音频流。'
      }
    };

    // Build 32 SSD block cells
    const cells = [];
    for (let i = 0; i < 32; i++) {
      const div = document.createElement('div');
      div.className = 'ssd-block';
      let ownerCls = '';
      let tag = '空';
      Object.values(FILES).forEach((f) => {
        if (f.blocks.includes(i)) {
          ownerCls = f.cls;
          tag = f.inode;
        }
      });
      if (ownerCls) div.classList.add(ownerCls);
      div.innerHTML = `<span style="font-weight:700">#${i}</span><span style="font-size:0.58rem; opacity:0.85">${tag}</span>`;
      gridEl.appendChild(div);
      cells.push(div);
    }

    function selectFile(key) {
      const f = FILES[key];
      fileBtns.forEach((b) => b.classList.toggle('selected', b.dataset.file === key));

      detailEl.innerHTML =
        `<strong style="color:var(--text-primary)">Inode ${f.inode} 元数据</strong><br>` +
        `路径: ${f.name}<br>` +
        `大小: ${f.size}<br>` +
        `物理块指针: [${f.blocks.map((n) => '#' + n).join(' → ')}]<br>` +
        `<span style="color:var(--emerald)">${f.note}</span>`;

      cells.forEach((c) => c.classList.remove('pulse-read'));
      // Sequential pulse wave across the file's scattered blocks!
      f.blocks.forEach((blkIdx, order) => {
        setTimeout(() => {
          cells[blkIdx].classList.add('pulse-read');
          setTimeout(() => cells[blkIdx].classList.remove('pulse-read'), 650);
        }, order * 120);
      });
    }

    fileBtns.forEach((b) => {
      b.addEventListener('click', () => selectFile(b.dataset.file));
    });

    selectFile('a');
  }

  document.addEventListener('DOMContentLoaded', () => {
    initBootSim();
    initSchedulerSim();
    initVirtualMemorySim();
    initIrqSim();
    initFileSystemSim();
  });
})();
