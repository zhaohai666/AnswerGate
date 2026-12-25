/* app.js —— 主流程：路由、首页四扇门、关卡开场、结算、勋章、奖励时长、原生返回键 */
(function (global) {
  'use strict';

  var current = '';
  var $ = U.$;
  var ovQueue = [];
  var playTimer = null;

  var App = {
    subj: null,

    boot: function () {
      U.paintStars(28);
      App.renderDoors();
      App.refreshTop();

      /* 首次触摸解锁音频（WebView 自动播放策略） */
      var unlock = function () {
        Sound.unlock();
        Sound.bgm(App.bgmKey());
        document.removeEventListener('pointerdown', unlock);
        document.removeEventListener('keydown', unlock);
      };
      document.addEventListener('pointerdown', unlock);
      document.addEventListener('keydown', unlock);

      U.on($('#btnBack'), 'click', function () { App.back(); });
      U.on($('#btnSound'), 'click', function () { App.toggleSound(); });
      U.on($('#btnSettings'), 'click', function () { App.go('settings'); Settings.open(); });
      U.on($('#btnBadges'), 'click', function () { App.go('badges'); });
      U.on($('#chipTime'), 'click', function () { App.togglePlayTimer(); });
      U.on($('#chipCoins'), 'click', function () { U.toast('金币可在闯关中购买提示、加时与护盾'); });

      U.$$('#propRow .prop').forEach(function (b) {
        U.on(b, 'click', function () { Quiz.useProp(b.dataset.prop); });
      });

      App.go('home');
      App.syncSoundIco();
      App.resumePlayTimer();
    },

    bgmKey: function () { return App.subj || 'home'; },

    /* ---------- 路由（返回逻辑集中在 back()，不维护复杂堆栈） ---------- */
    go: function (name) {
      if (name === current) return;
      var old = $('#screen-' + current);
      if (old) old.classList.remove('on');
      var next = $('#screen-' + name);
      if (!next) return;
      current = name;
      next.classList.add('on');
      $('#btnBack').classList.toggle('on', name !== 'home');
      var theme = (name === 'home' || name === 'settings' || name === 'badges') ? 'home' : (App.subj || 'home');
      document.body.className = 'theme-' + theme;
      if (name === 'map' && App.subj) GameMap.render(App.subj);
      if (name === 'home') { App.renderDoors(); App.sayTip(); }
      if (name === 'badges') App.renderBadges();
      if (name === 'settings') Settings.refresh();
      Sound.unlock();
      Sound.bgm(App.bgmKey());
    },

    back: function () {
      Sound.sfx('tap');
      if (current === 'quiz' || current === 'result') { Quiz.stop(); App.go('map'); return; }
      if (current === 'map') { App.subj = null; App.go('home'); return; }
      if (current === 'settings' || current === 'badges') { App.go('home'); return; }
    },

    /** 原生返回键回调：true = H5 已处理 */
    onNativeBack: function () {
      if (current === 'home') return false;
      App.back();
      return true;
    },

    /* ---------- 首页四扇门 ---------- */
    tips: [
      '我是小狐博士！答对题目，就能打开下一扇门 ✨',
      '连对越多，金币和星星越多哦 🔥',
      '第 4、8、12 关是 BOSS 关，题目更多、时间更短 👹',
      '答错了别灰心，每题都有解析，看完就会了 📖',
      '卡住了可以用道具：去两项、加 15 秒、免错卡 🛡️'
    ],

    sayTip: function (text) {
      var b = $('#guideTip');
      if (!b) return;
      b.textContent = text || App.tips[Math.floor(Math.random() * App.tips.length)];
    },

    renderDoors: function () {
      var host = $('#doors');
      U.clear(host);
      CONTENT.list().forEach(function (s) {
        var stars = Store.starsOf(s.key);
        var clears = Store.clearsOf(s.key);
        var max = s.levels.length * 3;
        var pct = Math.round(stars / max * 100);
        var card = U.el('button', 'door');
        card.style.setProperty('--dc', s.color);
        if (clears === 0) card.classList.add('newtag');
        card.innerHTML =
          '<span class="d-ico">' + s.ico + '</span>' +
          '<span class="d-name">' + s.door + '</span>' +
          '<span class="d-desc">' + s.name + ' · ' + s.desc + '</span>' +
          '<span class="d-prog"><span class="d-bar"><i style="width:' + pct + '%"></i></span></span>' +
          '<span class="d-star">⭐ ' + stars + '/' + max + '　🚪 ' + clears + '/' + s.levels.length + '</span>';
        U.on(card, 'click', function () {
          Sound.sfx('unlock');
          U.vibrate(20);
          App.subj = s.key;
          document.body.className = 'theme-' + s.key;
          setTimeout(function () { App.go('map'); GameMap.scrollToCurrent(); }, 120);
        });
        host.appendChild(card);
      });
    },

    /* ---------- 关卡开场 ---------- */
    startLevel: function (subj, lv) {
      App.subj = subj;
      var meta = CONTENT.levelMeta(subj, lv);
      var sub = CONTENT.subject(subj);
      App.overlay({
        ico: meta.boss ? '👹' : (meta.ico || sub.ico),
        t1: meta.boss ? 'BOSS 关 · ' + meta.name : '第 ' + lv + ' 关 · ' + meta.name,
        t2: (meta.boss ? '综合前面关卡，题目更多、时间更紧！' : '共 ' + CONTENT.questionCount(subj, lv) + ' 题 · 每题 ' + CONTENT.secPerQ(subj, lv) + ' 秒') +
            '<br>' + sub.name + ' · ❤️×' + CONTENT.lives(subj, lv),
        btn: meta.boss ? '挑战 BOSS！' : '开始答题',
        then: function () { Quiz.attempt = 0; Quiz.start(subj, lv); }
      });
    },

    /* ---------- 结算 ---------- */
    showResult: function (r) {
      App.lastResult = r;
      var sub = CONTENT.subject(r.subj);
      document.body.className = 'theme-' + r.subj;
      $('#resultTitle').textContent = r.pass ? (r.meta.boss ? 'BOSS 已被击败！' : '闯关成功！') : '差一点点，再来一次';
      $('#resultTitle').classList.toggle('fail', !r.pass);
      /* 小狐博士按星级说不同的话 */
      var foxLine = {
        3: '全对！小狐博士给你鼓掌 👏',
        2: '就差一点点，再细心些就能满星 ⭐',
        1: '过关啦！再来一次可以冲三星 💪',
        0: r.pass ? '惊险过关，查漏补缺再战 🌱' : '别灰心，看完解析我们再闯一次 🌱'
      }[r.stars] || '';
      var fl = $('#foxLine'); if (fl) fl.textContent = foxLine;
      if (r.pass) { Sound.sfx('win'); } else { Sound.sfx('lose'); }
      U.vibrate(r.pass ? [25, 30, 60] : [80, 40, 80]);

      $('#rScore').textContent = r.score;
      $('#rRight').textContent = r.correct + '/' + r.total;
      $('#rCombo').textContent = r.combo;
      $('#rCoin').textContent = '+' + r.coins;

      var extra = [];
      if (r.firstClear && r.pass) extra.push('🎁 解锁下一关');
      if (r.pass) {
        var st = Store.get('settings');
        var mins = r.meta.boss ? st.minPerBoss : st.minPerLevel;
        if (mins > 0) extra.push('⏱ 奖励娱乐时长 ' + mins + ' 分钟');
      }
      if (!r.pass) extra.push('需要答对 ' + Math.max(1, Math.ceil(r.total * 0.6)) + ' 题才能过关');
      $('#resultExtra').innerHTML = extra.join('　');

      var slots = U.$$('#resultStars .rstar');
      slots.forEach(function (s) { s.classList.remove('on'); s.style.animationDelay = ''; });
      $('#btnNext').textContent = (r.lv >= 12) ? '再来一局 ▶' : '下一关 ▶';
      App.go('result');

      for (var i = 0; i < r.stars; i++) {
        (function (idx) {
          setTimeout(function () {
            slots[idx].classList.add('on');
            Sound.sfx('star', idx);
            U.vibrate(15);
          }, 320 + idx * 320);
        })(i);
      }
      if (r.stars >= 2) confetti();
      if (r.pass && r.firstClear && r.lv < 12) {
        var nx = CONTENT.levelMeta(r.subj, r.lv + 1);
        App.overlay({ ico: nx.boss ? '👹' : '🔓', t1: nx.boss ? 'BOSS 出现！' : '下一关解锁', t2: '第 ' + (r.lv + 1) + ' 关 · ' + nx.name + ' 已打开', btn: '出发 ✨' });
      }
      App.checkBadges();
    },

    /* ---------- 顶栏 ---------- */
    refreshTop: function () {
      $('#coinNum').textContent = Store.coins();
      $('#starNum').textContent = Store.totalStars();
      var mins = Store.minutes();
      $('#chipTime').hidden = !Store.get('settings').showTimer;
      $('#timeNum').textContent = U.fmtMin(mins);
    },

    toggleSound: function () {
      var st = Store.get('settings');
      st.sfx = !st.sfx || !st.bgm;
      st.bgm = st.sfx;
      Store.set('settings', st);
      if (!st.sfx) Sound.stopBgm(); else Sound.bgm(App.bgmKey());
      App.syncSoundIco();
      Sound.sfx('tap');
    },
    syncSoundIco: function () {
      $('#soundIco').textContent = Store.get('settings').sfx ? '🔊' : '🔇';
    },

    /* ---------- 奖励时长倒计时（家长设定的娱乐时间钱包） ---------- */
    togglePlayTimer: function () {
      if (playTimer) {
        clearInterval(playTimer); playTimer = null;
        U.toast('计时已暂停，剩余 ' + U.fmtMin(Store.minutes()));
        return;
      }
      if (Store.minutes() <= 0) { U.toast('时长为零啦，先去闯一关赚时长 🚪'); Sound.sfx('wrong'); return; }
      playTimer = setInterval(function () {
        var st = Store.get('settings'), d = Store.all(), today = U.today();
        if (d.stats.usedDay !== today) { d.stats.usedDay = today; d.stats.usedMin = 0; }
        if (st.timeLimitPerDay > 0 && d.stats.usedMin >= st.timeLimitPerDay) {
          clearInterval(playTimer); playTimer = null; App.refreshTop();
          U.toast('已到家长设置的每日上限'); Sound.sfx('lose'); return;
        }
        if (Store.minutes() <= 0.1) {
          Store.useMinutes(Store.minutes());
          clearInterval(playTimer); playTimer = null; App.refreshTop();
          U.toast('这段时间用完啦，再闯一关继续 ⏱'); Sound.sfx('lose'); return;
        }
        Store.useMinutes(1 / 6);
        d.stats.usedMin = (d.stats.usedMin || 0) + 1 / 6;
        Store.save();
        App.refreshTop();
        var chip = $('#chipTime');
        chip.classList.add('pulse');
        setTimeout(function () { chip.classList.remove('pulse'); }, 480);
      }, 10000);
      U.toast('开始计时：每 10 秒消耗 10 秒娱乐时长');
      Sound.sfx('coin');
    },
    resumePlayTimer: function () { /* 重启后不自动计时，需手动点按 */ },

    /* ---------- 勋章 ---------- */
    checkBadges: function () {
      var d = Store.all(), s = d.stats, fresh = [];
      var give = function (id) { if (Store.giveBadge(id)) fresh.push(id); };
      if (Object.keys(d.progress).some(function (k) { return Store.clearsOf(k) > 0; })) give('first');
      if (Store.starsOf('chinese') >= 12) give('c12');
      if (Store.starsOf('english') >= 12) give('e12');
      if (Store.starsOf('math') >= 12) give('m12');
      if (Store.starsOf('science') >= 12) give('s12');
      if ((s.bestCombo || 0) >= 8) give('combo8');
      if (Store.totalStars() >= 72) give('star72');
      if (Store.totalStars() >= 144) give('king');
      var clears = 0, bosses = 0, perfectSub = false;
      CONTENT.order.forEach(function (k) {
        clears += Store.clearsOf(k);
        var p = d.progress[k] || {};
        [4, 8, 12].forEach(function (n) { if (p[n] && p[n].stars >= 1) bosses++; });
        var all3 = true;
        for (var n = 1; n <= 12; n++) { if (!p[n] || p[n].stars < 3) { all3 = false; break; } }
        if (all3) perfectSub = true;
      });
      if (clears >= 48) give('all');
      if (bosses >= 6) give('boss4');
      if (perfectSub) give('perfect1');
      if ((s.days || 0) >= 7) give('day7');

      if (fresh.length) {
        fresh.forEach(function (id) {
          var b = CONTENT.badges.filter(function (x) { return x.id === id; })[0];
          if (b) ovQueue.push({ ico: b.ico, t1: '获得新勋章', t2: b.name + '<br>' + b.desc, btn: '收下 ✨' });
        });
        App.nextOverlay();
      }
    },
    renderBadges: function () {
      var host = $('#badgeGrid');
      U.clear(host);
      var got = 0;
      CONTENT.badges.forEach(function (b) {
        var has = Store.hasBadge(b.id);
        if (has) got++;
        var n = U.el('div', 'badge' + (has ? ' got' : ''));
        n.innerHTML = '<span class="b-ico">' + b.ico + '</span><span class="b-name">' + b.name + '</span><span class="b-desc">' + b.desc + '</span>';
        host.appendChild(n);
      });
      $('#badgeSummary').innerHTML = '已收集 <b>' + got + '</b> / ' + CONTENT.badges.length + ' 枚，继续闯关解锁更多勋章！';
    },

    /* ---------- 通用浮层 ---------- */
    overlay: function (cfg) {
      ovQueue.push(cfg);
      App.nextOverlay();
    },
    nextOverlay: function () {
      if (!ovQueue.length) return;
      var cfg = ovQueue[0];
      var ov = $('#overlay'), card = $('#ovCard');
      U.clear(card);
      card.appendChild(U.el('div', 'big', cfg.ico || '✨'));
      card.appendChild(U.el('div', 't1', cfg.t1 || ''));
      card.appendChild(U.el('div', 't2', cfg.t2 || ''));
      var btn = U.el('button', 'btn', cfg.btn || '继续');
      U.on(btn, 'click', function () {
        Sound.sfx('tap');
        ovQueue.shift();
        if (!ovQueue.length) { ov.hidden = true; } else { App.nextOverlay(); }
        if (cfg.then) cfg.then();
      });
      card.appendChild(btn);
      ov.hidden = false;
    }
  };

  function confetti() {
    var host = $('#confetti');
    U.clear(host);
    var colors = ['#FFD166', '#FF6B81', '#4DA8FF', '#35C77E', '#C084FC', '#FFF3C4'];
    for (var i = 0; i < 46; i++) {
      var p = U.el('i');
      p.style.left = (Math.random() * 100) + '%';
      p.style.top = (-12 - Math.random() * 30) + 'px';
      p.style.background = colors[i % colors.length];
      p.style.animationDuration = (1.6 + Math.random() * 1.6) + 's';
      p.style.animationDelay = (Math.random() * 0.5) + 's';
      p.style.transform = 'rotate(' + (Math.random() * 360) + 'deg)';
      host.appendChild(p);
    }
    setTimeout(function () { U.clear(host); }, 4200);
  }

  /* 原生返回键 / 结果页按钮 */
  window.AGate = {
    onBack: function () { return App.onNativeBack() ? 'handled' : 'exit'; },
    ready: function () { }
  };
  window.addEventListener('answergate:back', function () { App.onNativeBack(); });

  U.on($('#btnNext'), 'click', function () {
    var r = App.lastResult; if (!r) return;
    Sound.sfx('tap');
    if (r.lv >= 12) { Quiz.attempt = 0; Quiz.start(r.subj, 1); return; }
    Quiz.attempt = 0;
    Quiz.start(r.subj, r.lv + 1);
  });
  U.on($('#btnRetry'), 'click', function () { var r = App.lastResult; if (!r) return; Sound.sfx('tap'); Quiz.attempt++; Quiz.start(r.subj, r.lv); });
  U.on($('#btnToMap'), 'click', function () { Sound.sfx('tap'); Quiz.attempt = 0; App.go('map'); });

  global.App = App;

  document.addEventListener('DOMContentLoaded', function () { App.boot(); });
})(window);
