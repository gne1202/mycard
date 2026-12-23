/* ============================================================
   刀过留光 · 刻皮透光 carve.js
   在一张真实牛皮料上按住拖动“走刀”，被刻处变透空，
   背后灯光从镂空处透出并向外晕开辉光。可切换刻刀 / 圆錾，
   可一键重来；刻满进度点亮一盏宫灯。纯原生 Canvas，无第三方库。
   ============================================================ */
(function () {
  'use strict';
  var cv = document.getElementById('carveCanvas');
  if (!cv) return;
  var ctx = cv.getContext('2d');
  var LW = 900, LH = 560;

  // mask：白色 = 皮料保留；透明 = 被刻透（镂空）
  var mask = document.createElement('canvas');
  mask.width = LW; mask.height = LH;
  var mctx = mask.getContext('2d');

  // 预渲染的真牛皮纹理（带纤维、毛孔、晕染、深色边缘）
  var hide = document.createElement('canvas');
  hide.width = LW; hide.height = LH;

  // 离屏：被 mask 裁切后的皮料层（镂空处透明）
  var hideCut = document.createElement('canvas');
  hideCut.width = LW; hideCut.height = LH;

  // 离屏：镂空处透出的暖金灯光（皮料处被擦除）
  var lightLayer = document.createElement('canvas');
  lightLayer.width = LW; lightLayer.height = LH;

  var tool = 'knife';      // knife 刻刀（细线）| punch 圆錾（圆孔）
  var drawing = false, last = null;
  var carved = 0;          // 已刻透像素数（估算）
  var hideArea = 0;        // 本张皮面积，用于精确进度

  function fit() {
    var r = cv.getBoundingClientRect();
    if (!r.width || !r.height) return;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = Math.round(r.width * dpr);
    cv.height = Math.round(r.height * dpr);
  }
  window.addEventListener('resize', function () { fit(); render(); });

  // 可复现的伪随机（每次换皮纹理稳定一致）
  function rng(seed) {
    var s = seed >>> 0;
    return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  }

  // ---- 生成一张牛皮纹理：基色 + 纤维丝 + 毛孔 + 云状晕染 + 边缘深色 ----
  function buildHide() {
    var h = hide.getContext('2d');
    var R = rng(20260223);
    // 1) 基底：暖棕黄，略不均（左上受光、右下偏深）
    var base = h.createLinearGradient(0, 0, LW, LH);
    base.addColorStop(0, '#d8ac66');
    base.addColorStop(.45, '#c08c44');
    base.addColorStop(1, '#94662a');
    h.fillStyle = base; h.fillRect(0, 0, LW, LH);
    // 中央一团柔光，模拟皮面受光
    var glow = h.createRadialGradient(LW * .42, LH * .42, 40, LW * .42, LH * .42, 420);
    glow.addColorStop(0, 'rgba(255,232,176,.34)');
    glow.addColorStop(1, 'rgba(255,232,176,0)');
    h.fillStyle = glow; h.fillRect(0, 0, LW, LH);

    // 2) 云状色斑（矿植鞣制的深浅不匀）
    for (var b = 0; b < 26; b++) {
      var bx = LW * (.12 + R() * .76), by = LH * (.12 + R() * .76), br = 40 + R() * 120;
      var dark = R() > .5;
      var bg = h.createRadialGradient(bx, by, 0, bx, by, br);
      bg.addColorStop(0, dark ? 'rgba(96,58,22,.10)' : 'rgba(255,226,160,.12)');
      bg.addColorStop(1, 'rgba(0,0,0,0)');
      h.fillStyle = bg;
      h.beginPath(); h.arc(bx, by, br, 0, 7); h.fill();
    }

    // 3) 纤维丝：大量顺向细丝（牛皮纤维走向），有明暗两种
    h.lineCap = 'round';
    for (var i = 0; i < 460; i++) {
      var x = R() * LW, y = R() * LH;
      var len = 30 + R() * 150, ang = (-.12 + R() * .24);
      h.strokeStyle = R() > .42 ? 'rgba(92,56,20,.10)' : 'rgba(255,238,190,.08)';
      h.lineWidth = .5 + R() * 1.1;
      h.beginPath(); h.moveTo(x, y);
      h.quadraticCurveTo(x + len * .5, y + (R() - .5) * 14, x + len * Math.cos(ang), y + len * Math.sin(ang));
      h.stroke();
    }
    // 4) 毛孔点
    for (var p = 0; p < 1500; p++) {
      var px = R() * LW, py = R() * LH, pr = R() * 1.3 + .3;
      h.fillStyle = R() > .5 ? 'rgba(80,48,18,.13)' : 'rgba(255,240,200,.10)';
      h.beginPath(); h.arc(px, py, pr, 0, 7); h.fill();
    }
  }

  // ---- 皮料外形（不规则兽皮轮廓），写入 mask（皮外保持透明），并量出面积 ----
  var edgePts = null;
  function resetHide() {
    mctx.globalCompositeOperation = 'source-over';
    mctx.clearRect(0, 0, LW, LH);            // 皮外透明，皮形由白色写入
    mctx.fillStyle = '#fff';
    var cx = LW / 2, cy = LH / 2, rx = 360, ry = 208, N = 64;
    edgePts = [];
    mctx.beginPath();
    for (var i = 0; i <= N; i++) {
      var a = i / N * Math.PI * 2;
      var wob = 1 + .045 * Math.sin(a * 5 + 1.3) + .03 * Math.sin(a * 11) + .015 * Math.sin(a * 23 + 2);
      var x = cx + Math.cos(a) * rx * wob, y = cy + Math.sin(a) * ry * wob;
      edgePts.push({ x: x, y: y });
      if (i === 0) mctx.moveTo(x, y); else mctx.lineTo(x, y);
    }
    mctx.closePath(); mctx.fill();
    // 面积统计：统计 mask 中不透明像素（每像素 alpha 位于每 4 个值的最后一个）
    var md = mctx.getImageData(0, 0, LW, LH).data, cnt = 0;
    for (var k = 3; k < md.length; k += 4) if (md[k] > 128) cnt++;
    hideArea = cnt;
    carved = 0;
    updateProgress();
    render();
  }

  // 在 mask 上“刻透”（destination-out 擦成透明）
  function cutLine(p, q, w) {
    mctx.globalCompositeOperation = 'destination-out';
    mctx.lineCap = 'round'; mctx.lineJoin = 'round';
    mctx.strokeStyle = '#000'; mctx.lineWidth = w;
    mctx.beginPath(); mctx.moveTo(p.x, p.y); mctx.lineTo(q.x, q.y); mctx.stroke();
    carved += Math.hypot(q.x - p.x, q.y - p.y) * w;
  }
  function cutHole(q, rad) {
    mctx.globalCompositeOperation = 'destination-out';
    mctx.fillStyle = '#000';
    mctx.beginPath(); mctx.arc(q.x, q.y, rad, 0, 7); mctx.fill();
    carved += Math.PI * rad * rad;
  }

  function render() {
    var r = cv.getBoundingClientRect();
    if (!r.width || !r.height) return;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var bw = Math.round(r.width * dpr), bh = Math.round(r.height * dpr);
    if (cv.width !== bw || cv.height !== bh) { cv.width = bw; cv.height = bh; }
    var sx = r.width / LW, sy = r.height / LH;
    ctx.setTransform(dpr * sx, 0, 0, dpr * sy, 0, 0);
    ctx.clearRect(0, 0, LW, LH);

    // 1) 幕后暗场（压暗背景，镂空透出的光才有“亮起来”的对比）
    var dg = ctx.createLinearGradient(0, 0, 0, LH);
    dg.addColorStop(0, '#1d1108'); dg.addColorStop(.5, '#2e1c0c'); dg.addColorStop(1, '#140b06');
    ctx.fillStyle = dg; ctx.fillRect(0, 0, LW, LH);

    // 2) 镂空透光层：亮金灯光先铺满，再用 mask 擦掉“皮料保留”处 → 只剩镂空与皮外
    var lh = lightLayer.getContext('2d');
    lh.globalCompositeOperation = 'source-over';
    lh.clearRect(0, 0, LW, LH);
    var lg = lh.createRadialGradient(LW * .5, LH * .44, 30, LW * .5, LH * .44, 520);
    lg.addColorStop(0, '#fff8dd'); lg.addColorStop(.34, '#ffe1a0');
    lg.addColorStop(.68, '#ecae53'); lg.addColorStop(1, 'rgba(104,58,18,.45)');
    lh.fillStyle = lg; lh.fillRect(0, 0, LW, LH);
    lh.globalCompositeOperation = 'destination-out';
    lh.drawImage(mask, 0, 0);
    lh.globalCompositeOperation = 'source-over';

    // 3) 先把透出的光连辉光一起叠上主画布（外发光 → 内亮核）
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.filter = 'blur(20px)';
    ctx.globalAlpha = .85;
    ctx.drawImage(lightLayer, 0, 0);
    ctx.filter = 'blur(7px)';
    ctx.globalAlpha = 1;
    ctx.drawImage(lightLayer, 0, 0);
    ctx.filter = 'none';
    ctx.drawImage(lightLayer, 0, 0);
    ctx.restore();

    // 4) 皮料在离屏层上被 mask 裁切（镂空处透明），再整层铺到主画布
    //    关键：destination-in 只作用于这张离屏层，不会擦掉刚才画好的背光
    var hc = hideCut.getContext('2d');
    hc.globalCompositeOperation = 'source-over';
    hc.clearRect(0, 0, LW, LH);
    hc.drawImage(hide, 0, 0);
    hc.globalCompositeOperation = 'destination-in';
    hc.drawImage(mask, 0, 0);
    // 皮料略压暗，衬出镂空的亮
    hc.globalCompositeOperation = 'source-atop';
    hc.fillStyle = 'rgba(26,15,6,.22)';
    hc.fillRect(0, 0, LW, LH);
    hc.globalCompositeOperation = 'source-over';
    ctx.drawImage(hideCut, 0, 0);

    // 5) 皮缘：暗金描边 + 内侧一圈柔和阴影，做出皮料厚度
    if (edgePts) {
      ctx.save();
      ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgba(60,36,14,.55)'; ctx.lineWidth = 10;
      traceEdge(); ctx.stroke();
      ctx.strokeStyle = 'rgba(236,196,110,.8)'; ctx.lineWidth = 2.4;
      traceEdge(); ctx.stroke();
      ctx.restore();
    }

    // 6) 顶部提示（暗场下用亮色字）
    ctx.fillStyle = 'rgba(255,232,178,.72)';
    ctx.font = '24px "Noto Serif SC", serif'; ctx.textAlign = 'center';
    ctx.fillText('按住并拖动，在牛皮上走刀镂空', LW / 2, 44);
  }
  function traceEdge() {
    ctx.beginPath();
    ctx.moveTo(edgePts[0].x, edgePts[0].y);
    for (var i = 1; i < edgePts.length; i++) ctx.lineTo(edgePts[i].x, edgePts[i].y);
    ctx.closePath();
  }

  function updateProgress() {
    var pct = hideArea ? Math.min(100, Math.round(carved / hideArea * 100 * 4.2)) : 0;
    var bar = document.getElementById('carveBar'), num = document.getElementById('carvePct'),
      lamp = document.getElementById('carveLamp');
    if (bar) bar.style.width = pct + '%';
    if (num) num.textContent = pct + '%';
    if (lamp) lamp.classList.toggle('lit', pct >= 60);
  }

  function pos(e) {
    var rr = cv.getBoundingClientRect();
    var x = (e.touches ? e.touches[0].clientX : e.clientX) - rr.left;
    var y = (e.touches ? e.touches[0].clientY : e.clientY) - rr.top;
    return { x: x / rr.width * LW, y: y / rr.height * LH };
  }
  cv.addEventListener('pointerdown', function (e) {
    drawing = true; last = pos(e); cv.setPointerCapture(e.pointerId);
    if (tool === 'punch') cutHole(last, 13);
    render();
  });
  cv.addEventListener('pointermove', function (e) {
    if (!drawing) return;
    var p = pos(e);
    var steps = Math.max(1, Math.ceil(Math.hypot(p.x - last.x, p.y - last.y) / 5));
    for (var i = 1; i <= steps; i++) {
      var q = { x: last.x + (p.x - last.x) * i / steps, y: last.y + (p.y - last.y) * i / steps };
      if (tool === 'knife') cutLine(last, q, 7);
      else cutHole(q, 6);
      last = q;
    }
    updateProgress(); render();
  });
  window.addEventListener('pointerup', function () { drawing = false; });

  document.querySelectorAll('.tool-btn[data-tool]').forEach(function (b) {
    b.addEventListener('click', function () {
      tool = b.dataset.tool;
      document.querySelectorAll('.tool-btn[data-tool]').forEach(function (x) { x.classList.toggle('on', x === b); });
    });
  });
  var reset = document.getElementById('carveReset');
  if (reset) reset.addEventListener('click', resetHide);

  // 启动（页面布局完成后再量尺寸渲染一次，避免初始 0 尺寸）
  buildHide();
  fit(); resetHide();
  window.addEventListener('load', function () { fit(); render(); });
})();
