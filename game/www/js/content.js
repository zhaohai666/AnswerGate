/* content.js —— 内容编排 v5（FRD §3/§4）
   · 四科：数学（常规计算 + 趣味数学双模块）、语文、英语、综合
   · 每科 10 关，目标答题量递进 8,10,10,12,12,15,15,15,20,20；完成题量即通关
   · 每关若干怪物，血量合计 = 目标题量（答对才掉血，答错不掉血但不影响通关）
   · 题型可用性由「年级 + 设备语音能力 + 家长开关」共同决定，缺能力时自动跳过听说题
*/
(function (global) {
  'use strict';

  var TARGETS = [8, 10, 10, 12, 12, 15, 15, 15, 20, 20];

  /* 旧学科怪物表仅作非四科兜底；四科关卡按下方 LEVEL_FORMS 逐关编排 */
  var MONSTERS = {
    chinese: [['👻', '错字小妖'], ['🦇', '拼音蝙蝠'], ['🕷️', '乱序蜘蛛'], ['🐗', '马虎野猪'], ['👹', '含糊巨人'],
      ['🧟', '遗忘僵尸'], ['🐍', '绕口令蛇'], ['🦂', '马虎蝎子'], ['🐲', '文言小龙'], ['🀄', '书院大魔王']],
    english: [['👾', '字母怪兽'], ['🛸', '拼写飞碟'], ['🐙', '发音章鱼'], ['🦑', '语法乌贼'], ['🤖', '机器人贝拉'],
      ['👻', '静音幽灵'], ['🐉', '长句龙'], ['🦈', '鲨鱼老师'], ['🧞', '词灯神'], ['🗿', '星球守卫']],
    math: [['🟢', '算式史莱姆'], ['🦂', '进位蝎子'], ['🕷️', '规律蛛'], ['🐗', '估算野猪'], ['🦖', '图形小恐龙'],
      ['🧟', '粗心僵尸'], ['🐙', '多步章鱼'], ['👹', '逻辑巨人'], ['🦭', '应用海怪'], ['🐲', '数域魔龙']],
    general: [['🌫️', '迷雾精'], ['🦟', '常识蚊'], ['🐒', '调皮猴'], ['🦇', '深夜蝠'], ['🕵️', '谜题侦探'],
      ['🧙', '女巫博士'], ['🐊', '鳄鱼守卫'], ['🦅', '风鹰'], ['🐢', '千年龟'], ['🌋', '火山巨兽']]
  };

  /* 参考视频「关卡不同、打的怪兽也不同」重编：10 关怪物形象、随从组合与战斗动作逐关变化。
     行格式：[图标, 名称, 手持道具, 动作(cast/slime/laugh/shield)]；squad 为同屏小怪陪衬（不影响血量编排）。 */
  var LEVEL_FORMS = [
    { squad: ['🍄'], forms: [['🐛', '皇冠毛虫', '🪄', 'cast']] },
    { squad: ['🫧', '🐛'], forms: [['🍄', '蘑菇帽虫', '🧹', 'cast']] },
    { squad: [], forms: [['🫧', '蓝果冻怪', '💧', 'slime'], ['🐛', '小绿毛虫', '🌿', 'cast']] },
    { squad: ['🫧'], forms: [['💗', '粉豆怪', '💥', 'laugh'], ['💧', '蓝水滴怪', '🫧', 'slime']] },
    { squad: [], forms: [['🦊', '捣蛋小狐', '🍃', 'cast'], ['🐸', '荷叶青蛙', '🪷', 'slime']] },
    { squad: [], forms: [['🦉', '夜枭博士', '📖', 'cast'], ['🦇', '回声蝙蝠', '🔊', 'laugh'], ['🕷️', '网丝蜘蛛', '🕸️', 'shield']] },
    { squad: [], forms: [['🐢', '铁壳龟', '🛡️', 'shield'], ['🦀', '钳子蟹', '🔧', 'cast'], ['🐟', '泡泡鱼', '🫧', 'slime']] },
    { squad: [], forms: [['🐺', '雪原狼', '❄️', 'laugh'], ['🧊', '冰晶怪', '💎', 'shield'], ['⛄', '雪球怪', '⛄', 'slime']] },
    { squad: [], forms: [['🔥', '火苗精', '🔥', 'cast'], ['🦎', '熔岩蜥', '🌋', 'laugh'], ['🗿', '岩石巨怪', '🛡️', 'shield']] },
    { squad: ['🫧', '🐛'], forms: [['🥔', '叶盾魔王', '🍃', 'shield']] }
  ];

  var SUBJECTS = {
    chinese: { key: 'chinese', name: '语文之门', ico: '📜', color: '#FF5F7E', desc: '听说读写 · 字词古诗', mods: [null] },
    english: { key: 'english', name: '英语之门', ico: '🌍', color: '#3E9BFF', desc: '听说读写 · 词句拼写', mods: [null] },
    math: {
      key: 'math', name: '数学之门', ico: '🧮', color: '#2FC98A', desc: '常规计算 + 趣味数学',
      mods: [{ k: 'calc', n: '常规计算', ico: '➗' }, { k: 'fun', n: '趣味数学', ico: '🧩' }]
    },
    general: { key: 'general', name: '综合之门', ico: '🔭', color: '#FF9F2E', desc: '常识 · 科学 · 历史 · 安全 · 文化 · 汉字识字', mods: [null] }
  };
  var ORDER = ['chinese', 'math', 'english', 'general'];

  /* 各学科的关卡主题（bias 里的题型若该年级/设备不支持会自动回落） */
  var LEVELS = {
    chinese: [
      { n: '拼音小径', ico: '🅰️', bias: ['cn_py_base'] },
      { n: '字词宝库', ico: '📖', bias: ['cn_write', 'cn_fill', 'cn_shape'] },
      { n: '朗读亭', ico: '🎙️', bias: ['cn_read', 'cn_pinyin', 'cn_char'] },
      { n: '古诗初醒', ico: '🌙', bias: ['cn_poem', 'cn_read', 'cn_fill'] },
      { n: '近反义词', ico: '🔁', bias: ['cn_syn', 'cn_fill', 'cn_idiom'] },
      { n: '成语天地', ico: '🐉', bias: ['cn_idiom', 'cn_poem', 'cn_wrong'] },
      { n: '倾听小屋', ico: '👂', bias: ['cn_text', 'cn_char', 'cn_pinyin'] },
      { n: '表达舞台', ico: '💬', bias: ['cn_talk', 'cn_picture', 'cn_read'] },
      { n: '病句诊所', ico: '🏥', bias: ['cn_wrong', 'cn_fill', 'cn_shape'] },
      { n: '书院大会', ico: '🏯', bias: ['cn_poem', 'cn_idiom', 'cn_text', 'cn_syn'] }
    ],
    english: [
      { n: '字母星球', ico: '🔤', bias: ['en_letter'] },
      { n: '颜色数字', ico: '🎨', bias: ['en_read_pic', 'en_write_trans', 'en_listen_word'] },
      { n: '动物朋友', ico: '🐶', bias: ['en_read_pic', 'en_say_word', 'en_listen_word'] },
      { n: '单词快打', ico: '👾', bias: ['en_write_trans', 'en_write_spell', 'en_read_pic'] },
      { n: '我的家', ico: '👨‍👩‍👧', bias: ['en_write_trans', 'en_say_sent', 'en_listen_sent'] },
      { n: '美食广场', ico: '🍎', bias: ['en_read_pic', 'en_listen_word', 'en_write_spell'] },
      { n: '发音实验室', ico: '🔬', bias: ['en_read_ipa', 'en_read_phon', 'en_say_word'] },
      { n: '句子工厂', ico: '🏭', bias: ['en_write_order', 'en_read_gram', 'en_listen_sent'] },
      { n: '情景对话', ico: '🙋', bias: ['en_listen_sent', 'en_say_sent', 'en_write_trans'] },
      { n: '星球大会', ico: '🛰️', bias: ['en_write_order', 'en_read_pic', 'en_say_word', 'en_listen_word'] }
    ],
    math: [
      { n: '加法森林', ico: '➕', bias: ['calc'] },
      { n: '减法峡谷', ico: '➖', bias: ['calc'] },
      { n: '口算河流', ico: '🔢', bias: ['calc'] },
      { n: '规律石阵', ico: '🔍', bias: ['pattern', 'calc', 'logic'] },
      { n: '乘除塔', ico: '✖️', bias: ['calc', 'quick'] },
      { n: '移多补少', ico: '⚖️', bias: ['move', 'swap', 'calc'] },
      { n: '排队广场', ico: '🚸', bias: ['queue', 'plant', 'age'] },
      { n: '图形洞穴', ico: '🔷', bias: ['shape', 'sudoku', 'match'] },
      { n: '应用营地', ico: '🏕️', bias: ['chicken', 'plant', 'reason'] },
      { n: '数域王座', ico: '👑', bias: ['logic', 'sudoku', 'match', 'pattern'] }
    ],
    general: [
      { n: '生活常识', ico: '🏠', bias: ['gn_life'] },
      { n: '汉语字典', ico: '📖', bias: ['gn_hanzi'] },
      { n: '偏旁部首', ico: '🧱', bias: ['gn_radical'] },
      { n: '组词识字', ico: '🔤', bias: ['gn_word', 'gn_hanzi'] },
      { n: '动植物', ico: '🦋', bias: ['gn_sci'] },
      { n: '安全出行', ico: '🚦', bias: ['gn_safe'] },
      { n: '自保本领', ico: '🛡️', bias: ['gn_safe'] },
      { n: '历史小知识', ico: '🏛️', bias: ['gn_history'] },
      { n: '传统文化', ico: '🏮', bias: ['gn_cult'] },
      { n: '智慧殿堂', ico: '🔭', bias: ['gn_hanzi', 'gn_radical', 'gn_word', 'gn_sci', 'gn_cult', 'gn_history', 'gn_life', 'gn_safe'] }
    ]
  };

  var BADGES = [
    { id: 'first', ico: '🎯', name: '首战告捷', desc: '通过任意 1 关' },
    { id: 'c10', ico: '📜', name: '语文新星', desc: '语文累计 15★' },
    { id: 'e10', ico: '🌍', name: '英语新星', desc: '英语累计 15★' },
    { id: 'm10', ico: '🧮', name: '数学新星', desc: '数学累计 15★' },
    { id: 'g10', ico: '🔭', name: '综合新星', desc: '综合累计 15★' },
    { id: 'combo8', ico: '🔥', name: '连击高手', desc: '单局达成 8 连击' },
    { id: 'all', ico: '🚪', name: '四门开启', desc: '40 关全部通关' },
    { id: 'perfect1', ico: '💯', name: '完美学科', desc: '某一科全部三星' },
    { id: 'boss4', ico: '🐲', name: '魔王猎手', desc: '击败 4 个大魔王' },
    { id: 'star60', ico: '💎', name: '星星收藏家', desc: '累计获得 60★' },
    { id: 'day7', ico: '🌱', name: '坚持七天', desc: '累计打卡 7 天' },
    { id: 'king', ico: '🏆', name: '智慧之王', desc: '集满 120★' },
    { id: 'zeroMistake', ico: '🧹', name: '错题清仓', desc: '错题本曾有题且全部掌握' },
    { id: 'allSkill', ico: '🎙️', name: '听说读写', desc: '四个维度都练过题' },
    { id: 'grade6', ico: '🎓', name: '六年级挑战者', desc: '在五年级及以上档位通关 1 关' }
  ];

  var MODES = [
    { k: 'quest', n: '闯关模式', ico: '🗺️', desc: '一关一关打怪兽，不限时' },
    { k: 'free', n: '自由练习', ico: '🎲', desc: '按自己节奏练，可随时结束' },
    { k: 'spec', n: '专项练习', ico: '🎯', desc: '只练某题型 / 只听或只读' }
  ];

  /* ---- 家长导入的自定义题库（P2）：按年级取材，不覆盖内置题库 ---- */
  function customPool(grade) {
    return (Store.customBank() || []).filter(function (r) { return r.g <= grade; });
  }
  function customPick(grade, used) {
    var rows = customPool(grade); if (!rows.length) return null;
    var fresh = rows.filter(function (r) { return !used || !used[r.id]; });
    var arr = fresh.length ? fresh : rows;
    var t = arr[Math.floor(Math.random() * arr.length)];
    return t ? JSON.parse(JSON.stringify(t)) : null;
  }

  var CONTENT = {
    subjects: SUBJECTS, order: ORDER, badges: BADGES, modes: MODES,
    customPool: customPool, customPick: customPick,
    hasCustom: function (grade) { return customPool(grade).length > 0; },
    targets: TARGETS,

    list: function () { return ORDER.map(function (k) { return SUBJECTS[k]; }); },
    subject: function (k) { return SUBJECTS[k] || SUBJECTS.chinese; },
    levelCount: function () { return 10; },
    maxStars: function () { return 30; },
    levelMeta: function (subj, n) {
      var ls = LEVELS[subj] || LEVELS.chinese;
      return ls[Math.max(0, Math.min(ls.length - 1, n - 1))];
    },
    targetOf: function (n) { return TARGETS[Math.max(0, Math.min(9, n - 1))]; },

    /** 本关怪物编成：逐关不同形象/道具/动作，血量之和恒等于目标答题量 */
    monsters: function (subj, n) {
      var need = this.targetOf(n);
      var lv = Math.max(1, Math.min(10, n | 0));
      var spec = LEVEL_FORMS[lv - 1];
      var forms = spec.forms;
      var per = Math.ceil(need / forms.length), out = [];
      for (var i = 0; i < forms.length; i++) {
        var f = forms[i];
        out.push({ ico: f[0], name: f[1], prop: f[2], move: f[3],
          squad: i === forms.length - 1 ? spec.squad : [], hp: Math.min(per, need - i * per) });
      }
      if (lv === 10) {
        out[0].boss = true;
        out[0].name = SUBJECTS[subj] ? (SUBJECTS[subj].name.slice(0, 2) + '大魔王') : '大魔王';
      }
      return out.filter(function (m) { return m.hp > 0; });
    },

    /** 当前设备 + 设置下，该学科该年级可用的题型（听说题会自动剔除） */
    tyPool: function (subj, mod, grade, opts) {
      opts = opts || {};
      var out = [];
      if (subj === 'custom') return customPool(grade).length ? ['custom'] : [];
      if (subj === 'math') {
        var pool = (mod || 'calc') === 'calc' ? ['calc'] : FUNMATH.available(grade).slice();
        if (opts.onlyTy && opts.onlyTy.length) pool = pool.filter(function (t) { return opts.onlyTy.indexOf(t) >= 0; });
        if (opts.onlySkill) pool = pool.filter(function (t) { return (QGEN.types[t] || { skill: 'W' }).skill === opts.onlySkill; });
        return pool.length ? pool : (mod === 'fun' ? FUNMATH.available(grade) : ['calc']);
      }
      Object.keys(QGEN.types).forEach(function (ty) {
        var t = QGEN.types[ty];
        if (t.subj !== subj) return;
        if (!QGEN.supports(ty, grade)) return;
        var kind = CONTENT.kindOf(ty, subj);
        /* 无麦克风 / 家长关掉听说 / 无朗读 → 跳过对应维度（FRD §2.3 第 1 步） */
        if ((kind === 'say' || kind === 'read') && !opts.canSay) return;
        if ((kind === 'listen' || kind === 'read') && !opts.canRead) return;
        out.push(ty);
      });
      if (subj === 'general' && customPool(grade).length && opts.customMix !== false) out.push('custom');
      if (opts.onlyTy && opts.onlyTy.length) out = out.filter(function (t) { return opts.onlyTy.indexOf(t) >= 0; });
      if (opts.onlySkill) out = out.filter(function (t) { return (QGEN.types[t] || { skill: 'W' }).skill === opts.onlySkill; });
      return out;
    },
    kindOf: function (ty) {
      return ({
        cn_char: 'listen', cn_text: 'listen', en_listen_word: 'listen', en_listen_sent: 'listen',
        cn_talk: 'say', cn_picture: 'say', en_say_word: 'say', en_say_sent: 'say',
        cn_read: 'read', en_read_pic: 'choice', cn_pinyin: 'choice'
      })[ty] || 'choice';
    },

    /** 组一关/一局的题（list 里带 __mode/__lv 便于错题本记录来源）
        去重三层：本局 used → 历史 seen（跨关/跨局）→ 轮转兜底，保证连续闯关不撞题且不卡关 */
    questions: function (cfg) {
      var subj = cfg.subj, mod = cfg.mod, grade = cfg.grade, n = cfg.count;
      var d = cfg.difficulty || Store.difficulty(subj, mod);
      var pool = cfg.pool && cfg.pool.length ? cfg.pool.slice() : CONTENT.tyPool(subj, mod, grade, cfg);
      if (!pool.length) return [];        /* 该年级/设备下无可用题型：由上层提示，不跨科目凑题 */
      var used = cfg.used || {}, out = [], guard = 0;
      var track = !cfg.noHistory && subj !== 'math' && subj !== 'custom';
      var hist = track && Store.seenIds ? Store.seenIds(subj, grade) : [];

      function oneRound(exclude, guardLimit) {
        var g = 0;
        while (out.length < n && g++ < guardLimit) {
          var ty = (subj === 'math' && mod === 'calc') ? 'calc' : biasPick(pool, cfg.bias, guard + g);
          var q = null;
          try {
            if (ty === 'custom') q = customPick(grade, used);
            else if (ty === 'calc') q = CALCGEN.one(grade, cfg.calc || Store.calcCfg());
            else if (subj === 'math') q = FUNMATH.oneType(ty, grade, d);
            else q = QGEN.one(ty, grade, d, exclude, true);
          } catch (e) { q = null; }
          if (!q || q.g > grade) continue;                  // 绝不超纲
          if (q.id && exclude[q.id]) continue;              // 本局 + 历史严格不重复
          if (q.id) { exclude[q.id] = 1; used[q.id] = 1; }
          q.__mode = cfg.mode || 'quest';
          q.__lv = cfg.level || 0;
          q.__d = d;
          out.push(q);
        }
        guard += g;
      }

      /* 第 1 轮：同时避开本局已出 + 跨关/跨局历史上已出 */
      var exclude = {};
      for (var i = 0; i < hist.length; i++) exclude[hist[i]] = 1;
      Object.keys(used).forEach(function (k) { exclude[k] = 1; });
      oneRound(exclude, n * 60);

      /* 第 2 轮：历史窗口用尽 → 轮转复用，但仍保证本局不重复 */
      if (out.length < n && hist.length) {
        var ex2 = {};
        Object.keys(used).forEach(function (k) { ex2[k] = 1; });
        oneRound(ex2, n * 40);
      }

      /* 兜底：素材实在不够时允许重复，保证孩子不会卡关 */
      while (out.length < n && pool.length) {
        var t2 = pool[0] === 'calc' ? 'calc' : pool[0];
        var q2 = t2 === 'calc' ? CALCGEN.one(grade, cfg.calc || Store.calcCfg()) : (subj === 'math' ? FUNMATH.oneType(t2, grade, d) : QGEN.one(t2, grade, d));
        if (!q2) break;
        q2.__mode = cfg.mode || 'quest'; q2.__lv = cfg.level || 0; q2.__d = d;
        out.push(q2);
      }
      if (track && Store.markSeen && out.length) {
        Store.markSeen(subj, grade, out.map(function (q) { return q.id; }).filter(Boolean));
      }
      return out;
    },

    /** 该学科该年级能否开某个技能维度（专项练习列表用） */
    skillReady: function (subj, skill, grade, caps) {
      return CONTENT.tyPool(subj, null, grade, caps || {}).some(function (ty) { return QGEN.types[ty].skill === skill; });
    },
    levelBias: function (subj, n) { return (CONTENT.levelMeta(subj, n) || {}).bias || []; },
    levelName: function (subj, n) { return (CONTENT.levelMeta(subj, n) || {}).n || ('第 ' + n + ' 关'); },
    levelIco: function (subj, n) { return (CONTENT.levelMeta(subj, n) || {}).ico || '⭐'; }
  };

  /** 优先按关卡主题偏置出题，偏置题型不可用时均匀回落到其余题型 */
  function biasPick(pool, bias, guard) {
    if (bias && bias.length) {
      var b = bias.filter(function (x) { return pool.indexOf(x) >= 0; });
      /* 3/4 概率落在关卡主题题型上，1/4 全池轮换保证多样性 */
      if (b.length && (guard % 4 !== 0 || b.length === pool.length)) return b[Math.floor(Math.random() * b.length)];
    }
    return pool[Math.floor(Math.random() * pool.length)];
  }

  global.CONTENT = CONTENT;
})(window);
