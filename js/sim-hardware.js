/* ==========================================================================
   Part I: Hardware Interactive Simulations (Ch 1 - Ch 4) (sim-hardware.js)
   ========================================================================== */
(function () {
  const LC = (window.LearnComputer = window.LearnComputer || {});

  /* ------------------------------------------------------------------------
     CHAPTER 1A: MOSFET Transistor Physics Animation
     ------------------------------------------------------------------------ */
  function initTransistorSim() {
    const canvas = document.getElementById('transistorCanvas');
    if (!canvas) return;
    const W = 520, H = 250;
    const ctx = LC.setupHiDPI(canvas, W, H);
    const btn = document.getElementById('btnToggleGate');

    let gateOn = true;
    let channelProgress = 1;
    let t = 0;

    // Electrons inside conductive channel
    const electrons = Array.from({ length: 18 }, (_, i) => ({
      x: 110 + (i / 18) * 300,
      y: 122 + (Math.random() - 0.5) * 18,
      speed: 1.8 + Math.random() * 1.2
    }));

    function updateBtn() {
      if (gateOn) {
        btn.textContent = '栅极通电 (1V → 导通 ON · 输出 1)';
        btn.className = 'btn btn-amber btn-sm';
      } else {
        btn.textContent = '栅极断电 (0V → 截止 OFF · 输出 0)';
        btn.className = 'btn btn-sm';
      }
    }

    btn.addEventListener('click', () => {
      gateOn = !gateOn;
      updateBtn();
    });
    updateBtn();

    function draw() {
      t += 0.02;
      channelProgress += ((gateOn ? 1 : 0) - channelProgress) * 0.12;
      ctx.clearRect(0, 0, W, H);

      // P-Type Silicon Substrate
      LC.roundRect(ctx, 52, 115, 416, 112, 10);
      ctx.fillStyle = '#111c33';
      ctx.fill();
      ctx.strokeStyle = '#293954';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = '#64748b';
      ctx.font = '600 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('P型硅基底 (平时不导电的半导体)', 260, 210);

      // Source (N+) & Drain (N+) regions
      LC.roundRect(ctx, 64, 115, 92, 58, 6);
      ctx.fillStyle = '#143352';
      ctx.fill();
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      LC.roundRect(ctx, 364, 115, 92, 58, 6);
      ctx.fillStyle = gateOn ? '#0e3a2f' : '#143352';
      ctx.fill();
      ctx.strokeStyle = gateOn ? '#10b981' : '#38bdf8';
      ctx.stroke();

      ctx.fillStyle = '#e0f2fe';
      ctx.font = '700 11px sans-serif';
      ctx.fillText('源极 Source', 110, 148);
      ctx.fillText('漏极 Drain', 410, 148);

      // Insulating Oxide Layer (SiO2)
      ctx.fillStyle = '#334155';
      ctx.fillRect(172, 99, 176, 16);
      ctx.fillStyle = '#cbd5e1';
      ctx.font = '9px "SF Mono", monospace';
      ctx.fillText('二氧化硅绝缘层', 260, 110);

      // Metal Gate Electrode
      LC.roundRect(ctx, 186, 62, 148, 37, 6);
      ctx.fillStyle = gateOn ? 'rgba(245, 158, 11, 0.25)' : '#1e293b';
      ctx.fill();
      ctx.strokeStyle = gateOn ? '#f59e0b' : '#475569';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = gateOn ? '#fbbf24' : '#94a3b8';
      ctx.font = '700 12px sans-serif';
      ctx.fillText(gateOn ? '栅极 Gate (+1V 正电)' : '栅极 Gate (0V)', 260, 85);

      // Vertical wire to Gate
      ctx.strokeStyle = gateOn ? '#f59e0b' : '#475569';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(260, 20);
      ctx.lineTo(260, 62);
      ctx.stroke();
      ctx.fillStyle = gateOn ? '#f59e0b' : '#64748b';
      ctx.font = '700 11px "SF Mono", monospace';
      ctx.fillText(gateOn ? '输入信号 = 1' : '输入信号 = 0', 260, 14);

      // Electric field arrows when ON
      if (channelProgress > 0.08) {
        ctx.save();
        ctx.globalAlpha = channelProgress * 0.7;
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 1.4;
        for (let gx = 200; gx <= 320; gx += 30) {
          ctx.beginPath();
          ctx.moveTo(gx, 102);
          ctx.lineTo(gx, 122);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Inversion Conductive Channel (bridges Source -> Drain)
      if (channelProgress > 0.04) {
        const chH = 30 * channelProgress;
        const grad = ctx.createLinearGradient(156, 115, 364, 115);
        grad.addColorStop(0, 'rgba(56, 189, 248, 0.38)');
        grad.addColorStop(1, 'rgba(16, 185, 129, 0.45)');
        ctx.fillStyle = grad;
        ctx.fillRect(156, 116, 208, chH);

        ctx.fillStyle = `rgba(125, 211, 252, ${channelProgress})`;
        ctx.font = '600 10px sans-serif';
        ctx.fillText('⚡ 电场吸聚形成导电沟道', 260, 162);
      } else {
        ctx.fillStyle = '#fb7185';
        ctx.font = '600 11px sans-serif';
        ctx.fillText('✖ 沟道断开：电子被挡住无法通过', 260, 152);
      }

      // Flowing electrons
      electrons.forEach((e) => {
        if (channelProgress > 0.35) {
          e.x += e.speed * channelProgress;
          if (e.x > 435) e.x = 84;
        } else {
          // Jitter trapped on Source side
          if (e.x > 144) e.x = 84 + Math.random() * 55;
          e.x += Math.sin(t * 4 + e.y) * 0.4;
        }
        ctx.beginPath();
        ctx.arc(e.x, e.y, 3.2, 0, Math.PI * 2);
        ctx.fillStyle = channelProgress > 0.35 ? '#38bdf8' : '#64748b';
        if (channelProgress > 0.35) {
          ctx.shadowColor = '#38bdf8';
          ctx.shadowBlur = 8;
        }
        ctx.fill();
        ctx.shadowBlur = 0;
      });

      // Output Wire & Status Lamp
      ctx.strokeStyle = gateOn ? '#10b981' : '#334155';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(456, 142);
      ctx.lineTo(494, 142);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(496, 142, 11, 0, Math.PI * 2);
      ctx.fillStyle = gateOn ? '#10b981' : '#1e293b';
      if (gateOn) {
        ctx.shadowColor = '#10b981';
        ctx.shadowBlur = 16;
      }
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 11px "SF Mono", monospace';
      ctx.fillText(gateOn ? '1' : '0', 496, 146);

      ctx.textAlign = 'left';
      requestAnimationFrame(draw);
    }

    draw();
  }

  /* ------------------------------------------------------------------------
     CHAPTER 1B: 4-Bit Ripple-Carry Binary Adder Circuit
     ------------------------------------------------------------------------ */
  function initBinaryAdder() {
    const canvas = document.getElementById('adderCanvas');
    if (!canvas) return;
    const W = 520, H = 150;
    const ctx = LC.setupHiDPI(canvas, W, H);

    let bitsA = [0, 1, 0, 1]; // 5 (MSB..LSB)
    let bitsB = [0, 0, 1, 1]; // 3
    let pulseT = 0;

    const containerA = document.getElementById('adderBitsA');
    const containerB = document.getElementById('adderBitsB');
    const valAEl = document.getElementById('adderValA');
    const valBEl = document.getElementById('adderValB');
    const resEl = document.getElementById('adderResultText');
    const btnRand = document.getElementById('btnRandomAdd');

    function bitsToInt(arr) {
      return arr[0] * 8 + arr[1] * 4 + arr[2] * 2 + arr[3];
    }

    function renderButtons() {
      containerA.innerHTML = '';
      containerB.innerHTML = '';
      bitsA.forEach((b, i) => {
        const btn = document.createElement('button');
        btn.className = 'bit-btn' + (b ? ' on' : '');
        btn.textContent = b;
        btn.addEventListener('click', () => {
          bitsA[i] = bitsA[i] ? 0 : 1;
          pulseT = 0;
          renderButtons();
        });
        containerA.appendChild(btn);
      });
      bitsB.forEach((b, i) => {
        const btn = document.createElement('button');
        btn.className = 'bit-btn' + (b ? ' on' : '');
        btn.textContent = b;
        btn.addEventListener('click', () => {
          bitsB[i] = bitsB[i] ? 0 : 1;
          pulseT = 0;
          renderButtons();
        });
        containerB.appendChild(btn);
      });

      const a = bitsToInt(bitsA);
      const b = bitsToInt(bitsB);
      const sum = a + b;
      valAEl.textContent = '= ' + a;
      valBEl.textContent = '= ' + b;
      const binStr = sum.toString(2).padStart(5, '0');
      resEl.textContent = `${binStr}₂ = ${a} + ${b} = ${sum}₁₀`;
    }

    btnRand.addEventListener('click', () => {
      const a = Math.floor(Math.random() * 14) + 1;
      const b = Math.floor(Math.random() * 14) + 1;
      bitsA = [3, 2, 1, 0].map((s) => (a >> s) & 1);
      bitsB = [3, 2, 1, 0].map((s) => (b >> s) & 1);
      pulseT = 0;
      renderButtons();
    });

    renderButtons();

    function drawAdder() {
      pulseT += 0.03;
      ctx.clearRect(0, 0, W, H);

      // Compute full-adder stages from LSB (idx 3) to MSB (idx 0)
      let carry = 0;
      const stages = [];
      for (let i = 3; i >= 0; i--) {
        const a = bitsA[i];
        const b = bitsB[i];
        const cin = carry;
        const s = a ^ b ^ cin;
        const cout = (a & b) | (cin & (a ^ b));
        stages[i] = { a, b, cin, s, cout };
        carry = cout;
      }

      // Draw 4 Full Adder blocks left-to-right (Bit 3 = 8s ... Bit 0 = 1s)
      const xs = [125, 225, 325, 425];
      const weights = ['×8', '×4', '×2', '×1'];

      // Carry-out overflow lamp on far left
      const overflow = stages[0].cout;
      ctx.beginPath();
      ctx.moveTo(93, 72);
      ctx.lineTo(54, 72);
      ctx.lineTo(54, 113);
      ctx.strokeStyle = overflow ? '#f59e0b' : '#26344d';
      ctx.lineWidth = overflow ? 2.5 : 1.5;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(54, 126, 13, 0, Math.PI * 2);
      ctx.fillStyle = overflow ? '#10b981' : '#131d31';
      ctx.fill();
      ctx.strokeStyle = overflow ? '#6ee7b7' : '#334155';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = overflow ? '#052e16' : '#64748b';
      ctx.font = '700 12px "SF Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(String(overflow), 54, 130);
      ctx.fillStyle = '#94a3b8';
      ctx.font = '9px "SF Mono", monospace';
      ctx.fillText('×16进位', 54, 62);

      for (let i = 0; i < 4; i++) {
        const cx = xs[i];
        const st = stages[i];

        // Input wires A and B from top
        ctx.strokeStyle = st.a ? '#f59e0b' : '#26344d';
        ctx.lineWidth = st.a ? 2.5 : 1.4;
        ctx.beginPath();
        ctx.moveTo(cx - 14, 16);
        ctx.lineTo(cx - 14, 46);
        ctx.stroke();

        ctx.strokeStyle = st.b ? '#38bdf8' : '#26344d';
        ctx.lineWidth = st.b ? 2.5 : 1.4;
        ctx.beginPath();
        ctx.moveTo(cx + 14, 16);
        ctx.lineTo(cx + 14, 46);
        ctx.stroke();

        ctx.fillStyle = st.a ? '#fbbf24' : '#64748b';
        ctx.font = '700 10px "SF Mono", monospace';
        ctx.fillText('A:' + st.a, cx - 14, 12);
        ctx.fillStyle = st.b ? '#38bdf8' : '#64748b';
        ctx.fillText('B:' + st.b, cx + 14, 12);

        // Carry wire from right neighbor (i+1 -> i)
        if (i < 3) {
          const carryActive = stages[i + 1].cout;
          ctx.strokeStyle = carryActive ? '#f59e0b' : '#26344d';
          ctx.lineWidth = carryActive ? 2.6 : 1.4;
          ctx.beginPath();
          ctx.moveTo(xs[i + 1] - 32, 72);
          ctx.lineTo(cx + 32, 72);
          ctx.stroke();

          if (carryActive) {
            const p = (pulseT * 1.4) % 1;
            const dotX = (xs[i + 1] - 32) - p * ((xs[i + 1] - 32) - (cx + 32));
            ctx.beginPath();
            ctx.arc(dotX, 72, 3.2, 0, Math.PI * 2);
            ctx.fillStyle = '#fbbf24';
            ctx.fill();
          }
          ctx.fillStyle = carryActive ? '#fbbf24' : '#475569';
          ctx.font = '9px "SF Mono", monospace';
          ctx.fillText('C=' + carryActive, (xs[i + 1] + cx) / 2, 65);
        }

        // Full Adder Box
        LC.roundRect(ctx, cx - 32, 46, 64, 50, 8);
        ctx.fillStyle = '#131f36';
        ctx.fill();
        ctx.strokeStyle = st.s || st.cout ? '#38bdf8' : '#334155';
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.fillStyle = '#e2e8f0';
        ctx.font = '700 10px "SF Mono", monospace';
        ctx.fillText('全加器', cx, 67);
        ctx.fillStyle = '#94a3b8';
        ctx.font = '9px "SF Mono", monospace';
        ctx.fillText('XOR+AND ' + weights[i], cx, 83);

        // Output wire down to Sum LED
        ctx.strokeStyle = st.s ? '#10b981' : '#26344d';
        ctx.lineWidth = st.s ? 2.5 : 1.4;
        ctx.beginPath();
        ctx.moveTo(cx, 96);
        ctx.lineTo(cx, 114);
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(cx, 126, 13, 0, Math.PI * 2);
        ctx.fillStyle = st.s ? '#10b981' : '#131d31';
        if (st.s) {
          ctx.shadowColor = '#10b981';
          ctx.shadowBlur = 12;
        }
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.strokeStyle = st.s ? '#6ee7b7' : '#334155';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.fillStyle = st.s ? '#052e16' : '#64748b';
        ctx.font = '700 12px "SF Mono", monospace';
        ctx.fillText(String(st.s), cx, 130);
      }

      ctx.textAlign = 'left';
      requestAnimationFrame(drawAdder);
    }

    drawAdder();
  }

  /* ------------------------------------------------------------------------
     CHAPTER 2: Live Fetch-Decode-Execute Mini-CPU Simulator
     ------------------------------------------------------------------------ */
  function initCpuSim() {
    const canvas = document.getElementById('cpuCanvas');
    if (!canvas) return;
    const W = 1120, H = 410;
    const ctx = LC.setupHiDPI(canvas, W, H);

    const PROGRAMS = {
      add: {
        name: '两数相加 (7 + 5 → 存入 RAM[10])',
        ram: [
          { op: 'LOAD', a: 'R0', b: 8, text: 'LOAD R0, [8]' },
          { op: 'LOAD', a: 'R1', b: 9, text: 'LOAD R1, [9]' },
          { op: 'ADD', a: 'R2', b: 'R0+R1', text: 'ADD  R2, R0, R1' },
          { op: 'STORE', a: 10, b: 'R2', text: 'STORE [10], R2' },
          { op: 'HALT', text: 'HALT (停机等待)' },
          { op: 'DATA', val: 0, text: '0' },
          { op: 'DATA', val: 0, text: '0' },
          { op: 'DATA', val: 0, text: '0' },
          { op: 'DATA', val: 7, text: '7  (数据 X)' },
          { op: 'DATA', val: 5, text: '5  (数据 Y)' },
          { op: 'DATA', val: 0, text: '0  (结果槽)' }
        ]
      },
      loop: {
        name: '循环计数器 (每次 +1 写回 RAM[8])',
        ram: [
          { op: 'LOAD', a: 'R0', b: 8, text: 'LOAD R0, [8]' },
          { op: 'LOAD', a: 'R1', b: 9, text: 'LOAD R1, [9]' },
          { op: 'ADD', a: 'R0', b: 'R0+R1', text: 'ADD  R0, R0, R1' },
          { op: 'STORE', a: 8, b: 'R0', text: 'STORE [8], R0' },
          { op: 'JMP', a: 0, text: 'JMP  0x00 (循环!)' },
          { op: 'DATA', val: 0, text: '0' },
          { op: 'DATA', val: 0, text: '0' },
          { op: 'DATA', val: 0, text: '0' },
          { op: 'DATA', val: 1, text: '1  (当前计数)' },
          { op: 'DATA', val: 1, text: '1  (步长 +1)' },
          { op: 'DATA', val: 0, text: '0' }
        ]
      }
    };

    let currentProgKey = 'add';
    let ram = [];
    let PC = 0;
    let IR = null;
    let regs = { R0: 0, R1: 0, R2: 0 };
    let aluText = 'IDLE';
    let aluFlash = 0;
    let phase = 'IDLE'; // FETCH | DECODE | EXECUTE | HALTED
    let phaseProgress = 0;
    let playing = true;
    let speedLevel = 2; // 1..5
    let cycleCount = 0;
    let clockTime = 0;
    let activeBus = null; // { type: 'addr'|'data'|'write', fromRamIdx, label }

    const statusText = document.getElementById('cpuStatusText');
    const cycleEl = document.getElementById('cpuCycleCount');
    const phaseFetchEl = document.getElementById('phaseFetch');
    const phaseDecodeEl = document.getElementById('phaseDecode');
    const phaseExecEl = document.getElementById('phaseExecute');
    const btnPlay = document.getElementById('btnCpuPlay');
    const btnStep = document.getElementById('btnCpuStep');
    const btnReset = document.getElementById('btnCpuReset');
    const speedSlider = document.getElementById('cpuSpeedSlider');
    const hzLabel = document.getElementById('cpuHzLabel');
    const progBtns = document.querySelectorAll('#cpuProgSelect .seg-btn');

    function resetCpu() {
      ram = PROGRAMS[currentProgKey].ram.map((item) => ({ ...item }));
      PC = 0;
      IR = null;
      regs = { R0: 0, R1: 0, R2: 0 };
      aluText = '待命中';
      aluFlash = 0;
      phase = 'FETCH';
      phaseProgress = 0;
      cycleCount = 0;
      activeBus = null;
      statusText.textContent = `已加载「${PROGRAMS[currentProgKey].name}」— 开始取第一条指令！`;
      cycleEl.textContent = 'Cycle #0';
      updatePhaseUI();
    }

    function updatePhaseUI() {
      phaseFetchEl.className = 'phase-box' + (phase === 'FETCH' ? ' active-fetch' : '');
      phaseDecodeEl.className = 'phase-box' + (phase === 'DECODE' ? ' active-decode' : '');
      phaseExecEl.className = 'phase-box' + (phase === 'EXECUTE' ? ' active-execute' : '');
    }

    function advancePhase() {
      if (phase === 'HALTED') {
        resetCpu();
        return;
      }
      if (phase === 'FETCH') {
        IR = { ...ram[PC] };
        cycleCount++;
        cycleEl.textContent = `Cycle #${cycleCount}`;
        activeBus = { type: 'fetch', ramIdx: PC, label: IR.text };
        statusText.textContent = `[1. 取指] PC=0x0${PC} 经地址总线找到内存，取回指令「${IR.text}」装入 IR。`;
        phase = 'DECODE';
      } else if (phase === 'DECODE') {
        activeBus = null;
        if (IR.op === 'LOAD') {
          statusText.textContent = `[2. 译码] 控制单元识别 LOAD：准备从 RAM[${IR.b}] 读取数值放进寄存器 ${IR.a}。`;
        } else if (IR.op === 'ADD') {
          statusText.textContent = `[2. 译码] 控制单元识别 ADD：接通 R0、R1 到 ALU 加法器电路！`;
        } else if (IR.op === 'STORE') {
          statusText.textContent = `[2. 译码] 控制单元识别 STORE：准备把寄存器 ${IR.b} 的结果写回 RAM[${IR.a}]。`;
        } else if (IR.op === 'JMP') {
          statusText.textContent = `[2. 译码] 控制单元识别 JMP：准备将程序计数器 PC 跳回 0x0${IR.a}！`;
        } else {
          statusText.textContent = `[2. 译码] 控制单元识别 HALT：程序执行完毕，即将停机。`;
        }
        phase = 'EXECUTE';
      } else if (phase === 'EXECUTE') {
        if (IR.op === 'LOAD') {
          const val = ram[IR.b].val;
          regs[IR.a] = val;
          aluText = `LOAD → ${IR.a}=${val}`;
          activeBus = { type: 'load', ramIdx: IR.b, label: `${val}` };
          statusText.textContent = `[3. 执行] 经数据总线把 RAM[${IR.b}] 的值 (${val}) 写入寄存器 ${IR.a}！`;
          PC++;
          phase = 'FETCH';
        } else if (IR.op === 'ADD') {
          const sum = regs.R0 + regs.R1;
          regs[IR.a] = sum;
          aluText = `${regs.R0} + ${regs.R1} = ${sum}`;
          aluFlash = 1;
          activeBus = null;
          statusText.textContent = `[3. 执行] ALU 通电计算 ${regs.R0} + ${regs.R1} = ${sum}，结果存入 ${IR.a}！`;
          PC++;
          phase = 'FETCH';
        } else if (IR.op === 'STORE') {
          const val = regs[IR.b];
          ram[IR.a].val = val;
          ram[IR.a].text = `${val}  (已写入!)`;
          aluText = `STORE ${val}→[${IR.a}]`;
          activeBus = { type: 'store', ramIdx: IR.a, label: `${val}` };
          statusText.textContent = `[3. 执行] 将 ${IR.b} 的值 (${val}) 沿数据总线写回内存 RAM[${IR.a}]！`;
          PC++;
          phase = 'FETCH';
        } else if (IR.op === 'JMP') {
          PC = IR.a;
          aluText = `PC ← 0x0${IR.a}`;
          statusText.textContent = `[3. 执行] PC 跳转回 0x00，下一拍重新循环累加！`;
          phase = 'FETCH';
        } else if (IR.op === 'HALT') {
          aluText = 'DONE ✓';
          statusText.textContent = `[完成] 程序运行完毕！RAM[10] 已保存最终结果 ${ram[10].val}（点“重置”或切换程序B继续观察）`;
          phase = 'HALTED';
        }
      }
      phaseProgress = 0;
      updatePhaseUI();
    }

    btnPlay.addEventListener('click', () => {
      playing = !playing;
      btnPlay.textContent = playing ? '⏸ 暂停' : '▶ 继续运行';
    });
    btnStep.addEventListener('click', () => {
      playing = false;
      btnPlay.textContent = '▶ 继续运行';
      advancePhase();
    });
    btnReset.addEventListener('click', () => {
      resetCpu();
    });

    const hzMap = { 1: 0.5, 2: 1.0, 3: 1.8, 4: 3.0, 5: 5.0 };
    speedSlider.addEventListener('input', () => {
      speedLevel = Number(speedSlider.value);
      hzLabel.textContent = hzMap[speedLevel].toFixed(1) + ' Hz';
    });

    progBtns.forEach((b) => {
      b.addEventListener('click', () => {
        currentProgKey = b.dataset.prog;
        progBtns.forEach((x) => x.classList.toggle('active', x === b));
        resetCpu();
      });
    });

    function drawBox(x, y, w, h, title, val, borderColor, glow) {
      ctx.save();
      LC.roundRect(ctx, x, y, w, h, 9);
      ctx.fillStyle = '#0f1a2f';
      ctx.fill();
      ctx.strokeStyle = borderColor;
      ctx.lineWidth = glow ? 2.4 : 1.4;
      if (glow) {
        ctx.shadowColor = borderColor;
        ctx.shadowBlur = 16;
      }
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#94a3b8';
      ctx.font = '600 10.5px sans-serif';
      ctx.fillText(title, x + 12, y + 20);
      ctx.fillStyle = '#f8fafc';
      ctx.font = '700 14px "SF Mono", monospace';
      ctx.fillText(val, x + 12, y + 43);
      ctx.restore();
    }

    function draw() {
      const hz = hzMap[speedLevel];
      clockTime += 0.016 * hz;
      if (aluFlash > 0) aluFlash = Math.max(0, aluFlash - 0.03);

      if (playing && phase !== 'HALTED') {
        phaseProgress += 0.014 * hz;
        if (phaseProgress >= 1) {
          advancePhase();
        }
      }

      ctx.clearRect(0, 0, W, H);

      // Left Container: CPU Silicon Package
      LC.roundRect(ctx, 22, 18, 570, 374, 16);
      ctx.fillStyle = '#0b1426';
      ctx.fill();
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.38)';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = '#38bdf8';
      ctx.font = '700 13px "SF Mono", monospace';
      ctx.fillText('CPU 处理器内部 (Central Processing Unit)', 40, 44);

      // Clock Square-Wave Generator Oscilloscope (top right of CPU)
      LC.roundRect(ctx, 365, 28, 210, 46, 8);
      ctx.fillStyle = '#070c17';
      ctx.fill();
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.45)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.fillStyle = '#f59e0b';
      ctx.font = '600 10px "SF Mono", monospace';
      ctx.fillText('CLK 时钟脉冲', 376, 45);
      // Draw square wave
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      for (let x = 0; x < 110; x += 2) {
        const sq = Math.sin((x * 0.14) - clockTime * 6) > 0 ? 0 : 14;
        const px = 456 + x;
        const py = 42 + sq;
        if (x === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();

      // PC (Program Counter) & IR (Instruction Register)
      drawBox(42, 86, 225, 58, '程序计数器 (PC · 下一条地址)', `0x0${PC}`, '#f59e0b', phase === 'FETCH');
      drawBox(
        286,
        86,
        288,
        58,
        '指令寄存器 (IR · 当前指令)',
        IR ? IR.text : '---',
        '#a78bfa',
        phase === 'DECODE'
      );

      // Control Unit (CU)
      drawBox(
        42,
        164,
        240,
        74,
        '控制单元 (CU · 指挥官)',
        phase === 'FETCH'
          ? '指挥取指 (MEM→IR)'
          : phase === 'DECODE'
          ? '正在译码操作码…'
          : phase === 'EXECUTE'
          ? '发出执行控制脉冲'
          : '空闲 / 停机',
        '#a78bfa',
        phase === 'DECODE'
      );

      // ALU (Arithmetic Logic Unit)
      LC.roundRect(ctx, 304, 164, 270, 96, 12);
      ctx.fillStyle = aluFlash > 0.1 ? `rgba(16, 185, 129, ${0.18 + aluFlash * 0.3})` : '#0e1d32';
      ctx.fill();
      ctx.strokeStyle = phase === 'EXECUTE' || aluFlash > 0.1 ? '#10b981' : '#2f4565';
      ctx.lineWidth = phase === 'EXECUTE' ? 2.4 : 1.5;
      ctx.stroke();
      ctx.fillStyle = '#10b981';
      ctx.font = '700 12px sans-serif';
      ctx.fillText('算术逻辑单元 (ALU · 晶体管计算阵列)', 320, 188);
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 18px "SF Mono", monospace';
      ctx.fillText(aluText, 320, 226);
      ctx.fillStyle = '#94a3b8';
      ctx.font = '10px "SF Mono", monospace';
      ctx.fillText('内部由第1课的逻辑门与加法器构成', 320, 248);

      // Registers Bank (R0, R1, R2)
      ctx.fillStyle = '#94a3b8';
      ctx.font = '600 11px sans-serif';
      ctx.fillText('通用高速寄存器组 (Registers · 0.3ns 极速读写)', 42, 286);
      drawBox(42, 298, 165, 62, '寄存器 R0', String(regs.R0), '#38bdf8', IR && IR.a === 'R0');
      drawBox(224, 298, 165, 62, '寄存器 R1', String(regs.R1), '#38bdf8', IR && IR.a === 'R1');
      drawBox(406, 298, 168, 62, '寄存器 R2', String(regs.R2), '#10b981', IR && IR.a === 'R2');

      // Right Container: Main Memory (RAM)
      LC.roundRect(ctx, 760, 18, 338, 374, 16);
      ctx.fillStyle = '#0b1426';
      ctx.fill();
      ctx.strokeStyle = 'rgba(16, 185, 129, 0.38)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#10b981';
      ctx.font = '700 13px "SF Mono", monospace';
      ctx.fillText('RAM 主内存 (程序指令 + 数据共存!)', 780, 44);

      // Draw RAM cells
      ram.forEach((cell, idx) => {
        const y = 60 + idx * 29;
        const isPC = idx === PC && phase !== 'HALTED';
        const isBusTarget = activeBus && activeBus.ramIdx === idx;
        LC.roundRect(ctx, 778, y, 302, 24, 5);
        ctx.fillStyle = isBusTarget
          ? 'rgba(245, 158, 11, 0.22)'
          : isPC
          ? 'rgba(56, 189, 248, 0.16)'
          : idx >= 8
          ? 'rgba(16, 185, 129, 0.08)'
          : '#111c33';
        ctx.fill();
        ctx.strokeStyle = isBusTarget ? '#f59e0b' : isPC ? '#38bdf8' : '#1e2c45';
        ctx.lineWidth = isBusTarget || isPC ? 1.6 : 1;
        ctx.stroke();

        ctx.fillStyle = '#64748b';
        ctx.font = '600 10.5px "SF Mono", monospace';
        ctx.fillText(`0x0${idx.toString(16).toUpperCase()}`, 788, y + 16);
        ctx.fillStyle = idx >= 8 ? '#6ee7b7' : '#e2e8f0';
        ctx.fillText(cell.text, 842, y + 16);
      });

      // Middle: 3 System Buses (Address, Data, Control)
      const buses = [
        { y: 122, color: '#f59e0b', name: '地址总线 (Address Bus) →' },
        { y: 206, color: '#38bdf8', name: '← 数据总线 (Data Bus) →' },
        { y: 290, color: '#a78bfa', name: '控制总线 (R/W Control) →' }
      ];
      buses.forEach((bus) => {
        ctx.strokeStyle = bus.color;
        ctx.globalAlpha = 0.35;
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(592, bus.y);
        ctx.lineTo(760, bus.y);
        ctx.stroke();
        ctx.globalAlpha = 1;
        ctx.fillStyle = bus.color;
        ctx.font = '600 10px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(bus.name, 676, bus.y - 10);
      });
      ctx.textAlign = 'left';

      // Animated Packet Travelling on Bus!
      if (activeBus) {
        const p = Math.min(1, phaseProgress * 1.45);
        // Address packet goes CPU -> RAM first
        const addrX = 598 + Math.min(1, p * 1.8) * 156;
        ctx.beginPath();
        ctx.arc(addrX, 122, 6, 0, Math.PI * 2);
        ctx.fillStyle = '#f59e0b';
        ctx.shadowColor = '#f59e0b';
        ctx.shadowBlur = 12;
        ctx.fill();
        ctx.shadowBlur = 0;

        // Data packet travels RAM -> CPU (fetch/load) or CPU -> RAM (store)
        const dirRight = activeBus.type === 'store';
        const dataP = Math.max(0, (p - 0.25) / 0.75);
        const dataX = dirRight ? 598 + dataP * 156 : 754 - dataP * 156;
        LC.roundRect(ctx, dataX - 34, 193, 68, 26, 6);
        ctx.fillStyle = '#0284c7';
        ctx.shadowColor = '#38bdf8';
        ctx.shadowBlur = 14;
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.fillStyle = '#ffffff';
        ctx.font = '700 10px "SF Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText(activeBus.label.slice(0, 8), dataX, 210);
        ctx.textAlign = 'left';
      }

      requestAnimationFrame(draw);
    }

    resetCpu();
    draw();
  }

  /* ------------------------------------------------------------------------
     CHAPTER 3: Memory Hierarchy Interactive Cache/RAM/SSD + Power-Off
     ------------------------------------------------------------------------ */
  function initMemorySim() {
    const canvas = document.getElementById('memFlowCanvas');
    if (!canvas) return;
    const W = 1120, H = 120;
    const ctx = LC.setupHiDPI(canvas, W, H);

    let reg = ['A'];
    let cache = ['A', 'B']; // Max 3
    let ram = ['A', 'B', 'C', 'D']; // Max 4
    const ssd = ['A', 'B', 'C', 'D', 'E', 'F']; // Always persistent
    let powered = true;
    let totalReq = 0;
    let fastHits = 0;

    // Active animation state
    let anim = null; // { targetTier: 0..3, progress: 0..1, speed, label, color, returning }

    const slotsReg = document.getElementById('slotsReg');
    const slotsCache = document.getElementById('slotsCache');
    const slotsRam = document.getElementById('slotsRam');
    const slotsSsd = document.getElementById('slotsSsd');
    const tierEls = [
      document.getElementById('tierReg'),
      document.getElementById('tierCache'),
      document.getElementById('tierRam'),
      document.getElementById('tierSsd')
    ];
    const logEl = document.getElementById('memStatusLog');
    const statsEl = document.getElementById('memHitStats');
    const btnPower = document.getElementById('btnPowerToggle');

    function renderSlots(highlightItem) {
      const renderList = (el, arr, isVolatile) => {
        if (!powered && isVolatile) {
          el.innerHTML = '<span class="mem-slot wiped">断电已清空</span>';
          return;
        }
        el.innerHTML = arr
          .map((x) => `<span class="mem-slot ${x === highlightItem ? 'highlight' : ''}">[${x}]</span>`)
          .join('');
      };
      renderList(slotsReg, reg, true);
      renderList(slotsCache, cache, true);
      renderList(slotsRam, ram, true);
      renderList(slotsSsd, ssd, false);

      tierEls.forEach((el, idx) => {
        el.classList.toggle('powered-off', !powered && idx < 3);
      });
    }

    function flashTier(idx, cls) {
      tierEls.forEach((e) => e.classList.remove('glow-hit', 'glow-miss', 'glow-active'));
      if (tierEls[idx]) tierEls[idx].classList.add(cls);
    }

    function requestBlock(item) {
      if (!powered) {
        logEl.textContent = '⚠️ 电脑当前处于断电状态！请先点击“重新开机通电”，再观察内存从 SSD 重新加载的过程。';
        return;
      }
      totalReq++;

      if (reg.includes(item)) {
        fastHits++;
        flashTier(0, 'glow-hit');
        anim = { targetTier: 0, progress: 0, speed: 0.08, label: item, color: '#f59e0b' };
        logEl.textContent = `⚡ 寄存器直接命中 [${item}]！耗时 ~0.3 ns（几乎零等待）。`;
      } else if (cache.includes(item)) {
        fastHits++;
        reg = [item];
        // LRU bump
        cache = [item, ...cache.filter((x) => x !== item)];
        flashTier(1, 'glow-hit');
        anim = { targetTier: 1, progress: 0, speed: 0.06, label: item, color: '#38bdf8' };
        logEl.textContent = `✅ L1/L2 缓存命中 (Cache Hit) [${item}]！耗时 ~2 ns，立刻送入寄存器！`;
      } else if (ram.includes(item)) {
        reg = [item];
        cache = [item, ...cache.filter((x) => x !== item)].slice(0, 3);
        flashTier(2, 'glow-active');
        anim = { targetTier: 2, progress: 0, speed: 0.032, label: item, color: '#10b981' };
        logEl.textContent = `📦 缓存未命中 → 跑去主内存 RAM 找到 [${item}]（耗时 ~60 ns），并顺手复制进缓存方便下次命中！`;
      } else {
        // Must fetch from SSD!
        reg = [item];
        ram = [item, ...ram.filter((x) => x !== item)].slice(0, 4);
        cache = [item, ...cache.filter((x) => x !== item)].slice(0, 3);
        flashTier(3, 'glow-miss');
        anim = { targetTier: 3, progress: 0, speed: 0.015, label: item, color: '#c084fc' };
        logEl.textContent = `🐢 内存未命中！一路穿过 PCIe 总线去 NVMe SSD 读取 [${item}]（耗时 ~50,000 ns），搬回 RAM 和缓存——现在立刻再点一次 [${item}] 感受缓存加速！`;
      }

      const pct = Math.round((fastHits / totalReq) * 100);
      statsEl.textContent = `缓存命中率: ${pct}% (${fastHits}/${totalReq})`;
      renderSlots(item);
    }

    document.querySelectorAll('[data-mem-req]').forEach((btn) => {
      btn.addEventListener('click', () => requestBlock(btn.dataset.memReq));
    });

    btnPower.addEventListener('click', () => {
      powered = !powered;
      if (!powered) {
        reg = [];
        cache = [];
        ram = [];
        btnPower.textContent = '⚡ 重新开机通电';
        btnPower.className = 'btn btn-emerald btn-sm';
        tierEls.forEach((e) => e.classList.remove('glow-hit', 'glow-miss', 'glow-active'));
        logEl.textContent = '🔌 已断电！注意看：寄存器、L1/L2 缓存和 RAM 内存条的电荷全部消散清空；唯有 NVMe SSD 里的 [A~F] 毫发无损！';
      } else {
        btnPower.textContent = '🔌 模拟断电测试';
        btnPower.className = 'btn btn-rose btn-sm';
        logEl.textContent = '⚡ 重新通电！此时内存是空的，点击上方任意数据块 [A]~[F]，看电脑如何重新从 SSD 加载进内存与缓存。';
      }
      renderSlots(null);
    });

    function drawFlow() {
      ctx.clearRect(0, 0, W, H);

      const nodeX = [140, 420, 700, 980];
      const labels = ['CPU 寄存器 (0.3ns)', 'L1/L2 缓存 (2ns)', '主内存 RAM (60ns)', 'NVMe SSD (50,000ns)'];
      const colors = ['#f59e0b', '#38bdf8', '#10b981', '#c084fc'];

      // Draw connecting bus track
      ctx.strokeStyle = '#1e2c45';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(nodeX[0], 54);
      ctx.lineTo(nodeX[3], 54);
      ctx.stroke();

      // Draw tier nodes
      nodeX.forEach((x, idx) => {
        ctx.beginPath();
        ctx.arc(x, 54, 16, 0, Math.PI * 2);
        ctx.fillStyle = !powered && idx < 3 ? '#0f172a' : '#132038';
        ctx.fill();
        ctx.strokeStyle = !powered && idx < 3 ? '#334155' : colors[idx];
        ctx.lineWidth = 2.2;
        ctx.stroke();

        ctx.fillStyle = !powered && idx < 3 ? '#475569' : colors[idx];
        ctx.font = '700 11px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(labels[idx], x, 92);
      });

      // Animate travelling request & return packet
      if (anim) {
        anim.progress += anim.speed;
        const startX = nodeX[0];
        const endX = nodeX[anim.targetTier];
        let curX = startX;
        let phaseTag = '';

        if (anim.targetTier === 0) {
          curX = startX;
          phaseTag = '瞬间命中!';
        } else if (anim.progress <= 0.5) {
          const p = anim.progress / 0.5;
          curX = startX + (endX - startX) * p;
          phaseTag = '寻址查询 →';
        } else {
          const p = Math.min(1, (anim.progress - 0.5) / 0.5);
          curX = endX - (endX - startX) * p;
          phaseTag = `← 搬回数据 [${anim.label}]`;
        }

        // Glowing progress rail
        ctx.strokeStyle = anim.color;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(startX, 54);
        ctx.lineTo(curX, 54);
        ctx.stroke();

        // Packet orb
        ctx.beginPath();
        ctx.arc(curX, 54, 9, 0, Math.PI * 2);
        ctx.fillStyle = anim.color;
        ctx.shadowColor = anim.color;
        ctx.shadowBlur = 16;
        ctx.fill();
        ctx.shadowBlur = 0;

        ctx.fillStyle = '#f8fafc';
        ctx.font = '700 11px "SF Mono", monospace';
        ctx.fillText(phaseTag, curX, 28);

        if (anim.progress >= 1.15) {
          anim = null;
        }
      }

      ctx.textAlign = 'left';
      requestAnimationFrame(drawFlow);
    }

    renderSlots(null);
    drawFlow();
  }

  /* ------------------------------------------------------------------------
     CHAPTER 4A: CPU vs GPU Parallel Rendering Race
     ------------------------------------------------------------------------ */
  function initGpuRace() {
    const canvas = document.getElementById('gpuRaceCanvas');
    if (!canvas) return;
    const W = 640, H = 280;
    const ctx = LC.setupHiDPI(canvas, W, H);
    const btn = document.getElementById('btnStartGpuRace');

    const COLS = 20, ROWS = 14, TOTAL = COLS * ROWS;
    let cpuDone = TOTAL;
    let gpuDone = TOTAL;
    let racing = false;
    let cpuTimeMs = 0;
    let gpuTimeMs = 0;

    // Precompute a vivid sunset-mountain pixel scene
    const sceneColors = [];
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const isSun = Math.hypot(c - 14, r - 4) < 2.6;
        const mtn1 = r > 8 + Math.sin(c * 0.45) * 2.2;
        const mtn2 = r > 10 + Math.cos(c * 0.35 + 1) * 1.8;
        if (isSun) sceneColors.push('#fbbf24');
        else if (mtn2) sceneColors.push('#0f766e');
        else if (mtn1) sceneColors.push('#1e3a8a');
        else {
          const hue = 215 + r * 6;
          sceneColors.push(`hsl(${hue}, 68%, ${22 + r * 3}%)`);
        }
      }
    }

    function startRace() {
      cpuDone = 0;
      gpuDone = 0;
      cpuTimeMs = 0;
      gpuTimeMs = 0;
      racing = true;
    }

    btn.addEventListener('click', startRace);

    function drawPanel(ox, title, subtitle, doneCount, timeMs, accent, coresCount) {
      LC.roundRect(ctx, ox, 14, 294, 252, 12);
      ctx.fillStyle = '#0c1528';
      ctx.fill();
      ctx.strokeStyle = doneCount >= TOTAL ? accent : '#263652';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      ctx.fillStyle = accent;
      ctx.font = '700 12.5px sans-serif';
      ctx.fillText(title, ox + 14, 36);
      ctx.fillStyle = '#94a3b8';
      ctx.font = '10.5px "SF Mono", monospace';
      ctx.fillText(subtitle, ox + 14, 53);

      // Pixel Grid
      const gx = ox + 17, gy = 66, cellW = 13, cellH = 11.5;
      for (let i = 0; i < TOTAL; i++) {
        const r = Math.floor(i / COLS);
        const c = i % COLS;
        const px = gx + c * cellW;
        const py = gy + r * cellH;
        if (i < doneCount) {
          ctx.fillStyle = sceneColors[i];
          ctx.fillRect(px, py, cellW - 1.5, cellH - 1.5);
        } else if (racing && i < doneCount + coresCount) {
          // Active processing highlight
          ctx.fillStyle = accent;
          ctx.fillRect(px, py, cellW - 1.5, cellH - 1.5);
        } else {
          ctx.fillStyle = '#152038';
          ctx.fillRect(px, py, cellW - 1.5, cellH - 1.5);
        }
      }

      // Status bar at bottom
      const pct = Math.round((doneCount / TOTAL) * 100);
      ctx.fillStyle = '#cbd5e1';
      ctx.font = '700 11px "SF Mono", monospace';
      ctx.fillText(
        doneCount >= TOTAL ? `✓ 渲染完成 (${timeMs.toFixed(0)} ms)` : `渲染中 ${pct}% · ${timeMs.toFixed(0)} ms`,
        ox + 16,
        250
      );
    }

    function draw() {
      if (racing) {
        if (cpuDone < TOTAL) {
          cpuDone = Math.min(TOTAL, cpuDone + 2);
          cpuTimeMs += 16;
        }
        if (gpuDone < TOTAL) {
          gpuDone = Math.min(TOTAL, gpuDone + 20);
          gpuTimeMs += 16;
        }
        if (cpuDone >= TOTAL && gpuDone >= TOTAL) {
          racing = false;
        }
      }

      ctx.clearRect(0, 0, W, H);
      drawPanel(16, 'CPU (4 个复杂核心)', '逐块计算 · 擅长分支逻辑', cpuDone, cpuTimeMs, '#38bdf8', 4);
      drawPanel(330, 'GPU (数百并行核心)', '整排并发 · 瞬间点亮像素', gpuDone, gpuTimeMs, '#a78bfa', 20);

      requestAnimationFrame(draw);
    }

    startRace();
    draw();
  }

  /* ------------------------------------------------------------------------
     CHAPTER 4B: Laptop Power Delivery (PMIC) & Thermal Cooling
     ------------------------------------------------------------------------ */
  function initThermalSim() {
    const canvas = document.getElementById('thermalCanvas');
    if (!canvas) return;
    const W = 420, H = 280;
    const ctx = LC.setupHiDPI(canvas, W, H);

    const slider = document.getElementById('thermalLoadSlider');
    const loadValEl = document.getElementById('thermalLoadVal');
    let load = 35;
    let fanAngle = 0;
    let t = 0;

    const airParticles = Array.from({ length: 16 }, (_, i) => ({
      x: 270 + Math.random() * 120,
      y: 66 + Math.random() * 68,
      speed: 1 + Math.random() * 2
    }));

    slider.addEventListener('input', () => {
      load = Number(slider.value);
      loadValEl.textContent = load + '%';
    });

    function draw() {
      t += 0.025;
      const ratio = load / 100;
      const watts = (8 + ratio * 57).toFixed(1);
      const tempC = Math.round(38 + ratio * 54);
      const rpm = Math.round(1200 + ratio * 4400);
      fanAngle += 0.04 + ratio * 0.28;

      ctx.clearRect(0, 0, W, H);

      // 1. Battery Block (Bottom Left)
      LC.roundRect(ctx, 20, 188, 126, 68, 10);
      ctx.fillStyle = '#181e2e';
      ctx.fill();
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.fillStyle = '#fbbf24';
      ctx.font = '700 11px sans-serif';
      ctx.fillText('🔋 锂电池组', 34, 212);
      ctx.fillStyle = '#e2e8f0';
      ctx.font = '700 13px "SF Mono", monospace';
      ctx.fillText('11.4 V', 34, 238);

      // 2. PMIC Voltage Regulator (Bottom Right)
      LC.roundRect(ctx, 212, 188, 184, 68, 10);
      ctx.fillStyle = '#152036';
      ctx.fill();
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.fillStyle = '#38bdf8';
      ctx.font = '700 11px sans-serif';
      ctx.fillText('PMIC 精密降压稳压芯片', 226, 212);
      ctx.fillStyle = '#e2e8f0';
      ctx.font = '600 11px "SF Mono", monospace';
      ctx.fillText(`11.4V → 0.92V · ${watts}W`, 226, 238);

      // Power wire Battery -> PMIC -> CPU
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(146, 222);
      ctx.lineTo(212, 222);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(260, 188);
      ctx.lineTo(260, 140);
      ctx.lineTo(130, 140);
      ctx.lineTo(130, 118);
      ctx.stroke();

      // Current pulse dots
      const p1 = (t * (0.8 + ratio * 1.5)) % 1;
      ctx.beginPath();
      ctx.arc(146 + p1 * 66, 222, 4, 0, Math.PI * 2);
      ctx.fillStyle = '#fde68a';
      ctx.fill();

      // 3. Copper Heat Pipe (CPU -> Fan Fins)
      const heatHue = 205 - ratio * 195; // blue -> orange -> red
      ctx.strokeStyle = `hsl(${heatHue}, 82%, 52%)`;
      ctx.lineWidth = 14;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(130, 80);
      ctx.lineTo(286, 80);
      ctx.stroke();

      // Heat pulses migrating right along heat pipe
      for (let i = 0; i < 4; i++) {
        const hp = (t * (0.4 + ratio) + i * 0.25) % 1;
        ctx.beginPath();
        ctx.arc(135 + hp * 145, 80, 3.8, 0, Math.PI * 2);
        ctx.fillStyle = '#fff1f2';
        ctx.fill();
      }

      // 4. CPU Chip Die (Top Left)
      LC.roundRect(ctx, 52, 34, 130, 84, 10);
      ctx.fillStyle = `hsla(${heatHue}, 75%, 35%, 0.45)`;
      ctx.fill();
      ctx.strokeStyle = `hsl(${heatHue}, 85%, 60%)`;
      ctx.lineWidth = 2.2;
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 12px sans-serif';
      ctx.fillText('CPU / GPU 芯片', 72, 60);
      ctx.fillStyle = `hsl(${heatHue}, 95%, 72%)`;
      ctx.font = '700 18px "SF Mono", monospace';
      ctx.fillText(`${tempC}°C`, 86, 94);

      // 5. Spinning Cooling Fan & Exhaust Vent (Top Right)
      const fx = 292, fy = 82;
      ctx.beginPath();
      ctx.arc(fx, fy, 38, 0, Math.PI * 2);
      ctx.fillStyle = '#0f172a';
      ctx.fill();
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.save();
      ctx.translate(fx, fy);
      ctx.rotate(fanAngle);
      for (let b = 0; b < 9; b++) {
        ctx.rotate((Math.PI * 2) / 9);
        ctx.beginPath();
        ctx.moveTo(6, 0);
        ctx.quadraticCurveTo(20, -9, 32, -2);
        ctx.lineTo(30, 6);
        ctx.quadraticCurveTo(18, 2, 6, 4);
        ctx.fillStyle = '#94a3b8';
        ctx.fill();
      }
      ctx.restore();
      ctx.beginPath();
      ctx.arc(fx, fy, 7, 0, Math.PI * 2);
      ctx.fillStyle = '#38bdf8';
      ctx.fill();

      ctx.fillStyle = '#cbd5e1';
      ctx.font = '600 10.5px "SF Mono", monospace';
      ctx.fillText(`风扇 ${rpm} RPM`, 252, 142);

      // Exhaust Airflow Streams blowing right
      airParticles.forEach((ap) => {
        ap.x += ap.speed * (0.7 + ratio * 2.5);
        if (ap.x > 410) {
          ap.x = 328;
          ap.y = 54 + Math.random() * 56;
        }
        ctx.strokeStyle = `hsla(${heatHue}, 85%, 65%, 0.75)`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(ap.x, ap.y);
        ctx.lineTo(ap.x + 12 + ratio * 10, ap.y);
        ctx.stroke();
      });

      ctx.fillStyle = '#94a3b8';
      ctx.font = '10px sans-serif';
      ctx.fillText('出风口排热 →', 344, 42);

      requestAnimationFrame(draw);
    }

    draw();
  }

  document.addEventListener('DOMContentLoaded', () => {
    initTransistorSim();
    initBinaryAdder();
    initCpuSim();
    initMemorySim();
    initGpuRace();
    initThermalSim();
  });
})();
