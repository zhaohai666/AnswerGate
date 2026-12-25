/* util.js —— 通用工具：DOM、随机数、原生桥接、提示
   零依赖、无构建，直接以 <script> 挂载到 window */
(function (global) {
  'use strict';

  var U = {};

  /* ---------- DOM ---------- */
  U.$ = function (sel, root) { return (root || document).querySelector(sel); };
  U.$$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  U.el = function (tag, cls, html) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (html != null) n.innerHTML = html;
    return n;
  };
  U.clear = function (node) { while (node && node.firstChild) node.removeChild(node.firstChild); };
  U.on = function (node, ev, fn) { if (node) node.addEventListener(ev, fn, { passive: true }); return node; };

  /* ---------- 数学/随机 ---------- */
  U.clamp = function (v, a, b) { return v < a ? a : (v > b ? b : v); };
  U.randInt = function (min, max) { return min + Math.floor(Math.random() * (max - min + 1)); };
  U.pick = function (arr, rnd) { return arr[Math.floor((rnd || Math.random)() * arr.length)]; };

  /** mulberry32：可复现伪随机（同一关卡每次题目一致，方便刷星而非背题重抽） */
  U.seededRng = function (seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), 1 | t);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  U.hashSeed = function (str) {
    var h = 2166136261 >>> 0;
    for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  };
  U.shuffle = function (arr, rnd) {
    var a = arr.slice(), r = rnd || Math.random;
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(r() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  };

  /* ---------- 原生（安卓）桥接 ---------- */
  var native = (function () {
    try { return global.GateBridge || null; } catch (e) { return null; }
  })();
  U.isAndroid = /Android/i.test(navigator.userAgent);
  U.vibrate = function (pattern) {
    var st = (Store && Store.settings) ? Store.settings() : {};
    if (!st.shake) return;
    if (native && native.vibrate) { try { native.vibrate(JSON.stringify(pattern)); return; } catch (e) {} }
    if (navigator.vibrate) { try { navigator.vibrate(pattern); } catch (e) {} }
  };
  U.keepScreenOn = function (on) {
    if (native && native.setKeepScreenOn) { try { native.setKeepScreenOn(on); } catch (e) {} }
  };
  U.toast = function (msg) {
    /* 兜底：绝不把 undefined / [object Object] 这类内部值弹给孩子看 */
    var t = (msg === null || msg === undefined) ? '' : (typeof msg === 'object' ? JSON.stringify(msg) : String(msg));
    if (/undefined|NaN|\[object /.test(t)) t = t.replace(/undefined|NaN|\[object Object\]/g, '—');
    if (!t.trim()) t = '操作完成';
    if (native && native.toast) { try { native.toast(t); return; } catch (e) {} }
    U.flashMsg(t);
  };
  /** 出错就不丢屏幕上了：写进本机日志，家长区「关于」可见，方便回报问题 */
  U.logErr = function (where, e) {
    try {
      var arr = JSON.parse(global.localStorage.getItem('answergate_errlog') || '[]');
      arr.push({ t: Date.now(), w: String(where), m: String((e && (e.message || e)) || '') .slice(0, 160) });
      global.localStorage.setItem('answergate_errlog', JSON.stringify(arr.slice(-20)));
    } catch (_) {}
  };
  U.errLog = function () { try { return JSON.parse(global.localStorage.getItem('answergate_errlog') || '[]'); } catch (e) { return []; } };
  if (typeof global.addEventListener === 'function') {   /* 纯 node/vm 环境（内容回归）没有 DOM 事件 */
    global.addEventListener('error', function (ev) { U.logErr('window', ev && (ev.message || ev.error)); });
    global.addEventListener('unhandledrejection', function (ev) { U.logErr('promise', ev && ev.reason); });
  }
  U.exitApp = function () { if (native && native.exit) { try { native.exit(); } catch (e) {} } };

  /** 屏幕内轻提示（不依赖原生） */
  U.flashMsg = function (text, ms) {
    var box = U.$('#popLayer');
    if (!box) box = document.body;
    var n = U.el('div', 'tipbox', text);
    n.style.cssText += 'position:absolute;left:12px;right:12px;bottom:70px;text-align:center;';
    box.appendChild(n);
    setTimeout(function () { if (n.parentNode) n.parentNode.removeChild(n); }, ms || 1500);
  };

  /* ---------- 浮空飘字 ---------- */
  U.pop = function (text, x, y, color) {
    var layer = U.$('#popLayer');
    if (!layer) return;
    var n = U.el('div', 'pop', text);
    if (color) n.style.color = color;
    n.style.left = (x || (layer.clientWidth / 2 - 30)) + 'px';
    n.style.top = (y || (layer.clientHeight / 2)) + 'px';
    layer.appendChild(n);
    setTimeout(function () { if (n.parentNode) n.parentNode.removeChild(n); }, 1000);
  };

  /* ---------- 背景星星 ---------- */
  U.paintStars = function (count) {
    var wrap = U.$('#bgStars');
    if (!wrap || wrap.firstChild) return;
    var frag = document.createDocumentFragment();
    for (var i = 0; i < (count || 26); i++) {
      var s = U.el('i');
      s.style.left = (Math.random() * 100).toFixed(2) + '%';
      s.style.top = (Math.random() * 72).toFixed(2) + '%';
      var sz = 2 + Math.round(Math.random() * 3);
      s.style.width = sz + 'px'; s.style.height = sz + 'px';
      s.style.animationDelay = (Math.random() * 3.4).toFixed(2) + 's';
      frag.appendChild(s);
    }
    wrap.appendChild(frag);
  };

  /* ---------- 时间格式 ---------- */
  U.fmtMin = function (m) {
    m = Math.max(0, Math.round(m));
    if (m < 60) return m + '′';
    return Math.floor(m / 60) + 'h' + (m % 60 ? (m % 60) + '′' : '');
  };
  U.today = function () {
    var d = new Date();
    return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
  };

  global.U = U;
})(window);
