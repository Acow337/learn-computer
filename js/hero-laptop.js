/* ==========================================================================
   Hero Interactive X-Ray Laptop Visualization (hero-laptop.js)
   ========================================================================== */
(function () {
  window.LearnComputer = window.LearnComputer || {};

  // Helper: HiDPI crisp canvas setup
  function setupHiDPI(canvas, logicalW, logicalH) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(logicalW * dpr);
    canvas.height = Math.round(logicalH * dpr);
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return ctx;
  }
  window.LearnComputer.setupHiDPI = setupHiDPI;

  // Rounded rectangle helper (safely clamps radius to half width/height)
  function roundRect(ctx, x, y, w, h, r) {
    const cr = Math.max(0, Math.min(r, w / 2, h / 2));
    ctx.beginPath();
    ctx.moveTo(x + cr, y);
    ctx.lineTo(x + w - cr, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + cr);
    ctx.lineTo(x + w, y + h - cr);
    ctx.quadraticCurveTo(x + w, y + h, x + w - cr, y + h);
    ctx.lineTo(x + cr, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - cr);
    ctx.lineTo(x, y + cr);
    ctx.quadraticCurveTo(x, y, x + cr, y);
    ctx.closePath();
  }
  window.LearnComputer.roundRect = roundRect;

  const PARTS = [
    {
      id: 'cpu',
      badge: 'CORE · SILICON',
      name: 'CPU / SoC 处理器芯片',
      short: 'CPU 处理器',
      subtitle: '笔记本的“计算引擎”——每秒执行数十亿条指令',
      desc: '把几百亿个纳米级电子开关（晶体管）蚀刻在一块指甲盖大小的硅片上。它不做“思考”，只按固定时钟节奏疯狂地做一件事：取指令、译码、做加减逻辑运算与搬运数据。',
      color: '#38bdf8',
      specs: [
        ['时钟心跳', '3.5 ~ 5.0 GHz'],
        ['晶体管规模', '200亿 ~ 1000亿'],
        ['核心职责', '指令执行与控制'],
        ['对应章节', '第 1、2 课']
      ],
      rect: { x: 295, y: 230, w: 94, h: 74 }
    },
    {
      id: 'gpu',
      badge: 'PARALLEL · GRAPHICS',
      name: 'GPU 图形与并行计算核心',
      short: 'GPU 显卡',
      subtitle: '数千个微型计算单元同时工作，点亮屏幕上的几百万像素',
      desc: '现代笔记本常将 GPU 与 CPU 集成在同一块 SoC 或紧邻主板布局。它擅长大规模并行矩阵与像素计算——负责渲染桌面窗口动画、视频解码、3D 游戏与 AI 推理。',
      color: '#a78bfa',
      specs: [
        ['核心数量', '数百 ~ 数千核心'],
        ['强项', '像素渲染 / 矩阵并行'],
        ['连接屏幕', 'eDP 高速显示通道'],
        ['对应章节', '第 4 课']
      ],
      rect: { x: 398, y: 234, w: 68, h: 64 }
    },
    {
      id: 'ram',
      badge: 'VOLATILE · DRAM',
      name: 'RAM 主内存 (LPDDR5)',
      short: 'RAM 内存',
      subtitle: 'CPU 的超高速“临时工作台”——断电即清空',
      desc: '正在运行的操作系统和所有 App 代码都必须先搬进 RAM 才能被 CPU 读到。它由数十亿微型电容构成，访问速度比硬盘快近千倍，但必须持续通电刷新才能保住数据。',
      color: '#10b981',
      specs: [
        ['访问延迟', '~60 纳秒'],
        ['典型容量', '16 GB ~ 64 GB'],
        ['断电记忆', '否 (易失性存储)'],
        ['对应章节', '第 3、7 课']
      ],
      rect: { x: 205, y: 234, w: 78, h: 66 }
    },
    {
      id: 'ssd',
      badge: 'STORAGE · NVMe FLASH',
      name: 'NVMe 固态硬盘 (SSD)',
      short: 'SSD 固态硬盘',
      subtitle: '断电不丢的“长期档案室”——存放操作系统与全部文件',
      desc: '利用浮栅晶体管把电子锁在微观绝缘层中，即使拔掉电池也能保存数年。你的 macOS/Windows 系统、照片、音乐和软件都存放在此，开机时由引导程序加载进内存。',
      color: '#c084fc',
      specs: [
        ['访问延迟', '~50,000 纳秒'],
        ['传输通道', 'PCIe Gen4 / Gen5'],
        ['断电记忆', '是 (非易失性)'],
        ['对应章节', '第 3、5、8 课']
      ],
      rect: { x: 482, y: 228, w: 108, h: 48 }
    },
    {
      id: 'thermal',
      badge: 'COOLING · HEATPIPE',
      name: '散热风扇与铜质热管',
      short: '散热系统',
      subtitle: '把芯片开关产生的焦耳热迅速排出机身',
      desc: '几百亿晶体管每秒翻转几十亿次，每一次电容充放电都会释放热量。铜热管内的相变工质将热量从芯片表面迅速导至散热鳍片，再由涡轮风扇吹出冷热交换气流。',
      color: '#fb7185',
      specs: [
        ['热设计功耗', '15 W ~ 65 W'],
        ['核心元件', '真空热管 + 涡轮扇'],
        ['温度红线', '~95°C 自动降频'],
        ['对应章节', '第 4 课']
      ],
      rect: { x: 112, y: 224, w: 76, h: 74 }
    },
    {
      id: 'battery',
      badge: 'POWER · PMIC & LI-ION',
      name: '锂电池组与 PMIC 供电芯片',
      short: '电池与供电',
      subtitle: '提供稳定能量并将 11.4V 精密降压为芯片所需的 0.9V',
      desc: '笔记本底盘前半部分几乎被锂聚合物电池占满。主板上的 PMIC（电源管理芯片）像精密变压器，把电池电压精准稳压切分给 CPU、内存、屏幕背光与 USB 接口。',
      color: '#f59e0b',
      specs: [
        ['电池能量', '55 ~ 99 Wh'],
        ['核心电压', 'CPU 仅需 ~0.8–1.2V'],
        ['省电秘诀', '动态调频 + 硬件中断'],
        ['对应章节', '第 4、8 课']
      ],
      rect: { x: 145, y: 318, w: 430, h: 64 }
    },
    {
      id: 'display',
      badge: 'OUTPUT · LCD / OLED',
      name: '显示屏与 eDP 视频通道',
      short: '显示屏',
      subtitle: '把显存里的 0/1 颜色矩阵变成肉眼可见的光子画面',
      desc: '数百万个红绿蓝（RGB）子像素排列成阵列。显示控制器每秒 60~120 次从显存扫描像素数值，经转轴内的超细排线送达屏幕，让每个子像素按指定亮度发光。',
      color: '#38bdf8',
      specs: [
        ['像素规模', '约 400 万 ~ 800 万'],
        ['刷新率', '60 Hz ~ 120 Hz'],
        ['颜色原理', 'RGB 三原色子像素'],
        ['对应章节', '第 4 课、终章']
      ],
      rect: { x: 165, y: 24, w: 390, h: 168 }
    },
    {
      id: 'io',
      badge: 'INPUT · KEYBOARD & BUS',
      name: '键盘 / 触控板与主板 I/O 总线',
      short: '键盘与 I/O',
      subtitle: '人类的物理动作如何变成电信号拍醒 CPU',
      desc: '当你敲击键盘或滑动触控板，底层微控制器将按键扫描码通过 USB / I2C / SPI 总线发往主板，触发“硬件中断”，经操作系统驱动唤醒对应窗口。',
      color: '#2dd4bf',
      specs: [
        ['触发机制', '硬件中断 (IRQ)'],
        ['响应延迟', '1 ~ 8 毫秒'],
        ['外部接口', 'USB-C / Thunderbolt'],
        ['对应章节', '第 8 课、终章']
      ],
      rect: { x: 486, y: 282, w: 102, h: 30 }
    }
  ];

  // Signal flow paths between components
  const FLOW_LINKS = [
    { from: [360, 345], to: [342, 268], color: '#f59e0b', label: '0.9V 供电' },
    { from: [244, 267], to: [342, 267], color: '#10b981', label: 'RAM ↔ CPU' },
    { from: [530, 252], to: [342, 267], color: '#c084fc', label: 'PCIe SSD' },
    { from: [342, 267], to: [432, 267], color: '#38bdf8', label: 'SoC 总线' },
    { from: [432, 234], to: [360, 188], color: '#38bdf8', label: 'eDP 图像' },
    { from: [536, 297], to: [342, 275], color: '#2dd4bf', label: 'IRQ 中断' }
  ];

  function initHeroLaptop() {
    const canvas = document.getElementById('heroLaptopCanvas');
    if (!canvas) return;
    const W = 720, H = 410;
    const ctx = setupHiDPI(canvas, W, H);

    let mode = 'xray'; // exterior | xray | flow
    let xrayDepth = 0.88;
    let selectedId = 'cpu';
    let hoveredId = null;
    let time = 0;

    const slider = document.getElementById('xraySlider');
    const pctLabel = document.getElementById('xrayPct');
    const modeButtons = document.querySelectorAll('#laptopModeControl .seg-btn');
    const quickList = document.getElementById('partQuickList');

    // Build quick part selector chips
    PARTS.forEach((p) => {
      const btn = document.createElement('button');
      btn.className = 'part-chip' + (p.id === selectedId ? ' active' : '');
      btn.textContent = p.short;
      btn.dataset.partId = p.id;
      btn.addEventListener('click', () => {
        selectedId = p.id;
        if (xrayDepth < 0.5 && p.id !== 'display') {
          xrayDepth = 0.88;
          slider.value = 88;
          pctLabel.textContent = '88%';
          setModeActive('xray');
        }
        updateInspector(p);
      });
      quickList.appendChild(btn);
    });

    function updateInspector(part) {
      document.getElementById('partBadge').textContent = part.badge;
      document.getElementById('partBadge').style.color = part.color;
      document.getElementById('partTitle').textContent = part.name;
      document.getElementById('partSubtitle').textContent = part.subtitle;
      document.getElementById('partDesc').textContent = part.desc;
      const specsEl = document.getElementById('partSpecs');
      specsEl.innerHTML = part.specs
        .map(
          ([k, v]) =>
            `<div class="spec-box"><span class="spec-label">${k}</span><span class="spec-val">${v}</span></div>`
        )
        .join('');
      quickList.querySelectorAll('.part-chip').forEach((c) => {
        c.classList.toggle('active', c.dataset.partId === part.id);
      });
    }

    function setModeActive(newMode) {
      mode = newMode;
      modeButtons.forEach((b) => b.classList.toggle('active', b.dataset.mode === mode));
    }

    modeButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const m = btn.dataset.mode;
        setModeActive(m);
        if (m === 'exterior') {
          xrayDepth = 0;
          slider.value = 0;
          pctLabel.textContent = '0%';
        } else if (m === 'xray') {
          xrayDepth = 0.88;
          slider.value = 88;
          pctLabel.textContent = '88%';
        } else if (m === 'flow') {
          xrayDepth = 1.0;
          slider.value = 100;
          pctLabel.textContent = '100%';
        }
      });
    });

    slider.addEventListener('input', () => {
      xrayDepth = Number(slider.value) / 100;
      pctLabel.textContent = slider.value + '%';
      if (xrayDepth < 0.15) setModeActive('exterior');
      else if (mode === 'exterior') setModeActive('xray');
    });

    function getMousePos(e) {
      const rect = canvas.getBoundingClientRect();
      return {
        x: ((e.clientX - rect.left) / rect.width) * W,
        y: ((e.clientY - rect.top) / rect.height) * H
      };
    }

    function hitTestPart(mx, my) {
      for (const p of PARTS) {
        const r = p.rect;
        if (mx >= r.x && mx <= r.x + r.w && my >= r.y && my <= r.y + r.h) {
          return p;
        }
      }
      return null;
    }

    canvas.addEventListener('mousemove', (e) => {
      const { x, y } = getMousePos(e);
      const hit = hitTestPart(x, y);
      hoveredId = hit ? hit.id : null;
      canvas.style.cursor = hit ? 'pointer' : 'default';
    });

    canvas.addEventListener('mouseleave', () => {
      hoveredId = null;
    });

    canvas.addEventListener('click', (e) => {
      const { x, y } = getMousePos(e);
      const hit = hitTestPart(x, y);
      if (hit) {
        selectedId = hit.id;
        updateInspector(hit);
      }
    });

    function drawScreen() {
      // Lid bezel
      ctx.save();
      roundRect(ctx, 152, 14, 416, 186, 14);
      ctx.fillStyle = '#182235';
      ctx.fill();
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Inner glowing display panel
      roundRect(ctx, 165, 24, 390, 166, 8);
      const screenGrad = ctx.createLinearGradient(165, 24, 555, 190);
      screenGrad.addColorStop(0, '#0a1628');
      screenGrad.addColorStop(1, '#10243e');
      ctx.fillStyle = screenGrad;
      ctx.fill();

      // Mini OS menu bar
      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      ctx.fillRect(165, 24, 390, 18);
      ctx.fillStyle = '#94a3b8';
      ctx.font = '600 9px "SF Mono", monospace';
      ctx.fillText('● OS Desktop   [CPU 24%]  [RAM 9.2/16GB]  [🔋 86%]', 176, 36);

      // Mini Window 1: Code / Terminal
      roundRect(ctx, 178, 50, 175, 108, 6);
      ctx.fillStyle = 'rgba(7, 11, 20, 0.85)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = '#38bdf8';
      ctx.font = '10px "SF Mono", monospace';
      ctx.fillText('> run_laptop()', 188, 68);
      ctx.fillStyle = '#10b981';
      ctx.fillText('  FETCH  0x004A', 188, 86);
      ctx.fillStyle = '#a78bfa';
      ctx.fillText('  DECODE ADD R0,R1', 188, 102);
      ctx.fillStyle = '#f59e0b';
      ctx.fillText('  EXEC   CLK 4.2GHz', 188, 118);
      // Blinking cursor
      if (Math.floor(time * 2.4) % 2 === 0) {
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(188, 130, 7, 11);
      }

      // Mini Window 2: Live Waveform / Music & GPU Preview
      roundRect(ctx, 365, 50, 176, 108, 6);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(167, 139, 250, 0.35)';
      ctx.stroke();
      ctx.fillStyle = '#cbd5e1';
      ctx.font = '600 9px sans-serif';
      ctx.fillText('GPU 60Hz 画面合成中', 376, 67);

      // Animated frequency bars
      for (let i = 0; i < 12; i++) {
        const bh = 16 + Math.abs(Math.sin(time * 3 + i * 0.65)) * 42;
        ctx.fillStyle = i % 2 === 0 ? '#38bdf8' : '#a78bfa';
        roundRect(ctx, 376 + i * 13, 146 - bh, 8, bh, 3);
        ctx.fill();
      }

      // Mini Dock at bottom of display
      roundRect(ctx, 278, 166, 164, 18, 6);
      ctx.fillStyle = 'rgba(255,255,255,0.09)';
      ctx.fill();
      const dockColors = ['#38bdf8', '#10b981', '#f59e0b', '#a78bfa', '#fb7185'];
      dockColors.forEach((c, idx) => {
        ctx.fillStyle = c;
        roundRect(ctx, 294 + idx * 28, 170, 12, 10, 3);
        ctx.fill();
      });

      // Hinge between screen and base
      roundRect(ctx, 240, 198, 240, 10, 4);
      ctx.fillStyle = '#0f172a';
      ctx.fill();
      ctx.strokeStyle = '#334155';
      ctx.stroke();

      // Highlight Display if selected/hovered
      if (selectedId === 'display' || hoveredId === 'display') {
        roundRect(ctx, 162, 21, 396, 172, 10);
        ctx.strokeStyle = selectedId === 'display' ? '#38bdf8' : 'rgba(56,189,248,0.6)';
        ctx.lineWidth = 2.5;
        ctx.stroke();
      }
      ctx.restore();
    }

    function drawBaseInternal() {
      ctx.save();
      // Aluminum Unibody Frame (Perspective trapezoid-like rounded chassis)
      roundRect(ctx, 84, 208, 552, 192, 18);
      ctx.fillStyle = '#111b2e';
      ctx.fill();
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 2;
      ctx.stroke();

      // PCB Motherboard substrate (revealed by xrayDepth)
      if (xrayDepth > 0.02) {
        ctx.save();
        ctx.globalAlpha = xrayDepth;

        // Green-slate precision PCB board
        roundRect(ctx, 102, 218, 516, 98, 10);
        ctx.fillStyle = '#0a1929';
        ctx.fill();
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.25)';
        ctx.lineWidth = 1.2;
        ctx.stroke();

        // Subtle copper PCB traces
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.14)';
        ctx.lineWidth = 1.2;
        const traceYs = [242, 256, 270, 284, 296];
        traceYs.forEach((ty) => {
          ctx.beginPath();
          ctx.moveTo(190, ty);
          ctx.lineTo(585, ty);
          ctx.stroke();
        });

        // Copper Heat Pipe connecting Fan -> CPU -> GPU
        ctx.strokeStyle = '#b45309';
        ctx.lineWidth = 9;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(155, 256);
        ctx.lineTo(342, 260);
        ctx.lineTo(432, 264);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(251, 191, 36, 0.45)';
        ctx.lineWidth = 3;
        ctx.stroke();

        // 1. Cooling Fan (Thermal)
        const fanCx = 150, fanCy = 261, fanR = 30;
        ctx.beginPath();
        ctx.arc(fanCx, fanCy, fanR + 3, 0, Math.PI * 2);
        ctx.fillStyle = '#0f172a';
        ctx.fill();
        ctx.strokeStyle = 'rgba(251, 113, 133, 0.55)';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.save();
        ctx.translate(fanCx, fanCy);
        ctx.rotate(time * 4.5);
        for (let i = 0; i < 9; i++) {
          ctx.rotate((Math.PI * 2) / 9);
          ctx.beginPath();
          ctx.moveTo(5, 0);
          ctx.quadraticCurveTo(16, -7, 26, -2);
          ctx.lineTo(24, 5);
          ctx.quadraticCurveTo(14, 2, 5, 4);
          ctx.fillStyle = '#475569';
          ctx.fill();
        }
        ctx.restore();
        ctx.beginPath();
        ctx.arc(fanCx, fanCy, 6, 0, Math.PI * 2);
        ctx.fillStyle = '#fb7185';
        ctx.fill();

        // 2. RAM Modules (2 chips stacked)
        for (let i = 0; i < 2; i++) {
          roundRect(ctx, 208, 236 + i * 33, 72, 27, 4);
          ctx.fillStyle = '#0f2922';
          ctx.fill();
          ctx.strokeStyle = '#10b981';
          ctx.lineWidth = 1.3;
          ctx.stroke();
          ctx.fillStyle = '#6ee7b7';
          ctx.font = '600 9px "SF Mono", monospace';
          ctx.fillText(i === 0 ? 'LPDDR5 A' : 'LPDDR5 B', 219, 253 + i * 33);
        }

        // 3. CPU / SoC Silicon Package
        roundRect(ctx, 298, 232, 88, 70, 7);
        ctx.fillStyle = '#0c233a';
        ctx.fill();
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 1.8;
        ctx.stroke();
        // Inner die + pulsing clock ring
        roundRect(ctx, 316, 246, 52, 42, 4);
        ctx.fillStyle = '#1e3a5f';
        ctx.fill();
        const pulse = 0.5 + 0.5 * Math.sin(time * 6);
        ctx.strokeStyle = `rgba(56, 189, 248, ${0.4 + pulse * 0.6})`;
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.fillStyle = '#e0f2fe';
        ctx.font = '700 10px "SF Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText('CPU / SoC', 342, 265);
        ctx.fillStyle = '#38bdf8';
        ctx.font = '8px "SF Mono", monospace';
        ctx.fillText('4.2 GHz', 342, 279);
        ctx.textAlign = 'left';

        // 4. GPU Core
        roundRect(ctx, 400, 236, 64, 60, 6);
        ctx.fillStyle = '#1f1638';
        ctx.fill();
        ctx.strokeStyle = '#a78bfa';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        // Shader mini grid
        for (let r = 0; r < 3; r++) {
          for (let c = 0; c < 4; c++) {
            const lit = (Math.floor(time * 8 + r + c) % 3 === 0);
            ctx.fillStyle = lit ? 'rgba(167,139,250,0.85)' : 'rgba(167,139,250,0.22)';
            ctx.fillRect(410 + c * 12, 244 + r * 11, 8, 7);
          }
        }
        ctx.fillStyle = '#ddd6fe';
        ctx.font = '700 9px "SF Mono", monospace';
        ctx.fillText('GPU 阵列', 409, 289);

        // 5. NVMe SSD Stick
        roundRect(ctx, 484, 230, 104, 44, 5);
        ctx.fillStyle = '#1d1530';
        ctx.fill();
        ctx.strokeStyle = '#c084fc';
        ctx.lineWidth = 1.4;
        ctx.stroke();
        // NAND chips
        ctx.fillStyle = '#2e1d4a';
        ctx.fillRect(496, 238, 26, 28);
        ctx.fillRect(528, 238, 26, 28);
        ctx.fillStyle = '#e9d5ff';
        ctx.font = '700 9px "SF Mono", monospace';
        ctx.fillText('NVMe SSD', 506, 255);

        // 6. I/O Controller & Ports
        roundRect(ctx, 488, 283, 98, 26, 5);
        ctx.fillStyle = '#0d2626';
        ctx.fill();
        ctx.strokeStyle = '#2dd4bf';
        ctx.lineWidth = 1.3;
        ctx.stroke();
        ctx.fillStyle = '#99f6e4';
        ctx.font = '600 8.5px "SF Mono", monospace';
        ctx.fillText('I/O · 键盘/USB', 498, 299);

        // 7. Battery Packs (4 Cells across front palmrest)
        roundRect(ctx, 145, 322, 430, 58, 9);
        ctx.fillStyle = '#171c29';
        ctx.fill();
        ctx.strokeStyle = 'rgba(245, 158, 11, 0.5)';
        ctx.lineWidth = 1.4;
        ctx.stroke();
        for (let b = 0; b < 4; b++) {
          roundRect(ctx, 155 + b * 105, 330, 95, 42, 5);
          ctx.fillStyle = 'rgba(245, 158, 11, 0.1)';
          ctx.fill();
          ctx.strokeStyle = 'rgba(245, 158, 11, 0.32)';
          ctx.stroke();
        }
        ctx.fillStyle = '#fbbf24';
        ctx.font = '600 10px "SF Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText('⚡ 锂离子电池组 (11.4V) + PMIC 电源管理芯片', 360, 355);
        ctx.textAlign = 'left';

        // Animated Live Signal Flow Packets (Always gentle in xray, vivid in flow mode)
        const flowIntensity = mode === 'flow' ? 1 : 0.45;
        FLOW_LINKS.forEach((link, idx) => {
          ctx.strokeStyle = link.color;
          ctx.globalAlpha = xrayDepth * (mode === 'flow' ? 0.5 : 0.18);
          ctx.lineWidth = mode === 'flow' ? 2.4 : 1.3;
          ctx.beginPath();
          ctx.moveTo(link.from[0], link.from[1]);
          ctx.lineTo(link.to[0], link.to[1]);
          ctx.stroke();

          // Moving glowing dot along link
          const count = mode === 'flow' ? 2 : 1;
          for (let k = 0; k < count; k++) {
            const t = (time * 0.65 + idx * 0.21 + k * 0.5) % 1;
            const px = link.from[0] + (link.to[0] - link.from[0]) * t;
            const py = link.from[1] + (link.to[1] - link.from[1]) * t;
            ctx.globalAlpha = xrayDepth * flowIntensity;
            ctx.beginPath();
            ctx.arc(px, py, mode === 'flow' ? 4.2 : 3, 0, Math.PI * 2);
            ctx.fillStyle = link.color;
            ctx.shadowColor = link.color;
            ctx.shadowBlur = 10;
            ctx.fill();
            ctx.shadowBlur = 0;
          }
        });

        ctx.restore();
      }

      // Exterior Keyboard & Trackpad overlay (fades out as xrayDepth increases)
      const shellAlpha = 1 - xrayDepth * 0.92;
      if (shellAlpha > 0.04) {
        ctx.save();
        ctx.globalAlpha = shellAlpha;
        roundRect(ctx, 94, 214, 532, 180, 14);
        ctx.fillStyle = '#1e293b';
        ctx.fill();

        // Keyboard well
        roundRect(ctx, 134, 224, 452, 92, 7);
        ctx.fillStyle = '#0f172a';
        ctx.fill();
        for (let r = 0; r < 5; r++) {
          const cols = r === 4 ? 8 : 13;
          for (let c = 0; c < cols; c++) {
            const kw = r === 4 && c === 3 ? 112 : 29;
            const kx = r === 4 && c > 3 ? 142 + c * 34 + 80 : 142 + c * 34;
            if (kx + kw > 580) continue;
            roundRect(ctx, kx, 230 + r * 17, kw, 13, 2.5);
            ctx.fillStyle = '#29354d';
            ctx.fill();
          }
        }
        // Trackpad
        roundRect(ctx, 290, 326, 140, 58, 7);
        ctx.fillStyle = '#243248';
        ctx.fill();
        ctx.strokeStyle = '#384863';
        ctx.stroke();
        ctx.restore();
      }

      // Selection / Hover highlight bracket over active part
      PARTS.forEach((p) => {
        if (p.id === 'display') return;
        const isSel = p.id === selectedId;
        const isHov = p.id === hoveredId;
        if (isSel || isHov) {
          const r = p.rect;
          roundRect(ctx, r.x - 3, r.y - 3, r.w + 6, r.h + 6, 8);
          ctx.strokeStyle = p.color;
          ctx.lineWidth = isSel ? 2.5 : 1.5;
          ctx.setLineDash(isSel ? [] : [5, 4]);
          ctx.shadowColor = p.color;
          ctx.shadowBlur = isSel ? 14 : 6;
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.shadowBlur = 0;

          // Floating label tag
          ctx.fillStyle = '#070b14';
          roundRect(ctx, r.x, r.y - 22, Math.max(76, p.short.length * 13), 18, 4);
          ctx.fill();
          ctx.strokeStyle = p.color;
          ctx.lineWidth = 1;
          ctx.stroke();
          ctx.fillStyle = p.color;
          ctx.font = '700 10px sans-serif';
          ctx.fillText(p.short, r.x + 7, r.y - 9);
        }
      });

      ctx.restore();
    }

    function animate() {
      time += 0.016;
      ctx.clearRect(0, 0, W, H);
      drawScreen();
      drawBaseInternal();
      requestAnimationFrame(animate);
    }

    updateInspector(PARTS[0]);
    animate();
  }

  document.addEventListener('DOMContentLoaded', initHeroLaptop);
})();
