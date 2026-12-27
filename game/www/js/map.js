/* map.js —— 选关地图 v5：每科 10 关 + 每科每模块独立难度 + 数学双模块 */
(function (global) {
  'use strict';

  var root, cur = null;

  function mount() {
    root = document.getElementById('screen-map');
    if (!root || root.dataset.v5) return;
    root.dataset.v5 = '1';
    root.innerHTML =
      '<div class="m-head">' +
      '  <button class="m-back" id="mBack">◀</button>' +
      '  <div class="m-title" id="mTitle">语文之门</div>' +
      '  <button class="m-bad" id="mMistake">📕</button>' +
      '</div>' +
      '<div class="m-meta" id="mMeta"></div>' +
      '<div class="m-mods" id="mMods" hidden></div>' +
      '<div class="m-diff" id="mDiff"></div>' +
      '<div class="m-track" id="mTrack"></div>' +
      '<div class="m-foot">' +
      '  <button class="m-btn" id="mFree">🎲 自由练习</button>' +
      '  <button class="m-btn" id="mSpec">🎯 专项练习</button>' +
      '</div>';
    U.on(document.getElementById('mBack'), 'click', function () { Sound.sfx('tap'); App.go('home'); });
    U.on(document.getElementById('mFree'), 'click', function () { Sound.sfx('tap'); Practice.open(cur, mod()); });
    U.on(document.getElementById('mSpec'), 'click', function () { Sound.sfx('tap'); Spec.open(cur, mod()); });
    U.on(document.getElementById('mMistake'), 'click', function () { Sound.sfx('tap'); Mistakes.open(cur); });
  }

  function mod() { return (cur === 'math') ? (root.dataset.mod || 'calc') : null; }

  function show(subj) {
    mount();
    cur = subj || cur || CONTENT.order[0];
    var sub = CONTENT.subject(cur);
    var elTitle = document.getElementById('mTitle'), elMeta = document.getElementById('mMeta');
    var elDiff = document.getElementById('mDiff'), elMods = document.getElementById('mMods'), elTrack = document.getElementById('mTrack');
    elTitle.innerHTML = sub.ico + ' ' + sub.name;
    elTitle.style.color = sub.color;
    var prof = Store.profile() || {};
    elMeta.innerHTML = '<span>⭐ ' + Store.starsOf(cur) + '/' + CONTENT.maxStars() + '</span>' +
      '<span>🪙 ' + Store.coins() + '</span>' +
      '<span>📕 ' + Store.mistakeCount() + '</span>' +
      '<span>' + (prof.avatar || '🦊') + ' ' + (prof.name || '') + ' · ' + prof.grade + '年级</span>';

    if (cur === 'math') {
      elMods.hidden = false;
      var m = Store.settings().modules || { math: { calc: true, fun: true } };
      elMods.innerHTML = ['calc', 'fun'].filter(function (k) { return m.math[k]; }).map(function (k) {
        return '<button class="m-mod' + (mod() === k ? ' on' : '') + '" data-mod="' + k + '">' + (k === 'calc' ? '➗ 常规计算' : '🧩 趣味数学') + '</button>';
      }).join('');
      Array.prototype.forEach.call(elMods.querySelectorAll('.m-mod'), function (b) {
        U.on(b, 'click', function () { root.dataset.mod = b.dataset.mod; Sound.sfx('tap'); show(); });
      });
    } else elMods.hidden = true;

    var d = Store.difficulty(cur, mod());
    elDiff.innerHTML = '<span class="m-diff-lb">本模块难度</span>' +
      [1, 2, 3].map(function (v) { return '<button class="m-diff-b' + (d === v ? ' on' : '') + '" data-d="' + v + '">' + ['简单', '普通', '困难'][v - 1] + '</button>'; }).join('') +
      '<span class="m-diff-tip">只在同年级内变难，不超纲</span>';
    Array.prototype.forEach.call(elDiff.querySelectorAll('.m-diff-b'), function (b) {
      U.on(b, 'click', function () { Store.setDifficulty(cur, mod(), +b.dataset.d); Sound.sfx('tap'); show(); });
    });

    var html = '';
    for (var i = 1; i <= CONTENT.levelCount(); i++) {
      var p = Store.levelInfo(cur, i) || {};
      var unlocked = Store.isUnlocked(cur, i);
      var meta = CONTENT.levelMeta(cur, i);
      var mons = CONTENT.monsters(cur, i);
      var wave = [28, 8, -14, -26, -10, 14, 28, 12, -12, -24][i - 1] || 0;
      html += '<div class="m-node' + (i === Store.nextLevel(cur) && unlocked ? ' now' : '') + (unlocked ? '' : ' lock') + (i === 10 ? ' boss' : '') + '" data-lv="' + i + '" style="--y:' + wave + 'px">' +
        '<div class="m-node-ico">' + (unlocked ? meta.ico : '🔒') + '</div>' +
        '<div class="m-node-b"><div class="m-node-n">' + i + '. ' + meta.n + (i === 10 ? ' · BOSS' : '') + '</div>' +
        '<div class="m-node-s">答够 ' + CONTENT.targetOf(i) + ' 题通关 · ' + mons.length + ' 只怪</div></div>' +
        '<div class="m-node-stars">' + (p.stars ? new Array(p.stars + 1).join('★') : (unlocked ? '未通关' : '锁定')) + '</div>' +
        '</div>';
    }
    elTrack.innerHTML = '<div class="m-scene" aria-hidden="true">' + sceneSvg() + '</div>' + html;
    Array.prototype.forEach.call(elTrack.querySelectorAll('.m-node'), function (n) {
      U.on(n, 'click', function () {
        var lv = +n.dataset.lv;
        if (!Store.isUnlocked(cur, lv)) { U.toast('先通过上一关才能解锁'); return; }
        Sound.sfx('tap'); confirmLevel(lv);
      });
    });
    setTimeout(scrollToCurrent, 80);
  }

  function confirmLevel(lv) {
    var mons = CONTENT.monsters(cur, lv), need = CONTENT.targetOf(lv);
    var sub = CONTENT.subject(cur), d = Store.difficulty(cur, mod());
    var caps = { canSay: Voice.canSay(), canRead: Voice.canRead('zh') || Voice.canRead('en') };
    var pool = CONTENT.tyPool(cur, mod(), (Store.profile() || {}).grade, caps);
    var names = pool.slice(0, 4).map(function (t) {
      return (QGEN.types[t] || {}).n || FUNMATH.cnName(t) || (t === 'calc' ? '四则计算' : t);
    });
    var ov = U.el('div', 'ov');
    ov.innerHTML = '<div class="ov-card">' +
      '<div class="ov-h">' + sub.ico + ' 第 ' + lv + ' 关 · ' + CONTENT.levelName(cur, lv) + '</div>' +
      '<div class="ov-row"><span>目标</span><b>答够 ' + need + ' 题即通关，不设正确率门槛</b></div>' +
      '<div class="ov-row"><span>玩法</span><b>答对才攻击；答错不扣血、不结束，看答案继续</b></div>' +
      '<div class="ov-row"><span>难度</span><b>' + ['简单', '普通', '困难'][d - 1] + (cur === 'math' ? ' · ' + (mod() === 'fun' ? '趣味数学' : '常规计算') : '') + '</b></div>' +
      '<div class="ov-row"><span>出场</span><b>' + mons.map(function (m, i) {
        var ic = (window.Battle && window.Battle.monIco) ? window.Battle.monIco(m, i) : m.ico;
        return ic + m.name + ' ' + m.hp + '血';
      }).join('　') + '</b></div>' +
      '<div class="ov-row"><span>动画</span><b>' + (function () {
        var T = (window.Battle && window.Battle.THEMES) || {}, t = (window.Battle && window.Battle.theme()) || T.plant || {};
        return (t.chip || '🚪') + ' ' + (t.n || '经典之门') + ' · 主角 ' + (t.hero || '🦊 小狐') + ' · 弹道 ' + (t.shot || []).join(' ');
      })() + '</b></div>' +
      '<div class="ov-row"><span>含题型</span><b>' + (names.join('、') || '自动') + (pool.length > names.length ? ' 等 ' + pool.length + ' 类' : '') + '</b></div>' +
      (!caps.canSay ? '<div class="ov-warn">⚠️ 本机语音识别不可用或麦克风被关闭，听说题会自动跳过（不会算错）</div>' : '') +
      '<div class="ov-btns"><button class="ov-b main" id="lvGo">开始闯关 ⚔️</button><button class="ov-b" id="lvNo">再看看</button></div>' +
      '</div>';
    document.getElementById('app').appendChild(ov);
    U.on(ov.querySelector('#lvGo'), 'click', function () { ov.remove(); App.go('battle'); Battle.startLevel(cur, lv, { mod: mod() }); });
    U.on(ov.querySelector('#lvNo'), 'click', function () { ov.remove(); });
  }

  /** 场景化大地图：弯曲土路 + 池塘荷叶 + 大蘑菇 + 木屋 + 宝箱 + 路牌（纯内联 SVG） */
  function sceneSvg() {
    return '<svg viewBox="0 0 1900 280" preserveAspectRatio="none">' +
      '<rect class="ms-sky" x="0" y="0" width="1900" height="280"/>' +
      '<path class="ms-hill" d="M0 150 Q260 80 520 140 T1060 120 T1600 140 T1900 110 L1900 280 L0 280Z"/>' +
      '<g class="ms-far">' +
      '<path d="M120 150 Q160 60 200 150Z"/><path d="M760 140 Q800 55 840 140Z"/><path d="M1360 150 Q1400 62 1440 150Z"/>' +
      '</g>' +
      '<rect class="ms-grass" x="0" y="170" width="1900" height="52"/>' +
      '<rect class="ms-soil" x="0" y="218" width="1900" height="62"/>' +
      '<path class="ms-road-edge" d="M60 172 C 260 100, 420 218, 620 144 S 1000 210, 1200 128 S 1580 216, 1840 134" fill="none" stroke-width="50" stroke-linecap="round"/>' +
      '<path class="ms-road" d="M60 172 C 260 100, 420 218, 620 144 S 1000 210, 1200 128 S 1580 216, 1840 134" fill="none" stroke-width="42" stroke-linecap="round"/>' +
      '<g class="ms-pond"><ellipse cx="430" cy="228" rx="92" ry="24"/>' +
      '<ellipse class="ms-lily" cx="398" cy="226" rx="16" ry="6"/><ellipse class="ms-lily" cx="464" cy="232" rx="13" ry="5"/></g>' +
      '<g class="ms-shroom" transform="translate(190,154)"><path class="ms-stem" d="M-9 62 Q-10 26 0 14 L12 14 Q20 26 18 62Z"/>' +
      '<path class="ms-cap" d="M-44 18 Q0 -44 44 18 Q0 30 -44 18Z"/><circle class="ms-dot" cx="-16" cy="-4" r="6"/><circle class="ms-dot" cx="14" cy="-10" r="5"/></g>' +
      '<g class="ms-shroom" transform="translate(900,148) scale(.8)"><path class="ms-stem" d="M-9 62 Q-10 26 0 14 L12 14 Q20 26 18 62Z"/>' +
      '<path class="ms-cap" d="M-44 18 Q0 -44 44 18 Q0 30 -44 18Z"/><circle class="ms-dot" cx="-16" cy="-4" r="6"/><circle class="ms-dot" cx="14" cy="-10" r="5"/></g>' +
      '<g class="ms-shroom" transform="translate(1560,162) scale(.9)"><path class="ms-stem" d="M-9 62 Q-10 26 0 14 L12 14 Q20 26 18 62Z"/>' +
      '<path class="ms-cap" d="M-44 18 Q0 -44 44 18 Q0 30 -44 18Z"/><circle class="ms-dot" cx="-16" cy="-4" r="6"/><circle class="ms-dot" cx="14" cy="-10" r="5"/></g>' +
      '<g class="ms-cabin" transform="translate(1080,116)"><rect class="ms-cabin-wall" x="-38" y="0" width="76" height="60" rx="6"/>' +
      '<path class="ms-cabin-roof" d="M-50 4 L0 -36 L50 4Z"/><rect class="ms-cabin-win" x="-22" y="16" width="18" height="18" rx="3"/>' +
      '<rect class="ms-cabin-door" x="10" y="28" width="18" height="32" rx="3"/></g>' +
      '<g class="ms-chest" transform="translate(1780,132)"><path class="ms-chest-lid" d="M-32 0 Q0 -28 32 0Z"/>' +
      '<rect class="ms-chest-box" x="-30" y="0" width="60" height="38" rx="5"/><rect class="ms-chest-lock" x="-6" y="6" width="12" height="14" rx="2"/></g>' +
      '<g class="ms-sign" transform="translate(680,132)"><rect class="ms-sign-post" x="-3" y="0" width="6" height="44"/>' +
      '<path class="ms-sign-board" d="M-30 -14 L26 -14 L38 -2 L26 10 L-30 10Z"/></g>' +
      '</svg>';
  }

  function scrollToCurrent() {
    var now = document.querySelector('#mTrack .m-node.now');
    if (now && now.scrollIntoView) now.scrollIntoView({ inline: 'center', block: 'nearest' });
  }

  global.GameMap = { show: show, scrollToCurrent: scrollToCurrent, subject: function () { return cur; }, mod: mod };
})(window);
