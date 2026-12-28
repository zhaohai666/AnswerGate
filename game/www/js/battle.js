/* battle.js —— 战斗式答题（FRD §2）
   核心规则：
   1) 只有答对才发起一次攻击：攻击动画 + 上扬音效 + 伤害数字 + 怪物掉血 + 连击 +1
   2) 答错不攻击、不扣血、不结束游戏：温和提示 + 正确答案 + 自动收录错题，连击归零
   3) 全程无倒计时、无时间压力；用时只作后台统计
   4) 听说题严格区分「答错」与「没听清」：系统失败不判错、不收错题、连击不归零
   5) 完成目标答题量即通关，不设正确率门槛
*/
(function (global) {
  'use strict';

  var S = null;                 // 当前对局状态
  var LOCK = false;             // 结果展示期锁点击
  var sysFail = 0;              // 连续系统失败次数
  var SESSION = 0;              // 对局代号：退出/重开后作废旧回调，避免 S=null 崩溃
  var timers = [];              // 当前对局的逻辑定时器
  var fxTimers = [];            // 纯演出/清理定时器，同样随对局作废，避免旧回调污染新局
  var root = null, el = {};
  var bridgeEl = null;          // 过关过桥演出层
  var introEl = null;           // 关卡开场演出层
  var numBack = null;           // 数字键盘退格按钮

  var SKILL_NAME = { L: '听', S: '说', R: '读', W: '写' };

  function $(id) { return root.querySelector('#' + id); }
  function closeBridge() {
    if (bridgeEl && bridgeEl.parentNode) bridgeEl.parentNode.removeChild(bridgeEl);
    bridgeEl = null;
  }
  function closeIntro() {
    if (introEl && introEl.parentNode) introEl.parentNode.removeChild(introEl);
    introEl = null;
  }

  /** 绑定当前对局的延时回调：会话切换或退出后自动作废 */
  function later(fn, ms) {
    var sid = SESSION;
    var id = setTimeout(function () {
      timers = timers.filter(function (t) { return t !== id; });
      if (sid !== SESSION || !S) return;
      fn();
    }, ms);
    timers.push(id);
    return id;
  }
  function clearTimers() {
    timers.forEach(clearTimeout);
    timers = [];
  }
  /** 演出层定时器：与 later() 一样绑定 SESSION，退出/重开时一并作废 */
  function fxLater(fn, ms) {
    var sid = SESSION;
    var id = setTimeout(function () {
      fxTimers = fxTimers.filter(function (t) { return t !== id; });
      if (sid !== SESSION) return;
      fn();
    }, ms);
    fxTimers.push(id);
    return id;
  }
  function clearFxTimers() {
    fxTimers.forEach(clearTimeout);
    fxTimers = [];
  }
  function invalidate() {
    clearTimers(); clearFxTimers(); closeBridge(); closeIntro();
    /* 重开或退出时清掉残留结算层、彩带与特效粒子，避免上一局画面遮住新一局 */
    var ov = document.querySelector('#screen-battle .b-over');
    if (ov && ov.parentNode) ov.parentNode.removeChild(ov);
    var cf = document.querySelector('#screen-battle .b-confetti');
    if (cf && cf.parentNode) cf.parentNode.removeChild(cf);
    if (el.fx) U.clear(el.fx);
    numBack = null; numAutoTimer = null; numSubmit = null;
    SESSION++;
  }

  /* ---------------- 渲染骨架 ---------------- */
  function mount() {
    root = document.getElementById('screen-battle');
    if (!root || root.dataset.v5) { if (root) bind(); return; }
    root.dataset.v5 = '1';
    root.innerHTML =
      '<div class="b-hud">' +
      '  <button class="b-quit" id="bQuit" aria-label="退出">⏸</button>' +
      '  <div class="b-prog"><div class="b-prog-top"><span id="bCount">1 / 10</span><span id="bMode">闯关</span></div>' +
      '    <div class="b-bar"><i id="bBar"></i><span class="b-prog-marker" id="bProgMarker">🦊</span></div></div>' +
      '  <div class="b-who" id="bWho">🪙 0</div>' +
      '</div>' +
      '<div class="b-stage" id="bStage">' +
      '  <div class="b-sc-sky"></div><div class="b-sc-sun"></div>' +
      '  <div class="b-sc-cloud k1">☁️</div><div class="b-sc-cloud k2">☁️</div><div class="b-sc-cloud k3">⛅</div>' +
      '  <div class="b-sc-far" id="bScFar"></div>' +
      '  <div class="b-sc-hill"></div>' +
      '  <div class="b-sc-mid" id="bScMid"></div>' +
      '  <div class="b-sc-ground"></div><div class="b-sc-front" id="bScFront"></div>' +
      '  <div class="b-sc-decor" id="bDecor"></div>' +
      '  <div class="b-sc-weather" id="bScWeather"></div>' +
      '  <div class="b-hero" id="bHero">' +
      '    <img class="b-hero-img" id="bHeroImg" src="img/fox.webp" alt="" />' +
      '    <div class="b-hero-shadow"></div><div class="b-hero-name" id="bHeroName">小狐</div>' +
      '  </div>' +
      '  <div class="b-mon" id="bMon">' +
      '    <div class="b-mon-name" id="bMonName">小怪兽</div>' +
      '    <div class="b-mon-hp"><i id="bMonHp"></i></div>' +
      '    <div class="b-mon-body"><span id="bMonIco">👻</span><span class="b-mon-prop" id="bMonProp"></span><span class="b-mon-squad" id="bMonSquad"></span><span class="b-mon-ring"></span><span class="b-shield">🛡️</span></div>' +
      '    <div class="b-mon-shadow"></div>' +
      '    <div class="b-mon-tip" id="bMonTip">答对一题就能攻击一次！</div>' +
      '  </div>' +
      '</div>' +
      '<div class="b-q" id="bQ">' +
      '  <div class="b-tag" id="bTag"></div>' +
      '  <div class="b-stem" id="bStem"></div>' +
      '  <div class="b-prog-under" id="bProgUnder"><i id="bBarUnder"></i><span class="b-prog-hammer" id="bProgHammer">🔨</span></div>' +
      '  <div class="b-tools" id="bTools"></div>' +
      '  <div class="b-body" id="bBody"></div>' +
      '  <div class="b-judge" id="bJudge" hidden></div>' +
      '</div>' +
      /* 特效层/白闪层脱离 .b-stage 的层叠上下文，压在题面之上（弹道·爆星·飘字·飞币可横穿整屏） */
      '<div class="b-flash" id="bFlash"></div>' +
      '<div class="b-fx" id="bFx"></div>';
    bind();
  }

  function bind() {
    el.stage = $('bStage');
    el.quit = $('bQuit'); el.count = $('bCount'); el.mode = $('bMode'); el.bar = $('bBar');
    el.marker = $('bProgMarker'); el.barUnder = $('bBarUnder'); el.hammer = $('bProgHammer');
    el.who = $('bWho'); el.mon = $('bMon'); el.monName = $('bMonName'); el.monHp = $('bMonHp');
    el.monIco = $('bMonIco'); el.monProp = $('bMonProp'); el.monSquad = $('bMonSquad');
    el.monTip = $('bMonTip'); el.hero = $('bHero'); el.fx = $('bFx');
    el.decor = $('bDecor'); el.flash = $('bFlash');
    el.far = $('bScFar'); el.mid = $('bScMid'); el.front = $('bScFront'); el.weather = $('bScWeather');
    el.heroImg = $('bHeroImg'); el.heroName = $('bHeroName');
    el.q = $('bQ');
    el.tag = $('bTag'); el.stem = $('bStem'); el.tools = $('bTools'); el.body = $('bBody'); el.judge = $('bJudge');
    U.on(el.quit, 'click', function () { Sound.sfx('tap'); leave(); });
  }

  /* ---------------- 开始一局 ---------------- */
  function open(cfg) {
    invalidate();
    S = null; LOCK = false; sysFail = 0;
    mount();
    root.classList.remove('b-clear');
    var prof = Store.profile() || { name: '闯关者', grade: 3, avatar: '🦊' };
    var grade = cfg.grade || prof.grade;
    var mode = cfg.mode || 'quest';
    var level = cfg.level || 0;
    var subj = cfg.subj || 'chinese';
    var target = cfg.count || (mode === 'quest' ? CONTENT.targetOf(level) : 10);
    var caps = { canSay: Voice.canSay(), canRead: Voice.canRead('zh') || Voice.canRead('en') };

    var used = {};
    var qs = cfg.redoList ? cfg.redoList.slice() : CONTENT.questions({
      subj: subj, mod: cfg.mod, grade: grade, count: target, difficulty: cfg.difficulty,
      mode: mode, level: level, caps: caps, pool: cfg.pool, bias: cfg.bias || (mode === 'quest' ? CONTENT.levelBias(subj, level) : []),
      onlyTy: cfg.onlyTy, onlySkill: cfg.onlySkill, used: used, calc: cfg.calc
    });
    if (!qs.length) { U.toast('这个年级的题库还没准备好'); return false; }

    S = {
      cfg: cfg, subj: subj, mod: cfg.mod || null, mode: mode, level: level, grade: grade,
      diff: cfg.difficulty || Store.difficulty(subj, cfg.mod), qs: qs, target: qs.length,
      i: 0, right: 0, wrong: 0, skip: 0, sys: 0, combo: 0, best: 0, coins: 0,
      mons: mode === 'quest' ? CONTENT.monsters(subj, level) : [{ ico: '🎯', name: '练习靶', hp: qs.length, ghost: true }],
      mi: 0, hp: 0, started: Date.now(), caps: caps, stars: 0, mastered: 0
    };
    nextMonster(true);
    var p = Store.profile() || {};
    if (el.marker) el.marker.textContent = p.avatar || '🦊';
    paintHero(p);
    paintScene();
    el.mode.textContent = (mode === 'quest' ? CONTENT.levelName(subj, level) : ({ free: '自由练习', spec: '专项练习', redo: '错题重打' }[mode] || '练习')) +
      ' · ' + TH().chip + TH().n;
    Sound.bgm && Sound.bgm('battle');
    render();
    return true;
  }

  function nextMonster(first) {
    S.mon = S.mons[S.mi];
    S.hp = S.mon ? S.mon.hp : 0;
    if (!S.hp) { S.mi = 0; S.mon = S.mons[0]; S.hp = S.mon.hp; }
    S.ico = monIco(S.mon, S.mi);
    var ma = monArt(S.mon, S.mi);
    if (ma && typeof Mecha !== 'undefined' && Mecha.has(ma)) {
      el.monIco.innerHTML = Mecha.svg(ma);            /* 矢量机甲（五态由 CSS 驱动） */
      el.mon.classList.add('mecha');
    } else {
      el.monIco.textContent = S.ico;
      el.mon.classList.remove('mecha');
    }
    /* 上一局的 taunt/hit/guard-break 等演出类靠 fxLater 定时器移除，随对局作废后不会触发——
       新怪登场必须一并清掉，否则下一局怪物自带上一局的嘲讽/受击残留动画 */
    el.mon.classList.remove('die', 'taunt', 'hit', 'guard-break');
    if (el.hero) el.hero.classList.remove('atk', 'hit', 'taunt');
    el.monName.textContent = monLabel(S.mon, S.mi);
    /* 每关专属道具、随从小怪与动作类型（参考视频的关卡差异化怪物编成） */
    if (el.monProp) el.monProp.textContent = S.mon.prop || '';
    if (el.monSquad) el.monSquad.innerHTML = (S.mon.squad || []).map(function (x) {
      return '<i>' + x + '</i>';
    }).join('');
    el.mon.classList.remove('mv-cast', 'mv-slime', 'mv-laugh', 'mv-shield');
    el.mon.classList.add('mv-' + (S.mon.move || 'cast'));
    var sh = el.mon.querySelector('.b-shield');
    if (sh) sh.textContent = (S.mon.move === 'shield' || S.mon.boss) ? '🍃' : '🛡️';
    el.monTip.textContent = S.mon.boss ? 'BOSS！多点几下定能打过！' : '答对一题就能攻击一次！';
    el.mon.classList.toggle('boss', !!S.mon.boss);
    el.mon.classList.remove('guard', 'guard-break');
    if (S.mon.boss) el.mon.classList.add('guard');       /* BOSS 回合先举盾，答对破盾后受击 */
    if (el.hero) el.hero.classList.toggle('has-bubble', !!S.mon.boss);
    paintHp();
    if (!first) {
      el.mon.classList.remove('b-mon-spawn'); void el.mon.offsetWidth;
      el.mon.classList.add('b-mon-spawn');
      Sound.sfx(S.mon.boss ? 'boss' : 'spawn');
      if (S.mon.boss) Sound.sfx('prop');
      pop((ma ? '⚔️ ' : S.ico + ' ') + monLabel(S.mon, S.mi) + ' 出现！', 0, -60, '#FF9F2E');
      if (S.mon.boss && el.stage) { el.stage.classList.add('bossin'); fxLater(function () { el.stage.classList.remove('bossin'); }, 700); }
    }
  }

  function paintHp() {
    var total = S.mon.hp || 1;
    el.monHp.style.width = Math.max(0, S.hp / total * 100) + '%';
    var done = S.i + (LOCK ? 1 : 0);
    el.count.textContent = Math.min(done, S.target) + ' / ' + S.target;
    var pct = Math.min(100, done / Math.max(1, S.target) * 100);
    el.bar.style.width = pct + '%';
    if (el.barUnder) el.barUnder.style.width = pct + '%';
    if (el.marker) el.marker.style.left = pct + '%';
    if (el.hammer) el.hammer.style.left = pct + '%';
    if (el.who) el.who.textContent = '🪙 ' + Store.coins();
  }

  /* ---------------- 舞台美术（参考趣味算数：远景 + 草地 + 主角 + 怪兽） ---------------- */
  var SCENES = [
    { cls: '', decor: ['🌳', '🌼', '🍄', '🐇', '🦋', '🌷'] },        // 白天草地
    { cls: 'snow', decor: ['⛄', '🌨️', '❄️', '🦌', '🏔️', '🧊'] },   // 雪原
    { cls: 'night', decor: ['🌙', '⭐', '🦉', '🌲', '✨', '🏮'] },   // 星夜
    { cls: 'lava', decor: ['🌋', '🔥', '🪨', '🦖', '💥', '🧨'] }    // 火山（BOSS）
  ];
  var SUB_DECOR = { chinese: '📜', math: '🧮', english: '🔤', general: '🔭', custom: '📝' };

  /* ===== 闯关动画主题（家长设置 → 玩法 → 闯关动画）===== */
  /* 每套主题换的是「打怪演出」：主角形象、敌人牌面、弹道符号、场景配色、命中特效与击杀台词 */
  /* 关卡差异化怪物牌面（见 content.js LEVEL_FORMS）：每关专属形象独立于主题兜底牌面 */
  var LEVEL_MON_ICOS = ['🐛', '🍄', '🫧', '💗', '💧', '🦊', '🐸', '🦉', '🦇', '🕷️',
    '🐢', '🦀', '🐟', '🐺', '🧊', '⛄', '🔥', '🦎', '🗿', '🥔'];
  var THEMES = {
    plant: { key: 'plant', n: '植物大战僵尸', chip: '🌻', hero: '🌻', mons: ['🧟', '🧟‍♂️', '🧟‍♀️', '🧟'], levelIcos: LEVEL_MON_ICOS, boss: '🧟‍♂️',
      shot: ['🟢', '🌻', '☀️'], decor: ['🌿', '🍄', '🌷', '🪴', '🌼', '🍃'], cloud: '🌤️',
      fx: ['#8CE99A', '#FFD166', '#69DB7C', '#FF9F2E'], ko: '被豌豆打倒，化成肥料啦！' },
    ultra: { key: 'ultra', n: '奥特曼大战怪兽', chip: '🦸', hero: '🦸', mons: ['👾', '🛸', '🦖', '🐙'], levelIcos: LEVEL_MON_ICOS, boss: '🐉',
      shot: ['✨', '💥', '🌟'], decor: ['🏙️', '🌃', '🛰️', '🌆', '⚡', '🌙'], cloud: '🌙',
      fx: ['#6FE3FF', '#FFD166', '#FFFFFF', '#9F7CFF'], ko: '被光之光线打回宇宙啦！' },
    robot: { key: 'robot', n: '大战变形金刚', chip: '🤖', hero: '🤖', mons: ['✈️', '🛸', '⚙️', '🦾'], boss: '👿',
      shot: ['🚀', '💥', '⚙️'], decor: ['⚙️', '🔩', '🔧', '💾', '🔋', '🛞'], cloud: '🛰️',
      fx: ['#FFB84D', '#C0C8D8', '#6FE3FF', '#FF7A6B'], ko: '被打得零件乱飞！',
      /* 原创矢量机甲（mecha.js）：主角两套轮换、反派小兵两类、BOSS 一套，舞台带钢铁城市天际线 */
      levelIcos: LEVEL_MON_ICOS, city: true, heroArt: ['truck', 'scout'], heroNames: ['重卡首领', '甲壳虫侦察兵'],
      monArt: ['jet', 'drone', 'jet', 'drone'], monNames: ['喷气战机兵', '齿轮无人机', '红灰战机', '齿轮巡哨'], bossArt: 'tyrant', bossName: '紫灰反派首领' }
  };
  /** 当前动画主题（读家长设置，未设置时用经典） */
  function TH() { var k = (Store.settings() || {}).theme; return THEMES[k] || THEMES.plant; }
  /** 机甲矢量形象：只有配置了 art 的主题（robot）走内联 SVG，其它主题仍是 emoji */
  function monArt(m, mi) {
    var t = TH();
    if (!t.monArt) return '';
    return (m && m.boss && t.bossArt) ? t.bossArt : t.monArt[(mi || 0) % t.monArt.length];
  }
  /** 反派名牌：机甲主题用具名机甲，其它主题沿用题库怪兽名 */
  function monLabel(m, mi) {
    var t = TH();
    if (!t.monArt) return (m && m.name) || '小怪兽';
    if (m && m.boss) return t.bossName || '反派首领';
    return ((t.monNames || [])[mi % (t.monNames || [4]).length]) || (m && m.name) || '敌机';
  }
  function heroArt() {
    var t = TH();
    if (!t.heroArt) return '';
    return t.heroArt[(Math.max(0, (S.level || 1) - 1)) % t.heroArt.length];
  }
  /** 当前关卡怪物牌面：优先用逐关编成的专属形象（THEMES.mons 覆盖全部关卡形象），缺省才回落主题怪 */
  function monIco(m, mi) {
    var t = TH();
    if (m && m.ico && (!t.levelIcos || t.levelIcos.indexOf(m.ico) >= 0)) return m.ico;
    if (!t.mons || !m) return (m && m.ico) || '👻';
    return (m.boss && t.boss) ? t.boss : t.mons[(mi || 0) % t.mons.length];
  }

  /** 场景主题：关卡越靠后越「难缠」，第 10 关固定火山 BOSS 场 */
  function paintScene() {
    if (!el.stage) return;
    var lv = S.level || 0, sc;
    if (S.mode !== 'quest') sc = SCENES[0];
    else if (lv >= 10 || (S.mon && S.mon.boss)) sc = SCENES[3];
    else if (lv >= 8) sc = SCENES[2];
    else if (lv >= 5) sc = SCENES[1];
    else sc = SCENES[0];
    var th = TH();
    el.stage.classList.remove('snow', 'night', 'lava', 'th-plant', 'th-ultra', 'th-robot');
    if (sc.cls) el.stage.classList.add(sc.cls);
    el.stage.classList.add('th-' + th.key);
    var html = '';
    var picks = (th.decor || sc.decor).slice(0, 5).concat([SUB_DECOR[S.subj] || '⭐']);
    for (var i = 0; i < picks.length; i++) {
      var left = 4 + i * (92 / picks.length) + (i % 2 ? 3 : 0);
      var bottom = 14 + (i % 3) * 5;
      var size = 18 + (i % 3) * 5;
      html += '<i style="left:' + left.toFixed(1) + '%;bottom:' + bottom + '%;font-size:' + size +
        'px;animation-delay:' + (i * 0.35).toFixed(2) + 's">' + picks[i] + '</i>';
    }
    if (sc.cls === 'night' || sc.cls === 'lava') {
      for (var k = 0; k < 10; k++) html += '<i class="tw" style="left:' + (5 + k * 9) + '%;top:' + (6 + (k % 4) * 9) + '%;font-size:11px">✨</i>';
    }
    if (el.decor) el.decor.innerHTML = html;
    /* 分层童趣场景：远景树影 → 中景大蘑菇/树屋/宝箱/路牌 → 前景厚土层草丛 → 天气粒子 */
    if (el.far) el.far.innerHTML = sceneFarSvg();
    if (el.mid) el.mid.innerHTML = sceneMidSvg();
    if (el.front) el.front.innerHTML = '<div class="b-sc-turf"></div><div class="b-sc-soil"></div>';
    if (el.weather) {
      var wk = sc.cls === 'snow' ? 'snow' : (sc.cls === 'night' ? 'firefly' : (sc.cls === 'lava' ? 'ember' : 'rain'));
      var wh = '';
      for (var p = 0; p < 14; p++) {
        wh += '<i style="left:' + (4 + p * 7) + '%;animation-delay:' + (-(p * 0.37)).toFixed(2) +
          's;animation-duration:' + (2.3 + (p % 4) * 0.45).toFixed(2) + 's"></i>';
      }
      el.weather.className = 'b-sc-weather w-' + wk;
      el.weather.innerHTML = wh;
    }
    /* 机甲主题：钢铁城市天际线（内联 SVG）+ 能量光柱，作为 L1 舞台的后景 */
    var hero = el.stage.querySelector('.b-hero');
    var city = el.stage.querySelector('.b-sc-city');
    if (th.city && typeof Mecha !== 'undefined' && hero) {
      if (!city) { city = U.el('div', 'b-sc-city'); el.stage.insertBefore(city, hero); }
      city.innerHTML = Mecha.skyline();
      if (!el.stage.querySelector('.b-sc-beam')) {
        ['k1', 'k2', 'k3'].forEach(function (k) { var d = U.el('div', 'b-sc-beam ' + k); el.stage.insertBefore(d, hero); });
      }
    } else if (city) { city.remove(); }
    var t = el.stage.querySelector('.b-sc-cloud.k3');
    if (t) t.textContent = th.cloud || (sc.cls === 'night' ? '🌕' : (sc.cls === 'snow' ? '🌨️' : '⛅'));
  }

  /** 远景淡色树影与山脊（内联 SVG，无外部资源） */
  function sceneFarSvg() {
    return '<svg class="b-far-svg" viewBox="0 0 800 400" preserveAspectRatio="xMidYMax slice" aria-hidden="true">' +
      '<path class="f-ridge" d="M0 282 Q120 226 240 268 T500 248 T800 274 L800 400 L0 400Z"/>' +
      '<g class="f-trees">' +
      '<path class="f-tree" d="M46 282 Q72 174 98 282Z"/>' +
      '<path class="f-tree" d="M158 280 Q192 146 226 280Z"/>' +
      '<path class="f-tree" d="M286 278 Q316 180 346 278Z"/>' +
      '<path class="f-tree" d="M466 276 Q500 160 534 276Z"/>' +
      '<path class="f-tree" d="M626 280 Q656 176 686 280Z"/>' +
      '<path class="f-tree" d="M718 282 Q752 158 786 282Z"/>' +
      '</g></svg>';
  }

  /** 中景大蘑菇 / 树屋 / 宝箱 / 路牌（原创手绘几何，配色由 V66 CSS 按主题切换） */
  function sceneMidSvg() {
    return '<svg class="b-mid-svg" viewBox="0 0 800 400" preserveAspectRatio="xMidYMax slice" aria-hidden="true">' +
      '<g class="m-shroom">' +
      '<path class="m-stem" d="M124 306 Q122 262 134 246 L158 246 Q170 262 168 306Z"/>' +
      '<path class="m-cap" d="M90 250 Q134 182 178 250 Q134 264 90 250Z"/>' +
      '<circle class="m-dot" cx="118" cy="232" r="7"/><circle class="m-dot" cx="148" cy="222" r="6"/>' +
      '<circle class="m-dot" cx="160" cy="243" r="5"/>' +
      '</g>' +
      '<g class="m-house">' +
      '<path class="m-trunk" d="M372 310 L378 238 L404 238 L410 310Z"/>' +
      '<rect class="m-wall" x="358" y="232" width="66" height="52" rx="8"/>' +
      '<path class="m-roof" d="M348 236 L391 186 L434 236Z"/>' +
      '<circle class="m-win" cx="391" cy="254" r="10"/>' +
      '<rect class="m-door" x="382" y="268" width="18" height="16" rx="4"/>' +
      '</g>' +
      '<g class="m-chest">' +
      '<path class="m-chest-lid" d="M556 276 Q592 240 628 276Z"/>' +
      '<rect class="m-chest-box" x="560" y="274" width="64" height="40" rx="6"/>' +
      '<rect class="m-lock" x="586" y="280" width="12" height="16" rx="3"/>' +
      '</g>' +
      '<g class="m-sign">' +
      '<rect class="m-sign-post" x="690" y="256" width="8" height="54" rx="2"/>' +
      '<path class="m-sign-board" d="M654 248 L722 248 L736 262 L722 276 L654 276Z"/>' +
      '</g>' +
      '<path class="m-grass" d="M20 312 Q34 292 48 312 Q62 286 76 312 M220 312 Q236 290 252 312 Q266 294 280 312 M480 312 Q496 290 512 312 Q526 286 540 312 M700 312 Q714 292 728 312"/>' +
      '</svg>';
  }

  /** 主角形象：默认用内置小狐插画，选了其它头像时用 emoji */
  function paintHero(p) {
    var t = TH(), av = t.hero || p.avatar || '🦊';   /* 主题优先：向日葵 / 奥特曼 / 机甲 */
    var ha = heroArt();
    var hn = (ha && (t.heroNames || [])[ha === 'truck' ? 0 : 1]) || p.name || '小狐';
    if (el.heroName) el.heroName.textContent = hn;
    if (!el.hero) return;
    if (ha && typeof Mecha !== 'undefined' && Mecha.has(ha)) {   /* 机甲主题：内联 SVG 主角 */
      el.hero.innerHTML = '<div class="b-hero-art" id="bHeroArt">' + Mecha.svg(ha) + '</div>' +
        '<div class="b-hero-shadow"></div><div class="b-hero-name">' + esc(hn) + '</div>';
      el.heroImg = null;
    } else if (av === '🦊') {
      el.hero.innerHTML = '<img class="b-hero-img" id="bHeroImg" src="img/fox.webp" alt="" />' +
        '<div class="b-hero-shadow"></div><div class="b-hero-name">' + esc(p.name || '小狐') + '</div>';
    } else {
      el.hero.innerHTML = '<span class="b-hero-emoji">' + av + '</span>' +
        '<div class="b-hero-shadow"></div><div class="b-hero-name">' + esc(p.name || '') + '</div>';
    }
    el.heroImg = el.hero.querySelector('.b-hero-img');
    if (el.heroImg) el.heroImg.onerror = function () {
      var e = U.el('span', 'b-hero-emoji', '🦊');
      el.heroImg.parentNode.replaceChild(e, el.heroImg);
      el.heroImg = null;
    };
    /* BOSS 关主角头顶的白色思维气泡：展示道具，示意「答题 → 用道具破盾 → 击杀」 */
    el.hero.classList.toggle('has-bubble', !!(S && S.mon && S.mon.boss));
    var bubble = U.el('div', 'b-hero-bubble', { plant: '🔨', ultra: '⭐', robot: '🔧' }[t.key] || '🔨');
    bubble.setAttribute('aria-label', '道具气泡');
    el.hero.appendChild(bubble);
  }

  /* ---------------- 攻击演出：冲刺 → 弹道 → 命中爆星 → 击退 → 掉币 ---------------- */
  function rectIn(el2, base) {
    var a = el2.getBoundingClientRect(), b = base.getBoundingClientRect();
    return { x: a.left - b.left + a.width / 2, y: a.top - b.top + a.height / 2, w: a.width, h: a.height };
  }
  function fly(node, dx, dy, dur, ease) {
    node.style.transition = 'transform ' + dur + 'ms ' + (ease || 'cubic-bezier(.25,.9,.4,1)') + ', opacity ' + dur + 'ms';
    requestAnimationFrame(function () {
      requestAnimationFrame(function () { node.style.transform = 'translate(' + dx + 'px,' + dy + 'px)'; });
    });
  }
  function fxNode(cls, txt, x, y) {
    var n = U.el('span', cls, txt || '');
    n.style.left = x + 'px'; n.style.top = y + 'px';
    el.fx.appendChild(n);
    return n;
  }
  function burst(x, y, n, colors) {
    for (var i = 0; i < n; i++) {
      var sp = fxNode('b-spark', '', x, y);
      var col = (colors || ['#FFD166', '#FFF3B0', '#FF9F2E', '#6FE3FF'])[i % 4];
      sp.style.background = col;
      var a = (360 / n) * i + Math.random() * 22, d = 26 + Math.random() * 30;
      fly(sp, Math.cos(a * Math.PI / 180) * d, Math.sin(a * Math.PI / 180) * d, 320 + i * 12, 'ease-out');
      sp.style.opacity = '0';
      fxLater(function (e) { return function () { e.parentNode && e.parentNode.removeChild(e); }; }(sp), 520);
    }
    var boom = fxNode('b-boom', '', x, y);
    boom.style.transition = 'transform .34s ease-out, opacity .34s ease-out';
    requestAnimationFrame(function () { requestAnimationFrame(function () { boom.style.transform = 'scale(2.6)'; boom.style.opacity = '0'; }); });
    fxLater(function () { boom.parentNode && boom.parentNode.removeChild(boom); }, 460);
  }
  function coinsFly(x, y, n) {
    var hud = el.coinsTarget || (el.who || el.hudRef);
    var tx = hud ? (hud.getBoundingClientRect().left - el.stage.getBoundingClientRect().left + 20) : 40;
    var ty = hud ? (hud.getBoundingClientRect().top - el.stage.getBoundingClientRect().top) : -40;
    for (var i = 0; i < n; i++) {
      var c = fxNode('b-coin', '🪙', x + (Math.random() * 24 - 12), y + (Math.random() * 16 - 8));
      fly(c, tx - x, ty - y, 620 + i * 60, 'cubic-bezier(.2,.7,.3,1)');
      c.style.opacity = '0';
      fxLater(function (e) { return function () { e.parentNode && e.parentNode.removeChild(e); }; }(c), 900);
    }
  }

    /* ---------------- 单题渲染 ---------------- */
  function render(keepSysFail) {
    LOCK = false;
    if (!keepSysFail) sysFail = 0;
    if (S.mon && S.mon.boss) el.mon.classList.add('guard');   /* BOSS 每题举盾，答对破盾后受击 */
    else el.mon.classList.remove('guard', 'guard-break');
    el.judge.hidden = true;
    el.judge.className = 'b-judge';
    if (el.q) el.q.classList.remove('judge-on');
    var q = S.qs[S.i];
    paintHp();
    var sub = CONTENT.subject(S.subj);
    if (q.subj === 'custom') sub = { name: '自定义题', color: '#9F7CFF', ico: '📝' };
    el.tag.innerHTML = '<span class="b-tag-sub" style="background:' + sub.color + '">' + sub.name + '</span>' +
      '<span>' + (QGEN.types[q.ty] ? QGEN.types[q.ty].n : (q.kp || '题目')) + '</span>' +
      (SKILL_NAME[q.skill] ? '<span class="b-tag-skill">' + SKILL_NAME[q.skill] + ' · ' + q.g + '年级</span>' : '');

    var st = '';
    if (q.svg) st += '<div class="b-svg">' + q.svg + '</div>';
    if (q.pic) st += '<div class="b-pic">' + esc(q.pic) + '</div>';
    st += '<div class="b-stem-txt">' + esc(q.stem) + '</div>';
    var cap = hintCap(q);
    if (cap) st += '<div class="b-hint-cap">💡 ' + esc(cap) + '</div>';
    el.stem.innerHTML = st;
    /* 白卡题板从上方滑入：移除后强制重排，保证每题都重新播放入场 */
    el.stem.classList.remove('q-in');
    void el.stem.offsetWidth;
    el.stem.classList.add('q-in');
    /* 提示胶囊与细进度条按题板实测高度下移，长题干两行时也不再相撞；
       open() 可能发生在 App.go('battle') 之前（display:none 时 offsetHeight=0），下一帧再补一次 */
    var syncStemH = function () {
      if (el.q && el.stem) el.q.style.setProperty('--stem-h', el.stem.offsetHeight + 'px');
    };
    syncStemH();
    requestAnimationFrame(syncStemH);

    /* 朗读工具：所有学科均可「读题」，听力题另给示范与慢速（不设倒计时） */
    var tools = '<button class="b-tool b-tool-say" id="bReadStem">🔊 读题</button>';
    if (q.aud) {
      tools += '<button class="b-tool" id="bHear">🔊 听一遍</button>';
      tools += '<button class="b-tool" id="bSlow">🐢 慢一点</button>';
    }
    tools += '<button class="b-tool b-tool-quit" id="bSkip">跳过这题</button>';
    el.tools.innerHTML = tools;
    U.on($('bReadStem'), 'click', function () {
      Sound.sfx('tap');
      speakText(q.stem, $('bReadStem'), S.subj === 'english' ? 'en' : 'zh');
    });
    if (q.aud) {
      U.on($('bHear'), 'click', function () { say(q.aud, q.al, false); });
      U.on($('bSlow'), 'click', function () { say(q.aud, q.al, true); });
      autoPlay(q);
    }
    U.on($('bSkip'), 'click', function () {
      Sound.sfx('tap');
      if (LOCK) return;
      S.skip++;                       /* 跳过不计答错、不收错题，但计入正确率分母，不能白拿三星 */
      S.i++;
      if (S.i >= S.target) return settle();
      render();
    });

    var body = el.body;
    U.clear(body);
    if (el.q) el.q.classList.toggle('num-q', q.k === 'i');   /* 数字键盘题型：左右并排 + 卡片可略微加高 */
    if (q.k === 'c') renderChoice(q, body);
    else if (q.k === 'i') renderNum(q, body);
    else if (q.k === 'j') renderTF(q, body);
    else if (q.k === 'o') renderOrder(q, body);
    else if (q.k === 'read' || q.k === 'say') renderVoice(q, body);
    else renderChoice(q, body);
  }

  /** 知识点提示胶囊：只给方法线索，不泄露答案；无合适线索时返回空串 */
  function hintCap(q) {
    if (!q || q.k === 'read' || q.k === 'say') return '';
    /* 参考视频数学题板下方同样挂浅蓝提示胶囊（如「💡 2+8=8+2」），与课程题一致 */
    var ty = q.ty || '';
    var stem = String(q.stem || '');
    var m, s;
    if (/^\s*\d+\s*[+\-×÷*\/]\s*\d+/.test(stem) || /^calc_|^funmath/.test(ty)) {
      m = stem.match(/(\d+)\s*\+\s*(\d+)\s*(?:=\s*\??)?\s*$/);
      if (m) {
        if (stem.indexOf('=') < 0 && +m[1] !== +m[2]) return m[1] + ' + ' + m[2] + ' = ' + m[2] + ' + ' + m[1];
        return (+m[1] % 10) + (+m[2] % 10) >= 10 ? '个位满十，向十位进 1' : '先算个位，再算十位';
      }
      s = stem.match(/(\d+)\s*-\s*(\d+)\s*(?:=\s*\??)?\s*$/);
      if (s) {
        return (+s[1] >= 10 && (+s[1] % 10) < (+s[2] % 10)) ? '个位不够减，向十位借 1 当 10' : '数位对齐，从个位减起';
      }
      if (stem.indexOf('×') >= 0 || stem.indexOf('*') >= 0) return '想乘法口诀，交换两个数结果不变';
      if (stem.indexOf('÷') >= 0 || stem.indexOf('/') >= 0) return '用乘法口诀反过来想：商 × 除数 = 被除数';
    }
    var MAP = {
      cn_pinyin: '先读准声母和韵母，再看声调', cn_poly: '结合词语意思判断读音',
      cn_shape: '看偏旁部首，想想字义区别', cn_syn: '把词放进句子里读一读',
      cn_poem: '回忆上下句，注意易错字', cn_idiom: '想想成语背后的小故事',
      cn_wrong: '读完整句，找搭配或标点问题', cn_fill: '想想这句话缺了什么词',
      en_listen_word: '仔细听关键词，再对照选项', en_listen_sent: '抓关键词和语气，别急着选',
      en_read_pic: '先看图，再认单词首音', en_read_ipa: '对照音标，注意长短音',
      en_read_gram: '看人称和时态，先排除明显错的', en_read_phon: '拼一拼字母组合的发音',
      en_write_spell: '按读音拆分音节再拼字母', en_write_order: '先找主语，再排动词和宾语',
      en_write_trans: '想想这个词的常见搭配', gn_life: '联系生活经验想一想',
      gn_sci: '想想现象背后的科学道理', gn_safe: '安全第一，选最稳妥的做法',
      gn_cult: '回忆传统节日和习俗'
    };
    if (MAP[ty]) return MAP[ty];
    if (q.kp && /计算|口算|加减|乘除/.test(q.kp)) return '先看清运算符号，再按数位计算';
    return '';
  }

  function say(text, lang, slow) {
    if (!text) return;
    /* 语速必须是数值：原生桥 optDouble 解析不了 'slow' 字符串，会回退成 0.9 反而比默认更快 */
    Voice.speak({ text: text, lang: lang || 'zh', rate: slow ? 0.55 : (Voice.rate() || 0.9), id: 'b' + Date.now() });
  }
  /** 自动判定朗读语种：含汉字→中文，纯字母→英文；默认按学科 */
  function sayLang(text, def) {
    var s = String(text || '');
    if (/[\u4e00-\u9fff]/.test(s)) return 'zh';
    if (/[A-Za-z]/.test(s)) return 'en';
    return def || 'zh';
  }
  /** 清理题干/选项里的标记与占位符，避免 TTS 念出符号 */
  function cleanSay(text) {
    return String(text || '').replace(/<[^>]+>/g, ' ')
      .replace(/[_\uFF3F]{2,}/g, '，').replace(/[🔊📜🧮🔤🔭📝💡✨⭐🎵▶]/g, ' ')
      .replace(/\s+/g, ' ').trim();
  }
  /** 朗读任意文本并给按钮高亮反馈；点击读题/读选项都走这里 */
  function speakText(text, btn, defLang) {
    var t = cleanSay(text);
    if (!t) return Promise.resolve({ ok: false, reason: 'empty' });
    if (btn) btn.classList.add('speaking');
    return Voice.speak({ text: t, lang: sayLang(t, defLang), rate: Voice.rate() || 0.9, id: 'b' + Date.now() })
      .then(function (r) { if (btn) btn.classList.remove('speaking'); return r; });
  }
  function autoPlay(q) {
    if (CONTENT.kindOf(q.ty) === 'listen' && q.aud && Voice.canRead(q.al)) fxLater(function () { if (S && S.qs[S.i] === q) say(q.aud, q.al); }, 220);
  }

  function renderChoice(q, box) {
    var grid = U.el('div', 'b-opts');
    Sound.sfx('tick');                       /* 选项阶梯弹出：轻脆提示音 */
    (q.opts || []).forEach(function (o, i) {
      var b = U.el('button', 'b-opt');
      b.innerHTML = '<span class="b-opt-i">' + 'ABCD'.charAt(i) + '</span><span class="b-opt-t">' + esc(o) + '</span>';
      var sayBtn = U.el('button', 'b-opt-say', '🔊');
      sayBtn.type = 'button';
      sayBtn.setAttribute('aria-label', '朗读选项 ' + esc(o));
      U.on(sayBtn, 'click', function (e) {
        e.stopPropagation();                       /* 只读不答题 */
        Sound.sfx('tap');
        speakText(o, sayBtn, S.subj === 'english' ? 'en' : 'zh');
      });
      b.appendChild(sayBtn);
      /* 左→右阶梯弹出：--i 控制 90ms 延迟，与 opt-in 动画配合 */
      b.style.setProperty('--i', i);
      b.classList.add('opt-in');
      U.on(b, 'click', function () { answer(i === q.ans, i, b); });
      grid.appendChild(b);
    });
    box.appendChild(grid);
  }

  function renderTF(q, box) {
    var grid = U.el('div', 'b-opts b-opts-2');
    Sound.sfx('tick');
    [['✓ 对', 1], ['✗ 错', 0]].forEach(function (p, i) {
      var b = U.el('button', 'b-opt');
      b.innerHTML = '<span class="b-opt-t">' + p[0] + '</span>';
      var sayBtn = U.el('button', 'b-opt-say', '🔊');
      sayBtn.type = 'button';
      U.on(sayBtn, 'click', function (e) { e.stopPropagation(); Sound.sfx('tap'); speakText(p[0], sayBtn, 'zh'); });
      b.appendChild(sayBtn);
      b.style.setProperty('--i', i);
      b.classList.add('opt-in');
      U.on(b, 'click', function () { answer(!!q.ans === !!p[1], p[0], b); });
      grid.appendChild(b);
    });
    box.appendChild(grid);
  }

  var numBuf = '', numAutoTimer = null, numSubmit = null;
  /** 数学键盘复刻：1-9 / 0 / × 共 11 键一行，答案逐位显示在题板等号后，可退格修正 */
  function renderNum(q, box) {
    numBuf = ''; numAutoTimer = null;
    var view = U.el('span', 'b-num-inline');
    var stemTxt = el.stem.querySelector('.b-stem-txt');
    if (stemTxt) stemTxt.appendChild(view);
    numBack = U.el('button', 'b-num-back', '⌫');
    numBack.type = 'button';
    numBack.setAttribute('aria-label', '退格');
    numBack.hidden = true;
    U.on(numBack, 'click', function () {
      if (LOCK || !numBuf) return;
      numBuf = numBuf.slice(0, -1);
      if (numAutoTimer) { clearTimeout(numAutoTimer); numAutoTimer = null; }
      paintNumView(view);
      numBack.hidden = !numBuf;
      Sound.sfx('tap');
    });
    if (stemTxt) stemTxt.appendChild(numBack);
    paintNumView(view);
    var pad = U.el('div', 'b-num-pad');
    '1234567890'.split('').forEach(function (c) { pad.appendChild(numKey(c, view, q)); });
    var ok = U.el('button', 'b-key b-key-go'); ok.textContent = '×';
    ok.setAttribute('aria-label', '提交答案');
    numSubmit = ok;
    U.on(ok, 'click', function () { submitNum(q, view, ok); });
    pad.appendChild(ok);
    box.appendChild(pad);
  }
  function numKey(c, view, q) {
    var b = U.el('button', 'b-key'); b.textContent = c;
    U.on(b, 'click', function () {
      if (LOCK || numBuf.length >= 5) return;
      numBuf += c; paintNumView(view); Sound.sfx('tick'); keyHit(b);
      if (numBack) numBack.hidden = false;
      var need = String(norm(q.ans)).length;
      if (need > 0 && numBuf.length >= need) {
        if (numAutoTimer) clearTimeout(numAutoTimer);
        numAutoTimer = later(function () { submitNum(q, view, numSubmit); }, 260);
      }
    });
    return b;
  }
  function submitNum(q, view, ok) {
    if (LOCK) return;
    if (!numBuf || numBuf === '-') { U.toast('先填个数字'); return; }
    if (numAutoTimer) { clearTimeout(numAutoTimer); numAutoTimer = null; }
    var isOk = norm(numBuf) === norm(q.ans);
    paintNumView(view, isOk, q.ans);
    if (ok) keyHit(ok);
    answer(isOk, numBuf, null, ok ? [ok] : []);
  }
  /** 题板内联答案槽：逐位弹出，判定后正确位绿、错误位红 */
  function paintNumView(view, judged, ans) {
    U.clear(view);
    if (judged === undefined) {
      if (!numBuf) return;
      numBuf.split('').forEach(function (ch, i) {
        var d = U.el('b', 'b-digit', ch);
        d.style.setProperty('--i', i);
        view.appendChild(d);
      });
      return;
    }
    var right = norm(String(ans == null ? '' : ans)), cur = numBuf;
    var len = Math.max(right.length, cur.length);
    for (var i = 0; i < len; i++) {
      var c = cur.charAt(i), r = right.charAt(i);
      var d2 = U.el('b', 'b-digit ' + (c && c === r ? 'ok' : 'no'), c || '·');
      d2.style.setProperty('--i', i);
      view.appendChild(d2);
    }
  }
  function keyHit(b) {
    b.classList.remove('key-hit');
    void b.offsetWidth;
    b.classList.add('key-hit');
    fxLater(function () { b.classList.remove('key-hit'); }, 180);
  }
  function norm(v) { return String(v).replace(/\s/g, '').replace(/^0+(?=\d)/, '').replace('-0', '0'); }

  function renderOrder(q, box) {
    var chips = (q.w || q.ans || []).slice();
    var ans = [];
    var slots = U.el('div', 'b-order-slots');
    var pool = U.el('div', 'b-order-pool');
    var draw = function () {
      U.clear(slots); U.clear(pool);
      ans.forEach(function (i) { slots.appendChild(chip(chips[i], i)); });
      if (!ans.length) slots.appendChild(U.el('span', 'b-order-hint', '按顺序点下面的单词'));
      chips.forEach(function (c, i) { if (ans.indexOf(i) < 0) pool.appendChild(chip(c, i)); });
      var go = U.el('button', 'b-go'); go.textContent = '攻击！';
      U.on(go, 'click', function () {
        var mine = ans.map(function (i) { return chips[i]; }).join(' ');
        var right = (q.ans || []).map(String).join(' ');
        answer(norm(mine).toLowerCase() === norm(right).toLowerCase(), mine, null, [go]);
      });
      pool.appendChild(go);
    };
    var chip = function (c, i) {
      var b = U.el('button', 'b-chip'); b.textContent = c;
      U.on(b, 'click', function () {
        var at = ans.indexOf(i);
        if (at >= 0) ans.splice(at, 1); else ans.push(i);
        Sound.sfx('tap'); draw();
      });
      return b;
    };
    draw();
    box.appendChild(slots); box.appendChild(pool);
  }

  /* -------- 口语 / 朗读题：大麦克风 + 重录 + 降级 -------- */
  function renderVoice(q, box) {
    var isRead = q.k === 'read';
    var wrap = U.el('div', 'b-voice');
    if (isRead && q.say) wrap.appendChild(U.el('div', 'b-voice-target', esc(q.say)));
    var row = U.el('div', 'b-voice-row');
    if (q.aud) {
      var demo = U.el('button', 'b-voice-demo'); demo.innerHTML = '🔊 听示范';
      U.on(demo, 'click', function () { say(q.aud, q.al, false); });
      row.appendChild(demo);
    }
    var mic = U.el('button', 'b-mic'); mic.innerHTML = '<span class="b-mic-ico">🎙️</span><span class="b-mic-txt">按一下，开始说</span>';
    row.appendChild(mic);
    wrap.appendChild(row);
    var heard = U.el('div', 'b-voice-heard', '说完会自动判断，不会超时，慢慢来～');
    wrap.appendChild(heard);
    var acts = U.el('div', 'b-voice-acts');
    wrap.appendChild(acts);
    box.appendChild(wrap);

    var busy = false;
    var record = function () {
      if (busy || LOCK) return;
      busy = true;
      mic.classList.add('rec');
      mic.querySelector('.b-mic-txt').textContent = '正在听你说…（再按一下可停止）';
      heard.textContent = '🔴 录音中，声音大一点～';
      var p = Voice.listen(q.al || 'zh');
      var done = function (res) {
        busy = false;
        mic.classList.remove('rec');
        mic.querySelector('.b-mic-txt').textContent = '再说一次';
        acts.innerHTML = '';
        if (!res || res.fail) {
          heard.textContent = '没听清：' + (Voice.FAIL_REASON[(res && res.reason) || 'not_understood'] || '再说一次吧～');
          return sysFailPath(q, acts);
        }
        heard.innerHTML = '我听到：<b>' + esc(res.text || '') + '</b>';
        var j = Voice.judge(res, q);
        if (j.verdict === 'system') {
          heard.textContent = '环境有点吵，靠近一点再试试（不会算错哦）';
          return sysFailPath(q, acts);
        }
        sysFail = 0;
        answer(j.verdict === 'right', res.text, null, [mic]);
      };
      p.then(done, function (e) { done({ fail: true, reason: (e && e.reason) || 'error' }); });
    };
    /* 只绑一次：录音中按下=停止，空闲按下=开始（避免重说一次就多叠一个监听） */
    U.on(mic, 'click', function () { if (busy) Voice.stopListen(); else record(); });

    if (!Voice.canSay()) {
      heard.textContent = '这台设备暂时不能语音作答，可以先听示范再自己读一遍，读完自己确认。';
      acts.innerHTML = '';
      var self = U.el('button', 'b-go'); self.textContent = isRead ? '我读完了 ✔' : '我说完了 ✔';
      U.on(self, 'click', function () { answer(true, 'self', null, [self]); });
      acts.appendChild(self);
    }
  }

  /* 连续系统失败：不判错，提供降级选项（FRD §2.3 第 5 步） */
  function sysFailPath(q, acts) {
    sysFail++;
    U.clear(acts);
    if (sysFail >= 2) {
      var t = U.el('div', 'b-voice-note', '一直听不清，我们换个方式，不影响闯关～');
      acts.appendChild(t);
      var sw = U.el('button', 'b-voice-alt'); sw.textContent = '🔄 换一道题';
      U.on(sw, 'click', function () { S.skip++; S.i++; if (S.i >= S.target) return settle(); render(); });
      acts.appendChild(sw);
      var okBtn = U.el('button', 'b-voice-alt'); okBtn.textContent = '✅ 听示范跟读，我自己确认';
      U.on(okBtn, 'click', function () { say(q.aud || q.say, q.al, false); answer(true, 'self', null, [okBtn]); });
      acts.appendChild(okBtn);
      sysFail = 0;
    } else {
      var again = U.el('button', 'b-go'); again.textContent = '再试一次 🎙️';
      U.on(again, 'click', function () { render(true); });
      acts.appendChild(again);
    }
  }

  /* ---------------- 判定与反馈 ---------------- */
  /* 参考视频：答对后选项变绿 + 弹道命中，答错后怪物嘲讽并停留展示正确答案与解析
     反馈停留窗口从原先 820ms 延长到可读时长，末尾 280ms 淡出，不闪一下就消失 */
  var FEEDBACK_MS = { right: 1450, wrong: 2150 };
  function answer(ok, given, btn, extraLock) {
    if (LOCK || !S) return;
    LOCK = true;
    if (numBack) numBack.hidden = true;
    if (extraLock) extraLock.forEach(function (b) { b && (b.disabled = true); });
    var q = S.qs[S.i];
    stopVoiceSoon();

    if (ok) {
      S.right++; S.combo++; S.best = Math.max(S.best, S.combo);
      if (btn) btn.classList.add('good');
      attack(q);
      banner('right', pickYes(), q);
      Sound.sfx('right');
      if (Store.settings().shake && U.vibrate) U.vibrate(S.combo >= 3 ? [10, 24, 10] : [16]);
      Store.addAnswer(true, q);
      if (q.__redo) Store.onRedo(q.id, true);
      Store.bumpCombo(S.best);
      S.coins += 2 + (S.combo >= 3 ? 1 : 0);
    } else {
      S.wrong++; S.combo = 0;
      if (btn) { btn.classList.add('bad'); btn.classList.add('shake'); }
      dodge();
      banner('wrong', q.hint || '差一点点～', q);
      Sound.sfx('wrong');
      Store.addAnswer(false, q);
      try {
        if (q.__redo) Store.onRedo(q.id, false);
        else { q.__mode = S.mode; q.__lv = S.level; Store.addMistake(q, given); }
      } catch (e) {}
      markRight(q);
    }
    paintHp();
    var hold = ok ? FEEDBACK_MS.right : FEEDBACK_MS.wrong;
    later(function () {
      el.judge.classList.remove('judge-in');   /* 入场动画 both 会锁住 opacity，先卸掉才能平滑淡出 */
      el.judge.classList.add('judge-out');
    }, Math.max(200, hold - 280));
    later(function () {
      S.i++;
      if (S.i >= S.target) return settle();
      if (S.mon && S.hp <= 0) nextMonster(false);
      render();
    }, hold);
  }

  function stopVoiceSoon() { try { Voice.stopListen(); Voice.stopSpeak(); } catch (e) {} }

  /** 一次攻击演出（总时长压在 820ms 锁定窗口内）：
      0ms 冲刺 → 60ms 弹道出发 → 320ms 命中（爆星/击退/白闪/伤害飘字/连击印章）
      → 560ms 怪物爆裂掉币 */
  function attack(q) {
    var crit = S.combo >= 3;
    var dmg = 1 + (crit ? 0.5 : 0);
    S.hp = Math.max(0, S.hp - 1);
    /* BOSS 举盾：答对先从主角思维气泡掷出道具破盾，再接弹道命中（参考视频「道具破盾」） */
    var hero = el.hero.querySelector('.b-hero-img, .b-hero-emoji') || el.hero;
    var from = rectIn(hero, el.fx), to = rectIn(el.monIco, el.fx);
    if (el.mon.classList.contains('guard')) {
      el.mon.classList.remove('guard');
      el.mon.classList.add('guard-break');
      Sound.sfx('prop');
      var bubble = el.hero.querySelector('.b-hero-bubble');
      var pf = rectIn(bubble || el.hero, el.fx);
      var prop = fxNode('b-prop-throw', (bubble && bubble.textContent) || '🔨', pf.x + 8, pf.y - 12);
      fly(prop, to.x - pf.x - 16, to.y - pf.y - 10, 260, 'cubic-bezier(.2,.6,.4,1)');
      fxLater(function () { prop.parentNode && prop.parentNode.removeChild(prop); }, 380);
    }

    /* 冲刺幅度按实测「主角→怪物」距离给 CSS 变量，铺满整屏后不再用写死的 86px */
    el.hero.style.setProperty('--lunge-x', Math.round((to.x - from.x) * 0.42) + 'px');
    el.hero.style.setProperty('--lunge-y', Math.round((to.y - from.y) * 0.28) - 8 + 'px');
    el.hero.classList.add('atk');
    Sound.sfx('swing');

    /* 弹道 + 拖尾（非机甲主题加水弹蓝光，呼应参考视频水枪水滴） */
    var sh = TH().shot, water = !TH().monArt ? ' b-shot-water' : '';
    var shot = fxNode('b-shot' + water, crit ? sh[1] : ((S.mon && S.mon.boss) ? sh[2] : sh[0]), from.x + 6, from.y - 16);
    fly(shot, to.x - from.x, to.y - from.y + 8, 260, 'cubic-bezier(.2,.55,.5,1)');
    shot.style.opacity = '0';
    for (var i = 0; i < 4; i++) {
      var tr = fxNode('b-trail', '', from.x + 6, from.y - 16);
      tr.style.opacity = String(0.5 - i * 0.08);
      fly(tr, (to.x - from.x) * (0.55 + i * 0.1), (to.y - from.y) * (0.55 + i * 0.1), 200 + i * 30, 'ease-out');
      tr.style.opacity = '0';
      (function (e) { fxLater(function () { e.parentNode && e.parentNode.removeChild(e); }, 420); })(tr);
    }
    fxLater(function () { shot.parentNode && shot.parentNode.removeChild(shot); }, 520);

    /* 命中 */
    later(function () {
      el.mon.classList.add('hit');
      if (el.flash) { el.flash.classList.add('go'); fxLater(function () { el.flash.classList.remove('go'); }, 300); }
      burst(to.x, to.y, crit ? 14 : 9);
      if (water) {
        var sp = fxNode('b-splash', '', to.x, to.y);
        fxLater(function () { sp.parentNode && sp.parentNode.removeChild(sp); }, 500);
      }
      Sound.sfx('hit');
      if (crit) { Sound.sfx('combo'); comboStamp(); }
      if (S.combo >= 4 && el.stage) {
        el.stage.classList.add('hot', 'quake');
        fxLater(function () { el.stage.classList.remove('hot', 'quake'); }, 1200);
      }
      pop('-' + (dmg % 1 ? dmg.toFixed(1) : dmg) + (crit ? ' ×1.5' : ''), 0, 0, crit ? '#FF9F2E' : '#FF5F7E');
      paintHp();
      fxLater(function () { el.hero.classList.remove('atk'); el.mon.classList.remove('hit', 'guard-break'); }, 560);

      /* 击杀：旋转爆裂 + 金币飞向 HUD */
      if (S.hp <= 0) {
        Store.addMonsters(1);
        el.mon.classList.add('die');
        Sound.sfx('boom');
        burst(to.x, to.y, 16, TH().fx);
        coinsFly(to.x, to.y, crit ? 6 : 4);
        pop(S.ico + ' ' + TH().ko, 0, -40, '#5BE0A8');
      }
    }, 320);
  }

  /** 连击印章（趣味算数式的「COMBO ×N」砸屏） */
  function comboStamp() {
    var n = U.el('div', 'b-combo', '💥 ' + S.combo + ' 连击 ×' + (S.combo >= 6 ? '3' : '1.5'));
    el.fx.appendChild(n);
    fxLater(function () { n.parentNode && n.parentNode.removeChild(n); }, 950);
  }

  /** 答错：怪物大笑嘲讽并举盾躲开（不扣血、不结束、不刺耳；与 2150ms 解析停留同频） */
  function dodge() {
    el.mon.classList.add('taunt');
    if (S.mon && (S.mon.boss || S.mon.move === 'shield')) el.mon.classList.add('guard');
    Sound.sfx('taunt');
    pop('躲开了～', 0, -18, '#FFC46B');
    fxLater(function () { el.mon.classList.remove('taunt'); }, 1400);
  }

  /** 飘字锚定「怪物受击点」（全屏演出下屏幕中央已无意义），dx/dy 为相对锚点的像素偏移 */
  function pop(txt, dx, dy, color) {
    var s = U.el('span', 'b-pop', esc(txt));
    s.style.color = color || '#fff';
    var m = rectIn(el.monIco, el.fx);
    var w = Math.max(1, el.fx.clientWidth), h = Math.max(1, el.fx.clientHeight);
    s.style.left = Math.round(m.x / w * 100) + '%';
    s.style.top = Math.round(m.y / h * 100) + '%';
    s.style.marginLeft = (dx || 0) + 'px';
    s.style.marginTop = (dy || 0) + 'px';
    el.fx.appendChild(s);
    fxLater(function () { s.parentNode && s.parentNode.removeChild(s); }, 900);
  }

  function banner(kind, text, q) {
    var j = el.judge;
    j.hidden = false;
    j.className = 'b-judge ' + kind;
    void j.offsetWidth;                          /* 重启动画，连续快答也有清晰入场 */
    j.classList.add('judge-in');
    if (el.q) el.q.classList.add('judge-on');   /* 解析要两行，临时抬高卡片（特效层仍在其上） */
    var html = '<div class="b-judge-main">' + (kind === 'right' ? '⚔️ ' : '💛 ') + esc(text) + '</div>';
    var at = ansText(q);
    if (kind === 'wrong') {
      if (at) html += '<div class="b-judge-ans">' + (q.k === 'say' || q.k === 'read' ? '可以说：' : '正确答案：') + '<b>' + esc(at) + '</b></div>';
      if (Store.settings().showAnswer && q.why) html += '<div class="b-judge-why">' + esc(q.why) + '</div>';
      if (Store.settings().showAnswer) html += '<div class="b-judge-tip">已放进入错题本，练两次就掌握啦。</div>';
    } else if (at) {
      /* 答对也把正确答案留屏，帮助孩子再确认一次，不只看一闪而过的绿框 */
      html += '<div class="b-judge-ans">答对啦：<b>' + esc(at) + '</b></div>';
    }
    j.innerHTML = html;
  }
  function ansText(q) {
    var t = q.ansText;
    if (t == null || t === 'undefined' || t === 'null') t = '';
    if (!t && q.k === 'c') t = (q.opts || [])[q.ans];
    if (!t && q.k === 'j') t = q.ans ? '对' : '错';
    if (!t && q.k === 'o') t = (q.ans || []).join(' ');
    /* 口语/朗读题没有「标准答案」，用示范说法代替 */
    if (!t && (q.say || q.al)) t = q.say || q.al;
    if (!t && Array.isArray(q.kws) && q.kws.length) t = q.kws.join('、');
    if (t == null || t === 'undefined' || t === 'null') t = '';
    return String(t);
  }
  function markRight(q) {
    var opts = el.body.querySelectorAll('.b-opt');
    for (var i = 0; i < opts.length; i++) {
      var idx = 'ABCD'.indexOf((opts[i].querySelector('.b-opt-i') || {}).textContent || '');
      if (idx === q.ans || opts[i].textContent.indexOf(ansText(q)) >= 0) opts[i].classList.add('is-right');
    }
  }
  function pickYes() { return U.pick(['攻击成功！', '答对啦，打到了！', '就是这样，继续！', '好厉害，命中！']); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  /* ---------------- 结算 ---------------- */
  function settle() {
    LOCK = true;
    stopVoiceSoon();
    var secs = Math.round((Date.now() - S.started) / 1000);
    var rate = S.right / Math.max(1, S.right + S.wrong + (S.skip || 0));
    var stars = rate >= 0.9 ? 3 : (rate >= 0.7 ? 2 : 1);      // 完成题量必为 1★ 以上，不设门槛
    var perfect = S.wrong === 0 && (S.skip || 0) === 0 && S.right >= S.target && S.target >= 8;
    var rec = {
      t: Date.now(), mode: S.mode, subj: S.subj, mod: S.mod, level: S.level, grade: S.grade, d: S.diff,
      sec: secs, n: S.right + S.wrong + (S.skip || 0), right: S.right, rate: Math.round(rate * 100), combo: S.best, stars: stars
    };
    Store.addRecord(rec);
    try { Store.backupNow(); } catch (e) {}
    var coins = S.coins + stars * 6 + (perfect ? 20 : 0);
    Store.addCoins(coins);
    var gainMin = 0;
    if (S.mode === 'quest') {
      var st = Store.settings();
      gainMin = (S.mon && S.mon.boss) ? (st.minPerBoss || 25) : (st.minPerLevel || 15);
      Store.addMinutes(gainMin);
      Store.recordResult(S.subj, S.level, stars, S.right, perfect);
    }
    Sound.sfx(stars >= 3 ? 'win' : 'clear');
    if (el.hero) { el.hero.classList.add('cheer'); fxLater(function () { el.hero.classList.remove('cheer'); }, 900); }
    if (root) root.classList.add('b-clear');   /* 第 1 段：舞台柔化淡出，聚光留给主角欢呼 */
    if (Store.settings().shake && U.vibrate) U.vibrate([12, 40, 12]);
    showResult(stars, coins, gainMin, secs, perfect);
  }

  function starRow(n) {
    var h = '';
    for (var i = 0; i < 3; i++) h += '<b class="' + (i < n ? 'on' : 'off') + '">' + (i < n ? '⭐' : '☆') + '</b>';
    return h;
  }
  function showResult(stars, coins, mins, secs, perfect) {
    var oldO = document.querySelector('#screen-battle .b-over') || document.querySelector('.b-over');
    if (oldO && oldO.parentNode) oldO.parentNode.removeChild(oldO);
    var o = U.el('div', 'b-over in');
    var canNext = S.mode === 'quest' && S.level < CONTENT.levelCount() && Store.isUnlocked(S.subj, S.level + 1);
    var isQuest = S.mode === 'quest';
    var nextSubj = S.subj, nextLv = S.level + 1;
    o.innerHTML =
      '<div class="b-over-card">' +
      '  <div class="b-over-title"><span class="b-over-scroll">📜</span>' + (isQuest ? (perfect ? '🌟 全部答对！' : '🎉 通关成功！') : (perfect ? '🌟 全部答对，错题清空！' : '👍 练习完成！')) + '</div>' +
      '  <div class="b-stars">' + starRow(stars) + '</div>' +
      '  <div class="b-over-grid">' +
      '    <div><b>' + S.target + '</b><span>本题量</span></div>' +
      '    <div><b>' + S.right + '</b><span>答对</span></div>' +
      '    <div><b>' + Math.round(S.right / Math.max(1, S.right + S.wrong + (S.skip || 0)) * 100) + '%</b><span>正确率</span></div>' +
      '    <div><b>' + S.best + '</b><span>最高连击</span></div>' +
      '    <div><b>' + U.fmtMin(secs / 60) + '</b><span>用时</span></div>' +
      '    <div><b>+' + coins + '</b><span>金币' + (mins ? ' · +' + mins + '′' : '') + '</span></div>' +
      '  </div>' +
      '  <div class="b-over-msg">' + overMsg(stars) + '</div>' +
      '  <div class="b-over-btns">' +
      (canNext ? '    <button class="b-btn main" id="ovNext">下一关 ▶</button>' : '') +
      '    <button class="b-btn' + (isQuest ? ' main' : '') + '" id="ovAgain">' + (S.mode === 'redo' ? '再练一遍错题' : (isQuest ? '重玩本关' : '再来一组')) + '</button>' +
      '    <button class="b-btn" id="ovBack">' + (isQuest ? '返回地图' : '返回') + '</button>' +
      '  </div>' +
      '</div>';
    root.appendChild(o);
    /* 第 2 段：3 颗星依次砸落，与 CSS starDrop 的 0.12/0.36/0.60s 对齐 */
    for (var si = 0; si < stars; si++) {
      (function (idx) { later(function () { Sound.sfx('star'); }, idx * 240 + 120); })(si);
    }
    U.on($('ovNext'), 'click', function () {
      var cfg = { subj: nextSubj, level: nextLv };
      playBridge(function () { Battle.startLevel(cfg.subj, cfg.level); }, o);
    });
    U.on($('ovAgain'), 'click', function () { closeOverlay(o); if (S.mode === 'redo') Mistakes.redo(null); else open(S.cfg); });
    U.on($('ovBack'), 'click', function () { closeOverlay(o); leave(); });
    confetti();
    checkBadges(stars, perfect);
    /* 全对时错题本里可能仍留历史错题，是否清理由徽章/错题本逻辑负责 */
  }
  /** 第 4 段：过关过桥演出（双绳 → 木板逐块铺设 → 主角过桥 → 视差滚动 → 淡出进入下一关） */
  function playBridge(done, overlay) {
    closeBridge();
    if (overlay) closeOverlay(overlay);
    var b = U.el('div', 'b-bridge');
    var hero = TH().hero || (Store.profile() || {}).avatar || '🦊';
    var planks = '', n = 10;
    for (var i = 0; i < n; i++) planks += '<i class="b-bridge-plank" style="--i:' + i + '"></i>';
    b.innerHTML =
      '<div class="b-bridge-bg b-far">☁️　☁️　☁️</div>' +
      '<div class="b-bridge-bg b-mid">🌳　🍄　🏠　🌳　🍄</div>' +
      '<div class="b-bridge-rope r1"></div><div class="b-bridge-rope r2"></div>' +
      '<div class="b-bridge-planks">' + planks + '</div>' +
      '<div class="b-bridge-cliff l"></div><div class="b-bridge-cliff r"></div>' +
      '<div class="b-bridge-chest">🎁</div>' +
      '<div class="b-bridge-hero">' + esc(hero) + '</div>' +
      '<button class="b-bridge-skip" id="bBridgeSkip">跳过 ▶</button>';
    root.appendChild(b);
    bridgeEl = b;
    var finished = false;
    var finish = function () {
      if (finished) return;
      finished = true;
      closeBridge();
      done();
    };
    U.on($('bBridgeSkip'), 'click', function () { Sound.sfx('tap'); finish(); });
    for (var k = 0; k < n; k++) {
      if (k % 2 === 0) (function (idx) { later(function () { Sound.sfx('tick'); }, idx * 120 + 60); })(k);
    }
    later(function () { Sound.sfx('swing'); }, 1350);
    later(finish, 3200);
  }
  /** 关卡开场演出：木笼主角 → 法师举权杖 → 宝箱落地 → 雨丝飘落（约 1.9s，可跳过） */
  function playIntro() {
    closeIntro();
    if (!root || !S) return;
    var hero = TH().hero || (Store.profile() || {}).avatar || '🦊';
    var mage = S.mon ? monIco(S.mon, S.mi) : '🐛';
    var d = U.el('div', 'b-intro');
    d.innerHTML =
      '<div class="b-intro-rain"></div>' +
      '<div class="b-intro-cap">第 ' + (S.level || 1) + ' 关 · ' + esc(el.mode.textContent || '') + '</div>' +
      '<div class="b-intro-cage"><span>' + esc(hero) + '</span><i>🔒</i></div>' +
      '<div class="b-intro-mage"><span>' + esc(mage) + '</span><i>🪄</i></div>' +
      '<div class="b-intro-chest">🎁</div>' +
      '<button class="b-intro-skip" id="bIntroSkip">跳过 ▶</button>';
    root.appendChild(d);
    introEl = d;
    var finished = false;
    var finish = function () { if (finished) return; finished = true; closeIntro(); };
    U.on($('bIntroSkip'), 'click', function () { Sound.sfx('tap'); finish(); });
    Sound.sfx('spawn');
    later(finish, 1900);
  }
  function closeOverlay(o) { o.parentNode && o.parentNode.removeChild(o); }
  function overMsg(s) {
    if (s === 3) return '太强了，怪兽被你打得落花流水！';
    if (s === 2) return '很棒！错的那几题看一眼，下次就能三星。';
    return '完成就是进步，错题本里帮你记着它们～';
  }

  function checkBadges(stars, perfect) {
    Store.giveBadge('first');
    if (S.best >= 8) Store.giveBadge('combo8');
    var st = ['chinese', 'english', 'math', 'general'];
    st.forEach(function (k) {
      var need = { chinese: 'c10', english: 'e10', math: 'm10', general: 'g10' }[k];
      if (Store.starsOf(k) >= 15) Store.giveBadge(need);
    });
    if (Store.clearsOf(S.subj) >= 10 && perfect) Store.giveBadge('perfect1');
    if (S.level === 10 && stars >= 1) Store.giveBadge('boss4');
    if (Store.totalStars() >= 60) Store.giveBadge('star60');
    if (Store.totalStars() >= 120) Store.giveBadge('king');
    if ((Store.profile() || {}).grade >= 5 && S.level >= 1) Store.giveBadge('grade6');
    var days = (Store.all().data[Store.profileId()].stats.days || 0);
    if (days >= 7) Store.giveBadge('day7');
    if (st.every(function (k) { return Store.clearsOf(k) >= 10; })) Store.giveBadge('all');
    var used = {};
    Object.keys(Store.typeStats()).forEach(function (ty) { var t = QGEN.types[ty]; if (t) used[t.skill] = 1; });
    if (used.L && used.S && used.R && used.W) Store.giveBadge('allSkill');
    if (Store.settings().autoRemoveMistake && Store.mistakeCount() === 0 && Store.all().data[Store.profileId()].stats.clears > 0) Store.giveBadge('zeroMistake');
  }

  function confetti() {
    var layer = U.el('div', 'b-confetti');
    for (var i = 0; i < 26; i++) {
      var c = U.el('span', 'b-conf', U.pick(['🎉', '⭐', '✨', '🎊', '🍬']));
      c.style.left = (Math.random() * 100) + '%';
      c.style.animationDelay = (Math.random() * 0.6) + 's';
      c.style.fontSize = (16 + Math.random() * 16) + 'px';
      layer.appendChild(c);
    }
    root.appendChild(layer);
    fxLater(function () { layer.parentNode && layer.parentNode.removeChild(layer); }, 2400);
  }

  function leave() {
    invalidate();
    S = null; LOCK = false;
    try { Store.backupNow(); } catch (e) {}
    try { Voice.stopListen(); Voice.stopSpeak(); } catch (e) {}
    Sound.stopBgm && Sound.stopBgm();
    App.go('map');
    GameMap.scrollToCurrent && GameMap.scrollToCurrent();
  }

  function startLevel(subj, lv, opts) {
    var stored = Store.difficulty(subj, (opts && opts.mod) || null);
    /* 闯关从最简单开始：难度随关卡爬升（1-3 关最容易 → 4-7 关中等 → 8-10 关最难），且不超过家长设置 */
    var lvD = lv <= 3 ? 1 : (lv <= 7 ? 2 : 3);
    var cfg = { subj: subj, level: lv, mode: 'quest', difficulty: Math.min(stored, lvD) };
    if (subj === 'math') cfg.mod = (opts && opts.mod) || defaultMathMod();
    var r = open(cfg);
    if (r) playIntro();
    return r;
  }
  function defaultMathMod() {
    var m = Store.settings().modules || {};
    return (m.math && m.math.fun && !m.math.calc) ? 'fun' : 'calc';
  }
  function startPractice(cfg) { return open(cfg); }
  function stop() { invalidate(); S = null; LOCK = false; stopVoiceSoon(); }
  function running() { return !!S; }
  function state() { return S; }

  global.Battle = { open: open, startLevel: startLevel, startPractice: startPractice, stop: stop, running: running, state: state, leave: leave, defaultMathMod: defaultMathMod, THEMES: THEMES, theme: TH, monIco: monIco };
})(window);
