/* store.js —— 存档 v5：多学生档案隔离 + 关卡进度 + 错题本 + 练习记录 + 按档案设置
   · 全部数据只在手机本机（localStorage），不联网、不上传（FRD §1.1 / §5.2）
   · 每个学生的进度、难度、错题、记录、设置完全独立；v4 单档案存档会自动迁移
   · merge() 会保留「自由结构」的键（progress/badges/mistakes 等），否则冷启动会丢存档
*/
(function (global) {
  'use strict';

  var KEY = 'answergate_quest_v5';
  var OLD_KEY = 'answergate_quest_v1';
  var SUBJ = ['math', 'chinese', 'english', 'general'];
  /* 闯关动画主题白名单（经典小狐已下线）：不在表里的历史值统一迁移到 plant */
  var THEME_KEYS = { plant: 1, ultra: 1, robot: 1 };

  var PROFILE_DEFAULT = {
    progress: { math: {}, chinese: {}, english: {}, general: {} },
    wallet: { coins: 80, minutes: 0 },
    settings: {
      sfx: true,                  // 音效
      bgm: true,
      shake: true,                // 震动
      mic: true,                  // 麦克风与听说题（关闭后自动隐藏听说题）
      rate: 'slow',               // 朗读语速 slow | normal
      showAnswer: true,           // 答案提示（关闭只影响展示，错题照常收集）
      pin: '2580',                // 家长密码
      theme: 'plant',             // 场景主题（v6.4 无角色）：plant 绿野森林 / ultra 星光峡谷 / robot 未来钢城（只换配色与远景）
      minPerLevel: 15,            // 每关奖励娱乐时长
      minPerBoss: 25,
      timeLimitPerDay: 0,         // 每日上限（0 = 不限）
      autoRemoveMistake: true,    // 掌握后自动移出错题本
      diff: {},                   // { 'math:calc':2, 'chinese':1 ... } 每科每模块独立难度
      calc: { ops: ['add', 'sub'], range: '20', carry: 'any', borrow: 'any', neg: false },
      modules: { math: { calc: true, fun: true } },   // 数学双模块开关
      reviewLower: true           // 允许向下取材复习低年级（禁止向上）
    },
    stats: { right: 0, wrong: 0, bestCombo: 0, clears: 0, perfect: 0, plays: 0, days: 0, lastDay: '', usedDay: '', usedMin: 0, monsters: 0 },
    badges: {},
    mistakes: {},
    records: [],
    types: {},                    // 题型维度分项：{ cn_poem: {n: 0, r: 0} }
    seen: {}                      // 跨关/跨局出题记忆：{ 'general:1': [题id, ...] }，环形窗口轮转
  };

  var ROOT_DEFAULT = {
    v: 5,
    cur: '',
    profiles: {},
    data: {},
    custom: []                    // 家长导入的自定义题库（全局共享，带年级标签）
  };

  var data = null;

  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  function merge(base, got) {
    var out = {};
    if (!got || typeof got !== 'object') got = {};
    Object.keys(base).forEach(function (k) {
      var b = base[k], g = got[k];
      if (b && typeof b === 'object' && !Array.isArray(b)) out[k] = merge(b, (g && typeof g === 'object') ? g : {});
      else out[k] = (g === undefined || g === null) ? (Array.isArray(b) ? b.slice() : b) : g;
    });
    /* 关键：默认骨架里没有的键必须原样带回，否则 progress / badges / mistakes 会被清空 */
    Object.keys(got).forEach(function (k) { if (!(k in out)) out[k] = got[k]; });
    return out;
  }

  function newProfile(name, grade, avatar) {
    var p = clone(PROFILE_DEFAULT);
    p.progress = { math: {}, chinese: {}, english: {}, general: {} };
    p.settings.diff = {};
    p.settings.calc = { ops: ['add', 'sub'], range: String(grade <= 1 ? 10 : (grade <= 2 ? 20 : 100)), carry: 'any', borrow: 'any', neg: false };
    return p;
  }

  function migrateV4() {
    var raw = null;
    try { raw = global.localStorage.getItem(OLD_KEY); } catch (e) { return null; }
    if (!raw) return null;
    var old = null;
    try { old = JSON.parse(raw); } catch (e) { return null; }
    if (!old || !old.progress) return null;
    var pid = 'p1';
    var d = newProfile(null, 1);
    SUBJ.forEach(function (s) { d.progress[s] = old.progress[s] || {}; });
    d.wallet = old.wallet || d.wallet;
    d.badges = old.badges || {};
    if (old.settings) ['sfx', 'bgm', 'shake', 'pin', 'minPerLevel', 'minPerBoss', 'timeLimitPerDay'].forEach(function (k) {
      if (old.settings[k] !== undefined) d.settings[k] = old.settings[k];
    });
    if (old.stats) ['right', 'wrong', 'bestCombo', 'clears', 'perfect', 'plays', 'days'].forEach(function (k) {
      if (typeof old.stats[k] === 'number') d.stats[k] = old.stats[k];
    });
    return { pid: pid, prof: { id: pid, name: '闯关者', avatar: '🦊', grade: 1, created: Date.now() }, data: d, from: old };
  }

  function br() { return global.GateBridge || null; }

  function load() {
    if (data) return data;
    var raw = null;
    try { raw = global.localStorage.getItem(KEY); } catch (e) { raw = null; }
    var parsed = null;
    if (raw) { try { parsed = JSON.parse(raw); } catch (e) { parsed = null; } }
    /* localStorage 空/损坏 → 从原生文件备份恢复（覆盖安装、系统清理、WebView 数据被清都兜得住） */
    if (!parsed) {
      var fb = readBackupFile();
      if (fb) { try { parsed = JSON.parse(fb); lastRestore = 'backup'; } catch (e) {} }
    }
    data = merge(ROOT_DEFAULT, parsed || {});
    /* 首个档案：没有就建一个，或从 v4 迁移 */
    if (!Object.keys(data.profiles).length) {
      var m = !parsed ? migrateV4() : null;
      if (m) {
        data.profiles[m.pid] = m.prof;
        data.data[m.pid] = merge(PROFILE_DEFAULT, m.data);
        data.cur = m.pid;
        data.migratedFrom = 'v4';
      } else {
        data.profiles.p1 = { id: 'p1', name: '闯关者', avatar: '🦊', grade: 1, created: Date.now() };
        data.data.p1 = newProfile('闯关者', 1, '🦊');
        data.cur = 'p1';
      }
    }
    if (!data.cur || !data.profiles[data.cur]) data.cur = Object.keys(data.profiles)[0];
    if (!data.data[data.cur]) data.data[data.cur] = newProfile(null, (data.profiles[data.cur] || {}).grade);
    /* 每个档案的数据都按骨架补全（老档升级后缺字段也不会崩） */
    Object.keys(data.data).forEach(function (pid) {
      data.data[pid] = merge(PROFILE_DEFAULT, data.data[pid]);
      /* 历史存档里的 classic（经典小狐）主题已下线，自动迁移到植物大战僵尸 */
      var pst = data.data[pid].settings;
      if (pst && pst.theme && !THEME_KEYS[pst.theme]) pst.theme = PROFILE_DEFAULT.settings.theme;
      /* 清洗历史脏数据：v6 之前口语题的参考答案被写成字符串 "undefined" */
      var ms = data.data[pid].mistakes || {};
      Object.keys(ms).forEach(function (id) { if (ms[id] && (ms[id].ansText === 'undefined' || ms[id].ansText === 'null')) ms[id].ansText = ''; });
    });
    /* 由备份接档的情况：立刻回写 localStorage，避免同一份备份被反复读取 */
    if (lastRestore === 'backup') { try { global.localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) {} }
    return data;
  }

  var bakTimer = null, lastRestore = '', lastBackupAt = 0;

  function save() {
    var json;
    try { json = JSON.stringify(data); } catch (e) { return; }
    try { global.localStorage.setItem(KEY, json); }
    catch (e) { /* 配额 / 隐私模式：内存态继续可用，仍尝试文件备份 */ }
    /* 文件备份防抖 2s：不阻塞答题手感，退出/结算后一定落盘 */
    if (bakTimer) clearTimeout(bakTimer);
    bakTimer = setTimeout(function () { bakTimer = null; backupNow(); }, 2000);
  }

  function readBackupFile() {
    var b = br();
    if (!b || !b.loadBackup) return '';
    try { return String(b.loadBackup() || ''); } catch (e) { return ''; }
  }

  /** 立即把整份存档写进应用私有文件（外部 + 内部各一份） */
  function backupNow() {
    var b = br();
    if (!b || !b.saveBackup) return { ok: false, err: 'no-bridge' };
    if (!data) load();
    try {
      var r = JSON.parse(b.saveBackup(JSON.stringify(data)) || '{}');
      if (r && r.ok) { lastBackupAt = Date.now(); try { global.localStorage.setItem(KEY + '_bak_at', String(lastBackupAt)); } catch (e) {} }
      return r;
    } catch (e) { return { ok: false, err: String(e && e.message || e) }; }
  }

  /** 从文件备份恢复（返回是否成功） */
  function restoreBackup() {
    var fb = readBackupFile();
    if (!fb) return { ok: false, err: 'no-backup-file' };
    var parsed;
    try { parsed = JSON.parse(fb); } catch (e) { return { ok: false, err: 'bad-json' }; }
    if (!parsed || !parsed.profiles || !Object.keys(parsed.profiles).length) return { ok: false, err: 'empty-bank' };
    data = merge(ROOT_DEFAULT, parsed);
    try { global.localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) {}
    lastRestore = 'backup';
    return { ok: true, profiles: Object.keys(data.profiles).length };
  }

  /* 便携文本：AGSAVE1: + base64（家长区导出/导入，换机也能接档） */
  function b64e(str) {
    var u = encodeURIComponent(str).replace(/%([0-9A-F]{2})/g, function (_, h) { return String.fromCharCode(parseInt(h, 16)); });
    return global.btoa ? global.btoa(u) : '';
  }
  function b64d(b64) {
    var u = global.atob ? global.atob(b64) : '';
    return decodeURIComponent(u.split('').map(function (c) {
      return '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2);
    }).join(''));
  }

  /** 导出整份存档文本 */
  function exportText() { load(); return 'AGSAVE1:' + b64e(JSON.stringify(data)); }

  /** 导入存档文本（校验 JSON 与档案结构） */
  function importText(txt) {
    var t = String(txt || '').trim();
    if (t.indexOf('AGSAVE1:') !== 0) return { ok: false, err: '前缀不对，应以 AGSAVE1: 开头' };
    var body = t.replace(/^AGSAVE1:/, '').replace(/\s/g, '');
    var json;
    try { json = b64d(body); } catch (e) { return { ok: false, err: '不是有效的存档文本' }; }
    var parsed;
    try { parsed = JSON.parse(json); } catch (e) { return { ok: false, err: '存档内容损坏' }; }
    if (!parsed || !parsed.profiles || !Object.keys(parsed.profiles).length) return { ok: false, err: '没有任何孩子档案，已拒绝' };
    data = merge(ROOT_DEFAULT, parsed);
    try { global.localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) {}
    backupNow();
    return { ok: true, profiles: Object.keys(data.profiles).length };
  }

  function backupStatus() {
    var b = br();
    var files = [];
    try { if (b && b.backupInfo) files = JSON.parse(b.backupInfo()) || []; } catch (e) {}
    var at = 0;
    try { at = Number(global.localStorage.getItem(KEY + '_bak_at') || 0) || 0; } catch (e) {}
    return { bridge: !!(b && b.saveBackup), at: (lastBackupAt || at) || (files[0] && files[0].mtime) || 0, files: files, restored: lastRestore };
  }

  /** 当前档案的数据区 */
  function D() {
    var d = load();
    if (!d.data[d.cur]) d.data[d.cur] = newProfile(null, (d.profiles[d.cur] || {}).grade);
    return d.data[d.cur];
  }

  var AVATARS = ['🦊', '🐼', '🐯', '🦒', '🐨', '🦉', '🐰', '🦖'];

  var Store = {
    avatars: AVATARS,
    all: function () { return load(); },
    save: save,

    /* ---------------- 学生档案 ---------------- */
    profiles: function () { var d = load(); return Object.keys(d.profiles).map(function (k) { return d.profiles[k]; }); },
    profile: function () { var d = load(); return d.profiles[d.cur] || null; },
    profileId: function () { return load().cur; },
    grade: function () { var p = this.profile(); return p ? (p.grade | 0 || 1) : 1; },
    switchProfile: function (id) { var d = load(); if (d.profiles[id]) { d.cur = id; if (!d.data[id]) d.data[id] = newProfile(null, d.profiles[id].grade); save(); return true; } return false; },
    addProfile: function (name, grade, avatar) {
      var d = load();
      if (Object.keys(d.profiles).length >= 8) return null;
      var id = 'p' + (Date.now() % 100000) + Math.floor(Math.random() * 90 + 10);
      d.profiles[id] = {
        id: id, name: String(name || '新同学').slice(0, 8), grade: Math.max(1, Math.min(6, grade | 0 || 1)),
        avatar: avatar || AVATARS[Object.keys(d.profiles).length % AVATARS.length], created: Date.now()
      };
      d.data[id] = newProfile(name, d.profiles[id].grade, avatar);
      d.cur = id;
      save();
      return d.profiles[id];
    },
    editProfile: function (id, patch) {
      var d = load(), p = d.profiles[id];
      if (!p) return false;
      if (patch.name) p.name = String(patch.name).slice(0, 8);
      if (patch.grade) p.grade = Math.max(1, Math.min(6, patch.grade | 0));
      if (patch.avatar) p.avatar = patch.avatar;
      save(); return true;
    },
    removeProfile: function (id) {
      var d = load();
      if (!d.profiles[id] || Object.keys(d.profiles).length <= 1) return false;
      delete d.profiles[id]; delete d.data[id];
      if (d.cur === id) d.cur = Object.keys(d.profiles)[0];
      save(); return true;
    },

    /* ---------------- 设置（按档案） ---------------- */
    settings: function () { return D().settings; },
    setSettings: function (patch) {
      var st = D().settings;
      Object.keys(patch || {}).forEach(function (k) { st[k] = patch[k]; });
      save();
      return st;
    },
    /** 难度：按「学生 + 科目 + 模块」独立保存 */
    difficulty: function (subj, mod) {
      var st = D().settings, key = mod ? subj + ':' + mod : subj;
      return st.diff[key] || 2;
    },
    setDifficulty: function (subj, mod, v) {
      var st = D().settings;
      st.diff[mod ? subj + ':' + mod : subj] = Math.max(1, Math.min(3, v | 0));
      save();
    },
    calcCfg: function () { return D().settings.calc; },
    setCalcCfg: function (patch) {
      var c = D().settings.calc;
      Object.keys(patch || {}).forEach(function (k) { c[k] = patch[k]; });
      save(); return c;
    },

    /* ---------------- 关卡进度 ---------------- */
    levelInfo: function (subj, lv) { return (D().progress[subj] || {})[lv] || null; },
    isUnlocked: function (subj, lv) {
      if (lv <= 1) return true;
      var p = this.levelInfo(subj, lv - 1);
      return !!(p && p.stars >= 1);
    },
    nextLevel: function (subj) {
      var total = (global.CONTENT && CONTENT.levelCount(subj)) || 10;
      for (var i = 1; i <= total; i++) { var p = this.levelInfo(subj, i); if (!p || p.stars < 1) return i; }
      return total;
    },
    starsOf: function (subj) { var p = D().progress[subj] || {}, s = 0; Object.keys(p).forEach(function (k) { s += (p[k].stars || 0); }); return s; },
    clearsOf: function (subj) { var p = D().progress[subj] || {}, c = 0; Object.keys(p).forEach(function (k) { if (p[k].stars >= 1) c++; }); return c; },
    totalStars: function () { var s = 0, self = this; SUBJ.forEach(function (k) { s += self.starsOf(k); }); return s; },
    /** 通关结果：完成目标题量即算通关（不设正确率门槛），星级只作鼓励 */
    recordResult: function (subj, lv, stars, score, perfect) {
      var d = D();
      if (!d.progress[subj]) d.progress[subj] = {};
      var old = d.progress[subj][lv] || { stars: 0, best: 0, plays: 0 };
      var res = { firstClear: old.stars < 1 && stars >= 1, starGain: Math.max(0, stars - old.stars) };
      old.stars = Math.max(old.stars, stars);
      old.best = Math.max(old.best || 0, score);
      old.plays = (old.plays || 0) + 1;
      d.progress[subj][lv] = old;
      d.stats.plays++;
      if (res.firstClear) d.stats.clears++;
      if (perfect) d.stats.perfect++;
      save();
      return res;
    },
    resetProgress: function () {
      var d = D();
      d.progress = { math: {}, chinese: {}, english: {}, general: {} };
      d.badges = {}; d.mistakes = {}; d.records = []; d.types = {};
      d.wallet = { coins: 80, minutes: d.wallet.minutes || 0 };
      d.stats = clone(PROFILE_DEFAULT.stats);
      save();
    },

    /* ---------------- 金币 / 奖励时长 ---------------- */
    coins: function () { return D().wallet.coins; },
    addCoins: function (n) { var d = D(); d.wallet.coins = Math.max(0, d.wallet.coins + n); save(); return d.wallet.coins; },
    spendCoins: function (n) { var d = D(); if (d.wallet.coins < n) return false; d.wallet.coins -= n; save(); return true; },
    minutes: function () { return D().wallet.minutes; },
    addMinutes: function (n) { var d = D(); d.wallet.minutes = Math.round((d.wallet.minutes + n) * 10) / 10; save(); },
    useMinutes: function (n) { var d = D(); d.wallet.minutes = Math.max(0, Math.round((d.wallet.minutes - n) * 10) / 10); save(); },

    /* ---------------- 勋章 ---------------- */
    hasBadge: function (id) { return !!D().badges[id]; },
    giveBadge: function (id) { var d = D(); if (d.badges[id]) return false; d.badges[id] = Date.now(); save(); return true; },

    /* ---------------- 作答统计（含题型分项） ---------------- */
    addAnswer: function (ok, q) {
      var d = D();
      if (ok) d.stats.right++; else d.stats.wrong++;
      if (q && q.ty) {
        var t = d.types[q.ty] || { n: 0, r: 0 };
        t.n++; if (ok) t.r++;
        d.types[q.ty] = t;
      }
      var today = (typeof U !== 'undefined') ? U.today() : new Date().toISOString().slice(0, 10);
      if (d.stats.lastDay !== today) { d.stats.lastDay = today; d.stats.days = (d.stats.days || 0) + 1; }
      save();
    },
    bumpCombo: function (c) { var d = D(); if (c > (d.stats.bestCombo || 0)) { d.stats.bestCombo = c; save(); return true; } return false; },
    addMonsters: function (n) { var d = D(); d.stats.monsters = (d.stats.monsters || 0) + n; save(); },

    /* ---------------- 错题本 ---------------- */
    /** 答错即收录；同一题合并累计（FRD §5.1） */
    addMistake: function (q, given) {
      if (!q || !q.id) return null;
      var d = D();
      var m = d.mistakes[q.id];
      if (!m) {
        m = d.mistakes[q.id] = {
          id: q.id, subj: q.subj, mod: q.mod || '', ty: q.ty, k: q.k || 'c', skill: q.skill || '', kp: q.kp || '',
          g: q.g || 0, gradeTag: Store.grade(), d: q.d || 2,
          stem: q.stem, opts: q.opts || null, ans: q.ans,
          ansText: q.ansText || '', hint: q.hint || '', why: q.why || '',
          a: q.a || null, w: q.w || null,
          pic: q.pic || '', svg: q.svg || '', say: q.say || '', kws: q.kws || null, aud: q.aud || '', al: q.al || '',
          mode: q.__mode || 'quest', level: q.__lv || 0,
          wrong: 1, right: 0, mastered: false, first: Date.now(), last: Date.now(), given: given == null ? '' : String(given)
        };
      } else {
        m.wrong++; m.last = Date.now(); m.mastered = false; m.given = given == null ? m.given : String(given);
      }
      save();
      return m;
    },
    mistakes: function (filter) {
      var d = D(), out = [];
      Object.keys(d.mistakes).forEach(function (k) {
        var m = d.mistakes[k];
        if (filter) {
          if (filter.subj && m.subj !== filter.subj) return;
          if (filter.skill && m.skill !== filter.skill) return;
          if (filter.ty && m.ty !== filter.ty) return;
          if (filter.mastered === true && !m.mastered) return;
          if (filter.mastered === false && m.mastered) return;
        }
        out.push(m);
      });
      return out.sort(function (a, b) { return b.last - a.last; });
    },
    mistakeCount: function () { return Object.keys(D().mistakes).length; },
    /** 错题重做后调用：答对累计 2 次视为掌握 */
    onRedo: function (id, ok) {
      var d = D(), m = d.mistakes[id];
      if (!m) return null;
      if (ok) {
        m.right = (m.right || 0) + 1;
        if (m.right >= 2) {
          m.mastered = true;
          if (m.d && d.settings.autoRemoveMistake) delete d.mistakes[id];
        }
      } else { m.wrong++; m.mastered = false; }
      m.last = Date.now();
      save();
      return m;
    },
    removeMistake: function (id) { var d = D(); delete d.mistakes[id]; save(); },
    clearMistakes: function () { var d = D(); d.mistakes = {}; save(); },

    /* ---------------- 练习记录 ---------------- */
    addRecord: function (r) {
      var d = D();
      d.records.unshift(r);
      if (d.records.length > 240) d.records.length = 240;
      save();
    },
    records: function () { return D().records.slice(); },
    removeRecord: function (i) { var d = D(); d.records.splice(i, 1); save(); },
    clearRecords: function () { var d = D(); d.records = []; save(); },
    typeStats: function () { return D().types; },

    /* ---------------- 跨关/跨局出题记忆（防重复出题） ----------------
       每个档案按「学科:年级」保留最近 360 道题 id；超过窗口自动轮转，题库耗尽也不卡关。 */
    seenIds: function (subj, grade) {
      var s = (D().seen || {})[subj + ':' + grade];
      return Array.isArray(s) ? s.slice() : [];
    },
    markSeen: function (subj, grade, ids) {
      if (!ids || !ids.length) return;
      var d = D(), k = subj + ':' + grade;
      if (!d.seen) d.seen = {};
      var arr = Array.isArray(d.seen[k]) ? d.seen[k].slice() : [];
      var has = {}, i;
      for (i = 0; i < arr.length; i++) has[arr[i]] = 1;
      for (i = 0; i < ids.length; i++) {
        if (!has[ids[i]]) { has[ids[i]] = 1; arr.push(ids[i]); }
      }
      if (arr.length > 360) arr = arr.slice(arr.length - 360);
      d.seen[k] = arr;
      save();
    },
    clearSeen: function (subj, grade) {
      var d = D();
      if (!d.seen) return;
      if (subj) delete d.seen[subj + ':' + (grade || 1)];
      else d.seen = {};
      save();
    },

    /* ---------------- 自定义题库导入（P2） ---------------- */
    customBank: function () { return load().custom.slice(); },
    setCustomBank: function (list) { load().custom = list || []; save(); },
    addCustom: function (list) {
      var d = load();
      d.custom = d.custom.concat(list);
      save();
      return d.custom.length;
    },
    clearCustom: function () { load().custom = []; save(); }
  };

  Store.backupNow = backupNow;
  Store.restoreBackup = restoreBackup;
  Store.backupStatus = backupStatus;
  Store.exportText = exportText;
  Store.importText = importText;

  global.Store = Store;
})(window);
