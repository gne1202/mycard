/* ============================================================
   影生万象 · 全站通用脚本 site.js
   开场点灯 / 导航 / 滚动显现 / 计数 / 灯箱 / 配乐 / 表单 / 回顶
   纯原生 JavaScript，无任何第三方库
   ============================================================ */
(function () {
  'use strict';
  var $ = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };

  /* ---------- 1. 开场：点击点亮一盏灯，灭幕散去 ---------- */
  var veil = $('#veil');
  if (veil) {
    var opened = false;
    function openCurtain() {
      if (opened) return;
      opened = true;
      veil.classList.add('gone');
      tryStartMusic();
      setTimeout(function () { veil.style.display = 'none'; }, 1500);
      document.body.classList.add('lit');
    }
    veil.addEventListener('click', openCurtain);
    // 键盘回车也可点灯
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openCurtain(); }
    });
  }

  /* ---------- 2. 导航：滚动加底、当前高亮、移动端菜单 ---------- */
  var nav = $('#nav');
  var menu = $('#menu');
  var toggle = $('#navToggle');
  function onScroll() {
    if (nav) nav.classList.toggle('scrolled', window.scrollY > 40);
    var top = $('#toTop');
    if (top) top.classList.toggle('show', window.scrollY > 500);
  }
  // 当前栏目高亮：按“当前页文件名”匹配导航项（本站为多页面站点，非页内锚点）
  (function markCurrent() {
    var page = (location.pathname.split('/').pop() || 'index.html').toLowerCase();
    if (!page) page = 'index.html';
    $$('#menu a').forEach(function (a) {
      var href = (a.getAttribute('href') || '').split('#')[0].toLowerCase();
      a.classList.toggle('active', href === page);
    });
  })();
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();
  if (toggle && menu) {
    toggle.addEventListener('click', function () { menu.classList.toggle('open'); });
    $$('#menu a').forEach(function (a) {
      a.addEventListener('click', function () { menu.classList.remove('open'); });
    });
  }

  /* ---------- 3. 滚动显现 ---------- */
  var io = ('IntersectionObserver' in window)
    ? new IntersectionObserver(function (es) {
        es.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); } });
      }, { threshold: 0.12 }) : null;
  $$('.reveal').forEach(function (el) { io ? io.observe(el) : el.classList.add('in'); });

  /* ---------- 4. 数字滚动计数 ---------- */
  var statIO = ('IntersectionObserver' in window) ? new IntersectionObserver(function (es) {
    es.forEach(function (en) {
      if (!en.isIntersecting) return;
      var el = en.target, target = parseFloat(el.dataset.count),
        suffix = el.dataset.suffix || '', dur = 1500, t0 = performance.now();
      (function tick(t) {
        var p = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - p, 3);
        el.textContent = (target * e).toFixed(target % 1 ? 1 : 0) + suffix;
        if (p < 1) requestAnimationFrame(tick);
      })(t0);
      statIO.unobserve(el);
    });
  }, { threshold: .5 }) : null;
  $$('[data-count]').forEach(function (el) { statIO ? statIO.observe(el) : (el.textContent = el.dataset.count); });

  /* ---------- 5. 灯箱画廊 ---------- */
  var lb = $('#lightbox'), lbImg = $('#lbImg'), lbCap = $('#lbCap');
  if (lb) {
    var items = $$('[data-lightbox]');
    var idx = 0;
    function show(i) {
      idx = (i + items.length) % items.length;
      var it = items[idx];
      lbImg.src = it.getAttribute('data-lightbox');
      lbCap.textContent = it.getAttribute('data-cap') || '';
    }
    items.forEach(function (it, i) { it.addEventListener('click', function () { show(i); lb.classList.add('show'); }); });
    $('#lbClose').addEventListener('click', function () { lb.classList.remove('show'); });
    $('#lbPrev').addEventListener('click', function (e) { e.stopPropagation(); show(idx - 1); });
    $('#lbNext').addEventListener('click', function (e) { e.stopPropagation(); show(idx + 1); });
    lb.addEventListener('click', function (e) { if (e.target === lb) lb.classList.remove('show'); });
    document.addEventListener('keydown', function (e) {
      if (!lb.classList.contains('show')) return;
      if (e.key === 'Escape') lb.classList.remove('show');
      if (e.key === 'ArrowLeft') show(idx - 1);
      if (e.key === 'ArrowRight') show(idx + 1);
    });
  }

  /* ---------- 6. 配乐：点灯后淡入，可手动开关 ---------- */
  var bgm = $('#bgm'), bgmBtn = $('#bgmBtn');
  var musicOn = false;
  function tryStartMusic() {
    if (!bgm || musicOn) return;
    bgm.volume = 0;
    var p = bgm.play();
    if (p && p.then) p.then(function () {
      musicOn = true; updateBgmBtn();
      var v = 0; var tm = setInterval(function () {
        v += .04; bgm.volume = Math.min(.55, v); if (v >= .55) clearInterval(tm);
      }, 120);
    })['catch'](function () { /* 浏览器自动播放限制，等用户点按钮 */ });
  }
  function updateBgmBtn() { if (bgmBtn) bgmBtn.textContent = musicOn ? '◼ 暂停配乐' : '▶ 奏起配乐'; }
  if (bgmBtn) bgmBtn.addEventListener('click', function () {
    if (!bgm) return;
    if (musicOn) { bgm.pause(); musicOn = false; }
    else { bgm.volume = .55; bgm.play(); musicOn = true; }
    updateBgmBtn();
  });
  // 任意首次点击也尝试启动（满足自动播放策略）
  document.addEventListener('click', function once() {
    tryStartMusic();
    document.removeEventListener('click', once);
  });

  /* ---------- 7. 通用表单校验（联系/预约）---------- */
  $$('form[data-validate]').forEach(function (form) {
    function mark(input, msg) {
      var box = input.closest('.f-item') || input.parentElement;
      var err = box.querySelector('.err');
      box.classList.toggle('invalid', !!msg);
      if (err) err.textContent = msg || '';
      return !msg;
    }
    function valid(input) {
      var v = (input.value || '').trim(), label = input.dataset.label || '该项';
      if (input.required && !v) return mark(input, label + '不能为空');
      if (input.type === 'email' && v && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v))
        return mark(input, '邮箱格式不正确');
      if (input.type === 'tel' && v && !/^1[3-9]\d{9}$/.test(v.replace(/[-\s]/g, '')))
        return mark(input, '请输入 11 位手机号');
      if (input.dataset.min && v.length < +input.dataset.min)
        return mark(input, label + '至少 ' + input.dataset.min + ' 个字');
      return mark(input, '');
    }
    $$('input,select,textarea', form).forEach(function (i) {
      i.addEventListener('blur', function () { valid(i); });
      i.addEventListener('input', function () { if (i.closest('.f-item').classList.contains('invalid')) valid(i); });
    });
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var ok = true;
      $$('input,select,textarea', form).forEach(function (i) { if (i.required || i.value) if (!valid(i)) ok = false; }
      );
      // 必选协议
      var agree = $('#agree', form);
      if (agree && !agree.checked) { ok = false; alert('请先阅读并勾选同意体验须知'); }
      if (!ok) return;
      var done = form.querySelector('.form-ok');
      if (done) {
        var name = ($('#fName', form) || {}).value || '朋友';
        done.textContent = '灯已点上，' + name + '！您的信息已记下（本地演示，未上传服务器）。';
        done.style.display = 'block';
      }
      form.reset();
      $$('.err', form).forEach(function (x) { x.textContent = ''; });
      $$('.f-item', form).forEach(function (x) { x.classList.remove('invalid'); });
    });
  });

  /* ---------- 8. 回到顶部 ---------- */
  var toTop = $('#toTop');
  if (toTop) toTop.addEventListener('click', function () {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  /* ---------- 9. 年份 ---------- */
  $$('[data-year]').forEach(function (el) { el.textContent = new Date().getFullYear(); });
})();
