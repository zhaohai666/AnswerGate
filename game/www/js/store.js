/* store.js —— 存档：关卡星级、金币、奖励时长、家长设置、勋章（localStorage 持久化） */
(function (global) {
  'use strict';

  var KEY = 'answergate_quest_v1';

  var DEFAULT = {
    v: 1,
    progress: { chinese: {}, english: {}, math: {}, science: {} },
    wallet: { coins: 60, minutes: 0 },
    settings: {
      sfx: true,          // 音效
      bgm: true,          // 背景音乐
      shake: true,        // 震动反馈
      pin: '2580',        // 家长密码（4 位）
      minPerLevel: 15,    // 每通过一关奖励的娱乐时长（分钟）
      minPerBoss: 20,     // BOSS 关奖励
      showTimer: true,    // 顶栏显示时长
      timeLimitPerDay: 0  // 每日上限（分钟，0 = 不限）
    },
    stats: { right: 0, wrong: 0, bestCombo: 0, clears: 0, perfect: 0, plays: 0, days: 0, lastDay: '' },
    badges: {}
  };

  var data = null;

  /** 以 DEFAULT 为骨架补全存档。注意：DEFAULT 里的空对象（progress 的关卡表、badges 的勋章表）
      只是占位，实际键由存档自己决定，必须原样保留，否则重启会丢掉全部通关记录。 */
  function merge(base, got) {
    var out = {};
    if (!got || typeof got !== 'object') got = {};
    Object.keys(base).forEach(function (k) {
      var b = base[k], g = got[k];
      if (b && typeof b === 'object' && !Array.isArray(b)) out[k] = merge(b, (g && typeof g === 'object') ? g : {});
      else out[k] = (g === undefined || g === null) ? (Array.isArray(b) ? b.slice() : b) : g;
    });
    Object.keys(got).forEach(function (k) { if (!(k in out)) out[k] = got[k]; });
    return out;
  }

  function load() {
    if (data) return data;
    var raw = null;
    try { raw = global.localStorage.getItem(KEY); } catch (e) { raw = null; }
    var parsed = null;
    if (raw) { try { parsed = JSON.parse(raw); } catch (e) { parsed = null; } }
    data = merge(DEFAULT, parsed || {});
    return data;
  }

  function save() {
    try { global.localStorage.setItem(KEY, JSON.stringify(data)); }
    catch (e) { /* 隐私模式 / 配额：内存态继续可用 */ }
  }

  var Store = {
    get: function (section) { return load()[section]; },
    all: function () { return load(); },
    set: function (section, val) { load()[section] = val; save(); },
    save: save,

    /* ---------- 关卡进度 ---------- */
    levelInfo: function (subj, lv) { return (load().progress[subj] || {})[lv] || null; },
    isUnlocked: function (subj, lv) {
      if (lv <= 1) return true;
      var p = this.levelInfo(subj, lv - 1);
      return !!(p && p.stars >= 1);
    },
    /** 该学科下一个未通关的关卡（用于首页高亮） */
    nextLevel: function (subj) {
      var total = (global.CONTENT && CONTENT.levelCount(subj)) || 12;
      for (var i = 1; i <= total; i++) {
        var p = this.levelInfo(subj, i);
        if (!p || p.stars < 1) return i;
      }
      return total;
    },
    starsOf: function (subj) {
      var p = load().progress[subj] || {}, s = 0;
      Object.keys(p).forEach(function (k) { s += (p[k].stars || 0); });
      return s;
    },
    clearsOf: function (subj) {
      var p = load().progress[subj] || {}, c = 0;
      Object.keys(p).forEach(function (k) { if (p[k].stars >= 1) c++; });
      return c;
    },
    totalStars: function () {
      var s = 0, self = this;
      ['chinese', 'english', 'math', 'science'].forEach(function (k) { s += self.starsOf(k); });
      return s;
    },
    /** 写入通关结果，返回 {firstClear, starGain} */
    recordResult: function (subj, lv, stars, score, perfect) {
      var d = load();
      if (!d.progress[subj]) d.progress[subj] = {};
      var old = d.progress[subj][lv] || { stars: 0, best: 0, plays: 0 };
      var res = { firstClear: old.stars < 1 && stars >= 1, starGain: Math.max(0, stars - old.stars), allDone: false };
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
      load().progress = { chinese: {}, english: {}, math: {}, science: {} };
      load().badges = {};
      load().wallet = { coins: 60, minutes: 0 };
      load().stats = JSON.parse(JSON.stringify(DEFAULT.stats));
      save();
    },

    /* ---------- 金币 / 奖励时长 ---------- */
    coins: function () { return load().wallet.coins; },
    addCoins: function (n) { load().wallet.coins = Math.max(0, load().wallet.coins + n); save(); return load().wallet.coins; },
    spendCoins: function (n) {
      if (load().wallet.coins < n) return false;
      load().wallet.coins -= n; save(); return true;
    },
    minutes: function () { return load().wallet.minutes; },
    addMinutes: function (n) { load().wallet.minutes = Math.round((load().wallet.minutes + n) * 10) / 10; save(); },
    useMinutes: function (n) { load().wallet.minutes = Math.max(0, Math.round((load().wallet.minutes - n) * 10) / 10); save(); },

    /* ---------- 勋章 ---------- */
    hasBadge: function (id) { return !!load().badges[id]; },
    giveBadge: function (id) {
      if (load().badges[id]) return false;
      load().badges[id] = Date.now(); save(); return true;
    },

    bumpCombo: function (c) {
      var d = load();
      if (c > (d.stats.bestCombo || 0)) { d.stats.bestCombo = c; save(); return true; }
      return false;
    },
    addAnswer: function (ok) {
      var d = load();
      if (ok) d.stats.right++; else d.stats.wrong++;
      var t = (typeof U !== 'undefined') ? U.today() : new Date().toISOString().slice(0, 10);
      if (d.stats.lastDay !== t) { d.stats.lastDay = t; d.stats.days = (d.stats.days || 0) + 1; }
      save();
    }
  };

  global.Store = Store;
})(window);
