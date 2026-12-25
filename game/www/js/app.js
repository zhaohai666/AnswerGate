/* app.js —— 路由与首页 v5
   流程：选孩子 → 选科目（语文/数学/英语/综合）→ 选模块/难度 → 选模式（闯关/自由/专项）→ 战斗 → 结算
*/
(function (global) {
  'use strict';

  var current = 'boot';
  var stack = [];

  var App = {
    go: function (name, noPush) {
      if (name === current) return;
      if (!noPush && current !== 'boot') stack.push(current);
      var scr = document.getElementById('screen-' + current), nxt = document.getElementById('screen-' + name);
      if (scr) scr.classList.remove('on');
      if (nxt) { nxt.classList.add('on'); nxt.scrollTop = 0; }
      current = name;
      if (name !== 'battle') { try { Voice.stopListen(); Voice.stopSpeak(); } catch (e) {} }
      var sk = GameMap && GameMap.subject ? GameMap.subject() : null;
      document.body.className = 'theme-' + (name === 'map' || name === 'battle' ? (sk || 'home') : 'home');
      if (name === 'home') home();
      if (name === 'badges') badges();
      Sound.bgm(name === 'battle' ? 'battle' : 'home');
      var back = document.getElementById('sysBack');
      if (back) back.style.display = (name === 'home') ? 'none' : '';
    },
    back: function () {
      var prev = stack.pop() || 'home';
      App.go(prev, true);
      if (prev === 'map') GameMap.show();
      if (prev === 'settings') Settings.show();
      if (prev === 'stats') Stats.show();
      if (prev === 'mistakes') Mistakes.render();
      if (prev === 'profiles') Profiles.show();
    },
    current: function () { return current; }
  };

  /* ---------------- 首页 ---------------- */
  function home() {
    var p = Store.profile() || { name: '闯关者', grade: 3, avatar: '🦊' };
    var chips = document.getElementById('hChips');
    if (chips) chips.innerHTML =
      '<span class="h-chip">🪙 ' + Store.coins() + '</span>' +
      '<span class="h-chip">⏳ ' + Store.minutes() + '′</span>' +
      '<span class="h-chip">⭐ ' + Store.totalStars() + '</span>' +
      '<span class="h-chip">📕 ' + Store.mistakeCount() + '</span>';
    var who = document.getElementById('hWho');
    if (who) who.innerHTML = '<span class="h-av">' + p.avatar + '</span><b>' + esc(p.name) + '</b><i>' + p.grade + ' 年级</i><span class="h-caret">⇄</span>';

    var nextBy = {};
    CONTENT.order.forEach(function (k) { nextBy[k] = Store.nextLevel(k); });
    var cont = CONTENT.order.filter(function (k) { return nextBy[k] > 1; })
      .sort(function (a, b) { return nextBy[b] - nextBy[a]; })[0];

    var doors = document.getElementById('hDoors');
    if (doors) doors.innerHTML = CONTENT.order.map(function (k) {
      var s = CONTENT.subject(k), clears = Store.clearsOf(k), stars = Store.starsOf(k);
      return '<button class="door" data-s="' + k + '" style="--c:' + s.color + '">' +
        '<span class="door-ico">' + s.ico + '</span>' +
        '<span class="door-b"><b>' + s.name + '</b><i>' + s.desc + '</i>' +
        '<span class="door-p"><span class="door-bar"><i style="width:' + (clears / 10 * 100) + '%"></i></span>' +
        '<em>' + clears + '/10 关 · ⭐' + stars + '</em></span></span>' +
        (cont === k ? '<span class="door-go">继续 ▶</span>' : '') +
        '</button>';
    }).join('');

    var tip = document.getElementById('hTip');
    if (tip) {
      var lvl = Voice.level();
      tip.innerHTML = lvl === 'full' ? '🎙️ 已就绪：听说读写四维都可以练，答题全程<b>没有倒计时</b>。'
        : (lvl === 'read' ? '🔊 可以听示范与朗读，但这台设备还不能语音作答 —— 说/读题会自动改成「听示范 + 自己确认」，<b>不算错</b>。'
          : '🔇 本机暂无离线语音：听说题会自动跳过或改成选择题，其余功能不受影响。');
    }
  }

  /* ---------------- 勋章 ---------------- */
  function badges() {
    var got = CONTENT.badges.filter(function (b) { return Store.hasBadge(b.id); }).length;
    document.getElementById('badgeSummary').innerHTML = '已收集 <b>' + got + '</b> / ' + CONTENT.badges.length + ' 枚　·　⭐ ' + Store.totalStars() + '　·　通关 ' + CONTENT.order.reduce(function (a, k) { return a + Store.clearsOf(k); }, 0) + ' 关';
    document.getElementById('badgeGrid').innerHTML = CONTENT.badges.map(function (b) {
      var on = Store.hasBadge(b.id);
      return '<div class="bd' + (on ? '' : ' off') + '"><span class="bd-i">' + b.ico + '</span><b>' + b.name + '</b><i>' + b.desc + '</i></div>';
    }).join('');
  }

  /* ---------------- 启动 ---------------- */
  var booted = false;
  function boot() {
    if (booted) return; booted = true;
    try { Store.all(); } catch (e) { U.toast('存档读取异常，已重建'); }
    try { Voice.probe(); } catch (e) {}
    /* TTS 引擎异步就绪：多次重探兜底，避免启动期一次探测过早导致朗读永久静音 */
    [400, 1200, 2500].forEach(function (ms) {
      setTimeout(function () { try { Voice.probe(); } catch (e) {} }, ms);
    });
    /* WebView 自动播放策略：首次触摸时解锁 AudioContext，避免音效/BGM 静音 */
    var unlockOnce = function () {
      try { Sound.unlock(); } catch (e) {}
      document.removeEventListener('pointerdown', unlockOnce);
      document.removeEventListener('touchstart', unlockOnce);
    };
    document.addEventListener('pointerdown', unlockOnce, { passive: true });
    document.addEventListener('touchstart', unlockOnce, { passive: true });
    bind();
    App.go('home', true);
    var splash = document.getElementById('splash');
    if (splash) { splash.classList.add('out'); setTimeout(function () { splash.remove(); }, 620); }
  }

  var lastBack = 0;
  function bind() {
    U.on(document.getElementById('hWho'), 'click', function () { Sound.sfx('tap'); App.go('profiles'); Profiles.show(); });
    U.on(document.getElementById('btnSettings'), 'click', function () { Sound.sfx('tap'); App.go('settings'); Settings.show(); });
    U.on(document.getElementById('btnBadges'), 'click', function () { Sound.sfx('tap'); App.go('badges'); });
    U.on(document.getElementById('btnStats'), 'click', function () { Sound.sfx('tap'); App.go('stats'); Stats.show(); });
    U.on(document.getElementById('btnMistake'), 'click', function () { Sound.sfx('tap'); App.go('mistakes'); Mistakes.open(''); });
    U.on(document.getElementById('hDoors'), 'click', function (e) {
      var d = e.target && e.target.closest ? e.target.closest('.door') : null;
      if (!d) return;
      Sound.sfx('tap'); App.go('map'); GameMap.show(d.dataset.s);
    });
    var sysBack = document.getElementById('sysBack');
    if (sysBack) U.on(sysBack, 'click', function () { onBack(); });
    /* 安卓物理返回键：原生侧调用 window.AGateBack.back() */
    global.AGateBack = {
      press: function () { onBack(); },
      back: function () { onBack(); }
    };
  }

  function onBack() {
    if (document.querySelector('.ov')) { var o = document.querySelector('.ov'); o.parentNode && o.parentNode.removeChild(o); return; }
    if (current === 'battle') { if (Battle.running()) { Battle.stop(); } App.go('map'); GameMap.show(); GameMap.scrollToCurrent(); return; }
    if (current === 'home') {
      var now = Date.now();
      if (now - lastBack < 1800) { U.exitApp(); return; }
      lastBack = now; U.toast('再按一次退出游戏'); return;
    }
    App.back();
  }

  document.addEventListener('DOMContentLoaded', boot);
  if (document.readyState === 'complete' || document.readyState === 'interactive') setTimeout(boot, 0);

  global.App = App;
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
})(window);
