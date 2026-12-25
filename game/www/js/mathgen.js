/* mathgen.js —— 数学之门 · 口算森林：按关卡程序化出题
   优点：题源近乎无限、难度严格递进、APK 不必背大量数据；同关同题便于刷星 */
(function (global) {
  'use strict';

  var CN = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
  function cn(n) {
    if (n < 10) return CN[n];
    var t = Math.floor(n / 10), o = n % 10;
    return (t === 1 ? '' : CN[t]) + '十' + (o ? CN[o] : '');
  }
  function rngFor(key) { return U.seededRng(U.hashSeed('math-' + key)); }
  function ri(rnd, a, b) { return a + Math.floor(rnd() * (b - a + 1)); }

  /* 由正确答案生成 4 个数字选项（首项即答案，normalize 会再打乱） */
  function numOpts(rnd, ans, spread) {
    var seenMap = { }, out = [ans];
    var tries = 0;
    while (out.length < 4 && tries++ < 60) {
      var d = ans + (rnd() < .5 ? -1 : 1) * ri(rnd, 1, spread);
      if (d >= 0 && d !== ans && !seenMap[d]) { seenMap[d] = 1; out.push(d); }
    }
    var pad = 1;
    while (out.length < 4) { var x = ans + (out.length + pad++); if (!seenMap[x]) { seenMap[x] = 1; out.push(x); } }
    return { o: out.map(String), a: 0 };
  }

  /* ---------- 基础生成器 ---------- */
  function addQ(rnd, max) {                     // 输入型加法
    var a = ri(rnd, 1, max - 1), b = ri(rnd, 1, max - a);
    return { t: 'i', q: a + ' + ' + b + ' = ?', a: String(a + b), e: a + ' + ' + b + ' ＝ ' + (a + b) };
  }
  function subQ(rnd, max) {
    var a = ri(rnd, 3, max), b = ri(rnd, 1, a - 1);
    return { t: 'i', q: a + ' − ' + b + ' = ?', a: String(a - b), e: a + ' − ' + b + ' ＝ ' + (a - b) };
  }
  function calcChoice(rnd, text, ans, spread) {
    var c = numOpts(rnd, ans, spread || Math.max(2, Math.round(ans * .12) + 1));
    return { t: 'c', q: text + ' = ?', o: c.o, a: c.a, e: text + ' ＝ ' + ans };
  }
  function mulQ(rnd) {
    var a = ri(rnd, 2, 9), b = ri(rnd, 2, 9);
    return calcChoice(rnd, a + ' × ' + b, a * b, 4);
  }
  function kuJueQ(rnd) {                        // 乘法口诀填空
    var s = ri(rnd, 2, 9), b = ri(rnd, s, 9), p = s * b;
    var tail = function (n) { return n < 10 ? '得' + cn(n) : cn(n); };
    var opts = [tail(p), tail(p + 1), tail(p - 1), tail(p + 2)];
    return { t: 'c', q: '把口诀补充完整：' + cn(s) + cn(b) + '（　？）', v: '🧮', o: opts, a: 0, e: cn(s) + cn(b) + tail(p) + '，也就是 ' + s + '×' + b + '＝' + p };
  }
  function divQ(rnd) {
    var b = ri(rnd, 2, 9), q = ri(rnd, 2, 9), a = b * q;
    if (rnd() < .5) return calcChoice(rnd, a + ' ÷ ' + b, q, 3);
    return { t: 'i', q: a + ' ÷ ' + b + ' = ?', a: String(q), e: b + ' × ' + q + ' ＝ ' + a + '，所以 ' + a + ' ÷ ' + b + ' ＝ ' + q };
  }
  function seqQ(rnd) {                          // 找规律
    var step = ri(rnd, 2, 9), start = ri(rnd, 1, 10);
    if (rnd() < .7) {
      var arr = [start, start + step, start + 2 * step, start + 3 * step], next = start + 4 * step;
      var c = numOpts(rnd, next, Math.max(2, step));
      return { t: 'c', q: '找规律，（　）里填几？', v: arr.join('   ') + '   (  ?  )', o: c.o, a: c.a, e: '每次加 ' + step + '，所以填 ' + next };
    }
    var s = ri(rnd, 1, 4), a2 = [s, s * 2, s * 4, s * 8], n2 = s * 16;
    var c2 = numOpts(rnd, n2, Math.max(3, Math.round(n2 * .3)));
    return { t: 'c', q: '找规律，（　）里填几？', v: a2.join('   ') + '   (  ?  )', o: c2.o, a: c2.a, e: '每次乘 2，所以填 ' + n2 };
  }
  var SHAPES = [
    { q: '三角形有几条边？', a: '3', e: '三角形有 3 条边、3 个角。', v: '△' },
    { q: '正方形有几个角？', a: '4', e: '正方形有 4 个直角、4 条一样长的边。', v: '□' },
    { q: '五角星有几个尖角？', a: '5', e: '五角星有 5 个尖角。', v: '★' },
    { q: '六边形有几条边？', a: '6', e: '六边形有 6 条边，蜂巢的格子就是六边形。', v: '⬡' },
    { q: '正方体有几个面？', a: '6', e: '正方体有 6 个完全一样的面。', v: '🧊' },
    { q: '一副七巧板有几块？', a: '7', e: '七巧板一共 7 块。', v: '🀫' },
    { q: '一个圆柱有几个面？', a: '3', e: '上下 2 个圆面，加 1 个弯曲的侧面。', v: '🥫' }
  ];
  function shapeQ(rnd) {
    var s = SHAPES[ri(rnd, 0, SHAPES.length - 1)];
    return { t: 'i', q: s.q, a: s.a, e: s.e, v: s.v };
  }
  function perimeterQ(rnd) {
    var a = ri(rnd, 3, 9), b = ri(rnd, 2, 8);
    return { t: 'i', q: '长方形长 ' + a + ' 厘米、宽 ' + b + ' 厘米，周长是多少厘米？', v: '▭', a: String((a + b) * 2), e: '(' + a + ' + ' + b + ') × 2 ＝ ' + (a + b) * 2 + ' 厘米' };
  }
  function moneyQ(rnd) {
    var m = rnd();
    if (m < .35) {
      var y = ri(rnd, 1, 8), j = ri(rnd, 1, 9);
      return { t: 'i', q: y + ' 元 ' + j + ' 角 ＝ ？角', v: '💰', a: String(y * 10 + j), e: '1 元＝10 角，' + y + ' 元是 ' + y * 10 + ' 角，再加 ' + j + ' 角。' };
    }
    if (m < .7) {
      var p = ri(rnd, 3, 9), pay = p + ri(rnd, 1, 6);
      return { t: 'i', q: '一支铅笔 ' + p + ' 角，付给售货员 ' + pay + ' 角，应找回多少角？', v: '✏️', a: String(pay - p), e: pay + ' − ' + p + ' ＝ ' + (pay - p) + ' 角' };
    }
    var c = numOpts(rnd, 10, 5);
    return { t: 'c', q: '1 元等于多少角？', v: '🪙', o: c.o, a: c.a, e: '1 元＝10 角＝100 分' };
  }
  var TIME = [
    { q: '1 小时有多少分钟？', a: '60', e: '1 小时＝60 分钟。', v: '⏰' },
    { q: '1 分钟有多少秒？', a: '60', e: '1 分钟＝60 秒。', v: '⌛' },
    { q: '一天有多少小时？', a: '24', e: '一天有 24 小时。', v: '🌗' },
    { q: '一年有多少个月？', a: '12', e: '一年有 12 个月。', v: '📅' },
    { q: '一个星期有几天？', a: '7', e: '从星期一到星期日共 7 天。', v: '🗓️' },
    { q: '闰年的 2 月有多少天？', a: '29', e: '平年 2 月 28 天，闰年 2 月 29 天。', v: '📆' },
    { q: '钟面上时针从 12 走到 3，走了几小时？', a: '3', e: '时针走一大格是 1 小时，走了 3 大格。', v: '🕒' }
  ];
  function timeQ(rnd) {
    var t = TIME[ri(rnd, 0, TIME.length - 1)];
    return { t: 'i', q: t.q, a: t.a, e: t.e, v: t.v };
  }
  function wordQ(rnd) {
    var k = ri(rnd, 0, 3), F = ['🍎', '⭐', '🐤', '🍓', '⚽', '🐞'];
    if (k === 0) {
      var a = ri(rnd, 3, 8), b = ri(rnd, 2, 6), f = F[ri(rnd, 0, F.length - 1)];
      var row = function (n) { var s = ''; for (var i = 0; i < n; i++) s += f; return s; };
      return { t: 'i', q: '左边有 ' + a + ' 个，右边有 ' + b + ' 个，一共有多少个？', v: row(a) + '  ＋  ' + row(b), a: String(a + b), e: a + ' ＋ ' + b + ' ＝ ' + (a + b) };
    }
    if (k === 1) {
      var g = ri(rnd, 2, 6), e = ri(rnd, 2, 9);
      return { t: 'i', q: '每组有 ' + e + ' 人，' + g + ' 组一共有多少人？', v: '👦👧', a: String(g * e), e: g + ' × ' + e + ' ＝ ' + (g * e) };
    }
    if (k === 2) {
      var t = ri(rnd, 15, 45), u = ri(rnd, 3, 9);
      return { t: 'i', q: '停车场有 ' + t + ' 辆车，开走了 ' + u + ' 辆，还剩多少辆？', v: '🚗', a: String(t - u), e: t + ' − ' + u + ' ＝ ' + (t - u) };
    }
    var n = ri(rnd, 3, 8), pk = ri(rnd, 2, 5);
    return { t: 'i', q: '每 ' + pk + ' 块糖装一袋，' + n * pk + ' 块糖能装几袋？', v: '🍬', a: String(n), e: n * pk + ' ÷ ' + pk + ' ＝ ' + n };
  }
  function mixQ(rnd) {                          // 混合运算（第二关式）
    var a = ri(rnd, 2, 9), b = ri(rnd, 2, 9), c = ri(rnd, 1, 9);
    if (rnd() < .5) return calcChoice(rnd, a + ' × ' + b + ' + ' + c, a * b + c, 5);
    return calcChoice(rnd, a + ' × ' + b + ' − ' + c, a * b - c, 5);
  }

  var GEN = {
    1: function (rnd) {
      if (rnd() < .65) return addQ(rnd, 10);
      var a = ri(rnd, 1, 9), b = ri(rnd, 1, 10 - a);
      return calcChoice(rnd, a + ' + ' + b, a + b, 3);
    },
    2: function (rnd) {
      if (rnd() < .65) return subQ(rnd, 10);
      var a = ri(rnd, 4, 10), b = ri(rnd, 1, a - 1);
      return calcChoice(rnd, a + ' − ' + b, a - b, 3);
    },
    3: function (rnd) {
      var m = rnd();
      if (m < .4) return addQ(rnd, 20);
      if (m < .75) return subQ(rnd, 20);
      var a = ri(rnd, 8, 15), b = ri(rnd, 3, 9);
      return calcChoice(rnd, a + ' + ' + b, a + b, 4);
    },
    4: null,
    5: function (rnd) { return rnd() < .45 ? kuJueQ(rnd) : mulQ(rnd); },
    6: function (rnd) { return rnd() < .35 ? mulQ(rnd) : divQ(rnd); },
    7: function (rnd) {
      var a = ri(rnd, 20, 70), b = ri(rnd, 10, 28);
      return rnd() < .5 ? calcChoice(rnd, a + ' + ' + b, a + b, 6) : calcChoice(rnd, (a + b) + ' − ' + b, a, 6);
    },
    8: function (rnd) { return rnd() < .5 ? seqQ(rnd) : (rnd() < .5 ? divQ(rnd) : mulQ(rnd)); },
    9: function (rnd) { return moneyQ(rnd); },
    10: function (rnd) { return rnd() < .6 ? shapeQ(rnd) : perimeterQ(rnd); },
    11: function (rnd) { return rnd() < .6 ? timeQ(rnd) : wordQ(rnd); },
    12: function (rnd) { var m = rnd(); return m < .4 ? wordQ(rnd) : (m < .7 ? mixQ(rnd) : moneyQ(rnd)); }
  };
  /* BOSS 关来源：第 4/8/12 关综合前序关卡 */
  var SRC = { 4: [1, 2, 3], 8: [5, 6, 7], 12: [9, 10, 11] };

  var MathGen = {
    level: function (n, salt) {
      var rnd = rngFor(n + '|' + (salt || 0)), gen = GEN[n] || GEN[3];
      var out = [], guard = 0;
      while (out.length < 10 && guard++ < 300) {
        var q = gen(rnd);
        if (q && q.q && !dup(out, q.q)) out.push(q);
      }
      return out;
    },
    pool: function (srcLevels) {
      var rnd = rngFor('pool-' + (srcLevels || []).join('-')), out = [];
      (srcLevels || []).forEach(function (s) {
        var gen = GEN[s] || GEN[1];
        for (var i = 0; i < 9; i++) { var q = gen(rnd); if (q && q.q && !dup(out, q.q)) out.push(q); }
      });
      return out;
    }
  };
  function dup(arr, q) { for (var i = 0; i < arr.length; i++) if (arr[i].q === q) return true; return false; }

  global.MathGen = MathGen;
})(window);
