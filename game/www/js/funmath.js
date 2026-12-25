/* funmath.js —— 数学·趣味模块（FRD §3.2 的 13 类题型）
   自动出题为主，保证答案 100% 正确；按年级解锁类型，难度只在同年级内调节（不超纲）。
   输出统一题面对象（字段说明见 battle.js 顶部）。
*/
(function (global) {
  'use strict';

  var R = function (a, b) { return a + Math.floor(Math.random() * (b - a + 1)); };
  var pick = function (a) { return a[Math.floor(Math.random() * a.length)]; };
  var shuffle = function (a) { return global.U ? U.shuffle(a) : a.slice().sort(function () { return Math.random() - 0.5; }); };

  var NAME = {
    pattern: '找规律填数', swap: '等量代换', reason: '简单推理', move: '移多补少', queue: '排队问题',
    age: '年龄问题', plant: '植树问题', quick: '巧算', shape: '数图形', match: '火柴棒',
    chicken: '鸡兔同笼', sudoku: '简单数独', logic: '逻辑思考'
  };

  /* 统一构造 */
  /** 统一整理选项：去重、补到 4 个互不相同、回写正确项下标 */
  function normOpts(opts, ans) {
    var right = String(opts[ans] == null ? '' : opts[ans]);
    if (!right.length) return null;
    var seen = {}, clean = [];
    opts.forEach(function (o) { var k = String(o); if (k !== '' && !seen[k]) { seen[k] = 1; clean.push(k); } });
    var n = Number(right), pad = 1;
    while (clean.length < 4 && pad < 60) {
      var c = isFinite(n) ? String(n + (pad % 2 ? pad : -pad)) : null;
      if (c !== null && !seen[c] && (n < 2 || Number(c) > 0)) { seen[c] = 1; clean.push(c); }
      pad++;
    }
    if (clean.length < 4) return null;
    clean = shuffle(clean).slice(0, 4);
    return { opts: clean, ans: clean.indexOf(right) };
  }

  function Q(ty, stem, opts, ans, g, d, why, extra) {
    var no = normOpts(opts, ans);
    if (!no) return null;
    opts = no.opts; ans = no.ans;
    var q = {
      subj: 'math', mod: 'fun', ty: ty, skill: 'W', g: g, d: d || 2,
      k: 'c', stem: stem, opts: opts, ans: ans,
      ansText: String(opts[ans]), hint: '仔细看看条件，一步一步数～', why: why || '',
      kp: NAME[ty] || '趣味数学'
    };
    if (extra) for (var x in extra) q[x] = extra[x];
    q.id = 'fun-' + ty + '-' + stem.replace(/\s/g, '');
    return q;
  }

  /* ---------- 1 找规律填数 ---------- */
  function genPattern(g, d) {
    var kind = d === 1 ? R(0, 1) : (d === 2 ? R(0, 3) : R(1, 5));
    var seq = [], i, a = R(1, 5), step = R(1, d === 1 ? 4 : 7), ans = 0, why = '';
    if (kind === 0) { for (i = 0; i < 4; i++) seq.push(a + i * step); ans = a + 4 * step; why = '每次加 ' + step + '。'; }
    else if (kind === 1) { var s2 = R(2, 3); seq = [a]; for (i = 1; i < 4; i++) seq.push(seq[i - 1] * s2); ans = seq[3] * s2; why = '每次乘 ' + s2 + '。'; }
    else if (kind === 2) { step = R(1, 4); var st = []; for (i = 0; i < 4; i++) st.push(a + i * step); seq = []; for (i = 0; i < 4; i++) { seq.push(st[i]); if (i < 3) seq.push(st[i] + 10); } ans = st[3] + 10 + 10; why = '两个规律穿插：一个每次加 ' + step + '，一个每次加 10。'; }
    else if (kind === 3) { var diff = step; for (i = 0; i < 4; i++) { seq.push(a); a += diff; diff++; } ans = a; why = '增加的数本身每次多 1。'; }
    else if (kind === 4) { seq = [1, 1]; for (i = 2; i < 5; i++) seq.push(seq[i - 1] + seq[i - 2]); ans = seq[3] + seq[4]; why = '从第三个数起，每个数等于前两个数相加。'; }
    else { a = R(2, 6); seq = [a * a]; for (i = 1; i < 4; i++) seq.push((a + i) * (a + i)); ans = (a + 4) * (a + 4); why = '依次是 ' + a + '²、' + (a + 1) + '²、' + (a + 2) + '²、' + (a + 3) + '²。'; }
    var opts = [ans];
    while (opts.length < 4) { var w = ans + R(-9, 9) + (opts.length ? 0 : 0); if (w !== ans && opts.indexOf(w) < 0 && w >= 0) opts.push(w); if (opts.length < 4 && Math.random() < 0.3) opts.push(ans + R(1, 3) * step); }
    opts = shuffle(opts.slice(0, 4));
    return Q('pattern', '找规律填数：' + seq.join('、') + '、（　）', opts.map(String), opts.indexOf(ans), g, d, why,
      { hint: '先算一算相邻两个数相差多少。' });
  }

  /* ---------- 2 等量代换 ---------- */
  var FRUIT = ['🍎', '🍐', '🍊', '🍇', '🍉', '🍓', '🥕', '🌽'];
  function genSwap(g, d) {
    var f = shuffle(FRUIT).slice(0, d === 3 ? 3 : 2);
    var v1 = R(2, 4), v2 = R(2, d === 1 ? 4 : 6), val = v1 * v2;
    var s1 = '1 个' + f[0] + ' = ' + v1 + ' 个' + f[1];
    var s2 = v2 > 1 ? (v2 + ' 个' + f[1] + ' = ' + val + ' 个🍬 糖') : (f[1] + ' = ' + v1 + ' 个🍬 糖');
    var ans = v1 * v2;
    var opts = [ans];
    while (opts.length < 4) { var w = ans + R(-6, 8); if (w > 0 && w !== ans && opts.indexOf(w) < 0) opts.push(w); }
    if (d === 1) { ans = v1 * 2; opts = [ans]; while (opts.length < 4) { var w2 = ans + R(-4, 5); if (w2 > 0 && w2 !== ans && opts.indexOf(w2) < 0) opts.push(w2); } }
    var stem = d === 1
      ? s1 + '，那么 2 个' + f[0] + ' = 几个' + f[1] + '？'
      : s1 + '，1 个' + f[1] + ' = 3 个🍬，那么 1 个' + f[0] + ' = 几个🍬？';
    ans = d === 1 ? v1 * 2 : v1 * 3;
    opts = [ans];
    while (opts.length < 4) { var w3 = ans + R(-5, 6); if (w3 > 0 && w3 !== ans && opts.indexOf(w3) < 0) opts.push(w3); }
    opts = shuffle(opts.slice(0, 4));
    return Q('swap', stem, opts.map(String), opts.indexOf(ans), g, d,
      d === 1 ? '把' + f[0] + '换成' + v1 + '个' + f[1] + '，2 个就是 ' + ans + ' 个。'
        : '1 个' + f[0] + ' = ' + v1 + ' 个' + f[1] + '，每个' + f[1] + ' = 3 个🍬，所以是 ' + ans + ' 个🍬。',
      { hint: '先想一想：一个' + f[0] + '能换成几个' + f[1] + '。' });
  }

  /* ---------- 3 简单推理 / 13 逻辑思考 ---------- */
  var NAMES = ['小明', '小红', '小刚', '小丽', '小强'];
  var ACTS = ['跑步', '跳绳', '踢毽子', '拍球', '跳远'];
  function genReason(g, d) {
    var n = d === 1 ? 2 : (d === 2 ? 3 : 3);
    var people = NAMES.slice(0, n), acts = shuffle(ACTS).slice(0, n);
    var map = {}; people.forEach(function (p, i) { map[p] = acts[i]; });
    /* 生成条件（均为真），再问第三人做什么 */
    var lines = [];
    lines.push(people[0] + '不是' + map[people[0]] === false ? '' : (people[0] + '喜欢的是' + map[people[0]] + '。'));
    lines[0] = people[0] + '不是' + (n === 2 ? map[people[1]] : pick(acts.filter(function (a) { return a !== map[people[0]]; })));
    if (n === 3) lines.push(people[1] + '不是' + map[people[1]]);
    lines.push('已知：' + people[people.length - 1] + '喜欢' + map[people[people.length - 1]] + '。');
    var ask = n === 2 ? people[1] : people[1];
    var ans = map[ask];
    var opts = shuffle([ans].concat(acts.filter(function (a) { return a !== ans; }).slice(0, 3)));
    var why = '把不可能的划掉：' + people[0] + '不是' + lines[0].replace(people[0] + '不是', '') + '，最后一位喜欢' + map[people[people.length - 1]] + '，所以' + ask + '喜欢' + ans + '。';
    return Q('reason', '三个同学分别喜欢' + acts.join('、') + '。\n' + lines.filter(Boolean).join('\n') + '\n' + ask + '喜欢什么？',
      opts, opts.indexOf(ans), g, d, why, { hint: '可以用“不是……就是……”把选项一个个划掉。' });
  }
  function genLogic(g, d) {
    var objs = ['红', '黄', '蓝'].slice(0, d === 1 ? 2 : 3);
    var box = shuffle(objs);
    var clue = [box[0] + '球在' + NAMES[0] + '手里', box[1] + '球不在' + NAMES[1] + '手里'];
    if (box.length === 3) clue.push(box[2] + '球在' + NAMES[2] + '手里');
    var who = NAMES[1], ans = '';
    var held = {}; held[NAMES[0]] = box[0]; if (box.length === 3) held[NAMES[2]] = box[2];
    var rest = box.filter(function (b) { return Object.keys(held).every(function (k) { return held[k] !== b; }); });
    ans = rest[0];
    var opts = shuffle(objs.slice());
    while (opts.length < 3) opts.push(pick(objs));
    return Q('logic', '三个小朋友各拿一个球。' + clue.join('；') + '。' + who + '拿的是什么颜色的球？',
      opts.slice(0, 3), opts.indexOf(ans), g, d,
      '每个人手里的球都不同，排除掉别人的，剩下' + ans + '色。', { hint: '先把已经确定的写下来，再排剩下的。' });
  }

  /* ---------- 4 移多补少 ---------- */
  function genMove(g, d) {
    var a = R(6, 14), b = R(1, a - 2);
    if (d === 1) { var tot = a + b; var avg = Math.round(tot / 2); a = avg + R(1, 3); b = tot - a; }
    var diff = a - b, ans = Math.ceil(diff / 2);
    var stem = d === 3
      ? '哥哥有 ' + a + ' 张卡片，弟弟有 ' + b + ' 张。哥哥给弟弟几张，两人就一样多？'
      : '小红有 ' + a + ' 块糖，小兰有 ' + b + ' 块。小红给小兰几块，两人一样多？';
    var opts = [ans];
    while (opts.length < 4) { var w = ans + R(-3, 4); if (w > 0 && w !== ans && opts.indexOf(w) < 0) opts.push(w); }
    opts.push(diff); if (opts.indexOf(ans) === 0 && opts.length > 4) opts = shuffle(opts.slice(0, 4));
    opts = shuffle(opts.slice(0, 4));
    return Q('move', stem, opts.map(String), opts.indexOf(ans), g, d,
      '相差 ' + diff + ' 个，把相差的一半（' + ans + '）给出去就一样多：' + (a - ans) + ' = ' + (b + ans) + '。',
      { hint: '先算相差多少，再把相差的一半给出去。' });
  }

  /* ---------- 5 排队问题 ---------- */
  function genQueue(g, d) {
    var front = R(2, 8), back = R(2, 8), ans;
    if (d === 1) { ans = front + back + 1; return Q('queue', '小朋友排队，' + '小华' + '前面有 ' + front + ' 人，后面有 ' + back + ' 人，一共有多少人？',
      [String(ans), String(front + back), String(ans - 1), String(ans + 1)], 0, g, d,
      '前面 ' + front + ' 人 + 小华自己 1 人 + 后面 ' + back + ' 人 = ' + ans + ' 人。', { hint: '别忘了把小华自己也算进去。' }); }
    if (d === 2) {
      var pos = R(3, 9), tot = pos + R(2, 8);
      ans = tot - pos + 1;
      var opts = shuffle([ans, tot - pos, ans + 1, ans - 1].map(function (n) { return n > 0 ? String(n) : String(n + 2); }));
      return Q('queue', '一排同学共 ' + tot + ' 人，小丽从前往后数排第 ' + pos + '，她从后往前数排第几？',
        opts, opts.indexOf(String(ans)), g, d, '总人数 - 前面的位置 + 1 = ' + tot + ' - ' + pos + ' + 1 = ' + ans + '。',
        { hint: '画一画队伍，从后面数起。' });
    }
    var a = R(2, 6), b = a + R(2, 6), tot2 = b + R(2, 8);
    ans = b - a - 1;
    var o = shuffle([String(ans), String(b - a), String(ans + 1), String(tot2 - a)]);
    return Q('queue', '排队时小明排第 ' + a + '，小刚排第 ' + b + '（都从前往后数），他们中间有几人？',
      o, o.indexOf(String(ans)), g, d, '中间人数 = ' + b + ' - ' + a + ' - 1 = ' + ans + '（减去他们自己）。',
      { hint: '“中间”不包括小明和小刚本人。' });
  }

  /* ---------- 6 年龄问题 ---------- */
  function genAge(g, d) {
    var kid = R(4, 10), gap = kid + R(14, 22);
    if (d === 1) {
      var yrs = R(2, 5), ans = kid + yrs;
      var opts = shuffle([String(ans), String(kid + yrs + 1), String(ans - 1), String(kid + yrs * 2)]);
      return Q('age', '今年小军 ' + kid + ' 岁，' + yrs + ' 年后他几岁？', opts, opts.indexOf(String(ans)), g, d,
        kid + ' + ' + yrs + ' = ' + ans + ' 岁。', { hint: '每过一年，两个人都长大一岁。' });
    }
    var times = R(2, 3), after = R(2, 6);
    var momNow = kid + gap;
    if ((momNow + after) % (kid + after) !== 0) { after = R(1, 8); }
    var tryAfter = 1, found = -1;
    for (tryAfter = 1; tryAfter < 30; tryAfter++) {
      if ((momNow + tryAfter) % (kid + tryAfter) === 0) { found = tryAfter; times = (momNow + tryAfter) / (kid + tryAfter); break; }
    }
    if (found < 0) return genAge(g, 1);
    var opts = shuffle([String(found), String(found + 1), String(found + 2), String(Math.max(1, found - 2))]);
    return Q('age', '妈妈今年 ' + momNow + ' 岁，小明今年 ' + kid + ' 岁。几年后妈妈的年龄是小明的 ' + times + ' 倍？',
      opts, opts.indexOf(String(found)), g, d,
      momNow + ' + ' + found + ' = ' + (momNow + found) + '，' + kid + ' + ' + found + ' = ' + (kid + found) + '，正好 ' + times + ' 倍。',
      { hint: '两个人的年龄差永远不变，试几年算几年。' });
  }

  /* ---------- 7 植树问题 ---------- */
  function genPlant(g, d) {
    var len = R(4, 12) * (d === 1 ? 3 : 5), gap = pick(d === 1 ? [2, 3] : [4, 5, 6]), ans, why;
    if (d === 1) { ans = len / gap + 1; why = '两端都栽：棵数 = 段数 + 1 = ' + (len / gap) + ' + 1。'; }
    else if (d === 2) { ans = len / gap; why = '一端栽一端不栽：棵数 = 段数 = ' + (len / gap) + '。'; }
    else { ans = len / gap - 1; why = '两端都不栽：棵数 = 段数 - 1 = ' + (len / gap) + ' - 1。'; }
    if (Math.floor(ans) !== ans) return genPlant(g, d);
    var opts = shuffle([String(ans), String(ans + 1), String(ans - 1 > 0 ? ans - 1 : ans + 2), String(ans + 2)]);
    var tip = d === 1 ? '两端都栽' : (d === 2 ? '只在一端栽' : '两端都不栽');
    return Q('plant', '一条 ' + len + ' 米长的小路，每隔 ' + gap + ' 米栽一棵树，' + tip + '，一共要栽几棵？',
      opts, opts.indexOf(String(ans)), g, d,
      '先算段数：' + len + ' ÷ ' + gap + ' = ' + (len / gap) + ' 段；' + why, { hint: '先算有几段，再想棵数和段数的关系。' });
  }

  /* ---------- 8 巧算 ---------- */
  function genQuick(g, d) {
    var a, b, c, ans, opts, stem, why;
    if (d === 1) { a = R(6, 9); b = pick([4, 5, 6, 7, 8]); c = R(10, 40); ans = a + b + c; stem = c + ' + ' + a + ' + ' + b + ' = ？'; why = '先把 ' + a + ' + ' + b + ' 凑成 10 再加，快多了。'; }
    else if (d === 2) { a = pick([2, 4, 6, 8]); b = pick([5, 15, 25, 35]); var m = R(2, 9); ans = a * m + b * m; why = '用乘法分配律：(' + a + ' + ' + b + ') × ' + m + ' = ' + (a + b) + ' × ' + m + '。'; stem = a + ' × ' + m + ' + ' + b + ' × ' + m + ' = ？'; }
    else { var p = pick([25, 50, 125]), q = pick([4, 8]), r = R(2, 9); ans = p * q * r; why = '先算 ' + p + ' × ' + q + ' = ' + (p * q) + '，再乘 ' + r + '。'; stem = p + ' × ' + r + ' × ' + q + ' = ？'; }
    opts = [ans];
    while (opts.length < 4) { var w = ans + R(-9, 12); if (w > 0 && w !== ans && opts.indexOf(w) < 0) opts.push(w); }
    opts = shuffle(opts.slice(0, 4));
    return Q('quick', '用简便方法算：' + stem, opts.map(String), opts.indexOf(ans), g, d, why,
      { hint: '凑整（凑 10、20、100）再算更简单。' });
  }

  /* ---------- 9 数图形（SVG 内联，无外部图片） ---------- */
  var SVG = {
    dots: function (n) {
      var w = 40 + n * 40, s = '<svg viewBox="0 0 ' + w + ' 60" class="qsvg"><line x1="20" y1="34" x2="' + (w - 20) + '" y2="34" stroke="#4A3A7A" stroke-width="3"/>';
      for (var i = 0; i < n; i++) s += '<circle cx="' + (20 + i * 40) + '" cy="34" r="7" fill="#FF9F2E"/>';
      return s + '</svg>';
    },
    rays: function (n) {
      var s = '<svg viewBox="0 0 200 150" class="qsvg"><circle cx="30" cy="120" r="5" fill="#4A3A7A"/>';
      for (var i = 0; i < n; i++) {
        var ang = 90 - i * (75 / (n - 1));
        var rad = ang * Math.PI / 180;
        s += '<line x1="30" y1="120" x2="' + (30 + 150 * Math.cos(rad)).toFixed(1) + '" y2="' + (120 - 150 * Math.sin(rad)).toFixed(1) + '" stroke="#3E9BFF" stroke-width="3"/>';
      }
      return s + '</svg>';
    },
    grid: function (cols) {
      var cw = 40, ch = 40, s = '<svg viewBox="0 0 ' + (cols * cw + 20) + ' 60" class="qsvg">';
      for (var i = 0; i <= cols; i++) s += '<line x1="' + (10 + i * cw) + '" y1="10" x2="' + (10 + i * cw) + '" y2="50" stroke="#4A3A7A" stroke-width="3"/>';
      s += '<line x1="10" y1="10" x2="' + (10 + cols * cw) + '" y2="10" stroke="#4A3A7A" stroke-width="3"/>';
      s += '<line x1="10" y1="50" x2="' + (10 + cols * cw) + '" y2="50" stroke="#4A3A7A" stroke-width="3"/>';
      return s + '</svg>';
    }
  };

  function genShape(g, d) {
    var kind = d === 1 ? 0 : (d === 2 ? R(0, 1) : R(1, 2));
    var ans, stem, svg, why;
    if (kind === 0) {
      var n = d === 1 ? R(3, 4) : R(5, 6);
      ans = n * (n - 1) / 2;
      stem = '数一数：一条线段上有 ' + n + ' 个点，一共能数出多少条线段？';
      svg = SVG.dots(n);
      why = n + ' 个点两两连线，共 ' + n + '×(' + n + '-1)÷2 = ' + ans + ' 条。';
    } else if (kind === 1) {
      var m = d === 1 ? R(3, 4) : R(4, 5);
      ans = m * (m - 1) / 2;
      stem = '数一数：从一个顶点引出 ' + m + ' 条射线，一共能组成多少个角？';
      svg = SVG.rays(m);
      why = '每两条射线组成一个角，共 ' + m + '×(' + m + '-1)÷2 = ' + ans + ' 个。';
    } else {
      var c = d === 3 ? R(4, 5) : R(3, 4);
      ans = c;                              /* 1×c 方格里的正方形只有 c 个 */
      var rect = c * (c + 1) / 2;
      stem = '数一数：图中一共有多少个长方形（含正方形）？';
      svg = SVG.grid(c);
      why = '长边上有 ' + c + ' 个小格，长方形总数 = 1+' + c + ' 到 ' + c + ' 的累加 = ' + rect + ' 个。';
      ans = rect;
    }
    var opts = shuffle([String(ans), String(ans + 1), String(ans - 1 > 0 ? ans - 1 : ans + 2), String(ans + 2)]);
    return Q('shape', stem, opts, opts.indexOf(String(ans)), g, d, why,
      { svg: svg, hint: '按顺序数：先数最小的，再数由几个拼成的大图形。' });
  }

  /* ---------- 10 火柴棒（七段码 + 单根移动求解） ---------- */
  var SEG = {
    0: 'abcdef', 1: 'bc', 2: 'abdeg', 3: 'abcdg', 4: 'bcfg',
    5: 'acdfg', 6: 'acdefg', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg'
  };
  function segCount(d) { return SEG[d].length; }

  /* 找出一根移动能改变数字的所有 (原数字, 新数字) 组合 */
  var MOVE_DIGIT = (function () {
    var out = [];
    for (var a = 0; a <= 9; a++) {
      for (var b = 0; b <= 9; b++) {
        if (a === b) continue;
        var sa = SEG[a], sb = SEG[b];
        var onlyA = '', onlyB = '';
        for (var i = 0; i < sa.length; i++) if (sb.indexOf(sa[i]) < 0) onlyA += sa[i];
        for (var j = 0; j < sb.length; j++) if (sa.indexOf(sb[j]) < 0) onlyB += sb[j];
        if (onlyA.length === 1 && onlyB.length === 1) out.push([a, b]);
      }
    }
    return out;
  })();

  function digits(n) { return String(n).split('').map(Number); }

  function genMatch(g, d) {
    for (var t = 0; t < 400; t++) {
      var a = R(1, d === 1 ? 9 : 19), b = R(1, d === 1 ? 9 : 19), c = a + b;
      if (c > 99) continue;
      var eq = { a: a, op: '+', b: b, c: c };
      /* 从正确等式出发，把某个数字改成一次移动能得到的数字 → 等式变错 */
      var pool = [];
      [a, b, c].forEach(function (n, idx) {
        digits(n).forEach(function (dig, pos) {
          MOVE_DIGIT.forEach(function (mv) {
            if (mv[0] === dig) pool.push({ idx: idx, pos: pos, to: mv[1] });
          });
        });
      });
      if (!pool.length) continue;
      var mv = pick(pool);
      var orig = [a, b, c];
      var ds = digits(orig[mv.idx]).slice();
      if (ds[mv.pos] === undefined) continue;
      ds[mv.pos] = mv.to;
      var broken = ds.join('');
      if (broken.length > 2 || Number(broken) === orig[mv.idx]) continue;
      var newNum = Number(broken);
      var brokenArr = orig.slice(); brokenArr[mv.idx] = newNum;
      if (brokenArr[mv.idx] !== newNum) continue;
      /* 校验：被改后的等式必须不成立 */
      var okNow = brokenArr[0] + brokenArr[1] === brokenArr[2];
      if (okNow) continue;
      /* 答案 = 原正确等式；干扰项：其它单根移动后仍不成立的等式（保证唯一“成立”选项） */
      var goodStr = a + ' + ' + b + ' = ' + c;
      var bads = [];
      var guard = 0;
      while (bads.length < 3 && guard++ < 600) {
        var mi = pick(pool);
        var arr2 = [newNum, b, c];
        var dd = digits(arr2[mi.idx]).slice();
        if (dd[mi.pos] === undefined) continue;
        dd[mi.pos] = mi.to;
        var nn = Number(dd.join(''));
        if (nn === arr2[mi.idx] || dd.join('').length > 2) continue;
        arr2[mi.idx] = nn;
        if (arr2[0] + arr2[1] === arr2[2]) continue;             // 干扰项必须不成立
        var str = arr2[0] + ' + ' + arr2[1] + ' = ' + arr2[2];
        if (str === goodStr || bads.indexOf(str) >= 0) continue;
        bads.push(str);
      }
      if (bads.length < 3) continue;
      var opts = shuffle([goodStr].concat(bads));
      var shown = brokenArr[0] + ' + ' + brokenArr[1] + ' = ' + brokenArr[2];
      return Q('match', '下面的等式是用火柴摆的，只移动一根火柴就要让它成立。应该变成哪一个？\n' + shown,
        opts, opts.indexOf(goodStr), g, d,
        '把 ' + shown + ' 中动一根就得到 ' + goodStr + '：' + a + ' + ' + b + ' = ' + c + '。',
        { matchEq: shown, hint: '想一想哪两个数字之间只差一根火柴。' });
    }
    return genQuick(g, 1);      /* 极端情况下退化为巧算，不影响关卡题量 */
  }

  /* ---------- 11 鸡兔同笼 ---------- */
  function genChicken(g, d) {
    var chicken = R(1, d === 1 ? 6 : (d === 2 ? 10 : 14));
    var rabbit = R(1, d === 1 ? 4 : (d === 2 ? 7 : 10));
    var heads = chicken + rabbit, legs = chicken * 2 + rabbit * 4;
    if (d === 3) { var trike = R(1, 4), car = R(1, 3); heads = trike + car; legs = trike * 3 + car * 4; }
    var perBig = d === 3 ? 4 : 4, perSmall = d === 3 ? 3 : 2;
    var bigName = d === 3 ? '小汽车' : '兔', smallName = d === 3 ? '三轮车' : '鸡';
    var ans = d === 3 ? car : rabbit;
    var opts = shuffle([String(ans), String(ans + 1), String(Math.max(0, ans - 1)), String(ans + 2)]);
    var why = '假设全是' + smallName + '：脚有 ' + heads * perSmall + ' 只，比实际少 ' + (legs - heads * perSmall) +
      ' 只；每把一只' + smallName + '换成' + bigName + '多 ' + (perBig - perSmall) + ' 只脚，所以' + bigName +
      '有 ' + ((legs - heads * perSmall) / (perBig - perSmall)) + ' 只。';
    return Q('chicken', '笼子里有' + smallName + '和' + bigName + '共 ' + heads + ' 只，数脚一共 ' + legs + ' 只。' + bigName + '有几只？',
      opts, opts.indexOf(String(ans)), g, d, why, { hint: '先假设全都是' + smallName + '，看看脚少了几只。' });
  }

  /* ---------- 12 简单数独（4×4 唯一解，取一格提问） ---------- */
  function genSudoku(g, d) {
    var base = shuffle([1, 2, 3, 4]);
    var shift = function (arr, k) { var o = []; for (var i = 0; i < 4; i++) o.push(arr[(i + k) % 4]); return o; };
    var rows = [shift(base, 0), shift(base, 1), shift(base, 3), shift(base, 2)];
    /* 打乱行组（上下两行互换）仍保持 2×2 宫合法 */
    if (Math.random() < 0.5) { var t = rows[0]; rows[0] = rows[1]; rows[1] = t; }
    if (Math.random() < 0.5) { var u = rows[2]; rows[2] = rows[3]; rows[3] = u; }
    var holes = d === 1 ? 3 : (d === 2 ? 5 : 7);
    var cells = [];
    for (var r = 0; r < 4; r++) for (var c = 0; c < 4; c++) cells.push([r, c]);
    var hidden = shuffle(cells).slice(0, holes);
    var ask = hidden[0], ans = rows[ask[0]][ask[1]];
    var opts = shuffle(['1', '2', '3', '4']);
    var grid = '';
    for (var rr = 0; rr < 4; rr++) {
      var line = [];
      for (var cc = 0; cc < 4; cc++) {
        var isH = hidden.some(function (h) { return h[0] === rr && h[1] === cc; });
        line.push(isH ? (rr === ask[0] && cc === ask[1] ? '?' : '·') : rows[rr][cc]);
      }
      grid += line.join('  ') + '\n';
    }
    return Q('sudoku', '4×4 数独：每行、每列、每个 2×2 宫里的数字都不能重复。问号处是几？\n' + grid,
      opts, opts.indexOf(String(ans)), g, d,
      '第 ' + (ask[0] + 1) + ' 行已有 ' + rows[ask[0]].filter(function (v, i) { return i !== ask[1]; }).join('、') + '，缺的就是 ' + ans + '。',
      { hint: '先看问号所在的行和列缺了哪些数字。' });
  }

  /* ---------- 对外：按类型与年级出 1 题 ---------- */
  var GEN = {
    pattern: genPattern, swap: genSwap, reason: genReason, move: genMove, queue: genQueue,
    age: genAge, plant: genPlant, quick: genQuick, shape: genShape, match: genMatch,
    chicken: genChicken, sudoku: genSudoku, logic: genLogic
  };

  global.FUNMATH = {
    names: NAME,
    /** 随机选一个当前年级可用的题型出题 */
    one: function (grade, d, ty) {
      var allow = GRADE.funTypes(grade);
      var k = ty && allow.indexOf(ty) >= 0 ? ty : pick(allow);
      try { var q = GEN[k](grade, d || 2); if (q) { q.g = Math.min(q.g || grade, grade); return q; } } catch (e) { }
      return GEN.pattern(grade, 1);
    },
    cnName: function (ty) { return NAME[ty] || ty; },
    oneType: function (ty, grade, d) {
      /* 年级白名单：一年级不开等量代换/推理等，自动退回到该年级允许的题型 */
      if (!GEN[ty] || GRADE.funTypes(grade).indexOf(ty) < 0) return this.one(grade, d, ty);
      var q = GEN[ty](grade, d);
      return q || this.one(grade, d);
    },
    types: function () { return Object.keys(NAME); },
    available: function (grade) { return GRADE.funTypes(grade); }
  };
})(window);
