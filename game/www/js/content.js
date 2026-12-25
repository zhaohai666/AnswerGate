/* content.js —— 游戏内容总纲：四学科、每科 12 关（第 4/8/12 关为 BOSS 综合关）、勋章定义、出题调度 */
(function (global) {
  'use strict';

  var BOSS_LEVELS = [4, 8, 12];

  var SUBJECTS = {
    chinese: {
      key: 'chinese', door: '语文之门', name: '诗文书院', ico: '📜', color: '#FF5F7E',
      desc: '字词 · 古诗 · 成语',
      levels: [
        { n: 1,  name: '拼音小径', ico: '🅰️' },
        { n: 2,  name: '字词宝库', ico: '📖' },
        { n: 3,  name: '古诗初醒', ico: '🌙' },
        { n: 4,  name: '诗人擂台', ico: '👹', boss: true, src: [1, 2, 3] },
        { n: 5,  name: '成语天地', ico: '🐉' },
        { n: 6,  name: '近反义词', ico: '🔁' },
        { n: 7,  name: '标点城堡', ico: '❗' },
        { n: 8,  name: '故事大王', ico: '👹', boss: true, src: [5, 6, 7] },
        { n: 9,  name: '文学常识', ico: '🏛️' },
        { n: 10, name: '偏旁部首', ico: '🧩' },
        { n: 11, name: '谚语歇后语', ico: '💬' },
        { n: 12, name: '诗词大会', ico: '👑', boss: true, src: [9, 10, 11] }
      ]
    },
    english: {
      key: 'english', door: '英语之门', name: '单词星球', ico: '🌍', color: '#3E9BFF',
      desc: '字母 · 单词 · 情景句',
      levels: [
        { n: 1,  name: '字母启蒙', ico: '🔤' },
        { n: 2,  name: '数字颜色', ico: '🎨' },
        { n: 3,  name: '动物朋友', ico: '🐶' },
        { n: 4,  name: '单词快打', ico: '👾', boss: true, src: [1, 2, 3] },
        { n: 5,  name: '家人称呼', ico: '👨‍👩‍👧' },
        { n: 6,  name: '水果食物', ico: '🍎' },
        { n: 7,  name: '文具书包', ico: '🎒' },
        { n: 8,  name: '拼写达人', ico: '👾', boss: true, src: [5, 6, 7] },
        { n: 9,  name: '日常问候', ico: '🙋' },
        { n: 10, name: '方位介词', ico: '📍' },
        { n: 11, name: '时间星期', ico: '🗓️' },
        { n: 12, name: '情景对话', ico: '👑', boss: true, src: [9, 10, 11] }
      ]
    },
    math: {
      key: 'math', door: '数学之门', name: '口算森林', ico: '🧮', color: '#2FC98A',
      desc: '速算 · 规律 · 应用',
      levels: [
        { n: 1,  name: '十以内加法', ico: '➕' },
        { n: 2,  name: '十以内减法', ico: '➖' },
        { n: 3,  name: '二十以内加减', ico: '🔢' },
        { n: 4,  name: '快算风暴', ico: '🌀', boss: true, src: [1, 2, 3] },
        { n: 5,  name: '乘法口诀', ico: '✖️' },
        { n: 6,  name: '除法闯关', ico: '➗' },
        { n: 7,  name: '百以内加减', ico: '💯' },
        { n: 8,  name: '找规律', ico: '🔍', boss: true, src: [5, 6, 7] },
        { n: 9,  name: '元角分', ico: '🪙' },
        { n: 10, name: '图形计数', ico: '🔷' },
        { n: 11, name: '时间日历', ico: '⏰' },
        { n: 12, name: '综合应用', ico: '👑', boss: true, src: [9, 10, 11] }
      ]
    },
    science: {
      key: 'science', door: '科学之门', name: '探索实验室', ico: '🔬', color: '#FF9F2E',
      desc: '自然 · 身体 · 宇宙',
      levels: [
        { n: 1,  name: '动物世界', ico: '🦋' },
        { n: 2,  name: '植物生长', ico: '🌱' },
        { n: 3,  name: '我的身体', ico: '🫀' },
        { n: 4,  name: '自然侦探', ico: '🕵️', boss: true, src: [1, 2, 3] },
        { n: 5,  name: '天气四季', ico: '🌦️' },
        { n: 6,  name: '天空大地', ico: '🌏' },
        { n: 7,  name: '水与空气', ico: '💧' },
        { n: 8,  name: '实验安全', ico: '🥽', boss: true, src: [5, 6, 7] },
        { n: 9,  name: '力与运动', ico: '🏀' },
        { n: 10, name: '声音与光', ico: '🔆' },
        { n: 11, name: '安全与健康', ico: '🚦' },
        { n: 12, name: '十万个为什么', ico: '👑', boss: true, src: [9, 10, 11] }
      ]
    }
  };

  var ORDER = ['chinese', 'english', 'math', 'science'];

  var BADGES = [
    { id: 'first',   ico: '🎯', name: '首战告捷', desc: '通过任意 1 关' },
    { id: 'c12',     ico: '📜', name: '语文新星', desc: '语文累计 12★' },
    { id: 'e12',     ico: '🌍', name: '英语新星', desc: '英语累计 12★' },
    { id: 'm12',     ico: '🧮', name: '数学新星', desc: '数学累计 12★' },
    { id: 's12',     ico: '🔬', name: '科学新星', desc: '科普累计 12★' },
    { id: 'combo8',  ico: '🔥', name: '连击高手', desc: '单局达成 8 连击' },
    { id: 'all',     ico: '🚪', name: '四门开启', desc: '48 关全部通关' },
    { id: 'perfect1',ico: '💯', name: '完美学科', desc: '某一科全部三星' },
    { id: 'boss4',   ico: '🐲', name: 'BOSS 猎手', desc: '击败 6 个 BOSS' },
    { id: 'star72',  ico: '💎', name: '星星收藏家', desc: '累计获得 72★' },
    { id: 'day7',    ico: '🌱', name: '坚持七天', desc: '累计打卡 7 天' },
    { id: 'king',    ico: '🏆', name: '智慧之王', desc: '集满 144★' }
  ];

  var CONTENT = {
    subjects: SUBJECTS,
    order: ORDER,
    badges: BADGES,
    bossLevels: BOSS_LEVELS,

    list: function () { return ORDER.map(function (k) { return SUBJECTS[k]; }); },
    subject: function (k) { return SUBJECTS[k]; },
    levelCount: function () { return 12; },
    maxStars: function () { return 12 * 3; },
    levelMeta: function (subj, n) {
      var ls = SUBJECTS[subj].levels;
      return ls[Math.max(0, Math.min(ls.length - 1, n - 1))];
    },
    /** 单题限时（秒）：随关卡推进收紧，BOSS 关更快 */
    secPerQ: function (subj, n) {
      var meta = this.levelMeta(subj, n);
      if (meta.boss) return 13;
      return n <= 3 ? 24 : (n <= 7 ? 20 : 17);
    },
    questionCount: function (subj, n) { return this.levelMeta(subj, n).boss ? 8 : 6; },
    lives: function (subj, n) { return this.levelMeta(subj, n).boss ? 2 : 3; },

    /** 取该关题目：普通关取本关题组；BOSS 关综合前序关卡随机抽题 */
    questions: function (subj, n, attempt) {
      var meta = this.levelMeta(subj, n);
      var need = this.questionCount(subj, n);
      var rnd = U.seededRng(U.hashSeed(subj + '-' + n + '-' + (attempt || 0)));

      var pool;
      if (subj === 'math' && global.MathGen) {
        pool = meta.boss ? MathGen.pool(meta.src) : MathGen.level(n);
      } else {
        var bank = (global.BANK && global.BANK[subj]) || {};
        if (meta.boss) {
          pool = [];
          meta.src.forEach(function (s) { pool = pool.concat(bank[s] || []); });
        } else {
          pool = (bank[n] || []).slice();
        }
      }
      pool = U.shuffle(pool, rnd).slice(0, Math.min(need, pool.length));
      // 选项顺序同样做确定性打乱，避免"背位置"
      return pool.map(function (q) { return normalize(q, rnd); });
    }
  };

  /** 归一化题目：补齐选项键、打乱选项并回写正确项下标 */
  function normalize(q, rnd) {
    var o = { t: q.t || 'c', q: q.q, e: q.e || '', v: q.v || '' };
    if (o.t === 'c') {
      var idx = q.o.map(function (_, i) { return i; });
      idx = U.shuffle(idx, rnd);
      o.o = idx.map(function (i) { return q.o[i]; });
      o.a = idx.indexOf(q.a);
    } else if (o.t === 'j') {
      o.a = !!q.a;
    } else if (o.t === 'i') {
      o.a = String(q.a);
    } else if (o.t === 'o') {
      o.a = q.a.slice();
      o.w = U.shuffle(q.a, rnd);          // 词块顺序打乱，内容即正确答案的乱序
      if (q.x) { o.w = U.shuffle(q.a.concat(q.x), rnd); }  // 干扰词
    }
    return o;
  }

  global.CONTENT = CONTENT;
})(window);
