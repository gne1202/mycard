/* ============================================================
   关节成戏 · 皮影操纵台 puppet.js
   纯 Canvas 实时绘制一具“亮幕透光”的关节皮影人：
   皮料为半透明金红，压在暖亮幕布上；镂空团花/云纹处透出背光。
   头、双肩肘腕、双腿六个关节都可在画布上直接拖动；
   下方滑杆可逐关节微调；可切换生旦净丑老五色行当，
   可播放预设身段（亮相/骑马/开打/圆场）。
   ============================================================ */
(function () {
  'use strict';
  var cv = document.getElementById('puppetCanvas');
  if (!cv) return;
  var ctx = cv.getContext('2d');

  // 逻辑画布分辨率（CSS 会自适应缩放）
  var LW = 1280, LH = 800;

  // ---------- 行当配色（皮料 / 描金 / 镂空透光线 / 冠帽类型）----------
  var ROLES = {
    dan:   { name: '旦', leather: 'rgba(176,52,34,.92)',  trim: '#e7b860', cut: '#f7e2ac', dark: '#57140d', crown: 'phoenix' },
    sheng: { name: '生', leather: 'rgba(178,120,46,.90)', trim: '#efcf86', cut: '#fbeeca', dark: '#5d3c14', crown: 'scholar' },
    jing:  { name: '净', leather: 'rgba(122,30,26,.94)',  trim: '#e2a94f', cut: '#f7dd9e', dark: '#3c100c', crown: 'general' },
    chou:  { name: '丑', leather: 'rgba(150,108,40,.92)', trim: '#f0e0aa', cut: '#fdf3d2', dark: '#5d4216', crown: 'cloth' },
    lao:   { name: '老', leather: 'rgba(120,86,52,.92)',  trim: '#d6a45a', cut: '#f3e0b2', dark: '#3c2c1a', crown: 'old' }
  };
  var role = 'dan';

  // ---------- 姿态（角度制，以“右”为 0°、顺时针为正：90°朝下、180°朝左、270°朝上）----------
  var CX = LW / 2, SHY = 268, HIPY = 520;   // 身体基准线
  var UA = 92, FA = 96;                     // 上臂 / 前臂
  var TH = 104, SH = 90;                    // 大腿 / 小腿

  var pose = { ru: 318, rf: 8, lu: 162, lf: 196, rl: 96, ll: 84, head: -4 };
  var defs = {
    dan:  { ru: 318, rf: 8,   lu: 162, lf: 196, rl: 96,  ll: 84, head: -4 },
    sheng:{ ru: 328, rf: 22,  lu: 168, lf: 200, rl: 92,  ll: 80, head: -2 },
    jing: { ru: 310, rf: 44,  lu: 150, lf: 186, rl: 104, ll: 74, head: -6 },
    chou: { ru: 336, rf: 350, lu: 178, lf: 212, rl: 92,  ll: 88, head: 6 },
    lao:  { ru: 322, rf: 30,  lu: 172, lf: 204, rl: 100, ll: 82, head: 7 }
  };
  // 预设身段（关键帧序列，循环播放）
  var SHOWS = {
    pose1: [ // 亮相
      { ru: 318, rf: 8,   lu: 162, lf: 196 },
      { ru: 342, rf: 330, lu: 176, lf: 210 },
      { ru: 318, rf: 8,   lu: 162, lf: 196 }
    ],
    pose2: [ // 骑马
      { ru: 300, rf: 20,  lu: 118, lf: 66,  rl: 128, ll: 60 },
      { ru: 300, rf: 20,  lu: 122, lf: 62,  rl: 132, ll: 56 }
    ],
    pose3: [ // 开打
      { ru: 316, rf: 44,  lu: 150, lf: 186 },
      { ru: 340, rf: 10,  lu: 196, lf: 232 },
      { ru: 316, rf: 44,  lu: 150, lf: 186 }
    ],
    pose4: [ // 圆场（水袖）
      { ru: 300, rf: 40,  lu: 210, lf: 244, head: -6 },
      { ru: 336, rf: 22,  lu: 150, lf: 130, head: 6 },
      { ru: 300, rf: 40,  lu: 210, lf: 244, head: -6 }
    ]
  };
  var playing = false, playKey = null, playT = 0;

  // ---------- 基础工具 ----------
  function P(x, y) { return { x: x, y: y }; }
  function ang(a) { return a * Math.PI / 180; }
  function along(p, a, len) { return P(p.x + Math.cos(ang(a)) * len, p.y + Math.sin(ang(a)) * len); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function degBetween(o, p) { return Math.round((Math.atan2(p.y - o.y, p.x - o.x) * 180 / Math.PI + 360) % 360); }

  // 镂空团花（六瓣花），用透光亮色画在皮料上
  function flower(x, y, r, cut, trim) {
    ctx.save(); ctx.translate(x, y);
    ctx.strokeStyle = cut; ctx.globalAlpha = .9; ctx.lineWidth = Math.max(1.4, r * .12);
    for (var k = 0; k < 6; k++) {
      var a = k * Math.PI / 3;
      ctx.beginPath();
      ctx.ellipse(Math.cos(a) * r * .5, Math.sin(a) * r * .5, r * .34, r * .18, a, 0, 7);
      ctx.stroke();
    }
    ctx.globalAlpha = .55; ctx.strokeStyle = trim; ctx.lineWidth = Math.max(1, r * .08);
    ctx.beginPath(); ctx.arc(0, 0, r * .82, 0, 7); ctx.stroke();
    ctx.globalAlpha = 1; ctx.fillStyle = cut;
    ctx.beginPath(); ctx.arc(0, 0, r * .2, 0, 7); ctx.fill();
    ctx.restore();
  }
  // 镂空云纹小卷
  function cloudCut(x, y, s, col) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    ctx.strokeStyle = col; ctx.globalAlpha = .7; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(0, 0, 10, .2, 4.6); ctx.stroke();
    ctx.beginPath(); ctx.arc(14, 2, 7, .4, 4.8); ctx.stroke();
    ctx.restore();
  }

  // 锥形带（衣袖/裤腿）：p0宽w0 → p1宽w1，金红皮料 + 描金 + 镂空
  function band(p0, p1, w0, w1, c) {
    var dx = p1.x - p0.x, dy = p1.y - p0.y, L = Math.hypot(dx, dy) || 1;
    var nx = -dy / L, ny = dx / L;
    ctx.beginPath();
    ctx.moveTo(p0.x + nx * w0, p0.y - ny * w0);
    ctx.lineTo(p0.x - nx * w0, p0.y + ny * w0);
    ctx.lineTo(p1.x - nx * w1, p1.y + ny * w1);
    ctx.lineTo(p1.x + nx * w1, p1.y - ny * w1);
    ctx.closePath();
    ctx.fillStyle = c.leather; ctx.fill();
    ctx.lineWidth = 2.4; ctx.strokeStyle = c.trim; ctx.stroke();
    // 内沿暗线，做出皮料层次
    ctx.lineWidth = 1; ctx.strokeStyle = c.dark; ctx.globalAlpha = .5; ctx.stroke(); ctx.globalAlpha = 1;
    // 沿臂排镂空团花
    if (L > 80) {
      var n = Math.max(1, Math.floor(L / 70));
      for (var i = 1; i <= n; i++) {
        var t = i / (n + 1), mx = lerp(p0.x, p1.x, t), my = lerp(p0.y, p1.y, t);
        var rr = Math.min(lerp(w0, w1, t) * .52, 12);
        flower(mx, my, rr, c.cut, c.trim);
      }
    }
  }
  // 宽袖（袖口放大的水袖）：末端画一片喇叭口
  function cuff(w, wdt, c) {
    ctx.save(); ctx.translate(w.x, w.y);
    ctx.fillStyle = c.leather;
    ctx.beginPath();
    ctx.moveTo(-wdt * .5, -8); ctx.quadraticCurveTo(0, -wdt, wdt * .55, -6);
    ctx.lineTo(wdt * .4, 16); ctx.quadraticCurveTo(0, wdt * .5, -wdt * .5, 14);
    ctx.closePath(); ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = c.trim; ctx.stroke();
    flower(0, 0, wdt * .26, c.cut, c.trim);
    ctx.restore();
  }
  function rivet(p, r) {
    ctx.save();
    var g = ctx.createRadialGradient(p.x - r * .3, p.y - r * .3, 1, p.x, p.y, r);
    g.addColorStop(0, '#ffe6a6'); g.addColorStop(.6, '#c8892f'); g.addColorStop(1, '#6e4413');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y, r || 8, 0, 7); ctx.fill();
    ctx.lineWidth = 1.6; ctx.strokeStyle = '#3a2408'; ctx.stroke();
    ctx.restore();
  }

  // ---------- 精绘头（侧脸 + 发髻 + 冠帽），朝右 ----------
  function head(x, y, s, c) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang(pose.head)); ctx.scale(s, s);

    // —— 凤冠 / 盔头（先画在头后层）——
    if (c.crown === 'phoenix') {
      // 高髻
      ctx.fillStyle = '#24130c';
      ctx.beginPath();
      ctx.moveTo(-40, -64); ctx.bezierCurveTo(-58, -118, 8, -128, 26, -86);
      ctx.bezierCurveTo(4, -96, -22, -90, -30, -60); ctx.closePath(); ctx.fill();
      // 点翠凤冠骨架
      ctx.strokeStyle = c.trim; ctx.lineWidth = 4;
      [-14, 0, 14].forEach(function (k) {
        ctx.beginPath(); ctx.arc(2, -86, 42 + k * 2, Math.PI * 1.02, -0.1); ctx.stroke();
      });
      for (var k = 0; k < 8; k++) {
        var a = Math.PI * 1.02 - k * (Math.PI * 1.1 / 7);
        var px = 2 + Math.cos(a) * 46, py = -86 + Math.sin(a) * 46;
        ctx.fillStyle = (k % 2) ? '#c43c2e' : '#2e6b5c';
        ctx.beginPath(); ctx.arc(px, py, 7, 0, 7); ctx.fill();
        ctx.lineWidth = 2; ctx.strokeStyle = c.trim; ctx.stroke();
      }
      // 步摇垂珠（两侧）
      [-1, 1].forEach(function (sg) {
        ctx.strokeStyle = c.trim; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(sg * 34, -70); ctx.lineTo(sg * 44, 8); ctx.stroke();
        for (var i = 0; i < 4; i++) {
          ctx.fillStyle = (i % 2) ? '#c43c2e' : '#e7b860';
          ctx.beginPath(); ctx.arc(sg * (36 + i * 2.6), -52 + i * 20, 5.5, 0, 7); ctx.fill();
        }
      });
    } else if (c.crown === 'scholar') {
      ctx.fillStyle = '#2a3538'; ctx.strokeStyle = c.trim; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(-46, -82); ctx.lineTo(46, -82); ctx.lineTo(34, -118);
      ctx.lineTo(-30, -124); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#c43c2e'; ctx.beginPath(); ctx.arc(0, -128, 9, 0, 7); ctx.fill();
    } else if (c.crown === 'general') {
      // 盔头 + 翎子
      ctx.fillStyle = '#3a3028'; ctx.strokeStyle = c.trim; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(-44, -80); ctx.lineTo(44, -80); ctx.lineTo(28, -138);
      ctx.lineTo(-26, -140); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#d8b060'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(20, -132); ctx.quadraticCurveTo(70, -176, 86, -210); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-20, -132); ctx.quadraticCurveTo(-70, -176, -86, -210); ctx.stroke();
    } else if (c.crown === 'cloth') {
      ctx.fillStyle = c.leather; ctx.strokeStyle = c.trim; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(-38, -80); ctx.lineTo(38, -80); ctx.lineTo(30, -112);
      ctx.lineTo(-30, -112); ctx.closePath(); ctx.fill(); ctx.stroke();
    } else { // 老生巾
      ctx.fillStyle = '#4a3a2a'; ctx.strokeStyle = c.trim; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(-44, -82); ctx.lineTo(44, -82); ctx.lineTo(34, -104);
      ctx.lineTo(-36, -106); ctx.closePath(); ctx.fill(); ctx.stroke();
    }

    // —— 脸（精致侧脸，朝右）——
    ctx.beginPath();
    ctx.moveTo(-30, -74);                       // 额角
    ctx.bezierCurveTo(10, -92, 40, -76, 40, -44); // 额→太阳穴
    ctx.lineTo(58, -30);                          // 鼻梁突起
    ctx.lineTo(44, -22); ctx.lineTo(50, -12);     // 鼻尖→人中
    ctx.lineTo(34, -6); ctx.lineTo(38, 8);        // 上唇→口
    ctx.lineTo(22, 14); ctx.lineTo(16, 30);       // 下唇→下巴
    ctx.bezierCurveTo(-2, 40, -24, 26, -30, -8);  // 下颌→腮
    ctx.closePath();
    ctx.fillStyle = 'rgba(238,196,128,.95)'; ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = '#7a4c1c'; ctx.stroke();
    // 耳部
    ctx.fillStyle = 'rgba(226,182,112,.95)';
    ctx.beginPath(); ctx.ellipse(-28, -30, 9, 15, .2, 0, 7); ctx.fill();
    ctx.lineWidth = 1.6; ctx.strokeStyle = '#7a4c1c'; ctx.stroke();
    // 鬓发
    ctx.fillStyle = '#24130c';
    ctx.beginPath(); ctx.moveTo(-30, -74); ctx.bezierCurveTo(-40, -40, -34, -6, -24, 18);
    ctx.lineTo(-14, 10); ctx.bezierCurveTo(-22, -20, -20, -52, -18, -70); ctx.closePath(); ctx.fill();

    // —— 眉眼唇 ——
    ctx.strokeStyle = '#24130c'; ctx.lineCap = 'round';
    ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.moveTo(18, -46); ctx.quadraticCurveTo(30, -52, 40, -45); ctx.stroke(); // 眉（凤眼梢）
    ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.ellipse(28, -34, 9, 4.4, -.1, 0, 7); ctx.stroke();                    // 眼
    ctx.fillStyle = '#24130c'; ctx.beginPath(); ctx.arc(30, -34, 2.4, 0, 7); ctx.fill();       // 瞳
    ctx.strokeStyle = '#8a1c14'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(36, -2); ctx.quadraticCurveTo(44, -6, 50, -2); ctx.stroke();   // 唇
    // 旦角腮红
    if (c.crown === 'phoenix') {
      ctx.fillStyle = 'rgba(200,60,46,.18)';
      ctx.beginPath(); ctx.ellipse(18, -22, 12, 9, 0, 0, 7); ctx.fill();
    }
    // 丑角白鼻梁
    if (c.crown === 'cloth') {
      ctx.fillStyle = '#f5e6c8';
      ctx.beginPath(); ctx.ellipse(40, -26, 9, 12, 0, 0, 7); ctx.fill();
      ctx.lineWidth = 1.4; ctx.strokeStyle = '#9a7a44'; ctx.stroke();
    }
    // 髯口（生/净/老生）：修长黑须
    if (c.crown === 'general' || c.crown === 'old' || c.crown === 'scholar') {
      ctx.fillStyle = 'rgba(28,22,18,.96)';
      ctx.beginPath(); ctx.moveTo(24, 10); ctx.quadraticCurveTo(40, 18, 48, 8);
      ctx.quadraticCurveTo(46, 70, 30, 96); ctx.quadraticCurveTo(18, 70, 12, 30);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(210,180,140,.35)'; ctx.lineWidth = 1.2;
      for (var i = 0; i < 5; i++) {
        ctx.beginPath(); ctx.moveTo(20 + i * 6, 18); ctx.lineTo(20 + i * 5, 90); ctx.stroke();
      }
    }
    ctx.restore();
  }

  // ---------- 躯干袍身（梯形大袍 + 团花 + 下摆海浪纹）----------
  function torso(cx, shY, hipY, c) {
    var top = 88, hemW = 132, hemY = hipY + 80;
    ctx.beginPath();
    ctx.moveTo(cx - top, shY);
    ctx.bezierCurveTo(cx - 100, shY + 90, cx - hemW, hemY - 40, cx - hemW, hemY);
    ctx.lineTo(cx + hemW, hemY);
    ctx.bezierCurveTo(cx + hemW, hemY - 40, cx + 100, shY + 90, cx + top, shY);
    ctx.closePath();
    ctx.fillStyle = c.leather; ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = c.trim; ctx.stroke();
    // 交领
    ctx.fillStyle = c.dark;
    ctx.beginPath();
    ctx.moveTo(cx - top, shY); ctx.lineTo(cx, shY + 70); ctx.lineTo(cx + top, shY);
    ctx.lineTo(cx + 40, shY + 6); ctx.lineTo(cx, shY + 40); ctx.lineTo(cx - 40, shY + 6);
    ctx.closePath(); ctx.globalAlpha = .85; ctx.fill(); ctx.globalAlpha = 1;
    // 胸前团花（大）
    flower(cx, shY + 120, 40, c.cut, c.trim);
    flower(cx - 52, shY + 220, 22, c.cut, c.trim);
    flower(cx + 52, shY + 220, 22, c.cut, c.trim);
    cloudCut(cx - 60, shY + 300, 1.2, c.cut);
    cloudCut(cx + 60, shY + 310, 1.2, c.cut);
    // 下摆镂空鳞/浪纹
    ctx.strokeStyle = c.cut; ctx.globalAlpha = .5; ctx.lineWidth = 2;
    for (var r = 0; r < 3; r++) {
      for (var i = -4; i <= 4; i++) {
        ctx.beginPath();
        ctx.arc(cx + i * 30 + (r % 2) * 15, hemY - 64 + r * 22, 12, Math.PI, 0);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
    // 腰封 + 玉带
    ctx.fillStyle = '#5a3a18'; ctx.fillRect(cx - 92, shY + 168, 184, 36);
    ctx.fillStyle = c.trim; ctx.fillRect(cx - 92, shY + 168, 184, 5);
    ctx.fillStyle = '#e9d49a'; ctx.fillRect(cx - 14, shY + 168, 28, 64);
  }

  // ---------- 一具腿（远 side='L' / 近 side='R'）----------
  function leg(hx, hy, angle, c, dark) {
    var knee = along(P(hx, hy), angle, TH), ankle = along(knee, angle + 6, SH);
    band(P(hx, hy), knee, 24, 18, c); band(knee, ankle, 18, 15, c);
    rivet(knee, 7);
    ctx.fillStyle = dark ? '#241410' : '#1c100b';
    ctx.beginPath(); ctx.moveTo(ankle.x - 12, ankle.y - 4); ctx.lineTo(ankle.x + 12, ankle.y - 4);
    ctx.lineTo(ankle.x + 34, ankle.y + 12); ctx.lineTo(ankle.x - 18, ankle.y + 12); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = c.trim; ctx.lineWidth = 2; ctx.stroke();
    return { hip: P(hx, hy), knee: knee, ankle: ankle };
  }

  // ---------- 整个人 ----------
  function drawPuppet() {
    var c = ROLES[role];
    var hip = P(CX, HIPY);
    var shL = P(hip.x - 74, SHY + 24), shR = P(hip.x + 74, SHY + 24);

    // 远侧腿（暗）
    var L = leg(hip.x - 24, hip.y, pose.ll, c, true);

    // 躯干
    torso(hip.x, SHY, hip.y, c);

    // 远侧手臂（后）
    var eL = along(shL, pose.lu, UA), wL = along(eL, pose.lf, FA);
    band(shL, eL, 23, 19, c); band(eL, wL, 19, 16, c);
    rivet(shL, 8); rivet(eL, 8);

    // 近侧手臂（前，宽袖）
    var eR = along(shR, pose.ru, UA), wR = along(eR, pose.rf, FA);
    band(shR, eR, 26, 21, c); band(eR, wR, 21, 18, c);
    cuff(wR, 40, c);
    rivet(shR, 9); rivet(eR, 9);
    // 手（指尖）
    ctx.fillStyle = 'rgba(238,196,128,.95)';
    [wL, wR].forEach(function (w) {
      ctx.beginPath(); ctx.ellipse(w.x, w.y + 2, 8, 12, .3, 0, 7); ctx.fill();
      ctx.lineWidth = 1.6; ctx.strokeStyle = '#7a4c1c'; ctx.stroke();
    });

    // 近侧腿（亮，画在袍摆前）
    var R = leg(hip.x + 26, hip.y, pose.rl, c, false);

    // 头
    head(hip.x, SHY - 4, 1.18, c);

    // 操纵杆（两根竹签 + 顶端小铁丝连手/颈）
    var baseY = LH + 30;
    ctx.strokeStyle = 'rgba(96,62,28,.95)'; ctx.lineCap = 'round';
    ctx.lineWidth = 6;
    var neck = P(hip.x, SHY + 8);
    ctx.beginPath(); ctx.moveTo(neck.x, neck.y); ctx.lineTo(neck.x - 26, baseY); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(wR.x, wR.y); ctx.lineTo(wR.x + 30, baseY); ctx.stroke();
    ctx.strokeStyle = 'rgba(60,40,18,.9)'; ctx.lineWidth = 1.6; // 铁丝
    ctx.beginPath(); ctx.moveTo(neck.x, neck.y); ctx.lineTo(neck.x - 6, neck.y + 26); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(wR.x, wR.y); ctx.lineTo(wR.x + 6, wR.y + 24); ctx.stroke();

    return {
      shL: shL, shR: shR,
      eL: eL, wL: wL, eR: eR, wR: wR,
      hipL: L.hip, kneeL: L.knee, ankL: L.ankle,
      hipR: R.hip, kneeR: R.knee, ankR: R.ankle,
      headPt: P(hip.x, SHY - 4), neck: neck,
      rods: { neck: P(neck.x - 26, baseY), hand: P(wR.x + 30, baseY) }
    };
  }

  // ---------- 背景：暖光亮幕（径向光晕 + 布纹 + 半透台口）----------
  function drawBg() {
    var g = ctx.createRadialGradient(LW / 2, 320, 80, LW / 2, 380, 680);
    g.addColorStop(0, '#fbeec4'); g.addColorStop(.55, '#ecc884'); g.addColorStop(1, '#a8742f');
    ctx.fillStyle = g; ctx.fillRect(0, 0, LW, LH);
    // 幕布竖纹
    ctx.strokeStyle = 'rgba(120,80,40,.07)'; ctx.lineWidth = 2;
    for (var x = 0; x < LW; x += 30) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, LH); ctx.stroke(); }
    // 四角压暗
    var vg = ctx.createRadialGradient(LW / 2, 380, 300, LW / 2, 380, 760);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(40,20,6,.5)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, LW, LH);
    // 台口（半透，让影人的腿与步态仍可见）
    var fg = ctx.createLinearGradient(0, 664, 0, LH);
    fg.addColorStop(0, 'rgba(67,48,28,0)'); fg.addColorStop(.3, 'rgba(58,40,24,.62)');
    fg.addColorStop(1, 'rgba(28,18,11,.94)');
    ctx.fillStyle = fg; ctx.fillRect(0, 664, LW, LH - 664);
    ctx.strokeStyle = 'rgba(231,184,96,.5)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, 664); ctx.lineTo(LW, 664); ctx.stroke();
  }

  function render() {
    var r = cv.getBoundingClientRect();
    if (!r.width || !r.height) return null;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var bw = Math.round(r.width * dpr), bh = Math.round(r.height * dpr);
    if (cv.width !== bw || cv.height !== bh) { cv.width = bw; cv.height = bh; }
    ctx.setTransform(bw / LW, 0, 0, bh / LH, 0, 0);
    ctx.clearRect(0, 0, LW, LH);
    drawBg();
    return drawPuppet();
  }

  // ---------- 预设身段动画 ----------
  function playFrames(key) {
    if (playKey === key) { playing = false; playKey = null; setRole(role); return; }
    playing = true; playKey = key; playT = 0;
    document.querySelectorAll('[data-show]').forEach(function (b) {
      b.classList.toggle('on', playing && b.dataset.show === key);
    });
    var last = performance.now();
    (function loop(now) {
      if (!playing || playKey !== key) return;
      playT += (now - last) / 1000; last = now;
      var fr = SHOWS[key], span = 1.1, total = (fr.length - 1) * span;
      var u = (playT % (total + .8)) / span;
      var i = Math.min(fr.length - 2, Math.floor(u)), t = u - i;
      t = t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      var a = fr[i], b = fr[i + 1];
      Object.keys(b).forEach(function (k) { pose[k] = lerp(a[k], b[k], t); });
      syncSliders(); render();
      requestAnimationFrame(loop);
    })(last);
  }

  // ---------- 行当切换 ----------
  function setRole(r) {
    role = r; playing = false; playKey = null;
    document.querySelectorAll('[data-show]').forEach(function (b) { b.classList.remove('on'); });
    document.querySelectorAll('.role-switch button').forEach(function (b) {
      b.classList.toggle('on', b.dataset.role === r);
    });
    pose = JSON.parse(JSON.stringify(defs[r]));
    syncSliders(); render();
  }
  function syncSliders() {
    document.querySelectorAll('[data-pose]').forEach(function (sl) {
      var k = sl.dataset.pose;
      if (pose[k] !== undefined && !sl.dataset.free) {
        sl.value = pose[k];
        var out = document.getElementById(sl.id + 'Val');
        if (out) out.textContent = Math.round(pose[k]) + '°';
      }
    });
  }

  // ---------- 控件绑定 ----------
  document.querySelectorAll('.role-switch button').forEach(function (b) {
    b.addEventListener('click', function () { setRole(b.dataset.role); });
  });
  document.querySelectorAll('[data-pose]').forEach(function (sl) {
    sl.addEventListener('input', function () {
      playing = false; playKey = null;
      document.querySelectorAll('[data-show]').forEach(function (b) { b.classList.remove('on'); });
      var k = sl.dataset.pose; pose[k] = +sl.value;
      var out = document.getElementById(sl.id + 'Val');
      if (out) out.textContent = Math.round(+sl.value) + '°';
      render();
    });
  });
  document.querySelectorAll('[data-show]').forEach(function (b) {
    b.addEventListener('click', function () { playFrames(b.dataset.show); });
  });
  var resetBtn = document.getElementById('poseReset');
  if (resetBtn) resetBtn.addEventListener('click', function () { setRole(role); });

  // ---------- 在画布上直接拖动：头、双肩肘腕、双腿都可控 ----------
  var drag = null;
  function evPos(e) {
    var r = cv.getBoundingClientRect(), cx = (e.touches ? e.touches[0].clientX : e.clientX),
      cy = (e.touches ? e.touches[0].clientY : e.clientY);
    return { x: (cx - r.left) / r.width * LW, y: (cy - r.top) / r.height * LH };
  }
  cv.addEventListener('pointerdown', function (e) {
    playing = false; playKey = null;
    document.querySelectorAll('[data-show]').forEach(function (b) { b.classList.remove('on'); });
    cv.setPointerCapture(e.pointerId);
    var p = evPos(e), info = render();
    if (!info) { drag = null; return; }
    var cands = [
      ['head', info.headPt, 84],
      ['lu', info.eL, 60], ['lf', info.wL, 74],
      ['ru', info.eR, 60], ['rf', info.wR, 80],
      ['rf', info.rods.hand, 74],
      ['rl', info.kneeR, 70], ['rl', info.ankR, 62],
      ['ll', info.kneeL, 70], ['ll', info.ankL, 62]
    ];
    var best = null, bd = 1e9;
    cands.forEach(function (t) {
      var d = Math.hypot(p.x - t[1].x, p.y - t[1].y);
      if (d < t[2] && d < bd) { bd = d; best = t[0]; }
    });
    // 兜底：按区域判断，保证任何位置拖动都有反馈
    drag = best || (p.y < SHY + 10 && Math.abs(p.x - CX) < 170 ? 'head'
      : p.y > HIPY ? (p.x < CX ? 'll' : 'rl')
        : (p.x < CX ? 'lu' : 'ru'));
  });
  cv.addEventListener('pointermove', function (e) {
    if (!drag) return;
    var p = evPos(e), info = render();
    if (!info) return;
    if (drag === 'head') {
      pose.head = Math.max(-26, Math.min(26, (p.x - CX) * .16));
    } else if (drag === 'lu') {
      pose.lu = degBetween(info.shL, p);
    } else if (drag === 'lf') {
      pose.lu = degBetween(info.shL, p);
      pose.lf = degBetween(along(info.shL, pose.lu, UA), p);
    } else if (drag === 'ru') {
      pose.ru = degBetween(info.shR, p);
    } else if (drag === 'rf') {
      pose.ru = degBetween(info.shR, p);
      pose.rf = degBetween(along(info.shR, pose.ru, UA), p);
    } else if (drag === 'rl') {
      pose.rl = degBetween(info.hipR, p);
    } else if (drag === 'll') {
      pose.ll = degBetween(info.hipL, p);
    }
    syncSliders(); render();
  });
  cv.addEventListener('pointerup', function () { drag = null; });
  cv.addEventListener('pointercancel', function () { drag = null; });

  // 初始化（布局完成后再渲染一次，避免初始 0 尺寸）
  setRole('dan');
  window.addEventListener('load', function () { render(); });
})();
