/* grade.js —— 小学 1–6 年级能力范围与「不超纲」规则（FRD §3.6）
   规则要点：
   1. 每道题带 g（起始年级）标签，出题只取 g ≤ 当前年级；
   2. 允许家长开启「复习低年级」向下取材，但任何难度档都禁止向上抽高年级题；
   3. 难度只在同年级内调节（干扰项相似度、语境长度、运算步数），不靠引入高年级知识提难度。
*/
(function (global) {
  'use strict';

  var NAMES = { 1: '一年级', 2: '二年级', 3: '三年级', 4: '四年级', 5: '五年级', 6: '六年级' };

  /* 家长可见的能力对照（选年级时展示，避免超纲焦虑） */
  var ABILITY = {
    1: { cn: '拼音、常用独体字、简单词语短句、古诗短篇；听说以跟读与简单问答为主',
         en: '字母认读、颜色动物数字等基础词、简单问候；听说为主，不要求书写',
         mx: '20 以内加减（10 以内为主），不出乘除' },
    2: { cn: '常用生字词、多音字入门、简单近反义词、基础标点、古诗诵读',
         en: '常用词汇、I like / What’s this 等简单句型、听音选词与跟读',
         mx: '100 以内加减、表内乘法入门' },
    3: { cn: '段落理解、成语、近反义词、标点、短句习作、课标古诗',
         en: '基础词汇扩展、一般现在时简单句、短文听说、单词拼写',
         mx: '表内乘除、万以内加减、带余除法是后续内容' },
    4: { cn: '复述与概括、常见关联词、简单病句、古诗理解',
         en: '日常话题对话、句型转换基础、短文阅读与简单书写',
         mx: '多位数乘除、简单分数与小数' },
    5: { cn: '修辞、记叙与说明基础、文言词句启蒙、古诗鉴赏',
         en: '时态入门（现在进行、一般过去）、短文复述、情景表达',
         mx: '小数四则、因数倍数、简单方程' },
    6: { cn: '综合阅读、病句与修辞、文言启蒙、习作衔接',
         en: '小学核心词汇与句型综合、短文听说读写综合应用',
         mx: '分数四则、比例与圆等小学全部内容' }
  };

  /**
   * 数学出题范围（严格按教学进度，宁低不高）：
   *  add/sub：加减结果上限；mul/div：是否可出乘除；tableOnly：是否限表内；
   *  steps：允许的运算步数；dec/frac：小数、分数；neg：默认是否允许负数
   */
  var MATH = {
    1: { add: 10, sub: 10, mul: false, div: false, tableOnly: false, steps: 1, dec: false, frac: false, neg: false, mulMax: 0 },
    2: { add: 100, sub: 100, mul: true, div: true, tableOnly: true, steps: 1, dec: false, frac: false, neg: false, mulMax: 9 },
    3: { add: 10000, sub: 10000, mul: true, div: true, tableOnly: true, steps: 1, dec: false, frac: false, neg: false, mulMax: 9 },
    4: { add: 100000, sub: 100000, mul: true, div: true, tableOnly: false, steps: 1, dec: true, frac: false, neg: false, mulMax: 999 },
    5: { add: 100000, sub: 100000, mul: true, div: true, tableOnly: false, steps: 2, dec: true, frac: false, neg: true, mulMax: 999 },
    6: { add: 100000, sub: 100000, mul: true, div: true, tableOnly: false, steps: 2, dec: true, frac: true, neg: true, mulMax: 999 }
  };

  /* 趣味数学可用类型（按年级解锁，困难档也只是在同年级内加深） */
  var FUN = {
    1: ['pattern', 'queue', 'move', 'shape', 'match', 'logic'],
    2: ['pattern', 'queue', 'move', 'shape', 'match', 'logic', 'plant', 'quick', 'swap'],
    3: ['pattern', 'queue', 'move', 'shape', 'match', 'logic', 'plant', 'quick', 'swap', 'age', 'chicken', 'sudoku'],
    4: ['pattern', 'queue', 'move', 'shape', 'match', 'logic', 'plant', 'quick', 'swap', 'age', 'chicken', 'sudoku', 'reason'],
    5: ['pattern', 'queue', 'move', 'shape', 'match', 'logic', 'plant', 'quick', 'swap', 'age', 'chicken', 'sudoku', 'reason'],
    6: ['pattern', 'queue', 'move', 'shape', 'match', 'logic', 'plant', 'quick', 'swap', 'age', 'chicken', 'sudoku', 'reason']
  };

  /* 听说读写四个技能维度（专项练习筛选键） */
  var SKILLS = [
    { k: 'L', name: '听', ico: '👂' },
    { k: 'S', name: '说', ico: '🎤' },
    { k: 'R', name: '读', ico: '📖' },
    { k: 'W', name: '写', ico: '✏️' }
  ];

  var Grade = {
    names: NAMES,
    ability: ABILITY,
    math: MATH,
    fun: FUN,
    skills: SKILLS,
    list: function () { return [1, 2, 3, 4, 5, 6]; },
    name: function (g) { return NAMES[g] || NAMES[3]; },

    /** 该年级允许的数学运算（家长可再收紧，不能放宽） */
    mathRules: function (g) { return MATH[Math.max(1, Math.min(6, g | 0))] || MATH[3]; },
    funTypes: function (g) { return FUN[Math.max(1, Math.min(6, g | 0))] || FUN[3]; },

    /** 不超纲判定：题目年级 ≤ 学生年级（reviewLower 只影响取材分布，不影响上限） */
    ok: function (item, grade, reviewLower) {
      var g = item.g || 1;
      if (g > grade) return false;                       // 永不向上
      if (reviewLower === false && g < Math.max(1, grade - 1)) return false; // 家长可关掉跨低年级复习
      return true;
    },

    /** 题目难度调节：只在同年级内做，不引入高年级知识 */
    diffOf: function (item, want) {
      var d = item.d || 1;                    // 1 简单 2 普通 3 困难
      return Math.abs(d - (want || 2));
    }
  };

  global.GRADE = Grade;
})(window);
