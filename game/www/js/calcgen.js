/* calcgen.js —— 数学·常规计算模块（FRD §3.1）
   配置：ops 勾选运算、range 数字范围、carry/borrow 进位退位、neg 允许负数
   约束：配置只能在「年级上限」之内生效（一年级不出乘除、二年级乘除限表内），
        因此任何组合都不会超纲。除法强制整除。
*/
(function (global) {
  'use strict';

  var R = function (a, b) { return a + Math.floor(Math.random() * (b - a + 1)); };
  var pick = function (a) { return a[Math.floor(Math.random() * a.length)]; };
  var shuffle = function (a) { return global.U ? U.shuffle(a) : a.slice(); };

  var OPNAME = { add: '加法', sub: '减法', mul: '乘法', div: '除法' };
  var OPSYM = { add: '+', sub: '-', mul: '×', div: '÷' };

  /** 两数相加是否含进位 */
  function hasCarry(a, b) {
    var x = String(a), y = String(b), i = x.length - 1, j = y.length - 1, c = 0;
    while (i >= 0 || j >= 0) {
      var s = (i >= 0 ? +x[i] : 0) + (j >= 0 ? +y[j] : 0) + c;
      if (s >= 10) return true;
      c = s >= 10 ? 1 : 0; i--; j--;
    }
    return c > 0;
  }
  /** a-b 是否含退位（含连续借位，如 100-1） */
  function hasBorrow(a, b) {
    var x = String(a), y = String(b), i = x.length - 1, j = y.length - 1, br = 0, got = false;
    while (i >= 0) {
      var dv = (+x[i]) - br;
      var sv = (j >= 0 ? +y[j] : 0);
      if (dv < sv) { br = 1; got = true; } else br = 0;
      i--; j--;
    }
    return got;
  }

  function capFor(grade, cfg) {
    var g = GRADE.mathRules(grade);
    var lim = ({ '10': 10, '20': 20, '100': 100, 'table': 9 })[cfg.range] || 20;
    return { lim: Math.min(lim, g.add), g: g };
  }

  function gen(op, grade, cfg, used) {
    var g = GRADE.mathRules(grade);
    var lim = capFor(grade, cfg).lim;
    var negWanted = !!cfg.neg && g.neg;
    var a, b, ans, opsym = OPSYM[op], guard = 0;

    if (op === 'add') {
      var cap = Math.min(lim, grade === 1 ? 20 : lim);
      while (guard++ < 200) {
        a = R(1, cap); b = R(1, cap);
        if (a + b > cap) continue;
        var c = hasCarry(a, b);
        if (cfg.carry === 'on' && !c) continue;
        if (cfg.carry === 'off' && c) continue;
        ans = a + b; break;
      }
      /* 极端配置下 200 次没撞中，也要按进位/不进位要求兜底 */
      if (ans === undefined) { a = 5; b = cfg.carry === 'on' ? 5 : 3; ans = a + b; }
    } else if (op === 'sub') {
      var cap2 = Math.min(lim, grade === 1 ? 20 : lim);
      while (guard++ < 200) {
        if (negWanted && Math.random() < 0.35) { a = R(1, cap2); b = R(a + 1, cap2 + 9); }
        else { a = R(2, cap2); b = R(1, a); }
        var v = a - b;
        var bb = hasBorrow(Math.max(a, b), Math.min(a, b));
        if (cfg.borrow === 'on' && !bb) continue;
        if (cfg.borrow === 'off' && bb) continue;
        ans = v; break;
      }
      if (ans === undefined) { a = cfg.borrow === 'on' ? 12 : 15; b = cfg.borrow === 'on' ? 5 : 4; ans = a - b; }
    } else if (op === 'mul') {
      var maxF = g.tableOnly ? 9 : Math.min(99, g.mulMax);
      a = R(1, Math.min(maxF, g.tableOnly ? 9 : 99));
      b = R(1, 9);
      if (!g.tableOnly && grade >= 4) { a = R(11, Math.min(99, maxF)); b = R(2, 9); }
      ans = a * b;
    } else {
      var m1 = R(1, 9), m2 = R(1, g.tableOnly ? 9 : 9);
      var prod = m1 * m2;
      a = prod; b = m1; ans = m2;               /* a ÷ b = ans 强制整除 */
      if (pick([0, 1])) { a = prod; b = m2; ans = m1; }
    }

    var stem = a + ' ' + opsym + ' ' + b + ' = ?';
    var q = {
      subj: 'math', mod: 'calc', ty: 'calc_' + op, skill: 'W', g: grade, d: 2,
      k: 'i', stem: stem, ans: String(ans), ansText: String(ans),
      hint: op === 'div' ? '想一想：几 × ' + b + ' 等于 ' + a + '？'
        : (op === 'sub' ? '不够减时要向前一位借 1 当 10。' : (op === 'add' ? '满十向前进一。' : '口诀背一背就更熟了。')),
      why: op === 'add' ? (a + ' + ' + b + ' = ' + ans + (hasCarry(a, b) ? '（个位相加满十，进 1）' : '（没有进位）'))
        : op === 'sub' ? (a + ' - ' + b + ' = ' + ans)
          : op === 'mul' ? (a + ' × ' + b + ' = ' + ans)
            : (b + ' × ' + ans + ' = ' + a + '，所以 ' + a + ' ÷ ' + b + ' = ' + ans),
      kp: OPNAME[op]
    };
    q.id = 'calc-' + stem;
    return q;
  }

  var CalcGen = {
    ops: OPNAME,
    /** cfg: {ops:[...], range:'10'|'20'|'100'|'table', carry:'on'|'off'|'any', borrow:..., neg:bool} */
    one: function (grade, cfg) {
      cfg = cfg || {};
      var g = GRADE.mathRules(grade);
      var allow = (cfg.ops && cfg.ops.length ? cfg.ops.slice() : ['add', 'sub']);
      /* 年级上限：一年级禁乘除；二年级起才允许表内乘除 */
      if (!g.mul) allow = allow.filter(function (o) { return o === 'add' || o === 'sub'; });
      if (!allow.length) allow = ['add'];
      return gen(pick(allow), grade, cfg);
    },
    /** 该年级最多能勾哪些运算（配置界面用） */
    allowedOps: function (grade) {
      var g = GRADE.mathRules(grade);
      return g.mul ? ['add', 'sub', 'mul', 'div'] : ['add', 'sub'];
    },
    ranges: [{ v: '10', n: '10 以内' }, { v: '20', n: '20 以内' }, { v: '100', n: '100 以内' }, { v: 'table', n: '表内乘法' }],
    hasCarry: hasCarry, hasBorrow: hasBorrow, gen: gen
  };

  global.CALCGEN = CalcGen;
})(window);
