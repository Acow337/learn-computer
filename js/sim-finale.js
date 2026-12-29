/* ==========================================================================
   Grand Finale: End-to-End Keystroke Theater, Quiz & Scroll-Spy (sim-finale.js)
   ========================================================================== */
(function () {
  const LC = (window.LearnComputer = window.LearnComputer || {});

  /* ------------------------------------------------------------------------
     GRAND FINALE: 8-Stage Full-Stack Keystroke Animation
     ------------------------------------------------------------------------ */
  function initFinale() {
    const canvas = document.getElementById('finaleCanvas');
    const timelineEl = document.getElementById('finaleTimeline');
    const keybar = document.getElementById('finaleKeybar');
    const btnReplay = document.getElementById('btnFinaleReplay');
    const btnStep = document.getElementById('btnFinaleStep');
    if (!canvas || !timelineEl) return;

    const W = 1120, H = 320;
    const ctx = LC.setupHiDPI(canvas, W, H);

    const STAGES = [
      {
        num: 1,
        layer: 'hw-stage',
        tag: 'HARDWARE · 0.1ms',
        title: '物理开关导通',
        short: '键盘矩阵',
        color: '#f59e0b',
        node: [82, 232],
        desc: (ch, bin, hex) => `按下「${ch}」闭合剪刀脚微动开关，键盘微控制器扫描行列电路，生成硬件扫描码 ${hex}。`
      },
      {
        num: 2,
        layer: 'hw-stage',
        tag: 'HARDWARE · 0.3ms',
        title: '总线与硬件中断',
        short: 'USB / IRQ',
        color: '#f59e0b',
        node: [215, 232],
        desc: () => `扫描码经主板 USB/I2C 总线送达中断控制器，拉高 IRQ 电信号“拍醒”正在干别的事的 CPU！`
      },
      {
        num: 3,
        layer: 'os-stage',
        tag: 'OS KERNEL · 0.8ms',
        title: '内核态驱动译码',
        short: 'OS 驱动(Ring0)',
        color: '#10b981',
        node: [345, 92],
        desc: (ch, bin) => `CPU 立刻保存现场切入 Ring 0 内核态；键盘驱动将扫描码翻译成字符「${ch}」(ASCII ${bin})。`
      },
      {
        num: 4,
        layer: 'os-stage',
        tag: 'OS KERNEL · 1.6ms',
        title: '窗口派发与调度',
        short: '调度器唤醒',
        color: '#10b981',
        node: [490, 92],
        desc: () => `内核窗口系统查出当前焦点是编辑器窗口，把休眠中的编辑器进程唤醒并排上 CPU 核心运行！`
      },
      {
        num: 5,
        layer: 'app-stage',
        tag: 'USER APP · 2.8ms',
        title: '应用写入虚拟内存',
        short: '编辑器 App',
        color: '#a78bfa',
        node: [640, 92],
        desc: (ch, bin) => `切回 Ring 3 用户态！编辑器把「${ch}」(${bin}) 写入虚拟内存，经 MMU 翻译落入物理 RAM 文本缓冲区。`
      },
      {
        num: 6,
        layer: 'app-stage',
        tag: 'SYSCALL · 4.6ms',
        title: 'GPU 光栅化合成',
        short: 'GPU 显存',
        color: '#a78bfa',
        node: [790, 232],
        desc: (ch) => `程序经系统调用通知图形引擎，GPU 数百核心并行将字体轮廓「${ch}」画成像素矩阵写入帧缓冲！`
      },
      {
        num: 7,
        layer: 'hw-stage',
        tag: 'HARDWARE · 6.4ms',
        title: '显示控制器扫频',
        short: 'eDP 排线',
        color: '#38bdf8',
        node: [925, 232],
        desc: () => `显示引擎以 60~120Hz 节拍读取显存 RGB 数值，将高速差分电信号沿转轴排线送往屏幕面板。`
      },
      {
        num: 8,
        layer: 'hw-stage',
        tag: 'PHOTONS · 8.0ms',
        title: 'RGB 像素发光入眼',
        short: '屏幕显示!',
        color: '#38bdf8',
        node: [1048, 128],
        desc: (ch) => `液晶/OLED 子像素按电压点亮！光子穿过空气抵达你的视网膜——屏幕瞬间出现了「${ch}」！`
      }
    ];

    let activeChar = 'A';
    let currentStage = 7; // 0..7
    let playing = false;
    let stageProgress = 1; // 0..1 within current segment
    let typedHistory = 'HI A';

    function charInfo(ch) {
      const code = ch.charCodeAt(0);
      return {
        bin: code.toString(2).padStart(8, '0'),
        hex: '0x' + code.toString(16).toUpperCase()
      };
    }

    function renderStageCards() {
      const info = charInfo(activeChar);
      timelineEl.innerHTML = '';
      STAGES.forEach((st, idx) => {
        const div = document.createElement('div');
        div.className = `f-stage ${st.layer}` + (idx === currentStage ? ' active' : '');
        div.innerHTML = `
          <div class="f-stage-meta">
            <span>STAGE 0${st.num}</span>
            <span>${st.tag}</span>
          </div>
          <h5>${st.title}</h5>
          <p>${st.desc(activeChar, info.bin, info.hex)}</p>
        `;
        div.addEventListener('click', () => {
          playing = false;
          currentStage = idx;
          stageProgress = 1;
          renderStageCards();
        });
        timelineEl.appendChild(div);
      });
    }

    function triggerKey(ch) {
      activeChar = ch.toUpperCase();
      if (typedHistory.length > 9) typedHistory = typedHistory.slice(-8);
      typedHistory += activeChar;
      currentStage = 0;
      stageProgress = 0;
      playing = true;

      // Visual keycap press flash
      keybar.querySelectorAll('.keycap').forEach((k) => {
        if (k.dataset.key === activeChar) {
          k.classList.add('pressed');
          setTimeout(() => k.classList.remove('pressed'), 220);
        }
      });
      renderStageCards();
    }

    keybar.querySelectorAll('.keycap').forEach((btn) => {
      btn.addEventListener('click', () => triggerKey(btn.dataset.key));
    });

    btnReplay.addEventListener('click', () => {
      currentStage = 0;
      stageProgress = 0;
      playing = true;
      renderStageCards();
    });

    btnStep.addEventListener('click', () => {
      playing = false;
      currentStage = (currentStage + 1) % STAGES.length;
      stageProgress = 1;
      renderStageCards();
    });

    // Listen to real physical keyboard when Finale section is visible!
    window.addEventListener('keydown', (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (!/^[a-zA-Z0-9]$/.test(e.key)) return;
      const rect = canvas.getBoundingClientRect();
      if (rect.top < window.innerHeight && rect.bottom > 0) {
        triggerKey(e.key);
      }
    });

    function draw() {
      if (playing) {
        stageProgress += 0.022;
        if (stageProgress >= 1) {
          if (currentStage < STAGES.length - 1) {
            currentStage++;
            stageProgress = 0;
            renderStageCards();
          } else {
            stageProgress = 1;
            playing = false;
          }
        }
      }

      ctx.clearRect(0, 0, W, H);

      // Horizontal Swimlane Backgrounds: Software/OS on Top, Hardware on Bottom
      LC.roundRect(ctx, 18, 16, 954, 134, 12);
      ctx.fillStyle = 'rgba(16, 185, 129, 0.05)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(16, 185, 129, 0.22)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = '#10b981';
      ctx.font = '700 10.5px "SF Mono", monospace';
      ctx.fillText('▲ 软件与操作系统层 (OS KERNEL RING 0 + USER APP RING 3)', 32, 36);

      LC.roundRect(ctx, 18, 164, 954, 138, 12);
      ctx.fillStyle = 'rgba(245, 158, 11, 0.05)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.22)';
      ctx.stroke();
      ctx.fillStyle = '#f59e0b';
      ctx.font = '700 10.5px "SF Mono", monospace';
      ctx.fillText('▼ 物理硬件层 (KEYBOARD · IRQ · RAM · GPU · eDP DISPLAY)', 32, 289);

      // Draw Connecting Pipeline Paths between all 8 stages
      for (let i = 0; i < STAGES.length - 1; i++) {
        const a = STAGES[i].node;
        const b = STAGES[i + 1].node;
        const passed = i < currentStage;
        const activeSeg = i === currentStage && playing;

        ctx.strokeStyle = passed ? STAGES[i + 1].color : '#22314d';
        ctx.lineWidth = passed || activeSeg ? 3.5 : 2;
        ctx.beginPath();
        ctx.moveTo(a[0], a[1]);
        ctx.lineTo(b[0], b[1]);
        ctx.stroke();
      }

      // Draw Stage Nodes (0..6)
      for (let i = 0; i < 7; i++) {
        const st = STAGES[i];
        const [nx, ny] = st.node;
        const isReached = i <= currentStage;
        const isCurrent = i === currentStage;

        LC.roundRect(ctx, nx - 52, ny - 28, 104, 56, 10);
        ctx.fillStyle = isCurrent ? '#172542' : '#0d1527';
        ctx.fill();
        ctx.strokeStyle = isReached ? st.color : '#2a3a56';
        ctx.lineWidth = isCurrent ? 2.5 : 1.4;
        if (isCurrent) {
          ctx.shadowColor = st.color;
          ctx.shadowBlur = 16;
        }
        ctx.stroke();
        ctx.shadowBlur = 0;

        ctx.fillStyle = isReached ? st.color : '#64748b';
        ctx.font = '700 10px "SF Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`0${st.num}`, nx, ny - 9);
        ctx.fillStyle = isReached ? '#f8fafc' : '#94a3b8';
        ctx.font = '700 11.5px sans-serif';
        ctx.fillText(st.short, nx, ny + 12);
      }

      // Stage 8 Special Node: Mini Laptop Screen Pixel Preview (Right Column)
      LC.roundRect(ctx, 986, 22, 118, 276, 12);
      ctx.fillStyle = '#060c18';
      ctx.fill();
      ctx.strokeStyle = currentStage === 7 ? '#38bdf8' : '#2a3a56';
      ctx.lineWidth = currentStage === 7 ? 2.6 : 1.5;
      if (currentStage === 7) {
        ctx.shadowColor = '#38bdf8';
        ctx.shadowBlur = 20;
      }
      ctx.stroke();
      ctx.shadowBlur = 0;

      ctx.fillStyle = '#38bdf8';
      ctx.font = '700 10px "SF Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText('08 · 屏幕像素', 1045, 44);

      // Mini editor line on screen
      LC.roundRect(ctx, 996, 58, 98, 34, 6);
      ctx.fillStyle = '#0f1c33';
      ctx.fill();
      ctx.fillStyle = '#e2e8f0';
      ctx.font = '700 12px "SF Mono", monospace';
      const displayStr = currentStage === 7 ? typedHistory : typedHistory.slice(0, -1);
      ctx.fillText((displayStr || '') + '_', 1045, 79);

      // Giant glowing lit letter when stage 7 reached
      ctx.fillStyle = currentStage === 7 ? '#38bdf8' : '#1e293b';
      ctx.font = '800 72px "SF Mono", monospace';
      if (currentStage === 7) {
        ctx.shadowColor = '#38bdf8';
        ctx.shadowBlur = 22;
      }
      ctx.fillText(activeChar, 1045, 186);
      ctx.shadowBlur = 0;

      // RGB Subpixel strip legend
      const rgb = ['#ef4444', '#22c55e', '#3b82f6'];
      for (let i = 0; i < 9; i++) {
        ctx.fillStyle = currentStage === 7 ? rgb[i % 3] : '#1e293b';
        ctx.fillRect(1002 + i * 10, 212, 7, 16);
      }
      ctx.fillStyle = '#94a3b8';
      ctx.font = '9.5px "SF Mono", monospace';
      ctx.fillText('RGB 子像素发光', 1045, 248);
      ctx.fillStyle = currentStage === 7 ? '#10b981' : '#64748b';
      ctx.fillText(currentStage === 7 ? '总耗时 ~8.0ms' : '信号传输中…', 1045, 272);

      // Animated Glowing Travelling Signal Packet!
      const info = charInfo(activeChar);
      const fromNode = STAGES[Math.max(0, currentStage - 1)].node;
      const toNode = STAGES[currentStage].node;
      const t = playing ? stageProgress : 1;
      const px = currentStage === 0 ? toNode[0] : fromNode[0] + (toNode[0] - fromNode[0]) * t;
      const py = currentStage === 0 ? toNode[1] : fromNode[1] + (toNode[1] - fromNode[1]) * t;

      const pktColor = STAGES[currentStage].color;
      ctx.beginPath();
      ctx.arc(px, py, 10, 0, Math.PI * 2);
      ctx.fillStyle = pktColor;
      ctx.shadowColor = pktColor;
      ctx.shadowBlur = 18;
      ctx.fill();
      ctx.shadowBlur = 0;

      // Floating Payload Tag above packet
      const payload =
        currentStage <= 1
          ? `电信号 ${info.hex}`
          : currentStage <= 4
          ? `'${activeChar}' (${info.bin})`
          : currentStage <= 6
          ? `RGB 帧像素`
          : `光子 '${activeChar}'!`;
      LC.roundRect(ctx, px - 46, py - 34, 92, 20, 6);
      ctx.fillStyle = '#070b14';
      ctx.fill();
      ctx.strokeStyle = pktColor;
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 10px "SF Mono", monospace';
      ctx.fillText(payload, px, py - 20);

      ctx.textAlign = 'left';
      requestAnimationFrame(draw);
    }

    renderStageCards();
    draw();
  }

  /* ------------------------------------------------------------------------
     INTERACTIVE FIRST-PRINCIPLES QUIZ
     ------------------------------------------------------------------------ */
  function initQuiz() {
    const container = document.getElementById('quizContainer');
    if (!container) return;

    const QUESTIONS = [
      {
        q: '1. 从第一性原理看，笔记本电脑底层为什么执着于使用二进制（0 和 1），而不是人类习惯的十进制？',
        options: [
          'A. 因为早期程序员只会用 0 和 1 写代码',
          'B. 因为电路电压会受噪音波动，只区分“高电压/低电压”两种状态抗干扰能力最强，且用晶体管开关最容易实现',
          'C. 因为十进制无法用来表示英文字母和图片'
        ],
        ans: 1,
        explain: '正确！物理世界的电压天然存在热噪声与衰减。二进制把电压切成两极（有电/没电），既稳定可靠，又天然匹配 MOSFET 晶体管的导通与截止。'
      },
      {
        q: '2. 为什么笔记本电脑需要“L1/L2 缓存 → RAM 内存 → NVMe SSD”多层存储结构，而不是只装一块超大的 SSD？',
        options: [
          'A. 因为 SSD 访问速度比 CPU 慢上十万倍，直接让 CPU 读 SSD 会严重拖垮算力；多层结构兼顾了极致速度、成本与断电保存',
          'B. 因为 SSD 不能存放程序代码，只能存照片和视频',
          'C. 因为 RAM 断电后也能长期保存数据'
        ],
        ans: 0,
        explain: '精准！这正是存储金字塔的权衡：顶层缓存极快但极贵且易失；底层 SSD 便宜大容量且断电不丢，但速度慢得多。利用局部性原理逐级缓存，才实现了“又快又大”。'
      },
      {
        q: '3. 笔记本只有 8 个 CPU 核心，却能同时流畅开着浏览器、微信、音乐和几十个后台服务，核心原理是什么？',
        options: [
          'A. 硬件会自动分裂出几百个隐藏核心',
          'B. 操作系统利用时钟中断，每秒在多个进程间高速“时间片轮转 + 上下文切换”，制造出丝滑并发的错觉',
          'C. GPU 会把所有微信和后台文字任务全部接管'
        ],
        ans: 1,
        explain: '完全正确！操作系统通过极快的时间片调度和保存/恢复 PCB 现场，让人类感官完全察觉不到底层的微观轮换。'
      },
      {
        q: '4. 为什么你的浏览器卡死崩溃时，通常不会导致旁边的笔记软件丢数据，也不会让整个操作系统直接蓝屏？',
        options: [
          'A. 因为每个程序都装在不同的硬盘分区里',
          'B. 因为浏览器不占用真实内存',
          'C. 因为操作系统借助 MMU 虚拟内存隔离了每个进程的地址空间，并将普通 App 限制在无权触碰底层硬件的用户态 (Ring 3)'
        ],
        ans: 2,
        explain: '说到了点子上！虚拟内存 + 用户态/内核态保护环，是现代操作系统稳定性与安全性的基石。'
      },
      {
        q: '5. 当你半小时没碰笔记本键盘，CPU 为什么不需要疯狂耗电去反复问键盘“你按了吗”？',
        options: [
          'A. 依靠“硬件中断 (Interrupt)”机制：CPU 平时可以安心低功耗休眠，按键按下时电路发信号主动拍醒 CPU',
          'B. 键盘会先存进 SSD，等第二天再读取',
          'C. 笔记本在你不打字时会自动完全断电关机'
        ],
        ans: 0,
        explain: '满分！从轮询 (Polling) 进化到事件驱动的硬件中断 (IRQ)，是现代笔记本既能毫秒级响应、又能续航十几小时的关键秘诀。'
      }
    ];

    let idx = 0;
    let score = 0;
    let answered = false;

    function renderQ() {
      if (idx >= QUESTIONS.length) {
        container.innerHTML = `
          <div style="text-align:center; padding:1rem 0;">
            <div style="font-size:2.4rem; margin-bottom:0.5rem;">🎓</div>
            <h3 style="margin:0 0 0.5rem;">恭喜通关！你的直觉掌握度：${score} / ${QUESTIONS.length}</h3>
            <p style="color:var(--text-secondary); max-width:560px; margin:0 auto 1.2rem;">
              你已经从最底层的晶体管电压出发，完整走通了 CPU、存储金字塔、GPU、开机启动、进程调度、虚拟内存与中断全链路。以后再面对一台电脑，你眼里看到的将不再是黑盒！
            </p>
            <button class="btn btn-primary" id="btnQuizRestart">↺ 再测一遍</button>
          </div>
        `;
        document.getElementById('btnQuizRestart').addEventListener('click', () => {
          idx = 0;
          score = 0;
          answered = false;
          renderQ();
        });
        return;
      }

      const item = QUESTIONS[idx];
      answered = false;
      container.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:0.9rem;">
          <span class="mono text-cyan" style="font-size:0.82rem;">问题 ${idx + 1} / ${QUESTIONS.length}</span>
          <span class="mono text-emerald" id="quizScoreBadge" style="font-size:0.82rem;">当前答对: ${score}</span>
        </div>
        <h4 style="margin:0 0 1rem; font-size:1.05rem; line-height:1.55;">${item.q}</h4>
        <div id="quizOptionsWrap"></div>
        <div id="quizFeedbackWrap" style="display:none;"></div>
      `;

      const optWrap = document.getElementById('quizOptionsWrap');
      const fbWrap = document.getElementById('quizFeedbackWrap');

      item.options.forEach((optText, oIdx) => {
        const btn = document.createElement('button');
        btn.className = 'quiz-option';
        btn.textContent = optText;
        btn.addEventListener('click', () => {
          if (answered) return;
          answered = true;
          const isRight = oIdx === item.ans;
          if (isRight) {
            score++;
            const badge = document.getElementById('quizScoreBadge');
            if (badge) badge.textContent = `当前答对: ${score}`;
          }
          optWrap.querySelectorAll('.quiz-option').forEach((b, bi) => {
            b.disabled = true;
            if (bi === item.ans) b.classList.add('correct');
            else if (bi === oIdx && !isRight) b.classList.add('wrong');
          });
          fbWrap.style.display = 'block';
          fbWrap.innerHTML = `
            <div class="quiz-feedback">
              <strong class="${isRight ? 'text-emerald' : 'text-rose'}">${isRight ? '✅ 回答正确！' : '💡 差一点，看看第一性原理解析：'}</strong>
              <p style="margin:0.4rem 0 0.85rem;">${item.explain}</p>
              <button class="btn btn-primary btn-sm" id="btnNextQ">${
                idx === QUESTIONS.length - 1 ? '查看最终成绩 →' : '下一题 →'
              }</button>
            </div>
          `;
          document.getElementById('btnNextQ').addEventListener('click', () => {
            idx++;
            renderQ();
          });
        });
        optWrap.appendChild(btn);
      });
    }

    renderQ();
  }

  /* ------------------------------------------------------------------------
     SCROLL PROGRESS BAR & NAVIGATION SCROLL-SPY
     ------------------------------------------------------------------------ */
  function initScrollNavigation() {
    const progressEl = document.getElementById('scrollProgress');
    const pills = Array.from(document.querySelectorAll('#topNavPills .nav-pill'));
    const sections = pills
      .map((p) => document.querySelector(p.getAttribute('href')))
      .filter(Boolean);

    function onScroll() {
      const scrollTop = window.scrollY;
      const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
      const pct = maxScroll > 0 ? Math.min(100, (scrollTop / maxScroll) * 100) : 0;
      if (progressEl) progressEl.style.width = pct + '%';

      let activeSec = sections[0];
      const offset = scrollTop + 140;
      for (const sec of sections) {
        if (sec.offsetTop <= offset) activeSec = sec;
      }
      if (activeSec) {
        pills.forEach((p) => {
          const isMatch = p.getAttribute('href') === '#' + activeSec.id;
          p.classList.toggle('active', isMatch);
        });
      }
    }

    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }

  document.addEventListener('DOMContentLoaded', () => {
    initFinale();
    initQuiz();
    initScrollNavigation();
  });
})();
