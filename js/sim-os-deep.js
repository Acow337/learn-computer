/* ==========================================================================
   Deep OS & Hardware-Bridge Interactive Animations (sim-os-deep.js)
   1. Ch 6B: Context Switch Micro-Animator (Registers + CR3 Page Table Swap)
   2. Ch 7A: Full Bit-Level Multi-Level Page Table + TLB + Page Fault Walker
   3. Ch 7B: Full Ring 3 <-> Ring 0 System Call Hardware & Kernel Anatomy
   4. Ch 8C: APIC Interrupt Controller & IDT Vector Table Live Dispatch
   ========================================================================== */
(function () {
  const LC = (window.LearnComputer = window.LearnComputer || {});

  /* ------------------------------------------------------------------------
     1. CHAPTER 6B: CONTEXT SWITCH MICRO-ANIMATOR (REGISTERS + CR3 SWAP)
     ------------------------------------------------------------------------ */
  function initContextSwitchMicro() {
    const canvas = document.getElementById('ctxSwitchCanvas');
    if (!canvas) return;
    const W = 1120, H = 275;
    const ctx = LC.setupHiDPI(canvas, W, H);

    const PROC_A = {
      name: '🎵 音乐播放器 (PID 101)',
      color: '#38bdf8',
      regs: { RIP: '0x00401A20', RSP: '0x7FFF8100', RAX: '0x000000F4', CR3: '0x10000 (音乐页表)' }
    };
    const PROC_B = {
      name: '🌐 浏览器 (PID 204)',
      color: '#a78bfa',
      regs: { RIP: '0x00809C44', RSP: '0x7FFF3210', RAX: '0x000003A1', CR3: '0x88000 (浏览器页表)' }
    };

    let running = 'A'; // A | B
    let stage = 0; // 0: idle, 1: IRQ Freeze, 2: Save CPU->Old PCB, 3: Load New PCB->CPU & Swap CR3, 4: Resume
    let animT = 0;
    let autoPlay = false;

    const btnTrigger = document.getElementById('btnTriggerCtxSwitch');
    const btnStep = document.getElementById('btnCtxStep');
    const textEl = document.getElementById('ctxSwitchText');
    const stageEl = document.getElementById('ctxSwitchStage');

    function getOldNew() {
      return running === 'A' ? [PROC_A, PROC_B] : [PROC_B, PROC_A];
    }

    function updateText() {
      const [oldP, newP] = getOldNew();
      if (stage === 0) {
        stageEl.textContent = `运行中 · 当前进程: ${oldP.name}`;
        textEl.innerHTML = `当前 CPU 正在执行 <strong>${oldP.name}</strong> 的机器指令，硬件 CR3 寄存器指向它的页表。点击按钮触发一次完整的“换魂”上下文切换！`;
      } else if (stage === 1) {
        stageEl.textContent = 'STEP 1/4 · 时钟中断暂停 CPU';
        textEl.innerHTML = `⏱️ <strong>第 1 步（时钟中断）：</strong>时间片耗尽！硬件定时器发出 IRQ 0，CPU 立刻暂停执行 ${oldP.name}，切入 Ring 0 内核态准备切换。`;
      } else if (stage === 2) {
        stageEl.textContent = 'STEP 2/4 · 保存寄存器现场 → PCB';
        textEl.innerHTML = `💾 <strong>第 2 步（保存现场）：</strong>内核把 CPU 里的 <code>RIP(执行位置)、RSP(栈顶)、RAX、CR3</code> 全部拷贝存入内存中的 <strong>${oldP.name} PCB 结构体</strong>，冻结它的状态！`;
      } else if (stage === 3) {
        stageEl.textContent = 'STEP 3/4 · 载入新 PCB & 切换 CR3 页表!';
        textEl.innerHTML = `⚡ <strong>第 3 步（注入新魂）：</strong>从内存读取 <strong>${newP.name} 的 PCB</strong> 灌入 CPU 寄存器！最关键的是 <strong>CR3 切换为 ${newP.regs.CR3}</strong>——MMU 看到的整个虚拟内存世界瞬间切换！`;
      } else if (stage === 4) {
        stageEl.textContent = `STEP 4/4 · IRET 恢复运行 ${newP.name}`;
        textEl.innerHTML = `✅ <strong>第 4 步（无缝恢复）：</strong>内核执行 <code>IRET</code> 回到用户态，CPU 从 ${newP.name} 当年暂停的 <code>RIP=${newP.regs.RIP}</code> 继续下一条指令，整个切换仅耗时 ~2 微秒！`;
      }
    }

    function advanceStage() {
      animT = 0;
      if (stage === 0) {
        stage = 1;
      } else if (stage < 4) {
        stage++;
      } else {
        running = running === 'A' ? 'B' : 'A';
        stage = 0;
        autoPlay = false;
      }
      updateText();
    }

    btnTrigger.addEventListener('click', () => {
      stage = 1;
      animT = 0;
      autoPlay = true;
      updateText();
    });

    btnStep.addEventListener('click', () => {
      autoPlay = false;
      advanceStage();
    });

    function drawPcbCard(x, y, proc, highlight, labelTag) {
      LC.roundRect(ctx, x, y, 286, 226, 12);
      ctx.fillStyle = highlight ? '#13223b' : '#0b1426';
      ctx.fill();
      ctx.strokeStyle = highlight ? proc.color : '#23324d';
      ctx.lineWidth = highlight ? 2.4 : 1.3;
      if (highlight) {
        ctx.shadowColor = proc.color;
        ctx.shadowBlur = 14;
      }
      ctx.stroke();
      ctx.shadowBlur = 0;

      ctx.fillStyle = proc.color;
      ctx.font = '700 12.5px sans-serif';
      ctx.fillText(`内存 PCB · ${proc.name}`, x + 14, y + 26);

      ctx.fillStyle = '#94a3b8';
      ctx.font = '600 10px "SF Mono", monospace';
      ctx.fillText(labelTag, x + 14, y + 46);

      const keys = Object.keys(proc.regs);
      keys.forEach((k, i) => {
        const ry = y + 64 + i * 38;
        LC.roundRect(ctx, x + 14, ry, 258, 30, 6);
        ctx.fillStyle = '#070c17';
        ctx.fill();
        ctx.strokeStyle = k === 'CR3' ? 'rgba(16, 185, 129, 0.45)' : '#1e2c45';
        ctx.stroke();
        ctx.fillStyle = k === 'CR3' ? '#10b981' : '#94a3b8';
        ctx.font = '700 11px "SF Mono", monospace';
        ctx.fillText(k, x + 24, ry + 19);
        ctx.fillStyle = '#e2e8f0';
        ctx.fillText(proc.regs[k], x + 72, ry + 19);
      });
    }

    function draw() {
      if (stage > 0) {
        animT = Math.min(1, animT + 0.016);
        if (autoPlay && animT >= 1) {
          if (stage < 4) {
            stage++;
            animT = 0;
            updateText();
          } else {
            running = running === 'A' ? 'B' : 'A';
            stage = 0;
            autoPlay = false;
            updateText();
          }
        }
      }

      const [oldP, newP] = getOldNew();
      const cpuOwner = stage >= 3 ? newP : oldP;

      ctx.clearRect(0, 0, W, H);

      // Left: Process A PCB in RAM
      drawPcbCard(
        26,
        24,
        PROC_A,
        (stage === 2 && running === 'A') || (stage === 3 && running === 'B'),
        running === 'A' && stage === 0 ? '状态: RUNNING (在 CPU 上)' : '状态: READY (挂起保存在 RAM)'
      );

      // Right: Process B PCB in RAM
      drawPcbCard(
        808,
        24,
        PROC_B,
        (stage === 2 && running === 'B') || (stage === 3 && running === 'A'),
        running === 'B' && stage === 0 ? '状态: RUNNING (在 CPU 上)' : '状态: READY (挂起保存在 RAM)'
      );

      // Center: Live CPU Silicon Register Bank
      LC.roundRect(ctx, 396, 18, 328, 238, 14);
      ctx.fillStyle = stage === 1 ? 'rgba(245, 158, 11, 0.12)' : '#0f1c33';
      ctx.fill();
      ctx.strokeStyle = stage === 1 ? '#f59e0b' : cpuOwner.color;
      ctx.lineWidth = 2.4;
      ctx.stroke();

      ctx.fillStyle = stage === 1 ? '#fbbf24' : cpuOwner.color;
      ctx.font = '700 13px "SF Mono", sans-serif';
      ctx.fillText(
        stage === 1 ? '⏱️ CPU 核心（时钟中断暂停中！）' : `CPU 核心内部硬件寄存器`,
        414,
        44
      );
      ctx.fillStyle = '#cbd5e1';
      ctx.font = '600 11px sans-serif';
      ctx.fillText(`当前灵魂归属: ${cpuOwner.name}`, 414, 64);

      const keys = ['RIP', 'RSP', 'RAX', 'CR3'];
      keys.forEach((k, i) => {
        const ry = 80 + i * 40;
        LC.roundRect(ctx, 414, ry, 292, 32, 6);
        ctx.fillStyle = k === 'CR3' && stage === 3 ? 'rgba(16, 185, 129, 0.25)' : '#070c17';
        ctx.fill();
        ctx.strokeStyle = k === 'CR3' ? '#10b981' : cpuOwner.color;
        ctx.lineWidth = k === 'CR3' && stage === 3 ? 2 : 1;
        ctx.stroke();
        ctx.fillStyle = k === 'CR3' ? '#6ee7b7' : '#94a3b8';
        ctx.font = '700 11px "SF Mono", monospace';
        ctx.fillText(k, 426, ry + 20);
        ctx.fillStyle = '#ffffff';
        ctx.fillText(cpuOwner.regs[k], 476, ry + 20);
      });

      // Flying Register Packets during Stage 2 (Save) & Stage 3 (Load)
      if (stage === 2 || stage === 3) {
        const isSave = stage === 2;
        const targetIsLeft = (isSave && running === 'A') || (!isSave && running === 'B');
        const fromX = isSave ? (targetIsLeft ? 410 : 710) : targetIsLeft ? 312 : 808;
        const toX = isSave ? (targetIsLeft ? 312 : 808) : targetIsLeft ? 410 : 710;
        const pktColor = isSave ? oldP.color : newP.color;

        keys.forEach((k, i) => {
          const y = 96 + i * 40;
          const curX = fromX + (toX - fromX) * animT;
          ctx.strokeStyle = pktColor;
          ctx.globalAlpha = 0.35;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(fromX, y);
          ctx.lineTo(toX, y);
          ctx.stroke();
          ctx.globalAlpha = 1;

          LC.roundRect(ctx, curX - 24, y - 10, 48, 20, 5);
          ctx.fillStyle = k === 'CR3' ? '#10b981' : pktColor;
          ctx.shadowColor = pktColor;
          ctx.shadowBlur = 12;
          ctx.fill();
          ctx.shadowBlur = 0;
          ctx.fillStyle = '#070b14';
          ctx.font = '700 10px "SF Mono", monospace';
          ctx.textAlign = 'center';
          ctx.fillText(k, curX, y + 4);
          ctx.textAlign = 'left';
        });
      }

      requestAnimationFrame(draw);
    }

    updateText();
    draw();
  }

  /* ------------------------------------------------------------------------
     2. CHAPTER 7A: FULL BIT-LEVEL MULTI-LEVEL PAGE TABLE + TLB WALKER
     ------------------------------------------------------------------------ */
  function initPageTableDeep() {
    const canvas = document.getElementById('pageTableCanvas');
    if (!canvas) return;
    const W = 1120, H = 430;
    const ctx = LC.setupHiDPI(canvas, W, H);

    const SCENES = {
      walk: {
        vaddr: '0x241F',
        pdIdx: 2,
        pdBits: '0010 (目录 #2)',
        ptIdx: 4,
        ptBits: '0100 (页表项 #4)',
        offHex: '0x1F',
        offBits: '0001 1111 (0x1F)',
        pfn: '0xA4',
        paddr: '0xA41F',
        steps: [
          {
            pill: '1. 拆解虚拟地址',
            focus: 'split',
            nar: 'CPU 执行指令访问虚拟地址 0x241F。硬件 MMU 用导线直接按比特位切开：高 4 位 PD=2、中 4 位 PT=4、低 8 位页内偏移 Offset=0x1F（偏移量永远不变！）。',
            out: '0x241F → [PD:2 | PT:4 | Off:1F]'
          },
          {
            pill: '2. 查 TLB 快表 (Miss)',
            focus: 'tlb_miss',
            nar: 'MMU 先查芯片内部极速缓存 TLB（仅 0.5 ns）看有没有缓存 VPN=0x24。结果未命中 (TLB Miss)！硬件页表遍历器 (Page Walker) 启动。',
            out: 'TLB 未命中 → 启动硬件查表'
          },
          {
            pill: '3. CR3 → 查一级页目录',
            focus: 'pd_walk',
            nar: '硬件读取 CPU 的 CR3 寄存器找到当前进程的一级页目录，精准定位第 #2 项 (PD[#2])：Valid=1，它指向内存中存放二级页表的基址 0x4000！',
            out: 'CR3 + PD[#2] → 二级页表 0x4000'
          },
          {
            pill: '4. 查二级页表 & 验权限',
            focus: 'pt_walk',
            nar: '在二级页表查第 #4 项 (PTE[#4])：硬件同时核验三个控制位——V=1(在内存)、R/W=1(可写)、U/S=1(用户态允许)，全部通过！拿到真实物理帧号 PFN=0xA4！',
            out: 'PTE[#4] 合法 → PFN = 0xA4'
          },
          {
            pill: '5. 回填写入 TLB 缓存',
            focus: 'tlb_fill',
            nar: '为了下次不再跑两趟内存查表，MMU 顺手把刚刚查到的映射「VPN 0x24 → PFN 0xA4」写入高速 TLB 快表！',
            out: 'TLB 已缓存 [0x24 → 0xA4]'
          },
          {
            pill: '6. 拼接物理地址访存!',
            focus: 'combine',
            nar: '🎯 终极拼接！查到的物理帧号 PFN (0xA4) 与原封不动的页内偏移 Offset (0x1F) 直接拼在一起，得到精准物理 RAM 地址 0xA41F，数据读取成功！',
            out: '物理地址 = 0xA41F ✓ (成功)'
          }
        ]
      },
      tlbhit: {
        vaddr: '0x248A',
        pdIdx: 2,
        pdBits: '0010 (目录 #2)',
        ptIdx: 4,
        ptBits: '0100 (页表项 #4)',
        offHex: '0x8A',
        offBits: '1000 1010 (0x8A)',
        pfn: '0xA4',
        paddr: '0xA48A',
        steps: [
          {
            pill: '1. 拆解同页地址',
            focus: 'split',
            nar: '程序接着访问同一页内的另一个变量 0x248A：它的虚拟页号依然是 VPN = 0x24，只是页内偏移量变成了 0x8A。',
            out: '0x248A → [VPN:0x24 | Off:8A]'
          },
          {
            pill: '2. ⚡ TLB 快表秒命中!',
            focus: 'tlb_hit',
            nar: '⚡ TLB HIT！刚才缓存的 [VPN 0x24 → PFN 0xA4] 就在 CPU 芯片内，0.5 纳秒直接返回 PFN=0xA4，完全跳过一级和二级内存页表（这就是局部性让虚拟内存几乎零损耗的秘诀）！',
            out: '⚡ TLB HIT! PFN = 0xA4 (0.5ns)'
          },
          {
            pill: '3. 直接拼接出 0xA48A!',
            focus: 'combine',
            nar: '🎯 直接将 PFN (0xA4) 与偏移量 (0x8A) 拼接，瞬间直达物理内存 0xA48A！现代 CPU 的 TLB 命中率高达 99% 以上。',
            out: '物理地址 = 0xA48A ✓ (极速)'
          }
        ]
      },
      fault: {
        vaddr: '0x6104',
        pdIdx: 6,
        pdBits: '0110 (目录 #6)',
        ptIdx: 1,
        ptBits: '0001 (页表项 #1)',
        offHex: '0x04',
        offBits: '0000 0100 (0x04)',
        pfn: '0xC2',
        paddr: '0xC204',
        steps: [
          {
            pill: '1. 拆解虚拟地址',
            focus: 'split',
            nar: '访问很久没用过的后台网页数据 0x6104：拆解为 PD=6, PT=1, Offset=0x04。查 TLB 未命中。',
            out: '0x6104 → [PD:6 | PT:1 | Off:04]'
          },
          {
            pill: '2. 查页表发现 V=0!',
            focus: 'pt_invalid',
            nar: '硬件走完 PD[#6] 查到二级页表 PTE[#1]，惊觉存在位 V = 0！说明这 4KB 数据之前因内存紧张被操作系统换出到了 SSD Swap 分区！',
            out: '⚠ PTE[#1] Valid = 0 (不在 RAM!)'
          },
          {
            pill: '3. 🚨 触发缺页中断 (#PF)',
            focus: 'page_fault',
            nar: '🚨 MMU 硬件立刻抛出 #PF 缺页异常！CPU 暂停当前 App，陷入操作系统内核 Ring 0 的缺页处理程序 (do_page_fault)。',
            out: '🚨 陷入 OS 内核处理缺页'
          },
          {
            pill: '4. DMA 从 SSD 搬入 RAM',
            focus: 'swap_dma',
            nar: '操作系统在物理内存中找出一块空闲帧 PFN=0xC2，通知 NVMe SSD 通过 DMA 把那 4KB 数据从硬盘 Swap 区搬进 RAM 帧 0xC2！',
            out: 'SSD Swap ══DMA══▶ RAM 0xC2'
          },
          {
            pill: '5. 更新 PTE (V=1) & TLB',
            focus: 'fix_pte',
            nar: '数据搬回 RAM 后，内核将 PTE[#1] 改写为 PFN=0xC2、V=1，并刷新 TLB。随后执行 IRET 返回并重放刚才那条指令！',
            out: '已修复 PTE[#1]: V=1, PFN=0xC2'
          },
          {
            pill: '6. 重放成功 → 0xC204!',
            focus: 'combine',
            nar: '✅ 拼接 PFN (0xC2) + Offset (0x04) → 物理内存 0xC204！App 全程以为数据一直在内存里，这就是 16GB 笔记本能跑 24GB 软件的魔法！',
            out: '物理地址 = 0xC204 ✓ (缺页修复)'
          }
        ]
      },
      prot: {
        vaddr: '0xF020',
        pdIdx: 15,
        pdBits: '1111 (目录 #15)',
        ptIdx: 0,
        ptBits: '0000 (页表项 #0)',
        offHex: '0x20',
        offBits: '0010 0000 (0x20)',
        pfn: 'BLOCKED',
        paddr: 'DENIED',
        steps: [
          {
            pill: '1. 拆解内核区地址',
            focus: 'split',
            nar: '一个出 Bug 的普通 App（处于 Ring 3 用户态）企图读取高地址 0xF020——这其实是操作系统内核的代码区！',
            out: 'Ring 3 尝试访问 0xF020…'
          },
          {
            pill: '2. 查页表核验 U/S 权限位',
            focus: 'pt_prot_check',
            nar: 'MMU 查到 PTE[#0]：虽然存在位 V=1，但特权位 U/S = 0 (Supervisor Only，仅限 Ring 0 内核访问)！而当前 CPU CPL = 3！',
            out: '⚠ 权限冲突: CPL=3 vs U/S=0!'
          },
          {
            pill: '3. 🛡️ 硬件当场拦截违例!',
            focus: 'prot_block',
            nar: '🛡️ MMU 硬件门电路在 1 纳秒内物理掐断本次内存读写，立刻触发保护性缺页异常，绝不允许越权碰触物理 RAM 一根毫毛！',
            out: '🛡️ 硬件拦截：拒绝访问 RAM!'
          },
          {
            pill: '4. 发送 SIGSEGV 终止崩溃 App',
            focus: 'sigsegv',
            nar: '操作系统内核接管异常，向这个越界 App 发送 SIGSEGV（段错误）直接关闭它——但操作系统和你旁边开着的微信/文档丝毫不受影响！',
            out: '☠️ 进程终止 (SIGSEGV) · 系统安全 ✓'
          }
        ]
      }
    };

    let sceneKey = 'walk';
    let stepIdx = 0;
    let playing = false;
    let stepTimer = 0;
    let t = 0;
    let tlbCached24 = false;

    const sceneBtns = document.querySelectorAll('#ptScenarioBar .scenario-btn');
    const pillsWrap = document.getElementById('ptStepPills');
    const narBox = document.getElementById('ptNarrationBox');
    const narText = document.getElementById('ptNarrationText');
    const outEl = document.getElementById('ptAddrOutput');
    const bitsPd = document.getElementById('ptBitsPd');
    const bitsPt = document.getElementById('ptBitsPt');
    const bitsOff = document.getElementById('ptBitsOff');
    const btnPlay = document.getElementById('btnPtPlay');
    const btnStep = document.getElementById('btnPtStep');
    const btnReset = document.getElementById('btnPtReset');

    function syncUI() {
      const sc = SCENES[sceneKey];
      const st = sc.steps[stepIdx];
      bitsPd.textContent = sc.pdBits;
      bitsPt.textContent = sc.ptBits;
      bitsOff.textContent = sc.offBits;

      pillsWrap.innerHTML = '';
      sc.steps.forEach((s, i) => {
        const b = document.createElement('button');
        const isErr =
          s.focus === 'pt_invalid' ||
          s.focus === 'page_fault' ||
          s.focus === 'prot_block' ||
          s.focus === 'sigsegv';
        b.className =
          'step-pill' +
          (i === stepIdx ? (isErr ? ' error-step' : ' active') : i < stepIdx ? ' done' : '');
        b.textContent = s.pill;
        b.addEventListener('click', () => {
          playing = false;
          btnPlay.textContent = '▶ 播放完整查表动画';
          stepIdx = i;
          stepTimer = 0;
          if (sceneKey === 'walk' && stepIdx >= 4) tlbCached24 = true;
          syncUI();
        });
        pillsWrap.appendChild(b);
      });

      const isWarn =
        st.focus === 'page_fault' || st.focus === 'prot_block' || st.focus === 'sigsegv';
      narBox.className = 'narration-box ' + (isWarn ? 'warn-narration' : 'os-narration');
      narText.textContent = st.nar;
      outEl.textContent = st.out;
      outEl.className = 'mono ' + (isWarn ? 'text-rose' : 'text-emerald');
    }

    function setScene(key) {
      sceneKey = key;
      stepIdx = 0;
      stepTimer = 0;
      playing = true;
      btnPlay.textContent = '⏸ 暂停动画';
      if (key === 'tlbhit') tlbCached24 = true;
      sceneBtns.forEach((b) => {
        b.classList.remove('os-active', 'danger-active');
        if (b.dataset.ptScene === key) {
          b.classList.add(key === 'prot' || key === 'fault' ? 'danger-active' : 'os-active');
        }
      });
      syncUI();
    }

    sceneBtns.forEach((b) => b.addEventListener('click', () => setScene(b.dataset.ptScene)));

    btnPlay.addEventListener('click', () => {
      const sc = SCENES[sceneKey];
      if (!playing && stepIdx >= sc.steps.length - 1) stepIdx = 0;
      playing = !playing;
      stepTimer = 0;
      btnPlay.textContent = playing ? '⏸ 暂停动画' : '▶ 播放完整查表动画';
      syncUI();
    });

    btnStep.addEventListener('click', () => {
      playing = false;
      btnPlay.textContent = '▶ 播放完整查表动画';
      const sc = SCENES[sceneKey];
      stepIdx = (stepIdx + 1) % sc.steps.length;
      if (sceneKey === 'walk' && stepIdx >= 4) tlbCached24 = true;
      stepTimer = 0;
      syncUI();
    });

    btnReset.addEventListener('click', () => {
      playing = false;
      btnPlay.textContent = '▶ 播放完整查表动画';
      stepIdx = 0;
      stepTimer = 0;
      syncUI();
    });

    function drawBeam(x1, y1, x2, y2, color, progress) {
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = 3;
      ctx.globalAlpha = 0.35;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      ctx.globalAlpha = 1;
      const px = x1 + (x2 - x1) * progress;
      const py = y1 + (y2 - y1) * progress;
      ctx.beginPath();
      ctx.arc(px, py, 6, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.shadowColor = color;
      ctx.shadowBlur = 14;
      ctx.fill();
      ctx.restore();
    }

    function draw() {
      t += 0.02;
      const sc = SCENES[sceneKey];
      const focus = sc.steps[stepIdx].focus;

      if (playing) {
        stepTimer += 0.0085;
        if (stepTimer >= 1) {
          stepTimer = 0;
          if (stepIdx < sc.steps.length - 1) {
            stepIdx++;
            if (sceneKey === 'walk' && stepIdx >= 4) tlbCached24 = true;
            syncUI();
          } else {
            playing = false;
            btnPlay.textContent = '▶ 重播动画';
          }
        }
      }
      const p = playing ? Math.min(1, stepTimer * 1.4) : (t * 0.65) % 1;

      ctx.clearRect(0, 0, W, H);

      // 1. TOP-LEFT: Virtual Address Bit Register (Split into 3 segments!)
      LC.roundRect(ctx, 22, 18, 340, 88, 11);
      ctx.fillStyle = '#0d172a';
      ctx.fill();
      ctx.strokeStyle = focus === 'split' ? '#38bdf8' : '#253552';
      ctx.lineWidth = focus === 'split' ? 2.4 : 1.4;
      ctx.stroke();
      ctx.fillStyle = '#cbd5e1';
      ctx.font = '700 11px sans-serif';
      ctx.fillText(`CPU 发出虚拟地址 (${sc.vaddr}) · 按位拆分`, 34, 38);

      // 3 colored bit boxes
      const segs = [
        { x: 34, w: 94, lbl: 'PD (4b)', val: `#${sc.pdIdx}`, c: '#f59e0b' },
        { x: 134, w: 94, lbl: 'PT (4b)', val: `#${sc.ptIdx}`, c: '#38bdf8' },
        { x: 234, w: 114, lbl: 'Offset (8b)', val: sc.offHex, c: '#a78bfa' }
      ];
      segs.forEach((s) => {
        LC.roundRect(ctx, s.x, 48, s.w, 46, 6);
        ctx.fillStyle = 'rgba(255,255,255,0.04)';
        ctx.fill();
        ctx.strokeStyle = s.c;
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.fillStyle = s.c;
        ctx.font = '700 9.5px "SF Mono", monospace';
        ctx.fillText(s.lbl, s.x + 8, 63);
        ctx.fillStyle = '#ffffff';
        ctx.font = '700 14px "SF Mono", monospace';
        ctx.fillText(s.val, s.x + 8, 84);
      });

      // 2. TOP-CENTER: Hardware TLB Cache Table
      const tlbHot = focus === 'tlb_miss' || focus === 'tlb_hit' || focus === 'tlb_fill';
      LC.roundRect(ctx, 408, 18, 324, 118, 11);
      ctx.fillStyle = '#0d172a';
      ctx.fill();
      ctx.strokeStyle =
        focus === 'tlb_hit' || focus === 'tlb_fill'
          ? '#10b981'
          : focus === 'tlb_miss'
          ? '#fb7185'
          : '#253552';
      ctx.lineWidth = tlbHot ? 2.4 : 1.4;
      ctx.stroke();
      ctx.fillStyle = '#10b981';
      ctx.font = '700 11.5px "SF Mono", sans-serif';
      ctx.fillText('⚡ CPU 芯片内 TLB 快表 (0.5 ns 硬件缓存)', 422, 38);

      const tlbRows = [
        { vpn: '0x10', pfn: '0x3B', perm: 'V=1 U/S=1', hit: false },
        {
          vpn: '0x24',
          pfn: tlbCached24 || focus === 'tlb_fill' || focus === 'tlb_hit' ? '0xA4' : '--- (空)',
          perm: tlbCached24 || focus === 'tlb_fill' || focus === 'tlb_hit' ? 'V=1 U/S=1' : '未缓存',
          hit: focus === 'tlb_hit' || focus === 'tlb_fill'
        },
        { vpn: '0x08', pfn: '0x71', perm: 'V=1 U/S=1', hit: false }
      ];
      tlbRows.forEach((r, i) => {
        const ry = 48 + i * 26;
        LC.roundRect(ctx, 420, ry, 300, 22, 4);
        ctx.fillStyle = r.hit ? 'rgba(16, 185, 129, 0.25)' : '#070c17';
        ctx.fill();
        ctx.strokeStyle = r.hit ? '#10b981' : '#1e2c45';
        ctx.stroke();
        ctx.fillStyle = r.hit ? '#6ee7b7' : '#94a3b8';
        ctx.font = '600 10.5px "SF Mono", monospace';
        ctx.fillText(`VPN ${r.vpn}  →  PFN ${r.pfn}   [${r.perm}]`, 430, ry + 15);
      });

      // 3. MIDDLE-LEFT: CR3 Register + Level-1 Page Directory (PD)
      LC.roundRect(ctx, 22, 134, 118, 60, 10);
      ctx.fillStyle = '#1b1609';
      ctx.fill();
      ctx.strokeStyle = focus === 'pd_walk' ? '#f59e0b' : 'rgba(245, 158, 11, 0.45)';
      ctx.lineWidth = focus === 'pd_walk' ? 2.4 : 1.4;
      ctx.stroke();
      ctx.fillStyle = '#fbbf24';
      ctx.font = '700 11px "SF Mono", monospace';
      ctx.fillText('CR3 寄存器', 34, 156);
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 11px "SF Mono", monospace';
      ctx.fillText('基址 0x1000', 34, 178);

      // Level-1 Page Directory Table
      LC.roundRect(ctx, 166, 134, 240, 176, 11);
      ctx.fillStyle = '#0c1526';
      ctx.fill();
      ctx.strokeStyle = focus === 'pd_walk' ? '#f59e0b' : '#253552';
      ctx.lineWidth = focus === 'pd_walk' ? 2.4 : 1.4;
      ctx.stroke();
      ctx.fillStyle = '#f59e0b';
      ctx.font = '700 11.5px sans-serif';
      ctx.fillText('一级页目录 (Page Directory)', 180, 155);

      const pdEntries = [
        { idx: 0, target: 'Valid=0 (未分配省内存)', v: 0 },
        { idx: 2, target: 'V=1 → 二级表 0x4000', v: 1 },
        { idx: 6, target: 'V=1 → 二级表 0x6000', v: 1 },
        { idx: 9, target: 'Valid=0 (未分配省内存)', v: 0 },
        { idx: 15, target: 'V=1 → 内核表 0xF000', v: 1 }
      ];
      pdEntries.forEach((e, i) => {
        const ry = 166 + i * 26;
        const active = e.idx === sc.pdIdx && (focus === 'pd_walk' || focus === 'pt_walk' || focus === 'pt_invalid' || focus === 'pt_prot_check');
        LC.roundRect(ctx, 176, ry, 220, 22, 4);
        ctx.fillStyle = active ? 'rgba(245, 158, 11, 0.24)' : '#070c17';
        ctx.fill();
        ctx.strokeStyle = active ? '#f59e0b' : '#1e2c45';
        ctx.stroke();
        ctx.fillStyle = active ? '#fde68a' : e.v ? '#cbd5e1' : '#475569';
        ctx.font = '600 10px "SF Mono", monospace';
        ctx.fillText(`PD[#${String(e.idx).padStart(2, '0')}] ${e.target}`, 182, ry + 15);
      });

      // 4. MIDDLE-CENTER: Level-2 Page Table (PTE with real control bits!)
      const pteHot =
        focus === 'pt_walk' ||
        focus === 'pt_invalid' ||
        focus === 'pt_prot_check' ||
        focus === 'fix_pte' ||
        focus === 'prot_block';
      LC.roundRect(ctx, 434, 156, 354, 154, 11);
      ctx.fillStyle = '#0c1526';
      ctx.fill();
      ctx.strokeStyle =
        focus === 'pt_invalid' || focus === 'prot_block'
          ? '#fb7185'
          : pteHot
          ? '#38bdf8'
          : '#253552';
      ctx.lineWidth = pteHot ? 2.4 : 1.4;
      ctx.stroke();
      ctx.fillStyle = '#38bdf8';
      ctx.font = '700 11.5px sans-serif';
      ctx.fillText('二级页表 (PTE 条目 · 含物理帧号与权限位)', 448, 176);

      const faultFixed = sceneKey === 'fault' && stepIdx >= 4;
      const pteEntries = [
        { idx: 0, pfn: '0x01', v: 1, rw: 0, us: 0, tag: '内核区(仅Ring0!)', match: sceneKey === 'prot' },
        {
          idx: 1,
          pfn: faultFixed ? '0xC2' : 'SWAP',
          v: faultFixed ? 1 : 0,
          rw: 1,
          us: 1,
          tag: faultFixed ? '已调回RAM!' : '在SSD交换区',
          match: sceneKey === 'fault'
        },
        { idx: 4, pfn: '0xA4', v: 1, rw: 1, us: 1, tag: '用户可读写', match: sceneKey === 'walk' || sceneKey === 'tlbhit' },
        { idx: 7, pfn: '0x88', v: 1, rw: 0, us: 1, tag: '只读代码段', match: false }
      ];

      pteEntries.forEach((e, i) => {
        const ry = 188 + i * 28;
        const isErr = e.match && (focus === 'pt_invalid' || focus === 'prot_block' || focus === 'pt_prot_check');
        const isOk = e.match && (focus === 'pt_walk' || focus === 'fix_pte' || focus === 'combine');
        LC.roundRect(ctx, 444, ry, 334, 24, 5);
        ctx.fillStyle = isErr
          ? 'rgba(251, 113, 133, 0.25)'
          : isOk
          ? 'rgba(56, 189, 248, 0.22)'
          : '#070c17';
        ctx.fill();
        ctx.strokeStyle = isErr ? '#fb7185' : isOk ? '#38bdf8' : '#1e2c45';
        ctx.stroke();
        ctx.fillStyle = isErr ? '#fecdd3' : isOk ? '#ffffff' : '#94a3b8';
        ctx.font = '600 10px "SF Mono", monospace';
        ctx.fillText(
          `PTE[#${e.idx}] PFN:${e.pfn} | V=${e.v} R/W=${e.rw} U/S=${e.us} (${e.tag})`,
          452,
          ry + 16
        );
      });

      // 5. RIGHT COLUMN: Physical Address Combiner + RAM / SSD Swap!
      const blocked = focus === 'prot_block' || focus === 'sigsegv';
      const combined = focus === 'combine';
      LC.roundRect(ctx, 818, 18, 280, 152, 12);
      ctx.fillStyle = blocked ? 'rgba(251, 113, 133, 0.14)' : combined ? 'rgba(16, 185, 129, 0.14)' : '#0c1526';
      ctx.fill();
      ctx.strokeStyle = blocked ? '#fb7185' : combined ? '#10b981' : '#253552';
      ctx.lineWidth = blocked || combined ? 2.5 : 1.4;
      ctx.stroke();

      ctx.fillStyle = blocked ? '#fda4af' : '#10b981';
      ctx.font = '700 12px sans-serif';
      ctx.fillText(blocked ? '🛡️ MMU 硬件拦截保护!' : '🎯 物理地址拼接输出 (RAM)', 834, 42);

      if (blocked) {
        ctx.fillStyle = '#fecdd3';
        ctx.font = '700 18px "SF Mono", monospace';
        ctx.fillText('ACCESS DENIED!', 852, 92);
        ctx.fillStyle = '#fda4af';
        ctx.font = '11px sans-serif';
        ctx.fillText('CPL=3 无权访问 U/S=0 内核页', 838, 122);
        ctx.fillText('→ 发送 SIGSEGV 终止崩溃程序', 838, 144);
      } else {
        // PFN + Offset concatenation boxes
        LC.roundRect(ctx, 834, 58, 116, 46, 7);
        ctx.fillStyle = '#070c17';
        ctx.fill();
        ctx.strokeStyle = combined ? '#10b981' : '#38bdf8';
        ctx.stroke();
        ctx.fillStyle = '#38bdf8';
        ctx.font = '700 9.5px "SF Mono", monospace';
        ctx.fillText('查表得 PFN', 846, 74);
        ctx.fillStyle = '#ffffff';
        ctx.font = '700 15px "SF Mono", monospace';
        ctx.fillText(combined || stepIdx >= 3 ? sc.pfn : '??', 846, 95);

        ctx.fillStyle = '#94a3b8';
        ctx.font = '700 16px sans-serif';
        ctx.fillText('+', 955, 87);

        LC.roundRect(ctx, 970, 58, 112, 46, 7);
        ctx.fillStyle = '#070c17';
        ctx.fill();
        ctx.strokeStyle = '#a78bfa';
        ctx.stroke();
        ctx.fillStyle = '#a78bfa';
        ctx.font = '700 9.5px "SF Mono", monospace';
        ctx.fillText('原样 Offset', 980, 74);
        ctx.fillStyle = '#ffffff';
        ctx.font = '700 15px "SF Mono", monospace';
        ctx.fillText(sc.offHex, 980, 95);

        ctx.fillStyle = combined ? '#6ee7b7' : '#64748b';
        ctx.font = '700 15px "SF Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText(combined ? `══▶ RAM ${sc.paddr} ✓` : '等待拼接物理地址…', 958, 142);
        ctx.textAlign = 'left';
      }

      // 6. BOTTOM RIGHT: Physical RAM + SSD Swap Dock (shows DMA swap in fault scenario!)
      LC.roundRect(ctx, 818, 192, 280, 118, 11);
      ctx.fillStyle = focus === 'swap_dma' ? 'rgba(245, 158, 11, 0.16)' : '#0c1526';
      ctx.fill();
      ctx.strokeStyle = focus === 'swap_dma' || focus === 'page_fault' ? '#fb7185' : '#253552';
      ctx.lineWidth = focus === 'swap_dma' ? 2.4 : 1.4;
      ctx.stroke();
      ctx.fillStyle = '#c084fc';
      ctx.font = '700 11.5px sans-serif';
      ctx.fillText('💾 NVMe SSD Swap 交换区 ↔ RAM', 834, 214);

      ctx.fillStyle = '#cbd5e1';
      ctx.font = '10.5px "SF Mono", monospace';
      ctx.fillText(
        focus === 'page_fault'
          ? '🚨 内核接管 #PF 缺页异常!'
          : focus === 'swap_dma'
          ? '🚚 DMA 正将 4KB 页搬入帧 0xC2…'
          : faultFixed
          ? '✅ 页已载入物理 RAM 帧 0xC2'
          : 'RAM 满载时冷数据暂存于 SSD Swap',
        834,
        244
      );
      if (focus === 'swap_dma') {
        LC.roundRect(ctx, 834, 264, 246, 20, 6);
        ctx.fillStyle = '#070b14';
        ctx.fill();
        LC.roundRect(ctx, 834, 264, 246 * p, 20, 6);
        ctx.fillStyle = '#f59e0b';
        ctx.fill();
        ctx.fillStyle = '#070b14';
        ctx.font = '700 10px "SF Mono", monospace';
        ctx.fillText(`DMA 调页进度 ${Math.round(p * 100)}%`, 895, 278);
      }

      // 7. BOTTOM HIGHWAY: Offset Direct Wire (shows Offset bypasses Page Tables completely!)
      LC.roundRect(ctx, 22, 336, 1076, 74, 11);
      ctx.fillStyle = '#091120';
      ctx.fill();
      ctx.strokeStyle = 'rgba(167, 139, 250, 0.35)';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      ctx.fillStyle = '#a78bfa';
      ctx.font = '700 11.5px sans-serif';
      ctx.fillText(
        `直通导线：页内偏移量 Offset (${sc.offHex}) 不需要翻译！因为一页 4KB 内部字节顺序在虚拟页和物理帧中完全一致，直接送往右侧拼接器 →`,
        38,
        364
      );
      // Animated Offset signal sliding across bottom wire
      drawBeam(120, 390, 990, 390, '#a78bfa', combined ? p : (t * 0.3) % 1);

      // Animated Glowing Beams for active translation step!
      if (focus === 'tlb_miss' || focus === 'tlb_hit') {
        drawBeam(228, 62, 408, 62, focus === 'tlb_hit' ? '#10b981' : '#fb7185', p);
      }
      if (focus === 'pd_walk') {
        drawBeam(81, 106, 81, 134, '#f59e0b', p);
        drawBeam(140, 164, 166, 164, '#f59e0b', p);
      }
      if (focus === 'pt_walk' || focus === 'pt_invalid' || focus === 'pt_prot_check') {
        drawBeam(406, 205, 434, 215, focus === 'pt_walk' ? '#38bdf8' : '#fb7185', p);
      }
      if (focus === 'tlb_fill') {
        drawBeam(580, 156, 580, 136, '#10b981', p);
      }
      if (focus === 'combine') {
        if (sceneKey === 'tlbhit') {
          drawBeam(732, 76, 818, 76, '#10b981', p);
        } else {
          drawBeam(788, 224, 834, 96, '#10b981', p);
        }
      }
      if (focus === 'page_fault' || focus === 'swap_dma') {
        drawBeam(788, 232, 818, 232, '#fb7185', p);
      }
      if (focus === 'fix_pte') {
        drawBeam(818, 232, 788, 218, '#10b981', p);
      }

      requestAnimationFrame(draw);
    }

    syncUI();
    draw();
  }

  /* ------------------------------------------------------------------------
     3. CHAPTER 7B: FULL RING 3 <-> RING 0 SYSTEM CALL HARDWARE ANATOMY
     ------------------------------------------------------------------------ */
  function initSyscallDeep() {
    const canvas = document.getElementById('syscallCanvas');
    if (!canvas) return;
    const W = 1120, H = 410;
    const ctx = LC.setupHiDPI(canvas, W, H);

    const SCENES = {
      read: {
        appLine: 'read(fd=3, buf, 64); // 读笔记.txt',
        steps: [
          {
            pill: '1. 参数入寄存器',
            cpl: 3,
            zone: 'user_prep',
            regs: { RAX: '0 (SYS_read)', RDI: 'fd=3', RSI: 'buf=0x7F20', RSP: '0x7FFF80 (用户栈)' },
            nar: '① [Ring 3 用户态] App 不能自己读硬盘，它调用 libc 的 read()：将系统调用号 0 (SYS_read) 放进 RAX，文件号与缓冲区地址放进 RDI/RSI 寄存器。'
          },
          {
            pill: '2. 执行 SYSCALL 陷入',
            cpl: 0,
            zone: 'trap_gate',
            regs: { RAX: '0 (SYS_read)', RDI: 'fd=3', RSI: 'buf=0x7F20', RSP: '0xFFFF10 (切换内核栈!)' },
            nar: '② [硬件特权门切换!] App 执行 CPU 特殊指令 SYSCALL：硬件瞬间把特权级 CPL 从 3 翻转为 0！保存原 RIP，强制把栈指针 RSP 从用户栈切到安全隔离的内核栈，跳转到 MSR_LSTAR 入口！'
          },
          {
            pill: '3. 查调用表 & 安检',
            cpl: 0,
            zone: 'sys_table',
            regs: { RAX: 'sys_read()', RDI: '校验fd权限✓', RSI: '校验指针合法✓', RSP: '0xFFFF10 (内核栈)' },
            nar: '③ [Ring 0 内核安检] 内核查 sys_call_table[0] 找到 sys_read()，严格核验：这个进程有权读 fd=3 吗？buf 指针有没有恶意指向内核内存？全部过关才放行！'
          },
          {
            pill: '4. VFS → 文件系统 → 驱动',
            cpl: 0,
            zone: 'driver',
            regs: { RAX: 'vfs_read()', RDI: 'Inode #104', RSI: 'NVMe 块#15', RSP: '0xFFFF00 (内核栈)' },
            nar: '④ [内核协议栈下发] 请求依次穿越 VFS 虚拟文件系统 → APFS/ext4 查 Inode #104 得到物理块号 → NVMe 驱动程序向硬盘提交读取队列！'
          },
          {
            pill: '5. DMA 从 SSD 读入缓存',
            cpl: 0,
            zone: 'hw_dma',
            regs: { RAX: '等待DMA中断', RDI: 'PCIe直传', RSI: '页缓存写入', RSP: '0xFFFF00 (内核栈)' },
            nar: '⑤ [底层硬件 DMA] NVMe SSD 收到驱动命令，通过 DMA 引擎将“笔记.txt”内容直接写入内核页缓存 (Page Cache)，传完发 IRQ 中断唤醒内核！'
          },
          {
            pill: '6. 安全拷贝到用户内存',
            cpl: 0,
            zone: 'copy_user',
            regs: { RAX: '64 (已读字节)', RDI: 'copy_to_user', RSI: '→ 0x7F20', RSP: '0xFFFF10 (内核栈)' },
            nar: '⑥ [跨边界数据交付] 内核调用 copy_to_user()，把页缓存里读到的 64 字节文本安全复制进 App 的用户态缓冲区 0x7F20，并把返回值 64 写入 RAX！'
          },
          {
            pill: '7. SYSRET 切回 Ring 3!',
            cpl: 3,
            zone: 'sysret',
            regs: { RAX: '64 (成功返回)', RDI: 'fd=3', RSI: 'buf已含文本!', RSP: '0x7FFF80 (恢复用户栈)' },
            nar: '⑦ [完美返回 Ring 3] 内核执行 SYSRET 指令：硬件将 CPL 从 0 降回 3，恢复用户栈指针与原 RIP，App 拿到 RAX=64 与笔记内容，继续运行下一行代码！'
          }
        ]
      },
      write: {
        appLine: 'write(fd=3, "Hello", 5); // 保存文件',
        steps: [
          {
            pill: '1. 装填写入参数',
            cpl: 3,
            zone: 'user_prep',
            regs: { RAX: '1 (SYS_write)', RDI: 'fd=3', RSI: '"Hello"', RSP: '0x7FFF80 (用户栈)' },
            nar: '① [Ring 3] App 把系统调用号 1 (SYS_write) 和待保存文字地址装入寄存器，准备呼叫内核。'
          },
          {
            pill: '2. SYSCALL 切入 Ring 0',
            cpl: 0,
            zone: 'trap_gate',
            regs: { RAX: '1 (SYS_write)', RDI: 'fd=3', RSI: '"Hello"', RSP: '0xFFFF10 (内核栈)' },
            nar: '② [特权切换] 执行 SYSCALL 指令，CPU 翻转 CPL 3→0 并切换内核栈，安全跨越权限护城河！'
          },
          {
            pill: '3. 写入内核页缓存 (极快!)',
            cpl: 0,
            zone: 'driver',
            regs: { RAX: 'sys_write()', RDI: '标记脏页Dirty', RSI: 'RAM页缓存✓', RSP: '0xFFFF00 (内核栈)' },
            nar: '③ [极速优化秘密!] 内核把 "Hello" 拷贝到 RAM 的 Page Cache 并标记为“脏页”就准备返回了——不需要让 App 死等慢速 SSD 写完，稍后由内核后台 DMA 批量刷盘！'
          },
          {
            pill: '4. SYSRET 秒级返回用户态',
            cpl: 3,
            zone: 'sysret',
            regs: { RAX: '5 (写入成功)', RDI: 'fd=3', RSI: '后台异步刷盘', RSP: '0x7FFF80 (恢复用户栈)' },
            nar: '④ [切回 Ring 3] 返回 RAX=5，App 以为瞬间存盘成功，体验丝滑流畅（这也是为什么直接拔电源可能丢未刷盘数据的原因！）。'
          }
        ]
      },
      mmap: {
        appLine: 'ptr = mmap(NULL, 4096, RW); // 申请内存',
        steps: [
          {
            pill: '1. App 向内核要新内存',
            cpl: 3,
            zone: 'user_prep',
            regs: { RAX: '9 (SYS_mmap)', RDI: 'len=4096', RSI: 'PROT_RW', RSP: '0x7FFF80 (用户栈)' },
            nar: '① [Ring 3] App 的内存不够用了（如浏览器新开标签页），它不能自己改页表，必须把调用号 9 (SYS_mmap) 放进 RAX 申请新虚拟内存！'
          },
          {
            pill: '2. SYSCALL 陷入内核',
            cpl: 0,
            zone: 'trap_gate',
            regs: { RAX: '9 (SYS_mmap)', RDI: 'len=4096', RSI: 'PROT_RW', RSP: '0xFFFF10 (内核栈)' },
            nar: '② [特权切换] CPL 3→0 切入 Ring 0 内核态，只有 Ring 0 才有权修改进程的页表映射！'
          },
          {
            pill: '3. 内核划地 & 登记页表',
            cpl: 0,
            zone: 'sys_table',
            regs: { RAX: '0x550000', RDI: '登记VMA区', RSI: '准备物理帧', RSP: '0xFFFF00 (内核栈)' },
            nar: '③ [虚拟内存扩展] 内核在进程地址空间划出一段全新虚拟地址 0x550000，等程序真正写入时再按需分配真实物理 RAM 帧（写时分配 / Demand Paging）！'
          },
          {
            pill: '4. SYSRET 返回新地址指针',
            cpl: 3,
            zone: 'sysret',
            regs: { RAX: '0x550000', RDI: 'len=4096', RSI: '可安全读写✓', RSP: '0x7FFF80 (恢复用户栈)' },
            nar: '④ [返回 Ring 3] App 从 RAX 拿到崭新的内存起始地址 0x550000，开始愉快地存放新数据！'
          }
        ]
      },
      illegal: {
        appLine: 'OUT 0x1F0, EAX; // 企图绕过OS直写硬盘!',
        steps: [
          {
            pill: '1. 恶意程序企图越权',
            cpl: 3,
            zone: 'user_prep',
            regs: { RAX: '恶意写扇区', RDI: '端口 0x1F0', RSI: '绕过OS内核!', RSP: '0x7FFF80 (用户栈)' },
            nar: '① [Ring 3 危险动作] 一个恶意或出错的程序企图跳过系统调用，直接执行硬件 I/O 特权指令 OUT 强行篡改硬盘扇区！'
          },
          {
            pill: '2. 🚫 CPU 硬件当场锁死!',
            cpl: 3,
            zone: 'blocked',
            regs: { RAX: 'EXCEPTION!', RDI: 'CPL=3 ≠ 0!', RSI: '#GP 保护异常', RSP: '0x7FFF80 (已冻结)' },
            nar: '② [硬件护城河发威!] CPU 指令译码器发现当前特权级 CPL=3（用户态），而 OUT 指令要求 CPL==0！硬件门电路当场拒绝执行，触发 #GP 通用保护异常！'
          },
          {
            pill: '3. 内核接管并击毙越权进程',
            cpl: 0,
            zone: 'killed',
            regs: { RAX: 'KILL PID', RDI: '硬盘零损伤✓', RSI: '其他App安全✓', RSP: '0xFFFF10 (内核清理)' },
            nar: '③ [系统固若金汤] 内核接管异常，立刻销毁该恶意进程并回收内存。硬盘数据和操作系统完好无损——这就是硬件特权环 + 系统调用守护整台笔记本的原因！'
          }
        ]
      }
    };

    let sceneKey = 'read';
    let stepIdx = 0;
    let playing = false;
    let stepTimer = 0;
    let t = 0;

    const sceneBtns = document.querySelectorAll('#sysScenarioBar .scenario-btn');
    const pillsWrap = document.getElementById('sysStepPills');
    const narBox = document.getElementById('sysNarrationBox');
    const narText = document.getElementById('sysNarrationText');
    const cplBadge = document.getElementById('sysCplBadge');
    const btnPlay = document.getElementById('btnSysPlay');
    const btnStep = document.getElementById('btnSysStep');
    const btnReset = document.getElementById('btnSysReset');

    function syncUI() {
      const sc = SCENES[sceneKey];
      const st = sc.steps[stepIdx];
      pillsWrap.innerHTML = '';
      sc.steps.forEach((s, i) => {
        const b = document.createElement('button');
        const isErr = s.zone === 'blocked' || s.zone === 'killed';
        b.className =
          'step-pill' +
          (i === stepIdx ? (isErr ? ' error-step' : ' active') : i < stepIdx ? ' done' : '');
        b.textContent = s.pill;
        b.addEventListener('click', () => {
          playing = false;
          btnPlay.textContent = '▶ 播放完整调用流程';
          stepIdx = i;
          stepTimer = 0;
          syncUI();
        });
        pillsWrap.appendChild(b);
      });

      const isErr = st.zone === 'blocked' || st.zone === 'killed';
      narBox.className = 'narration-box ' + (isErr ? 'warn-narration' : 'os-narration');
      narText.textContent = st.nar;
      cplBadge.textContent =
        st.cpl === 0 ? 'CPU CPL = Ring 0 (最高内核特权态)' : 'CPU CPL = Ring 3 (受限用户态)';
      cplBadge.className = 'mono ' + (isErr ? 'text-rose' : st.cpl === 0 ? 'text-emerald' : 'text-violet');
    }

    function setScene(key) {
      sceneKey = key;
      stepIdx = 0;
      stepTimer = 0;
      playing = true;
      btnPlay.textContent = '⏸ 暂停动画';
      sceneBtns.forEach((b) => {
        b.classList.remove('os-active', 'danger-active');
        if (b.dataset.sysScene === key) {
          b.classList.add(key === 'illegal' ? 'danger-active' : 'os-active');
        }
      });
      syncUI();
    }

    sceneBtns.forEach((b) => b.addEventListener('click', () => setScene(b.dataset.sysScene)));

    btnPlay.addEventListener('click', () => {
      const sc = SCENES[sceneKey];
      if (!playing && stepIdx >= sc.steps.length - 1) stepIdx = 0;
      playing = !playing;
      stepTimer = 0;
      btnPlay.textContent = playing ? '⏸ 暂停动画' : '▶ 播放完整调用流程';
      syncUI();
    });

    btnStep.addEventListener('click', () => {
      playing = false;
      btnPlay.textContent = '▶ 播放完整调用流程';
      stepIdx = (stepIdx + 1) % SCENES[sceneKey].steps.length;
      stepTimer = 0;
      syncUI();
    });

    btnReset.addEventListener('click', () => {
      playing = false;
      btnPlay.textContent = '▶ 播放完整调用流程';
      stepIdx = 0;
      stepTimer = 0;
      syncUI();
    });

    function draw() {
      t += 0.02;
      const sc = SCENES[sceneKey];
      const st = sc.steps[stepIdx];

      if (playing) {
        stepTimer += 0.008;
        if (stepTimer >= 1) {
          stepTimer = 0;
          if (stepIdx < sc.steps.length - 1) {
            stepIdx++;
            syncUI();
          } else {
            playing = false;
            btnPlay.textContent = '▶ 重播调用流程';
          }
        }
      }
      const p = playing ? Math.min(1, stepTimer * 1.35) : (t * 0.65) % 1;

      ctx.clearRect(0, 0, W, H);

      // BACKGROUND ZONES: Left = Ring 3 User Space, Right = Ring 0 Kernel + Hardware
      LC.roundRect(ctx, 18, 16, 336, 378, 14);
      ctx.fillStyle = 'rgba(167, 139, 250, 0.06)';
      ctx.fill();
      ctx.strokeStyle = st.cpl === 3 ? '#a78bfa' : 'rgba(167, 139, 250, 0.28)';
      ctx.lineWidth = st.cpl === 3 ? 2.2 : 1.2;
      ctx.stroke();
      ctx.fillStyle = '#a78bfa';
      ctx.font = '700 12px "SF Mono", sans-serif';
      ctx.fillText('USER SPACE · RING 3 (受限用户态)', 34, 38);

      LC.roundRect(ctx, 412, 16, 690, 378, 14);
      ctx.fillStyle = 'rgba(16, 185, 129, 0.06)';
      ctx.fill();
      ctx.strokeStyle = st.cpl === 0 ? '#10b981' : 'rgba(16, 185, 129, 0.28)';
      ctx.lineWidth = st.cpl === 0 ? 2.2 : 1.2;
      ctx.stroke();
      ctx.fillStyle = '#10b981';
      ctx.font = '700 12px "SF Mono", sans-serif';
      ctx.fillText('KERNEL SPACE · RING 0 (最高特权内核态 + 底层硬件)', 428, 38);

      // VERTICAL PRIVILEGE WALL (THE MOAT!)
      const wallX = 383;
      const gateOpen = st.zone === 'trap_gate' || st.zone === 'sysret' || st.zone === 'copy_user';
      const wallBlocked = st.zone === 'blocked';
      ctx.strokeStyle = wallBlocked ? '#fb7185' : gateOpen ? '#10b981' : '#f59e0b';
      ctx.lineWidth = 5;
      ctx.setLineDash([10, 6]);
      ctx.beginPath();
      ctx.moveTo(wallX, 24);
      ctx.lineTo(wallX, 386);
      ctx.stroke();
      ctx.setLineDash([]);

      // Privilege Gate Badge on the Wall
      LC.roundRect(ctx, wallX - 28, 178, 56, 54, 8);
      ctx.fillStyle = wallBlocked ? '#4c0519' : gateOpen ? '#064e3b' : '#1e293b';
      ctx.fill();
      ctx.strokeStyle = wallBlocked ? '#fb7185' : gateOpen ? '#10b981' : '#f59e0b';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 10px "SF Mono", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(wallBlocked ? '🚫' : gateOpen ? '🔓' : '🧱', wallX, 200);
      ctx.fillText(wallBlocked ? '拦截!' : gateOpen ? '特权门' : '护城河', wallX, 220);
      ctx.textAlign = 'left';

      // USER SPACE INTERNALS (Left)
      // App Code Box
      LC.roundRect(ctx, 34, 56, 304, 86, 10);
      ctx.fillStyle = st.zone === 'user_prep' ? '#1e1b3a' : '#0d1425';
      ctx.fill();
      ctx.strokeStyle = st.zone === 'user_prep' ? '#a78bfa' : '#2a3550';
      ctx.lineWidth = st.zone === 'user_prep' ? 2.2 : 1.2;
      ctx.stroke();
      ctx.fillStyle = '#c4b5fd';
      ctx.font = '700 11.5px sans-serif';
      ctx.fillText('📱 应用程序代码 (libc 封装)', 48, 78);
      ctx.fillStyle = '#f8fafc';
      ctx.font = '600 11px "SF Mono", monospace';
      ctx.fillText(sc.appLine, 48, 104);
      ctx.fillStyle = '#94a3b8';
      ctx.font = '10px sans-serif';
      ctx.fillText(st.zone === 'sysret' ? '✅ 收到返回值，继续执行下一行!' : '普通代码无权直碰硬件设备', 48, 126);

      // User Stack & Buffer
      LC.roundRect(ctx, 34, 160, 304, 96, 10);
      ctx.fillStyle = st.zone === 'copy_user' ? 'rgba(16, 185, 129, 0.16)' : '#0d1425';
      ctx.fill();
      ctx.strokeStyle = st.zone === 'copy_user' ? '#10b981' : '#2a3550';
      ctx.stroke();
      ctx.fillStyle = '#cbd5e1';
      ctx.font = '700 11.5px sans-serif';
      ctx.fillText('📦 用户栈 (User Stack) & 缓冲区', 48, 184);
      ctx.fillStyle = '#94a3b8';
      ctx.font = '10.5px "SF Mono", monospace';
      ctx.fillText('RSP = 0x7FFF80  (进程私有栈)', 48, 208);
      ctx.fillStyle = st.zone === 'copy_user' || st.zone === 'sysret' ? '#6ee7b7' : '#64748b';
      ctx.fillText(
        st.zone === 'copy_user' || st.zone === 'sysret'
          ? 'buf[0x7F20] = "学习第一性原理..." ✓'
          : 'buf[0x7F20] = [ 等待内核写入数据 ]',
        48,
        234
      );

      // CPU Hardware Register Monitor (Bottom Left - straddling clearly!)
      LC.roundRect(ctx, 34, 274, 304, 106, 10);
      ctx.fillStyle = '#091222';
      ctx.fill();
      ctx.strokeStyle = st.cpl === 0 ? '#10b981' : '#38bdf8';
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.fillStyle = st.cpl === 0 ? '#10b981' : '#38bdf8';
      ctx.font = '700 11px "SF Mono", sans-serif';
      ctx.fillText(`CPU 寄存器现场  [当前 CPL = Ring ${st.cpl}]`, 46, 294);
      const regKeys = Object.keys(st.regs);
      regKeys.forEach((k, i) => {
        ctx.fillStyle = '#94a3b8';
        ctx.font = '700 10px "SF Mono", monospace';
        ctx.fillText(`${k}:`, 46, 314 + i * 17);
        ctx.fillStyle = '#f8fafc';
        ctx.fillText(st.regs[k], 84, 314 + i * 17);
      });

      // KERNEL SPACE INTERNALS (Right)
      // 1. Kernel Entry / Syscall Table & Security Gate (Top Center-Right)
      const tblHot = st.zone === 'trap_gate' || st.zone === 'sys_table' || st.zone === 'killed';
      LC.roundRect(ctx, 434, 56, 312, 126, 10);
      ctx.fillStyle = st.zone === 'killed' ? 'rgba(251, 113, 133, 0.16)' : tblHot ? '#0d2621' : '#0b1525';
      ctx.fill();
      ctx.strokeStyle = st.zone === 'killed' ? '#fb7185' : tblHot ? '#10b981' : '#23354d';
      ctx.lineWidth = tblHot ? 2.2 : 1.2;
      ctx.stroke();
      ctx.fillStyle = st.zone === 'killed' ? '#fda4af' : '#10b981';
      ctx.font = '700 11.5px sans-serif';
      ctx.fillText('🛡️ 内核入口 (MSR_LSTAR) + 系统调用表', 448, 78);
      ctx.fillStyle = '#cbd5e1';
      ctx.font = '10.5px "SF Mono", monospace';
      ctx.fillText('sys_call_table[0] → sys_read()', 448, 104);
      ctx.fillText('sys_call_table[1] → sys_write()', 448, 124);
      ctx.fillText('sys_call_table[9] → sys_mmap()', 448, 144);
      ctx.fillStyle = '#6ee7b7';
      ctx.fillText('✓ 核验进程权限 + 指针合法性检查', 448, 168);

      // 2. Kernel Stack Box (Top Far-Right)
      LC.roundRect(ctx, 768, 56, 314, 126, 10);
      ctx.fillStyle = st.cpl === 0 ? '#0d2229' : '#0b1525';
      ctx.fill();
      ctx.strokeStyle = st.cpl === 0 ? '#38bdf8' : '#23354d';
      ctx.lineWidth = st.cpl === 0 ? 2 : 1.2;
      ctx.stroke();
      ctx.fillStyle = '#38bdf8';
      ctx.font = '700 11.5px sans-serif';
      ctx.fillText('📚 独立内核栈 (Kernel Stack · Ring 0)', 782, 78);
      ctx.fillStyle = '#94a3b8';
      ctx.font = '10.5px "SF Mono", monospace';
      ctx.fillText('RSP = 0xFFFF10 (绝不信任用户栈!)', 782, 104);
      ctx.fillText('已压栈保存用户返回点: RIP / RSP', 782, 128);
      ctx.fillStyle = '#fbbf24';
      ctx.fillText(st.cpl === 0 ? '● 内核代码正在此栈上安全运行' : '○ 当前空闲等待下一次陷入', 782, 156);

      // 3. VFS + Page Cache + Driver Stack (Bottom Center-Right)
      const drvHot = st.zone === 'driver' || st.zone === 'copy_user';
      LC.roundRect(ctx, 434, 206, 312, 170, 10);
      ctx.fillStyle = drvHot ? '#0d2621' : '#0b1525';
      ctx.fill();
      ctx.strokeStyle = drvHot ? '#10b981' : '#23354d';
      ctx.lineWidth = drvHot ? 2.2 : 1.2;
      ctx.stroke();
      ctx.fillStyle = '#10b981';
      ctx.font = '700 11.5px sans-serif';
      ctx.fillText('⚙️ 内核子系统：VFS / 页缓存 / 驱动', 448, 228);

      const layers = [
        '1. VFS 虚拟文件系统（统一文件接口）',
        '2. 内核页缓存 Page Cache（RAM 加速）',
        '3. 文件系统驱动（Inode → 逻辑块号）',
        '4. NVMe 块设备驱动（构造 PCIe 命令）'
      ];
      layers.forEach((l, i) => {
        const ly = 244 + i * 31;
        LC.roundRect(ctx, 446, ly, 288, 24, 5);
        ctx.fillStyle = drvHot ? 'rgba(16, 185, 129, 0.16)' : '#070c17';
        ctx.fill();
        ctx.fillStyle = drvHot ? '#e2e8f0' : '#94a3b8';
        ctx.font = '600 10.5px sans-serif';
        ctx.fillText(l, 456, ly + 16);
      });

      // 4. Physical Hardware: NVMe SSD + DMA (Bottom Far-Right)
      const hwHot = st.zone === 'hw_dma';
      LC.roundRect(ctx, 768, 206, 314, 170, 10);
      ctx.fillStyle = hwHot ? '#211538' : '#0b1525';
      ctx.fill();
      ctx.strokeStyle = hwHot ? '#c084fc' : '#23354d';
      ctx.lineWidth = hwHot ? 2.4 : 1.2;
      ctx.stroke();
      ctx.fillStyle = '#c084fc';
      ctx.font = '700 11.5px sans-serif';
      ctx.fillText('💾 物理硬件：NVMe SSD + DMA 引擎', 782, 228);
      ctx.fillStyle = '#cbd5e1';
      ctx.font = '10.5px "SF Mono", monospace';
      ctx.fillText('仅 Ring 0 驱动可写入硬件寄存器!', 782, 258);
      ctx.fillStyle = hwHot ? '#e9d5ff' : '#64748b';
      ctx.fillText(
        hwHot ? '🚚 DMA 正将块 #15 写入内核页缓存…' : '等待内核驱动程序发出读写指令',
        782,
        290
      );
      if (hwHot) {
        LC.roundRect(ctx, 782, 314, 284, 18, 5);
        ctx.fillStyle = '#070b14';
        ctx.fill();
        LC.roundRect(ctx, 782, 314, 284 * p, 18, 5);
        ctx.fillStyle = '#c084fc';
        ctx.fill();
      }

      // ANIMATED SIGNAL PACKET ROUTED ALONG CLEAN OPEN CORRIDORS (NEVER COVERS BOX TEXT!)
      let path = null;
      let pktColor = '#10b981';
      let pktLabel = '';
      if (st.zone === 'user_prep') {
        path = [[186, 146], [186, 270]];
        pktColor = '#a78bfa';
        pktLabel = '装填 RAX/RDI';
      } else if (st.zone === 'trap_gate') {
        path = [[338, 152], [wallX, 152], [434, 152]];
        pktColor = '#10b981';
        pktLabel = 'SYSCALL (3→0)';
      } else if (st.zone === 'sys_table') {
        path = [[746, 194], [768, 194]];
        pktColor = '#38bdf8';
        pktLabel = '安检+切内核栈';
      } else if (st.zone === 'driver') {
        path = [[590, 184], [590, 204]];
        pktColor = '#10b981';
        pktLabel = 'VFS→驱动';
      } else if (st.zone === 'hw_dma') {
        path = [[746, 360], [768, 360]];
        pktColor = '#c084fc';
        pktLabel = 'DMA 读盘';
      } else if (st.zone === 'copy_user') {
        path = [[434, 246], [wallX, 246], [338, 246]];
        pktColor = '#38bdf8';
        pktLabel = 'copy_to_user';
      } else if (st.zone === 'sysret') {
        path = [[434, 152], [wallX, 152], [338, 152]];
        pktColor = '#10b981';
        pktLabel = 'SYSRET (0→3)';
      } else if (st.zone === 'blocked') {
        // Bounces violently off the privilege wall!
        const bounce = p < 0.5 ? p * 2 : (1 - p) * 2;
        path = [[338, 152], [wallX - 16, 152]];
        pktColor = '#fb7185';
        pktLabel = '🚫 #GP 拦截!';
        const [bx, by] = LC.pointAlongPolyline(path, bounce);
        ctx.beginPath();
        ctx.arc(bx, by, 8, 0, Math.PI * 2);
        ctx.fillStyle = pktColor;
        ctx.shadowColor = pktColor;
        ctx.shadowBlur = 16;
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.fillStyle = '#fecdd3';
        ctx.font = '700 11px sans-serif';
        ctx.fillText(pktLabel, bx - 30, by - 14);
        path = null;
      }

      if (path) {
        ctx.strokeStyle = pktColor;
        ctx.lineWidth = 3;
        ctx.globalAlpha = 0.35;
        ctx.beginPath();
        path.forEach((pt, idx) => (idx === 0 ? ctx.moveTo(pt[0], pt[1]) : ctx.lineTo(pt[0], pt[1])));
        ctx.stroke();
        ctx.globalAlpha = 1;

        const [px, py] = LC.pointAlongPolyline(path, p);
        ctx.beginPath();
        ctx.arc(px, py, 7.5, 0, Math.PI * 2);
        ctx.fillStyle = pktColor;
        ctx.shadowColor = pktColor;
        ctx.shadowBlur = 16;
        ctx.fill();
        ctx.shadowBlur = 0;

        LC.roundRect(ctx, px - 46, py - 28, 92, 19, 5);
        ctx.fillStyle = '#070b14';
        ctx.fill();
        ctx.strokeStyle = pktColor;
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.font = '700 9.5px "SF Mono", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(pktLabel, px, py - 15);
        ctx.textAlign = 'left';
      }

      requestAnimationFrame(draw);
    }

    syncUI();
    draw();
  }

  /* ------------------------------------------------------------------------
     4. CHAPTER 8C: APIC INTERRUPT CONTROLLER & IDT VECTOR TABLE DISPATCH
     ------------------------------------------------------------------------ */
  function initIdtSim() {
    const canvas = document.getElementById('idtCanvas');
    if (!canvas) return;
    const W = 1120, H = 275;
    const ctx = LC.setupHiDPI(canvas, W, H);

    const IRQS = {
      timer: {
        row: 0,
        dev: '⏱️ 硬件时钟定时器',
        irq: 'IRQ 0',
        vec: '0x20',
        isr: 'timer_tick_isr()',
        color: '#f59e0b',
        desc: '⏱️ 时钟中断 (向量 0x20)：每秒触发 1000 次！APIC 送达 CPU → 查 IDT[0x20] → 跳转内核调度器递减当前进程时间片，决定是否切换进程！'
      },
      kbd: {
        row: 1,
        dev: '⌨️ 笔记本键盘控制器',
        irq: 'IRQ 1',
        vec: '0x21',
        isr: 'keyboard_isr()',
        color: '#38bdf8',
        desc: '⌨️ 键盘中断 (向量 0x21)：按下按键瞬间电路拉高 IRQ 1 → APIC 翻译为向量 0x21 → CPU 暂停当前 App 压栈保存现场 → 查 IDT[0x21] 读出按键扫描码，最后 IRET 返回！'
      },
      wifi: {
        row: 2,
        dev: '📶 Wi-Fi 无线网卡',
        irq: 'IRQ 11',
        vec: '0x2B',
        isr: 'wifi_rx_isr()',
        color: '#a78bfa',
        desc: '📶 网卡中断 (向量 0x2B)：Wi-Fi 芯片已通过 DMA 把刚收到的网页数据包写进内存，触发 IRQ 11 → 查 IDT[0x2B] 通知操作系统网络协议栈解析数据包！'
      },
      nvme: {
        row: 3,
        dev: '💾 NVMe SSD 硬盘',
        irq: 'IRQ 14',
        vec: '0x2E',
        isr: 'nvme_done_isr()',
        color: '#10b981',
        desc: '💾 NVMe DMA 完成中断 (向量 0x2E)：固态硬盘把文件数据经 DMA 传进 RAM 后敲响 IRQ 14 → 查 IDT[0x2E] 唤醒之前因等待磁盘而阻塞休眠的进程！'
      }
    };

    let activeKey = null;
    let progress = 0; // 0..1 across 4 phases
    const textEl = document.getElementById('idtText');
    const statusEl = document.getElementById('idtStatus');

    const idtBtns = document.querySelectorAll('[data-idt-irq]');
    idtBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        activeKey = btn.dataset.idtIrq;
        progress = 0;
        idtBtns.forEach((b) => b.classList.toggle('active-toggle', b === btn));
        const info = IRQS[activeKey];
        textEl.textContent = info.desc;
        statusEl.textContent = `⚡ ${info.irq} → 向量 ${info.vec} → ${info.isr}`;
        statusEl.style.color = info.color;
      });
    });

    function draw() {
      if (activeKey) {
        progress += 0.011;
        if (progress > 1.25) {
          progress = 1.25;
        }
      }

      ctx.clearRect(0, 0, W, H);

      const keys = ['timer', 'kbd', 'wifi', 'nvme'];
      const devY = [46, 102, 158, 214];

      // 1. Left Column: 4 Physical Devices
      keys.forEach((k, i) => {
        const d = IRQS[k];
        const isAct = activeKey === k;
        LC.roundRect(ctx, 24, devY[i] - 20, 214, 42, 8);
        ctx.fillStyle = isAct ? '#18243d' : '#0b1426';
        ctx.fill();
        ctx.strokeStyle = isAct ? d.color : '#22314d';
        ctx.lineWidth = isAct ? 2.2 : 1.2;
        ctx.stroke();

        ctx.fillStyle = isAct ? d.color : '#cbd5e1';
        ctx.font = '700 11.5px sans-serif';
        ctx.fillText(d.dev, 36, devY[i] + 1);
        ctx.fillStyle = '#94a3b8';
        ctx.font = '600 10px "SF Mono", monospace';
        ctx.fillText(d.irq, 186, devY[i] + 1);

        // Wire to APIC
        ctx.strokeStyle = isAct ? d.color : '#22314d';
        ctx.lineWidth = isAct ? 2.6 : 1.4;
        ctx.beginPath();
        ctx.moveTo(238, devY[i]);
        ctx.lineTo(318, 130);
        ctx.stroke();
      });

      // 2. APIC Interrupt Controller
      const info = activeKey ? IRQS[activeKey] : null;
      LC.roundRect(ctx, 318, 56, 174, 150, 12);
      ctx.fillStyle = info && progress > 0.18 && progress < 0.55 ? '#1b2438' : '#0b1426';
      ctx.fill();
      ctx.strokeStyle = info ? info.color : '#38bdf8';
      ctx.lineWidth = info ? 2.2 : 1.4;
      ctx.stroke();
      ctx.fillStyle = '#38bdf8';
      ctx.font = '700 12px sans-serif';
      ctx.fillText('APIC 中断控制器', 344, 84);
      ctx.fillStyle = '#94a3b8';
      ctx.font = '10px sans-serif';
      ctx.fillText('排队仲裁 · 分配向量号', 344, 108);
      LC.roundRect(ctx, 336, 126, 138, 56, 8);
      ctx.fillStyle = '#070c17';
      ctx.fill();
      ctx.fillStyle = info ? info.color : '#64748b';
      ctx.font = '700 14px "SF Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(info ? `VEC ${info.vec}` : 'IDLE', 405, 160);
      ctx.textAlign = 'left';

      // 3. IDT (Interrupt Descriptor Table) in Kernel RAM
      LC.roundRect(ctx, 548, 22, 260, 228, 12);
      ctx.fillStyle = '#0b1426';
      ctx.fill();
      ctx.strokeStyle = info && progress >= 0.45 ? info.color : '#253552';
      ctx.lineWidth = info && progress >= 0.45 ? 2.2 : 1.4;
      ctx.stroke();
      ctx.fillStyle = '#10b981';
      ctx.font = '700 12px "SF Mono", sans-serif';
      ctx.fillText('内核 IDT 中断向量表 (查表跳转)', 564, 46);

      keys.forEach((k, i) => {
        const d = IRQS[k];
        const hit = activeKey === k && progress >= 0.45;
        const ry = 60 + i * 44;
        LC.roundRect(ctx, 562, ry, 232, 34, 6);
        ctx.fillStyle = hit ? 'rgba(16, 185, 129, 0.22)' : '#070c17';
        ctx.fill();
        ctx.strokeStyle = hit ? d.color : '#1e2c45';
        ctx.lineWidth = hit ? 2 : 1;
        ctx.stroke();
        ctx.fillStyle = hit ? d.color : '#94a3b8';
        ctx.font = '700 10.5px "SF Mono", monospace';
        ctx.fillText(`[${d.vec}] → ${d.isr}`, 574, ry + 21);
      });

      // 4. Right Column: CPU Core Executing ISR -> IRET
      LC.roundRect(ctx, 858, 22, 238, 228, 12);
      ctx.fillStyle = '#0d172b';
      ctx.fill();
      ctx.strokeStyle = info && progress >= 0.72 ? info.color : '#253552';
      ctx.lineWidth = info && progress >= 0.72 ? 2.4 : 1.4;
      ctx.stroke();
      ctx.fillStyle = '#f8fafc';
      ctx.font = '700 12px sans-serif';
      ctx.fillText('CPU 现场切换与驱动执行', 876, 46);

      const phaseLabels = [
        { done: progress >= 0.35, t: '1. 暂停当前 App，压栈保存 RIP' },
        { done: progress >= 0.55, t: '2. 切入 Ring 0 查 IDT 入口' },
        { done: progress >= 0.78, t: info ? `3. 执行 ${info.isr}` : '3. 执行对应驱动 ISR' },
        { done: progress >= 1.0, t: '4. IRET 弹出栈帧恢复原 App ✓' }
      ];
      phaseLabels.forEach((pl, i) => {
        const py = 74 + i * 42;
        LC.roundRect(ctx, 872, py, 210, 32, 6);
        ctx.fillStyle = pl.done && info ? 'rgba(16, 185, 129, 0.16)' : '#070c17';
        ctx.fill();
        ctx.strokeStyle = pl.done && info ? info.color : '#1e2c45';
        ctx.stroke();
        ctx.fillStyle = pl.done && info ? '#ffffff' : '#64748b';
        ctx.font = '600 10.5px "SF Mono", sans-serif';
        ctx.fillText(pl.t, 882, py + 20);
      });

      // Connecting Wires APIC -> IDT -> CPU
      ctx.strokeStyle = info ? info.color : '#22314d';
      ctx.lineWidth = 3;
      ctx.globalAlpha = info ? 0.45 : 0.25;
      ctx.beginPath();
      ctx.moveTo(492, 130);
      ctx.lineTo(548, 130);
      ctx.moveTo(808, 130);
      ctx.lineTo(858, 130);
      ctx.stroke();
      ctx.globalAlpha = 1;

      // Travelling Glowing Pulse from Device -> APIC -> IDT -> CPU ISR!
      if (info && progress < 1.15) {
        const rowY = devY[info.row];
        const idtY = 77 + info.row * 44;
        const fullPath = [
          [238, rowY],
          [318, 130],
          [492, 130],
          [562, idtY],
          [794, idtY],
          [872, 174]
        ];
        const [px, py] = LC.pointAlongPolyline(fullPath, Math.min(1, progress));
        ctx.beginPath();
        ctx.arc(px, py, 8, 0, Math.PI * 2);
        ctx.fillStyle = info.color;
        ctx.shadowColor = info.color;
        ctx.shadowBlur = 18;
        ctx.fill();
        ctx.shadowBlur = 0;
      }

      requestAnimationFrame(draw);
    }

    draw();
  }

  document.addEventListener('DOMContentLoaded', () => {
    initContextSwitchMicro();
    initPageTableDeep();
    initSyscallDeep();
    initIdtSim();
  });
})();
