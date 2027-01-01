/* practice.js —— 自由练习 + 专项练习（均不限时、不解锁、不判负） */
(function (global) {
  'use strict';

  var COUNTS = [10, 20, 30, 0];

  function overlay(title, bodyHtml, onGo) {
    var ov = U.el('div', 'ov');
    ov.innerHTML = '<div class="ov-card"><div class="ov-h">' + title + '</div><div class="pr-body">' + bodyHtml + '</div>' +
      '<div class="ov-btns"><button class="ov-b main" id="prGo">开始练习</button><button class="ov-b" id="prNo">取消</button></div></div>';
    document.getElementById('app').appendChild(ov);
    U.on(ov.querySelector('#prNo'), 'click', function () { ov.remove(); });
    U.on(ov.querySelector('#prGo'), 'click', function () { var cfg = onGo(ov); if (cfg) { ov.remove(); App.go('battle'); Battle.startPractice(cfg); } });
    return ov;
  }

  function pickRow(label, items, key) {
    return '<div class="pf-row"><label class="pf-lb">' + label + '</label><div class="pf-gs" data-pick="' + key + '">' +
      items.map(function (it, i) { return '<button class="pf-gb' + (i === 0 ? ' on' : '') + '" data-v="' + it.v + '">' + it.n + '</button>'; }).join('') + '</div></div>';
  }
  function wire(ov, key, cb) {
    var box = ov.querySelector('[data-pick="' + key + '"]');
    if (!box) return;
    U.on(box, 'click', function (e) {
      var v = e.target && e.target.dataset.v; if (v === undefined) return;
      Array.prototype.forEach.call(box.querySelectorAll('.pf-gb'), function (b) { b.classList.toggle('on', b === e.target); });
      cb(v);
    });
  }

  /* ---------- 自由练习：选科目/模块 + 难度 + 题量 ---------- */
  function open(subj, mod) {
    var s = subj || 'chinese';
    var m = mod || (s === 'math' ? Battle.defaultMathMod() : null);
    var grade = (Store.profile() || {}).grade;
    var st = { d: Store.difficulty(s, m), n: 10 };
    var body = pickRow('科目', CONTENT.order.map(function (k) { return { v: k, n: CONTENT.subject(k).ico + CONTENT.subject(k).name.slice(0, 2) }; }), 'subj') +
      '<div id="prModBox"></div>' +
      pickRow('难度', [{ v: 1, n: '简单' }, { v: 2, n: '普通' }, { v: 3, n: '困难' }], 'diff') +
      pickRow('题量', [{ v: 10, n: '10 题' }, { v: 20, n: '20 题' }, { v: 30, n: '30 题' }, { v: 0, n: '不限（自己停）' }], 'count') +
      '<div class="pr-note">不限时、没有倒计时；答对才会推进，答错只看不扣分。当前年级：' + grade + ' 年级。</div>';
    var ov = overlay('🎲 自由练习', body, function () {
      var cfg = { subj: s, mod: m, mode: 'free', count: st.n || 30, difficulty: st.d, grade: grade };
      Store.setSettings({});
      return cfg;
    });
    function modBox() {
      ov.querySelector('#prModBox').innerHTML = (s === 'math') ? pickRow('模块', [{ v: 'calc', n: '➗ 常规计算' }, { v: 'fun', n: '🧩 趣味数学' }], 'modm') : '';
      wire(ov, 'modm', function (v) { m = v; if (s === 'math') st.d = Store.difficulty(s, m); refreshDiff(); });
    }
    function refreshDiff() {
      var box = ov.querySelector('[data-pick="diff"]');
      Array.prototype.forEach.call(box.querySelectorAll('.pf-gb'), function (b) { b.classList.toggle('on', +b.dataset.v === st.d); });
    }
    wire(ov, 'subj', function (v) { s = v; m = (v === 'math') ? 'calc' : null; st.d = Store.difficulty(v, m); modBox(); refreshDiff(); });
    wire(ov, 'diff', function (v) { st.d = +v; Store.setDifficulty(s, m, st.d); });
    wire(ov, 'count', function (v) { st.n = +v; });
    modBox();
  }

  /* ---------- 专项练习：按题型 / 听说读写维度 ---------- */
  function openSpec(subj, mod, preTy) {
    var s = subj || 'chinese';
    var grade = (Store.profile() || {}).grade;
    var caps = { canSay: Voice.canSay(), canRead: Voice.canRead('zh') || Voice.canRead('en') };
    var pool = CONTENT.tyPool(s, null, grade, caps);
    var bySkill = { L: [], S: [], R: [], W: [] };
    if (s === 'math') {
      var funs = FUNMATH.available(grade);
      var mathMods = (Store.settings().modules || {}).math || {};
      pool = mathMods.calc === false ? funs : ['calc'].concat(funs);
      pool.forEach(function (t) { bySkill.W.push({ v: t, n: t === 'calc' ? '四则计算（口算）' : FUNMATH.cnName(t) }); });
    } else {
      pool.forEach(function (t) { var d = QGEN.types[t]; if (d) bySkill[d.skill].push({ v: t, n: d.n }); });
    }
    var tabs = s === 'math' ? [{ k: 'W', n: '全部题型' }] : [{ k: 'L', n: '👂 听' }, { k: 'S', n: '🗣 说' }, { k: 'R', n: '📖 读' }, { k: 'W', n: '✍️ 写' }];
    var state = { sk: tabs[0].k, ty: null, d: Store.difficulty(s, null), n: 10 };
    var body = '<div class="pf-row pf-row-full"><div class="pf-gs" data-pick="sk">' + tabs.map(function (t, i) { return '<button class="pf-gb' + (i === 0 ? ' on' : '') + '" data-v="' + t.k + '">' + t.n + '</button>'; }).join('') + '</div>' +
      '<div class="pr-types" id="spTypes"></div></div>' +
      pickRow('难度', [{ v: 1, n: '简单' }, { v: 2, n: '普通' }, { v: 3, n: '困难' }], 'diff') +
      pickRow('题量', [{ v: 10, n: '10 题' }, { v: 20, n: '20 题' }, { v: 30, n: '30 题' }, { v: 0, n: '不限（自己停）' }], 'count') +
      '<div class="pr-note" id="spNote"></div>';
    var ov = overlay('🎯 专项练习 · ' + CONTENT.subject(s).name, body, function () {
      if (!state.ty && !state.sk) { U.toast('选一个题型'); return null; }
      return { subj: s, mode: 'spec', onlyTy: state.ty ? [state.ty] : null, onlySkill: state.ty ? null : state.sk, count: state.n || 30, difficulty: state.d, grade: grade };
    });
    function types() {
      var arr = bySkill[state.sk] || [];
      if (!arr.length) { ov.querySelector('#spTypes').innerHTML = '<div class="pr-empty">该年级/设备下没有可练题型' + (state.sk === 'S' ? '（需要麦克风与离线识别）' : '') + '</div>'; state.ty = null; note(); return; }
      if (!state.ty || !arr.some(function (a) { return a.v === state.ty; })) state.ty = arr[0].v;
      ov.querySelector('#spTypes').innerHTML = arr.map(function (a) {
        var cnt = s === 'math' ? (a.v === 'calc' ? '∞' : '∞') : QGEN.rowCount(a.v, grade);
        return '<button class="pr-type' + (a.v === state.ty ? ' on' : '') + '" data-v="' + a.v + '"><span>' + a.n + '</span><b>' + cnt + '</b></button>';
      }).join('');
      Array.prototype.forEach.call(ov.querySelectorAll('.pr-type'), function (b) {
        U.on(b, 'click', function () { state.ty = b.dataset.v; Sound.sfx('tap'); types(); });
      });
      note();
    }
    function note() {
      var cnt = state.ty ? (s === 'math' ? '程序自动出题，题量不限' : QGEN.rowCount(state.ty, grade) + ' 道（' + grade + ' 年级以内，不超纲）') : '按维度抽题';
      ov.querySelector('#spNote').textContent = '当前：' + (state.ty ? (bySkill[state.sk].filter(function (a) { return a.v === state.ty; })[0] || {}).n : '全部') + ' · ' + cnt;
    }
    wire(ov, 'sk', function (v) { state.sk = v; state.ty = null; types(); });
    wire(ov, 'diff', function (v) { state.d = +v; });
    wire(ov, 'count', function (v) { state.n = +v; });
    if (preTy) { var sk = (QGEN.types[preTy] || {}).skill; if (sk) { state.sk = sk; } state.ty = preTy; types(); }
    else types();
  }

  global.Practice = { open: open, Spec: openSpec };
  global.Spec = { open: function (s, m, ty) { openSpec(s, m, ty); } };
})(window);
