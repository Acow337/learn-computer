/* 小电脑的全部软件：一个内核，两个用户程序，以及把它们装进内存的代码。
 *
 * 物理内存 64 KB，分成 16 帧，每帧 4 KB：
 *   0  内核代码         1  内核数据（档案、页表、字库、栈）
 *   2  记事的代码       3  记事的数据
 *   4  小球的代码       5  小球的数据
 *   14 屏幕（前 1024 字节，每位一个像素）   15 设备
 */
(function (root) {
  'use strict';

  const node = typeof module !== 'undefined';
  const { Machine, CAUSE, PTE_VALID, PTE_WRITE } = node ? require('./cpu.js') : root.LC;
  const { assemble, load } = node ? require('./asm.js') : root.LC;
  const { FONT, TITLE } = node ? require('./rom.js') : root.LC;

  const SCREEN = { ADDR: 0xe000, W: 128, H: 64, STRIDE: 16, BYTES: 1024 };
  const TEXT = { ADDR: SCREEN.ADDR + 20 * SCREEN.STRIDE, COLS: 16, ROWS: 3, Y: 20 };
  const STRIP_Y = 45;

  const KERNEL = `
.equ FB,      0xE000
.equ TEXT,    0xE140       ; 打字区从屏幕第 20 行开始
.equ KEY,     0xFF00
.equ TACK,    0xFF02
.equ TPERIOD, 0xFF04
.equ KSTACK,  0x2000

.org 0x0000
        la r1, boot        ; 上电后处理器从地址 0 取第一条指令
        jr r1

.org 0x0010
; ---- 入口：硬件把 r7 换成了当前进程的档案地址 ----
trap:   st r1, [r7+0]      ; 把被打断的程序的寄存器抄进它的档案
        st r2, [r7+2]
        st r3, [r7+4]
        st r4, [r7+6]
        st r5, [r7+8]
        st r6, [r7+10]
        mfs r1, scratch    ; 它原来的 r7
        st r1, [r7+12]
        mfs r1, epc        ; 它执行到了哪里
        st r1, [r7+14]
        mfs r1, status     ; 它当时的特权级
        st r1, [r7+16]
        la r7, KSTACK      ; 内核用自己的栈
        mfs r1, cause      ; 为什么进来？
        li r2, 1
        beq r1, r0, tick
        beq r1, r2, iskey
        li r2, 2
        beq r1, r2, issys
        jmp fault
iskey:  jmp key
issys:  jmp syscall

; ---- 定时器响了：换人 ----
tick:   la r1, TACK
        st r0, [r1+0]      ; 告诉定时器收到了

schedule:
        la r1, cur
        ld r2, [r1+0]      ; 从当前进程往后找
        li r4, 1           ; 1 = 可以运行
        li r5, 2           ; 一共两个进程
look:   ld r2, [r2+22]     ; 下一份档案
        ld r3, [r2+20]     ; 它的状态
        beq r3, r4, pick
        addi r5, r5, -1
        bne r5, r0, look
        la r2, idle_pcb    ; 都没事做，就让处理器歇着
pick:   st r2, [r1+0]      ; 记下轮到谁

; ---- 出口：把档案里的寄存器装回处理器 ----
resume: la r1, cur
        ld r7, [r1+0]
        ld r1, [r7+12]
        mts scratch, r1
        ld r1, [r7+14]
        mts epc, r1
        ld r1, [r7+16]
        mts status, r1
        ld r1, [r7+18]
        mts ptbr, r1       ; 换上它的页表
        ld r6, [r7+10]
        ld r5, [r7+8]
        ld r4, [r7+6]
        ld r3, [r7+4]
        ld r2, [r7+2]
        ld r1, [r7+0]
        iret               ; 离开内核，接着跑

; ---- 键盘响了：把字符收进缓冲区 ----
key:    la r1, KEY
        ld r2, [r1+0]      ; 从键盘读出字符
        la r3, kput
        ld r4, [r3+0]      ; 缓冲区写到哪了
        addi r5, r4, 1
        li r1, 31
        and r5, r5, r1     ; 写到头就绕回来
        la r1, kget
        ld r1, [r1+0]
        beq r5, r1, keyend ; 满了，丢掉
        la r1, kbuf
        add r1, r1, r4
        stb r2, [r1+0]     ; 放进缓冲区
        st r5, [r3+0]
        la r1, note_pcb
        ld r2, [r1+20]
        li r3, 2           ; 2 = 在等键盘
        bne r2, r3, keyend
        li r3, 1
        st r3, [r1+20]     ; 叫醒记事程序
        la r1, cur
        ld r2, [r1+0]
        la r3, idle_pcb
        bne r2, r3, keyend ; 有程序在跑，等它用完自己的时间片
        jmp schedule       ; 处理器正闲着，马上换过去
keyend: jmp resume

; ---- 系统调用 ----
syscall:
        la r5, cur
        ld r5, [r5+0]      ; 谁在请求
        mfs r2, tval       ; 要办几号事
        li r3, 1
        beq r2, r3, getc
        li r3, 2
        beq r2, r3, show
        jmp fault

; 1 号：要一个字符
getc:   la r1, kget
        ld r2, [r1+0]
        la r3, kput
        ld r4, [r3+0]
        bne r2, r4, have
        ld r3, [r5+14]     ; 缓冲区是空的：
        addi r3, r3, -2    ; 醒来以后重新问一次
        st r3, [r5+14]
        li r3, 2
        st r3, [r5+20]     ; 标成 “在等键盘”
        jmp schedule       ; 先让别人跑
have:   la r3, kbuf
        add r3, r3, r2
        ldb r4, [r3+0]
        st r4, [r5+0]      ; 放进它档案里的 r1
        addi r2, r2, 1
        li r3, 31
        and r2, r2, r3
        st r2, [r1+0]
        jmp resume

; 2 号：在屏幕上显示一个字符
show:   ld r1, [r5+0]      ; 要显示的字符
        call putc
        jmp resume

; ---- 显示字符 r1 ----
putc:   addi r7, r7, -4
        st r6, [r7+0]
        st r1, [r7+2]
        call cell
        li r4, 112
        add r5, r2, r4
        stb r0, [r5+0]     ; 擦掉旧光标
        ld r1, [r7+2]
        li r3, 10
        beq r1, r3, newline
        li r3, 8
        beq r1, r3, back
        addi r1, r1, -32   ; 字库从空格开始
        add r1, r1, r1
        add r1, r1, r1
        add r1, r1, r1     ; 每个字 8 个字节
        la r3, font
        add r1, r1, r3     ; r1 = 字形在哪，r2 = 屏幕上画在哪
        li r4, 0
glyph:  ldb r3, [r1+0]     ; 取字形的一行
rowaddr: add r5, r2, r4    ; 算这一行在屏幕内存的地址
rowlit: stb r3, [r5+0]     ; 写进去，这 8 个像素就亮了
        addi r1, r1, 1
        addi r4, r4, 16    ; 屏幕下一行在 16 个字节之后
        li r3, 128
        bne r4, r3, glyph
        la r5, pos
        ld r1, [r5+0]
        addi r1, r1, 1     ; 光标右移一格
        st r1, [r5+0]
        jmp cursor
newline:
        la r5, pos
        ld r1, [r5+0]
        li r3, 4
        shr r1, r1, r3
        addi r1, r1, 1
        shl r1, r1, r3     ; 下一行的开头
        st r1, [r5+0]
        jmp cursor
back:   la r5, pos
        ld r1, [r5+0]
        beq r1, r0, cursor
        addi r1, r1, -1
        st r1, [r5+0]
        call cell
        li r4, 0
wipe:   add r5, r2, r4
        stb r0, [r5+0]
        addi r4, r4, 16
        li r3, 128
        bne r4, r3, wipe
cursor: la r5, pos
        ld r1, [r5+0]
        li r3, 48          ; 3 行 × 16 列
        blt r1, r3, fits
        call scroll
fits:   call cell
        li r4, 112
        add r5, r2, r4
        li r3, 0xFE
shown:  stb r3, [r5+0]     ; 画新光标
        ld r6, [r7+0]
        addi r7, r7, 4
        ret

; 光标所在的格子 → r2 = 它左上角在屏幕内存的地址
cell:   la r5, pos
        ld r1, [r5+0]
        li r3, 4
        shr r2, r1, r3     ; 第几行
        li r3, 7
        shl r2, r2, r3     ; 一行字占 128 个字节
        li r3, 15
        and r3, r1, r3     ; 第几列
        add r2, r2, r3
        la r3, TEXT
        add r2, r2, r3
        ret

; 整个打字区上移一行
scroll: la r1, TEXT
        la r2, TEXT+128
        li r4, 128
up:     ld r3, [r2+0]
        st r3, [r1+0]
        addi r1, r1, 2
        addi r2, r2, 2
        addi r4, r4, -1
        bne r4, r0, up
        li r4, 64
clear:  st r0, [r1+0]
        addi r1, r1, 2
        addi r4, r4, -1
        bne r4, r0, clear
        la r5, pos
        li r1, 32
        st r1, [r5+0]
        ret

; ---- 程序做了不许做的事：停掉它 ----
fault:  la r5, cur
        ld r5, [r5+0]
        li r3, 3           ; 3 = 已停止
        st r3, [r5+20]
        li r1, 10
        call putc
        la r5, cur
        ld r5, [r5+0]
        ld r1, [r5+24]     ; 它叫什么
        call putc
        la r4, message
say:    ldb r1, [r4+0]
        beq r1, r0, said
        addi r7, r7, -2
        st r4, [r7+0]
        call putc
        ld r4, [r7+0]
        addi r7, r7, 2
        addi r4, r4, 1
        jmp say
said:   li r1, 10
        call putc
        la r1, schedule
        jr r1

; ---- 没事做的时候 ----
idle:   wfi                ; 睡到下一次中断
        jmp idle

; ---- 开机 ----
boot:   la r7, KSTACK
        la r1, TPERIOD
        la r2, 1000
        st r2, [r1+0]      ; 每 1000 拍响一次
        la r1, title
        la r2, FB
        li r3, 128
paint:  ld r4, [r1+0]      ; 把标题的点阵抄到屏幕
        st r4, [r2+0]
        addi r1, r1, 2
        addi r2, r2, 2
        addi r3, r3, -1
        bne r3, r0, paint
        la r1, TEXT+112
        li r2, 0xFE
        stb r2, [r1+0]     ; 画上光标
        la r1, schedule
        jr r1              ; 交给第一个程序

; ================ 内核数据 ================
.org 0x1000
cur:    .word idle_pcb     ; 眼下轮到谁
kput:   .word 0
kget:   .word 0
pos:    .word 0
kbuf:   .space 32

; 每份档案：r1–r7、执行位置、特权级、页表、状态、下一份、名字
.org 0x1040
idle_pcb: .word 0,0,0,0,0,0, KSTACK, idle, 2, 0, 1, note_pcb, 'I'
.org 0x1060
note_pcb: .word 0,0,0,0,0,0, 0x3000, 0x1000, 3, note_pt, 1, ball_pcb, 'A'
.org 0x1080
ball_pcb: .word 0,0,0,0,0,0, 0x3000, 0x1000, 3, ball_pt, 1, note_pcb, 'B'

; 每张页表 16 行，对应程序看到的 16 页
.org 0x1100
note_pt: .word 0, 0x2001, 0x3003, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0
ball_pt: .word 0, 0x4001, 0x5003, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0xE003, 0

message: .byte ':', ' ', 'B', 'A', 'D', ' ', 'A', 'D', 'D', 'R', 'E', 'S', 'S', 0

.org 0x1200
font:   .space 760
.org 0x1500
title:  .space 256
`;

  // 两个程序都以为自己从 0x1000 开始，数据都放在 0x2000
  const NOTE = `
.org 0x1000
note:   la r4, 0x2000
again:  sys 1              ; 要一个字符，没有就睡
        st r1, [r4+0]      ; 记住最后一个字符
        sys 2              ; 请内核把它显示出来
        jmp again
`;

  const BALL = `
.equ STRIP, 0xE2D0         ; 屏幕第 45 行
.org 0x1000
ball:   la r4, 0x2000
        li r1, 24
        st r1, [r4+0]      ; x
        li r1, 3
        st r1, [r4+2]      ; y
        li r1, 1
        st r1, [r4+4]      ; 横向速度
        st r1, [r4+6]      ; 纵向速度
frame:  la r4, 0x2000
        ld r1, [r4+0]
        ld r2, [r4+4]
        add r1, r1, r2     ; x 走一步
        st r1, [r4+0]
        li r3, 120
        blt r1, r3, notright
        la r2, 0xFFFF      ; 碰到右墙，往回走
        st r2, [r4+4]
notright:
        bne r1, r0, notleft
        li r2, 1
        st r2, [r4+4]
notleft:
        ld r1, [r4+2]
        ld r2, [r4+6]
        add r1, r1, r2     ; y 走一步
        st r1, [r4+2]
        li r3, 11
        blt r1, r3, notdown
        la r2, 0xFFFF
        st r2, [r4+6]
notdown:
        bne r1, r0, draw
        li r2, 1
        st r2, [r4+6]
draw:   ld r1, [r4+2]
        li r2, 4
        shl r1, r1, r2     ; 第 y 行，每行 16 字节
        ld r2, [r4+0]
        li r3, 3
        shr r3, r2, r3     ; 第 x/8 个字节
        add r1, r1, r3
        la r3, STRIP
        add r1, r1, r3
        li r3, 7
        and r2, r2, r3     ; 字节里再右移几格
        la r3, sprite
        li r5, 8
row:    ldb r4, [r3+0]
        li r6, 8
        shl r4, r4, r6
        shr r4, r4, r2
        stb r4, [r1+1]
        shr r4, r4, r6
        stb r4, [r1+0]
        addi r3, r3, 1
        addi r1, r1, 16
        addi r5, r5, -1
        bne r5, r0, row
        li r5, 180
wait:   addi r5, r5, -1    ; 空转一会儿，不然太快
        bne r5, r0, wait
        jmp frame
sprite: .byte 0x00, 0x18, 0x3C, 0x7E, 0x7E, 0x3C, 0x18, 0x00
`;

  // 第 8 章用：从屏幕开始，把整个内存一路涂过去
  const ROGUE = `
.org 0x1000
rogue:  la r1, 0xE000
        la r2, 0x7777
smash:  st r2, [r1+0]      ; 管它是谁的，写
        addi r1, r1, 2
        jmp smash
`;

  const asm = {
    kernel: assemble(KERNEL),
    note: assemble(NOTE),
    ball: assemble(BALL),
    rogue: assemble(ROGUE)
  };
  const SYM = asm.kernel.symbols;

  const FRAMES = [
    '内核代码', '内核数据', '记事 · 代码', '记事 · 数据', '小球 · 代码', '小球 · 数据',
    '', '', '', '', '', '', '', '', '屏幕', '设备'
  ];

  /** 一台装好系统的小电脑。 */
  class Computer extends Machine {
    constructor() {
      super();
      this.powerOn();
    }

    powerOn() {
      this.mem.fill(0);
      load(this.mem, asm.kernel);
      this.mem.set(FONT, SYM.font);
      this.mem.set(TITLE, SYM.title);
      load(this.mem, asm.note, 0x1000);  // 虚拟页 1 → 物理帧 2
      load(this.mem, asm.ball, 0x3000);  // 虚拟页 1 → 物理帧 4
      this.programs = { A: asm.note, B: asm.ball };
      this.reset();
    }

    word(addr) {
      return this.mem[addr] | (this.mem[addr + 1] << 8);
    }

    setWord(addr, v) {
      this.mem[addr] = v & 255;
      this.mem[addr + 1] = v >>> 8;
    }

    /** 眼下处理器在为谁工作：K 内核，A 记事，B 小球，I 闲着 */
    get owner() {
      if (!this.user) return this.waiting ? 'I' : 'K';
      return this.sr.ptbr === SYM.note_pt ? 'A' : 'B';
    }

    /** 某个物理或虚拟地址上那条指令的原文与注释 */
    sourceAt(pc, user, ptbr = this.sr.ptbr) {
      const p = !user ? asm.kernel : ptbr === SYM.note_pt ? this.programs.A : this.programs.B;
      return p.lines.get(pc) || null;
    }

    pcb(name) {
      const at = name === 'A' ? SYM.note_pcb : name === 'B' ? SYM.ball_pcb : SYM.idle_pcb;
      const f = (i) => this.word(at + i * 2);
      return {
        at, regs: [0, f(0), f(1), f(2), f(3), f(4), f(5), f(6)],
        pc: f(7), status: f(8), ptbr: f(9), state: f(10)
      };
    }

    get cursor() {
      return this.word(SYM.pos);
    }

    get typedAhead() {
      return (this.word(SYM.kput) - this.word(SYM.kget)) & 31;
    }

    /**
     * 用捣乱程序顶替小球。
     * open 为假：它的页表里只有自己的代码和数据；为真：页表什么都不拦。
     */
    runRogue(open) {
      // 先让内核把手头的事做完，免得它正抄着小球的档案，被我们改到一半
      while (!this.user && !this.waiting && !this.halted) this.step();
      if (this.user && this.owner === 'B') { this.pc = 0x1000; this.r.fill(0); }
      this.mem.fill(0, 0x4000, 0x6000);
      load(this.mem, asm.rogue, 0x3000);
      this.programs.B = asm.rogue;
      for (let page = 0; page < 16; page++) {
        let entry = 0;
        if (page === 1) entry = 0x4000 | PTE_VALID;
        else if (open) entry = (page << 12) | PTE_VALID | PTE_WRITE;
        else if (page === 2) entry = 0x5000 | PTE_VALID | PTE_WRITE;
        this.setWord(SYM.ball_pt + page * 2, entry);
      }
      const at = SYM.ball_pcb;
      for (let i = 0; i < 7; i++) this.setWord(at + i * 2, 0);
      this.setWord(at + 14, 0x1000);
      this.setWord(at + 16, 3);
      this.setWord(at + 20, 1);
    }

    run(n) {
      while (n-- > 0 && !this.halted) this.step();
    }
  }

  const api = { Computer, SCREEN, TEXT, STRIP_Y, FRAMES, KSYM: SYM, PROGRAMS: asm, CAUSE };
  root.LC = Object.assign(root.LC || {}, api);
  if (node) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
