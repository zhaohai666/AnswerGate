/* battle.js —— 战斗式答题（FRD §2）· v6.4 无角色场景演出
   核心规则（不变）：
   1) 只有答对才推进：答对一题点亮一处进度信物、场景进度条前进一格、连击 +1
   2) 答错不扣进度、不结束游戏：温和提示 + 正确答案 + 自动收录错题，连击归零
   3) 全程无倒计时、无时间压力；用时只作后台统计
   4) 听说题严格区分「答错」与「没听清」：系统失败不判错、不收错题、连击不归零
   5) 完成目标答题量即通关，不设正确率门槛
   演出层（v6.4）：去掉全部打怪角色与弹道/冲刺/嘲讽动画，改为纯场景动画——
   · 题板白卡滑入 + 浅蓝知识点胶囊 + 橙色选项阶梯弹出 + 答对选中项变绿
   · 进度驱动 6 幕场景（蘑菇草甸 → 池塘木桥 → 悬崖瀑布 → 冰雪洞窟 → 答题赛道 → 星之门）
     跨幕时播放「木板过场」：细绳拉出 → 木板逐块铺设 → 镜头横移 → 新场景入场
   · 结算：聚光圆环里的答案之门 + 三星依次砸落 → 蓝紫奖励卡 → 过桥铺板进入下一关
   全部定时器走 later()/fxLater()，退出/重开对局即作废，不留残留回调。 */
(function (global) {
  'use strict';

  var S = null;                 // 当前对局状态
  var LOCK = false;             // 结果展示期锁点击
  var sysFail = 0;              // 连续系统失败次数
  var SESSION = 0;              // 对局代号：退出/重开后作废旧回调
  var timers = [];              // 当前对局的逻辑定时器
  var fxTimers = [];            // 纯演出/清理定时器，同样随对局作废
  var root = null, el = {};
  var bridgeEl = null;          // 过关过桥演出层
  var introEl = null;           // 关卡开场演出层
  var transitEl = null;         // 进度场景切换过场层
  var numBack = null;           // 数字键盘退格按钮
  var numBuf = '', numAutoTimer = null, numSubmit = null;

  var SKILL_NAME = { L: '听', S: '说', R: '读', W: '写' };
  var FEEDBACK_MS = { right: 1450, wrong: 2150 };

  /* 内联矢量图标（不用 emoji，避免不同机型字体差异） */
  var ICO_SPK = '<svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true"><path fill="currentColor" d="M4 9v6h4l5 4V5L8 9H4zm11.5 3a4.5 4.5 0 0 0-2.5-4v8a4.5 4.5 0 0 0 2.5-4z"/></svg>';
  var ICO_SCROLL = '<svg viewBox="0 0 48 48" aria-hidden="true"><g stroke="#5B3B12" stroke-width="2.5" stroke-linejoin="round"><rect fill="#FFE2A8" x="10" y="8" width="28" height="32" rx="5"/><path fill="#F4C77A" d="M6 36 q4 -6 8 0 v6 h-8 z"/><path fill="#F4C77A" d="M34 36 q4 -6 8 0 v6 h-8 z"/><path d="M16 17 h16 M16 24 h16 M16 31 h10" stroke-linecap="round"/></g></svg>';

  function $(id) { return root.querySelector('#' + id); }
  function SCENES() { return global.Scenes ? global.Scenes.list() : [{ key: 'meadow', name: '蘑菇草甸', weather: 'rain' }]; }
  function closeBridge() { if (bridgeEl && bridgeEl.parentNode) bridgeEl.parentNode.removeChild(bridgeEl); bridgeEl = null; }
  function closeIntro() { if (introEl && introEl.parentNode) introEl.parentNode.removeChild(introEl); introEl = null; }
  function closeTransit() { if (transitEl && transitEl.parentNode) transitEl.parentNode.removeChild(transitEl); transitEl = null; }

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
  function clearTimers() { timers.forEach(clearTimeout); timers = []; }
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
  function clearFxTimers() { fxTimers.forEach(clearTimeout); fxTimers = []; }
  function invalidate() {
    clearTimers(); clearFxTimers(); closeBridge(); closeIntro(); closeTransit();
    var ov = document.querySelector('#screen-battle .b-over');
    if (ov && ov.parentNode) ov.parentNode.removeChild(ov);
    var cf = document.querySelector('#screen-battle .b-confetti');
    if (cf && cf.parentNode) cf.parentNode.removeChild(cf);
    if (el.fx) U.clear(el.fx);
    if (root) root.classList.remove('b-clear');
    numBack = null; numAutoTimer = null; numSubmit = null;
    SESSION++;
  }

  /* ---------------- 场景主题（只换场景配色与远景，不出现任何角色） ---------------- */
  var THEMES = {
    plant: { key: 'plant', n: '绿野森林', chip: '🌿', tip: '暖阳绿野 · 细雨蘑菇林' },
    ultra: { key: 'ultra', n: '星光峡谷', chip: '✨', tip: '暮光星空 · 萤火与极光' },
    robot: { key: 'robot', n: '未来钢城', chip: '🏙️', tip: '钢铁天际线 · 能量光柱', city: true }
  };
  function TH() { var k = (Store.settings() || {}).theme; return THEMES[k] || THEMES.plant; }

  /* ---------------- 渲染骨架 ---------------- */
  function mount() {
    root = document.getElementById('screen-battle');
    if (!root || root.dataset.v5) { if (root) bind(); return; }
    root.dataset.v5 = '1';
    root.innerHTML =
      '<div class="b-hud">' +
      '  <button class="b-quit" id="bQuit" aria-label="暂停并退出"></button>' +
      '  <div class="b-prog"><div class="b-prog-top"><span id="bCount">1 / 10</span><span id="bMode">闯关</span></div>' +
      '    <div class="b-bar"><i id="bBar"></i></div></div>' +
      '  <div class="b-who" id="bWho"><span class="b-coin-ico" aria-hidden="true"></span><b id="bCoins">0</b></div>' +
      '</div>' +
      '<div class="b-stage" id="bStage" data-scene="meadow">' +
      '  <div class="b-sc-sky"></div><div class="b-sc-orb"></div>' +
      '  <div class="b-sc-far" id="bScFar"></div>' +
      '  <div class="b-sc-mid" id="bScMid"></div>' +
      '  <div class="b-sc-front" id="bScFront"></div>' +
      '  <div class="b-actors" id="bActors"></div>' +
      '  <div class="b-sc-bloom" id="bBlooms"></div>' +
      '  <div class="b-sc-weather" id="bScWeather"></div>' +
      '</div>' +
      '<div class="b-q" id="bQ">' +
      '  <div class="b-tag" id="bTag"></div>' +
      '  <div class="b-stem" id="bStem"></div>' +
      '  <div class="b-prog-under" id="bProgUnder"><i id="bBarUnder"></i><span class="b-prog-orb" id="bProgOrb"></span></div>' +
      '  <div class="b-tools" id="bTools"></div>' +
      '  <div class="b-body" id="bBody"></div>' +
      '  <div class="b-judge" id="bJudge" hidden></div>' +
      '</div>' +
      '<div class="b-flash" id="bFlash"></div>' +
      '<div class="b-fx" id="bFx"></div>';
    bind();
  }

  function bind() {
    el.stage = $('bStage');
    el.quit = $('bQuit'); el.count = $('bCount'); el.mode = $('bMode'); el.bar = $('bBar');
    el.orb = $('bProgOrb'); el.barUnder = $('bBarUnder');
    el.who = $('bWho'); el.coins = $('bCoins'); el.fx = $('bFx');
    el.flash = $('bFlash');
    el.far = $('bScFar'); el.mid = $('bScMid'); el.front = $('bScFront'); el.weather = $('bScWeather');
    el.blooms = $('bBlooms'); el.actors = $('bActors');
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
    var prof = Store.profile() || { name: '闯关者', grade: 1, avatar: '🦊' };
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
      /* 血量编排仍按 CONTENT.monsters 分段推进，只用于内部节奏与规则统计，不再渲染任何怪物角色 */
      mons: mode === 'quest' ? CONTENT.monsters(subj, level) : [{ ico: '', name: '练习', hp: qs.length, ghost: true }],
      mi: 0, hp: 0, started: Date.now(), caps: caps, stars: 0, mastered: 0, sceneIdx: -1
    };
    S.mon = S.mons[0]; S.hp = S.mon ? S.mon.hp : S.target;
    paintScene(0, false);
    Sound.bgm && Sound.bgm('battle');
    render();
    return true;
  }

  function nextStage() {
    if (!S.mons || !S.mons.length) return;
    S.mi = (S.mi + 1) % S.mons.length;
    S.mon = S.mons[S.mi];
    S.hp = S.mon.hp;
  }

  function updateMode() {
    if (!el.mode || !S) return;
    var list = SCENES(), sc = list[Math.max(0, Math.min(list.length - 1, S.sceneIdx < 0 ? 0 : S.sceneIdx))];
    var th = TH();
    var nm = S.mode === 'quest' ? CONTENT.levelName(S.subj, S.level) : ({ free: '自由练习', spec: '专项练习', redo: '错题重打' }[S.mode] || '练习');
    el.mode.textContent = nm + ' · ' + th.chip + th.n + ' · 第 ' + ((S.sceneIdx < 0 ? 0 : S.sceneIdx) + 1) + '/' + list.length + ' 景 ' + sc.name;
  }

  function paintHp() {
    var done = S.i + (LOCK ? 1 : 0);
    el.count.textContent = Math.min(done, S.target) + ' / ' + S.target;
    var pct = Math.min(100, done / Math.max(1, S.target) * 100);
    el.bar.style.width = pct + '%';
    if (el.barUnder) el.barUnder.style.width = pct + '%';
    if (el.orb) el.orb.style.left = pct + '%';
    if (el.coins) el.coins.textContent = String(Store.coins());
    if (el.who) el.who.setAttribute('aria-label', '金币 ' + Store.coins());
    actorsUpdate();
  }

  /* ---------------- 角色层：小勇士 / 果冻小怪 / 答题赛车（原创透明贴图） ----------------
     参考视频动效：答对 → 主角向右冲刺前进（--ax 随答题进度推进），
     小怪被撞得摇晃，一段打完倒地换下一个；赛道幕换成赛车，答对超车。 */
  var ACTOR_PRELOADED = false;
  function preloadActors() {
    if (ACTOR_PRELOADED) return;
    ACTOR_PRELOADED = true;
    ['img/hero.png', 'img/foe.png', 'img/racecar.png'].forEach(function (src) {
      try { var im = new Image(); im.src = src; } catch (e) {}
    });
  }
  function ensureActors() {
    if (!el.stage) return null;
    if (!el.actors) {
      el.actors = U.el('div', 'b-actors');
      el.stage.insertBefore(el.actors, el.blooms || null);
    }
    return el.actors;
  }
  function paintActors(key) {
    var box = ensureActors();
    if (!box) return;
    preloadActors();
    var race = key === 'race';
    box.classList.toggle('as-race', race);
    box.innerHTML = race ?
      '<div class="b-actor b-car-me"><img src="img/racecar.png" alt=""></div>' +
      '<div class="b-actor b-car-rival r1"><img src="img/racecar.png" alt=""></div>' +
      '<div class="b-actor b-car-rival r2"><img src="img/racecar.png" alt=""></div>' :
      '<div class="b-actor b-hero"><img src="img/hero.png" alt=""></div>' +
      '<div class="b-actor b-foe"><img src="img/foe.png" alt=""></div>';
    actorsUpdate();
  }
  /** 主角/对手车随答题进度移动：答对推进，主角向右追赶，对手车被反超后落到身后 */
  function actorsUpdate() {
    if (!el.actors || !S) return;
    var done = Math.min(S.target, S.i + (LOCK ? 1 : 0));
    var pct = done / Math.max(1, S.target);
    var me = el.actors.querySelector('.b-hero, .b-car-me');
    if (me) me.style.setProperty('--ax', (6 + 56 * pct).toFixed(1) + '%');
    var r1 = el.actors.querySelector('.b-car-rival.r1');
    if (r1) r1.style.setProperty('--ax', (44 - 26 * pct).toFixed(1) + '%');
    var r2 = el.actors.querySelector('.b-car-rival.r2');
    if (r2) r2.style.setProperty('--ax', (68 - 30 * pct).toFixed(1) + '%');
  }
  /** 答对演出：主角冲刺 + 小怪挨撞；当前段打完则小怪倒地 */
  function actorGo() {
    var box = el.actors;
    if (!box) return;
    var me = box.querySelector('.b-hero, .b-car-me');
    if (me) { me.classList.remove('run'); void me.offsetWidth; me.classList.add('run'); }
    var foe = box.querySelector('.b-foe');
    if (foe) { foe.classList.remove('hit'); void foe.offsetWidth; foe.classList.add('hit'); }
    if (S && S.hp <= 0) {
      later(function () {
        var f = box.querySelector('.b-foe');
        if (f) { f.classList.remove('hit'); f.classList.add('fall'); }
      }, 380);
    }
  }
  /** 下一题：被打倒的小怪复活为新对手（先移除倒地姿态再重现） */
  function respawnFoe() {
    var box = el.actors;
    if (!box) return;
    var foe = box.querySelector('.b-foe');
    if (!foe) return;
    foe.classList.remove('fall', 'hit');
    foe.classList.add('born');
    later(function () { foe.classList.remove('born'); }, 600);
  }

  /** 切换进度场景：只重绘纯场景层（远景 / 中景 / 前景 / 天气 / 主题天空），不触碰题面 DOM */
  function paintScene(idx, animated) {
    if (!el.stage || !S) return;
    var list = SCENES();
    idx = Math.max(0, Math.min(list.length - 1, idx | 0));
    var sc = list[idx], th = TH();
    S.sceneIdx = idx;
    el.stage.dataset.scene = sc.key;
    ['sc-meadow', 'sc-pond', 'sc-cliff', 'sc-ice', 'sc-race', 'sc-star', 'th-plant', 'th-ultra', 'th-robot'].forEach(function (c) { el.stage.classList.remove(c); });
    el.stage.classList.add('sc-' + sc.key, 'th-' + th.key);
    el.far.innerHTML = Scenes.far(sc.key);
    el.mid.innerHTML = Scenes.mid(sc.key);
    paintActors(sc.key);
    if (el.front) el.front.innerHTML = '';
    if (el.weather) {
      el.weather.className = 'b-sc-weather w-' + sc.weather;
      el.weather.innerHTML = Scenes.weatherDots(14);
    }
    if (el.blooms) el.blooms.innerHTML = '';
    /* 未来钢城主题：只保留钢铁城市天际线 + 能量光柱作为远景（无任何机甲角色） */
    var city = el.stage.querySelector('.b-sc-city');
    if (th.city && typeof Mecha !== 'undefined' && Mecha.skyline) {
      if (!city) { city = U.el('div', 'b-sc-city'); el.stage.insertBefore(city, el.far); }
      city.innerHTML = Mecha.skyline();
      if (!el.stage.querySelector('.b-sc-beam')) {
        ['k1', 'k2', 'k3'].forEach(function (k) { el.stage.insertBefore(U.el('div', 'b-sc-beam ' + k), el.blooms || el.front); });
      }
    } else {
      if (city) city.remove();
      Array.prototype.forEach.call(el.stage.querySelectorAll('.b-sc-beam'), function (b) { b.remove(); });
    }
    updateMode();
    if (animated) {
      [el.far, el.mid, el.front].forEach(function (n) {
        if (!n) return;
        n.classList.remove('sc-in'); void n.offsetWidth; n.classList.add('sc-in');
      });
    }
  }

  /** 跨幕过场：细绳拉出 → 木板逐块铺设 → 镜头左移揭开新场景（对应参考视频的铺桥/转场节奏） */
  function playTransit(from, to) {
    closeTransit();
    if (!root) return;
    var list = SCENES(), old = list[from] || list[0], sc = list[to] || list[0];
    var t = U.el('div', 'b-transit from-' + old.key + ' to-' + sc.key);
    var planks = '';
    for (var i = 0; i < 8; i++) planks += '<i class="b-transit-plank" style="--i:' + i + '"></i>';
    t.innerHTML = '<div class="b-transit-curtain"><div class="b-transit-bg"></div>' +
      '<div class="b-transit-line"></div><div class="b-transit-planks">' + planks + '</div></div>' +
      '<div class="b-transit-sweep"></div>' +
      '<div class="b-transit-cap">第 ' + (to + 1) + ' 景 · ' + esc(sc.name) + '</div>';
    root.appendChild(t);
    transitEl = t;
    Sound.sfx('swing');
    fxLater(function () { Sound.sfx('tick'); }, 90);
    fxLater(function () { Sound.sfx('tick'); }, 230);
    fxLater(function () { t.classList.add('go'); }, 240);
    fxLater(function () { closeTransit(); }, 880);
  }

  function switchScene(idx) {
    if (!S || idx === S.sceneIdx) return;
    var from = S.sceneIdx;
    paintScene(idx, false);
    if (from < 0) return;
    playTransit(from, idx);
  }

  /* ---------------- 单题渲染 ---------------- */
  function render(keepSysFail) {
    LOCK = false;
    if (!keepSysFail) sysFail = 0;
    if (!S) return;
    /* 进度跨过 1/5 边界时切到下一幕场景，并播铺板过场 */
    var want = Scenes.index(S.i, S.target);
    if (want !== S.sceneIdx) switchScene(want);
    paintHp();
    el.judge.hidden = true;
    el.judge.className = 'b-judge';
    if (el.q) el.q.classList.remove('judge-on');
    var q = S.qs[S.i];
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
    if (cap) st += '<div class="b-hint-cap">' + esc(cap) + '</div>';
    el.stem.innerHTML = st;
    /* 白卡题板从上方滑入：移除后强制重排，保证每题都重新播放入场 */
    el.stem.classList.remove('q-in');
    void el.stem.offsetWidth;
    el.stem.classList.add('q-in');
    var syncStemH = function () {
      if (el.q && el.stem) el.q.style.setProperty('--stem-h', el.stem.offsetHeight + 'px');
    };
    syncStemH();
    requestAnimationFrame(syncStemH);

    /* 朗读工具：所有学科均可「读题」，听力题另给示范与慢速（不设倒计时） */
    var tools = '<button class="b-tool b-tool-say" id="bReadStem">读题</button>';
    if (q.aud) {
      tools += '<button class="b-tool" id="bHear">听一遍</button>';
      tools += '<button class="b-tool" id="bSlow">慢一点</button>';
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
      if (S.hp <= 0) nextStage();
      render();
    });

    var body = el.body;
    U.clear(body);
    if (el.q) el.q.classList.toggle('num-q', q.k === 'i');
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
    /* 优先使用题目自带的知识点提示（浅蓝胶囊），无提示时再按题型给方法线索 */
    var h = String(q.hint || '').replace(/\s+/g, ' ').trim();
    if (h) return h;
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
      var sayBtn = U.el('button', 'b-opt-say', ICO_SPK);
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
      var sayBtn = U.el('button', 'b-opt-say', ICO_SPK);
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
      var go = U.el('button', 'b-go'); go.textContent = '提交答案';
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
      var demo = U.el('button', 'b-voice-demo'); demo.textContent = '听示范';
      U.on(demo, 'click', function () { say(q.aud, q.al, false); });
      row.appendChild(demo);
    }
    var mic = U.el('button', 'b-mic'); mic.innerHTML = '<span class="b-mic-txt">按一下，开始说</span>';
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
      heard.textContent = '录音中，声音大一点～';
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
      var sw = U.el('button', 'b-voice-alt'); sw.textContent = '换一道题';
      U.on(sw, 'click', function () { S.skip++; S.i++; if (S.i >= S.target) return settle(); render(); });
      acts.appendChild(sw);
      var okBtn = U.el('button', 'b-voice-alt'); okBtn.textContent = '听示范跟读，我自己确认';
      U.on(okBtn, 'click', function () { say(q.aud || q.say, q.al, false); answer(true, 'self', null, [okBtn]); });
      acts.appendChild(okBtn);
      sysFail = 0;
    } else {
      var again = U.el('button', 'b-go'); again.textContent = '再试一次';
      U.on(again, 'click', function () { render(true); });
      acts.appendChild(again);
    }
  }

  /* ---------------- 判定与反馈 ---------------- */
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
      bloom(q);
      actorGo();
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
      if (S.hp <= 0) nextStage();
      respawnFoe();
      render();
    }, hold);
  }

  function stopVoiceSoon() { try { Voice.stopListen(); Voice.stopSpeak(); } catch (e) {} }

  function fxNode(cls, txt) {
    var n = U.el('span', cls, txt || '');
    el.fx.appendChild(n);
    return n;
  }
  function fly(node, dx, dy, dur, ease) {
    node.style.transition = 'transform ' + dur + 'ms ' + (ease || 'cubic-bezier(.25,.9,.4,1)') + ', opacity ' + dur + 'ms';
    requestAnimationFrame(function () {
      requestAnimationFrame(function () { node.style.transform = 'translate(' + dx + 'px,' + dy + 'px)'; });
    });
  }
  function burst(x, y, n) {
    var colors = ['#FFD166', '#FFF3B0', '#FFB347', '#9BE6FF', '#FF8FB5'];
    for (var i = 0; i < n; i++) {
      var sp = fxNode('b-spark');
      sp.style.left = x + 'px'; sp.style.top = y + 'px';
      sp.style.background = colors[i % colors.length];
      var a = (360 / n) * i + Math.random() * 22, d = 26 + Math.random() * 34;
      fly(sp, Math.cos(a * Math.PI / 180) * d, Math.sin(a * Math.PI / 180) * d - 10, 360 + i * 10, 'ease-out');
      sp.style.opacity = '0';
      fxLater(function (e) { return function () { e.parentNode && e.parentNode.removeChild(e); }; }(sp), 560);
    }
  }
  function ring(x, y, size) {
    var r = fxNode('b-ring');
    r.style.left = x + 'px'; r.style.top = y + 'px';
    r.style.width = size + 'px'; r.style.height = size + 'px';
    r.style.margin = (-size / 2) + 'px 0 0 ' + (-size / 2) + 'px';
    fxLater(function () { r.parentNode && r.parentNode.removeChild(r); }, 620);
  }
  function coinsFly(x, y, n) {
    var hud = el.who;
    var tx = 30, ty = -30;
    if (hud && el.stage) {
      var hr = hud.getBoundingClientRect(), sr = el.stage.getBoundingClientRect();
      tx = hr.left - sr.left + hr.width / 2 - x;
      ty = hr.top - sr.top + hr.height / 2 - y;
    }
    for (var i = 0; i < n; i++) {
      var c = fxNode('b-orb');
      c.style.left = (x + (Math.random() * 20 - 10)) + 'px'; c.style.top = (y + (Math.random() * 14 - 7)) + 'px';
      fly(c, tx + (i * 8 - 4), ty, 620 + i * 70, 'cubic-bezier(.2,.7,.3,1)');
      c.style.opacity = '0';
      fxLater(function (e) { return function () { e.parentNode && e.parentNode.removeChild(e); }; }(c), 920);
    }
  }
  function pop(txt, x, y, color) {
    var s = fxNode('b-pop', esc(txt));
    s.style.color = color || '#fff';
    s.style.left = Math.round(x) + 'px';
    s.style.top = Math.round(y) + 'px';
    fxLater(function () { s.parentNode && s.parentNode.removeChild(s); }, 900);
  }

  /** 答对演出：在进度位置点亮当前场景的「进度信物」+ 光环 + 粒子 + 金币飞向 HUD */
  function bloom(q) {
    var list = SCENES(), sc = list[Math.max(0, Math.min(list.length - 1, S.sceneIdx))] || list[0];
    S.hp = Math.max(0, S.hp - 1);
    var done = Math.min(S.target, S.i + 1);
    var pct = done / Math.max(1, S.target);
    var x = 11 + 78 * pct;
    if (el.blooms) {
      var b = U.el('i', 'b-bloom bloom-' + sc.key);
      b.style.left = x.toFixed(1) + '%';
      b.innerHTML = Scenes.bloom(sc.key);
      el.blooms.appendChild(b);
      fxLater(function () { b.classList.add('settle'); }, 460);
    }
    var w = Math.max(1, el.fx.clientWidth || 800), h = Math.max(1, el.fx.clientHeight || 400);
    var px = w * x / 100, py = h * 0.66;
    ring(px, py, 52);
    burst(px, py, S.combo >= 3 ? 12 : 8);
    pop('+' + (S.combo >= 3 ? '1.5' : '1'), px, py - 44, S.combo >= 3 ? '#FF9F2E' : '#FFB020');
    coinsFly(px, py, S.combo >= 3 ? 3 : 2);
    Sound.sfx('hit');
    if (S.combo >= 3) { Sound.sfx('combo'); comboStamp(); }
  }

  /** 连对印章：连击 ≥3 时轻量盖章反馈（不遮题面核心区） */
  function comboStamp() {
    var n = U.el('div', 'b-combo', '连对 ×' + S.combo + (S.combo >= 6 ? ' · 金币加成' : ''));
    el.fx.appendChild(n);
    fxLater(function () { n.parentNode && n.parentNode.removeChild(n); }, 950);
  }

  /** 答错：场景轻微褪色晃动 + 柔和提示（不扣进度、不结束、不刺耳） */
  function dodge() {
    if (el.stage) {
      el.stage.classList.remove('b-wrong');
      void el.stage.offsetWidth;
      el.stage.classList.add('b-wrong');
      fxLater(function () { if (el.stage) el.stage.classList.remove('b-wrong'); }, 680);
    }
    Sound.sfx('miss');
  }

  function banner(kind, text, q) {
    var j = el.judge;
    j.hidden = false;
    j.className = 'b-judge ' + kind;
    void j.offsetWidth;
    j.classList.add('judge-in');
    if (el.q) el.q.classList.add('judge-on');
    var html = '<div class="b-judge-main"><i class="b-judge-dot" aria-hidden="true"></i>' + esc(text) + '</div>';
    var at = ansText(q);
    if (kind === 'wrong') {
      if (at) html += '<div class="b-judge-ans">' + (q.k === 'say' || q.k === 'read' ? '可以说：' : '正确答案：') + '<b>' + esc(at) + '</b></div>';
      if (Store.settings().showAnswer && q.why) html += '<div class="b-judge-why">' + esc(q.why) + '</div>';
      if (Store.settings().showAnswer) html += '<div class="b-judge-tip">已放进入错题本，练两次就掌握啦。</div>';
    } else if (at) {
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
  function pickYes() { return U.pick(['答对啦，进度 +1！', '就是这样，场景亮了一处！', '好厉害，继续前进！', '答对啦，再点亮一处！']); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  /* ---------------- 结算：聚光答案之门 → 三星砸落 → 奖励卡 ---------------- */
  function settle() {
    LOCK = true;
    stopVoiceSoon();
    var secs = Math.round((Date.now() - S.started) / 1000);
    var rate = S.right / Math.max(1, S.right + S.wrong + (S.skip || 0));
    var stars = rate >= 0.9 ? 3 : (rate >= 0.7 ? 2 : 1);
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
    if (root) root.classList.add('b-clear');
    if (Store.settings().shake && U.vibrate) U.vibrate([12, 40, 12]);
    showResult(stars, coins, gainMin, secs, perfect);
  }

  function starRow(n) {
    var h = '';
    for (var i = 0; i < 3; i++) h += '<b class="' + (i < n ? 'on' : 'off') + '">' + (i < n ? '★' : '☆') + '</b>';
    return h;
  }
  function showResult(stars, coins, mins, secs, perfect) {
    var oldO = document.querySelector('#screen-battle .b-over') || document.querySelector('.b-over');
    if (oldO && oldO.parentNode) oldO.parentNode.removeChild(oldO);
    var o = U.el('div', 'b-over in');
    var canNext = S.mode === 'quest' && S.level < CONTENT.levelCount() && Store.isUnlocked(S.subj, S.level + 1);
    var isQuest = S.mode === 'quest';
    var nextSubj = S.subj, nextLv = S.level + 1;
    var spotTitle = isQuest ? '完成关卡' : '练习完成';
    var head = isQuest ? (perfect ? '全部答对！' : '通关成功！') : (perfect ? '全部答对，错题清空！' : '练习完成！');
    var btns = '';
    if (canNext) btns += '<button class="b-btn main" id="ovNext">下一关</button>';
    btns += '<button class="b-btn' + (isQuest ? ' plain' : ' main') + '" id="ovAgain">' + (S.mode === 'redo' ? '再练一遍错题' : (isQuest ? '再玩一次' : '再来一组')) + '</button>';
    btns += '<button class="b-btn plain" id="ovBack">' + (isQuest ? '返回地图' : '返回') + '</button>';
    o.innerHTML =
      '<div class="b-over-inner">' +
      '  <div class="b-spot">' +
      '    <div class="b-stars">' + starRow(stars) + '</div>' +
      '    <div class="b-spot-circle"><div class="b-spot-gate">' + Scenes.gate() + '</div></div>' +
      '    <div class="b-over-title">' + spotTitle + '</div>' +
      '  </div>' +
      '  <div class="b-over-card">' +
      '    <div class="b-card-top"><span class="b-card-ico">' + ICO_SCROLL + '</span><b class="b-card-head">' + esc(head) + '</b></div>' +
      '    <div class="b-over-grid">' +
      '      <div><b>' + S.target + '</b><span>本题量</span></div>' +
      '      <div><b>' + S.right + '</b><span>答对</span></div>' +
      '      <div><b>' + Math.round(S.right / Math.max(1, S.right + S.wrong + (S.skip || 0)) * 100) + '%</b><span>正确率</span></div>' +
      '      <div><b>' + S.best + '</b><span>最高连对</span></div>' +
      '      <div><b>' + U.fmtMin(secs / 60) + '</b><span>用时</span></div>' +
      '      <div><b>+' + coins + '</b><span>金币' + (mins ? ' · +' + mins + '′' : '') + '</span></div>' +
      '    </div>' +
      '    <div class="b-over-msg">' + esc(overMsg(stars)) + '</div>' +
      '    <div class="b-over-btns">' + btns + '</div>' +
      '  </div>' +
      '</div>';
    root.appendChild(o);
    /* 聚光圆环 + 答案之门 + 三星先揭晓（0~1.15s），1.2s 蓝紫奖励卡入场时淡出聚光层（.to-card），
       否则卡片会直接盖在圆环/答案之门上，只露出上下两半（v6.4 在平板上实测到的层叠问题） */
    later(function () { o.classList.add('to-card'); }, 1180);
    /* 三星依次砸落，与 CSS starDrop 的延迟对齐 */
    for (var si = 0; si < stars; si++) {
      (function (idx) { later(function () { Sound.sfx('star'); }, idx * 230 + 260); })(si);
    }
    U.on($('ovNext'), 'click', function () { playBridge(function () { Battle.startLevel(nextSubj, nextLv); }, o); });
    U.on($('ovAgain'), 'click', function () { closeOverlay(o); if (S.mode === 'redo') Mistakes.redo(null); else open(S.cfg); });
    U.on($('ovBack'), 'click', function () { closeOverlay(o); leave(); });
    confetti(perfect ? 30 : 18);
    checkBadges(stars, perfect);
  }

  /** 过关过桥演出（无角色）：双绳拉出 → 木板自左向右逐块铺设 → 镜头横移视差 → 白蓝淡出进入下一关 */
  function playBridge(done, overlay) {
    closeBridge();
    if (overlay) closeOverlay(overlay);
    var list = SCENES(), sc = list[Math.max(0, Math.min(list.length - 1, S.sceneIdx))] || list[0];
    var b = U.el('div', 'b-bridge sc-' + sc.key);
    var planks = '', n = 10;
    for (var i = 0; i < n; i++) planks += '<i class="b-bridge-plank" style="--i:' + i + '"></i>';
    b.innerHTML =
      '<div class="b-bridge-world">' +
      '  <div class="b-bridge-sky"></div>' +
      '  <div class="b-bridge-far">' + Scenes.bridgeArt() + '</div>' +
      '  <div class="b-bridge-water"></div>' +
      '  <div class="b-bridge-cliff l"></div><div class="b-bridge-cliff r"></div>' +
      '  <div class="b-bridge-chest">' + Scenes.chest() + '</div>' +
      '  <div class="b-bridge-rope r1"></div><div class="b-bridge-rope r2"></div>' +
      '  <div class="b-bridge-planks">' + planks + '</div>' +
      '</div>' +
      '<div class="b-bridge-fade"></div>' +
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
    Sound.sfx('spawn');
    for (var k = 0; k < n; k += 2) {
      (function (idx) { later(function () { Sound.sfx('tick'); }, idx * 100 + 300); })(k);
    }
    later(function () { b.classList.add('go'); Sound.sfx('swing'); }, 1250);
    later(function () { b.classList.add('fade'); }, 2350);
    later(finish, 3050);
  }

  /** 关卡开场演出：雨幕 + 场景画幅横移入场 + 本关进度场景预告（含角色贴图层），约 1.9s 可跳过 */
  function playIntro() {
    closeIntro();
    if (!root || !S) return;
    var list = SCENES(), sc = list[Math.max(0, Math.min(list.length - 1, S.sceneIdx < 0 ? 0 : S.sceneIdx))] || list[0];
    var d = U.el('div', 'b-intro sc-' + sc.key + ' th-' + TH().key);
    d.innerHTML =
      '<div class="b-intro-rain"></div>' +
      '<div class="b-intro-art">' + Scenes.mid(sc.key) + '</div>' +
      '<div class="b-intro-ground"></div>' +
      '<div class="b-intro-cap">第 ' + (S.level || 1) + ' 关 · ' + esc(S.mode === 'quest' ? CONTENT.levelName(S.subj, S.level) : '自由练习') + '</div>' +
      '<div class="b-intro-sub">本关 ' + SCENES().length + ' 幕进度场景：' + esc(Scenes.names().join(' → ')) + '</div>' +
      '<div class="b-intro-tip">每答对一题推进一步，场景随进度切换</div>' +
      '<button class="b-intro-skip" id="bIntroSkip">跳过 ▶</button>';
    root.appendChild(d);
    introEl = d;
    var finished = false;
    var finish = function () { if (finished) return; finished = true; closeIntro(); };
    U.on($('bIntroSkip'), 'click', function () { Sound.sfx('tap'); finish(); });
    Sound.sfx('spawn');
    later(function () { Sound.sfx('tick'); }, 420);
    later(finish, 1900);
  }
  function closeOverlay(o) { o.parentNode && o.parentNode.removeChild(o); }
  function overMsg(s) {
    if (s === 3) return '太强了，六幕场景全部点亮，答案之门为你打开！';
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

  /** 结算彩带：纯 CSS 彩色圆点/小星，不用 emoji 角色 */
  function confetti(n) {
    var layer = U.el('div', 'b-confetti');
    var cols = ['#FFD166', '#FF8FB5', '#7BE0FF', '#9F8CFF', '#8CE99A'];
    for (var i = 0; i < (n || 22); i++) {
      var c = U.el('span', 'b-conf');
      c.style.left = (Math.random() * 100) + '%';
      c.style.background = cols[i % cols.length];
      c.style.animationDelay = (Math.random() * 0.6) + 's';
      c.style.width = c.style.height = (6 + Math.random() * 8) + 'px';
      layer.appendChild(c);
    }
    root.appendChild(layer);
    fxLater(function () { layer.parentNode && layer.parentNode.removeChild(layer); }, 2600);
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

  global.Battle = {
    open: open, startLevel: startLevel, startPractice: startPractice, stop: stop, running: running, state: state,
    leave: leave, defaultMathMod: defaultMathMod, THEMES: THEMES, theme: TH,
    scenes: function () { return SCENES(); }, sceneIndex: function (done, total) { return Scenes.index(done, total); }
  };
})(window);
