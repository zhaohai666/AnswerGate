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
  var root = null, el = {};

  var SKILL_NAME = { L: '听', S: '说', R: '读', W: '写' };

  function $(id) { return root.querySelector('#' + id); }

  /* ---------------- 渲染骨架 ---------------- */
  function mount() {
    root = document.getElementById('screen-battle');
    if (!root || root.dataset.v5) { if (root) bind(); return; }
    root.dataset.v5 = '1';
    root.innerHTML =
      '<div class="b-hud">' +
      '  <button class="b-quit" id="bQuit" aria-label="退出">🏠</button>' +
      '  <div class="b-prog"><div class="b-prog-top"><span id="bCount">1 / 10</span><span id="bMode">闯关</span></div>' +
      '    <div class="b-bar"><i id="bBar"></i></div></div>' +
      '  <div class="b-who" id="bWho">🦊</div>' +
      '</div>' +
      '<div class="b-stage" id="bStage">' +
      '  <div class="b-mon" id="bMon">' +
      '    <div class="b-mon-name" id="bMonName">小怪兽</div>' +
      '    <div class="b-mon-hp"><i id="bMonHp"></i></div>' +
      '    <div class="b-mon-body" id="bMonBody">👻</div>' +
      '    <div class="b-mon-tip" id="bMonTip">答对一题就能攻击一次！</div>' +
      '  </div>' +
      '  <div class="b-hero" id="bHero">🦊</div>' +
      '  <div class="b-fx" id="bFx"></div>' +
      '</div>' +
      '<div class="b-q">' +
      '  <div class="b-tag" id="bTag"></div>' +
      '  <div class="b-stem" id="bStem"></div>' +
      '  <div class="b-tools" id="bTools"></div>' +
      '  <div class="b-body" id="bBody"></div>' +
      '  <div class="b-judge" id="bJudge" hidden></div>' +
      '</div>';
    bind();
  }

  function bind() {
    el.quit = $('bQuit'); el.count = $('bCount'); el.mode = $('bMode'); el.bar = $('bBar');
    el.who = $('bWho'); el.mon = $('bMon'); el.monName = $('bMonName'); el.monHp = $('bMonHp');
    el.monBody = $('bMonBody'); el.monTip = $('bMonTip'); el.hero = $('bHero'); el.fx = $('bFx');
    el.tag = $('bTag'); el.stem = $('bStem'); el.tools = $('bTools'); el.body = $('bBody'); el.judge = $('bJudge');
    U.on(el.quit, 'click', function () { Sound.sfx('tap'); leave(); });
  }

  /* ---------------- 开始一局 ---------------- */
  function open(cfg) {
    mount();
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
      i: 0, right: 0, wrong: 0, sys: 0, combo: 0, best: 0, coins: 0,
      mons: mode === 'quest' ? CONTENT.monsters(subj, level) : [{ ico: '🎯', name: '练习靶', hp: qs.length, ghost: true }],
      mi: 0, hp: 0, started: Date.now(), caps: caps, stars: 0, mastered: 0
    };
    nextMonster(true);
    var p = Store.profile() || {};
    el.who.textContent = (p.avatar || '🦊') + ' ' + (p.name || '') + ' · ' + grade + '年级';
    el.hero.textContent = p.avatar || '🦊';
    el.mode.textContent = mode === 'quest' ? CONTENT.levelName(subj, level) : ({ free: '自由练习', spec: '专项练习', redo: '错题重打' }[mode] || '练习');
    Sound.bgm && Sound.bgm('battle');
    render();
    return true;
  }

  function nextMonster(first) {
    S.mon = S.mons[S.mi];
    S.hp = S.mon ? S.mon.hp : 0;
    if (!S.hp) { S.mi = 0; S.mon = S.mons[0]; S.hp = S.mon.hp; }
    el.monBody.textContent = S.mon.ico;
    el.monName.textContent = S.mon.name;
    el.mon.classList.toggle('boss', !!S.mon.boss);
    paintHp();
    if (!first) pop(S.mon.ico + ' ' + S.mon.name + ' 出现！', 0, -60, '#FF9F2E');
  }

  function paintHp() {
    var total = S.mon.hp || 1;
    el.monHp.style.width = Math.max(0, S.hp / total * 100) + '%';
    var done = S.i + (LOCK ? 1 : 0);
    el.count.textContent = Math.min(done + (LOCK ? 0 : 0), S.target) + ' / ' + S.target;
    el.bar.style.width = (S.i / S.target * 100) + '%';
  }

  /* ---------------- 单题渲染 ---------------- */
  function render() {
    LOCK = false; sysFail = 0;
    el.judge.hidden = true;
    el.judge.className = 'b-judge';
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
    el.stem.innerHTML = st;

    /* 听力工具：重听 + 语速（不设倒计时） */
    var tools = '';
    if (q.aud) {
      tools += '<button class="b-tool" id="bHear">🔊 听一遍</button>';
      tools += '<button class="b-tool" id="bSlow">🐢 慢一点</button>';
    }
    tools += '<button class="b-tool b-tool-quit" id="bSkip">跳过这题</button>';
    el.tools.innerHTML = tools;
    if (q.aud) {
      U.on($('bHear'), 'click', function () { say(q.aud, q.al, false); });
      U.on($('bSlow'), 'click', function () { say(q.aud, q.al, true); });
      autoPlay(q);
    }
    U.on($('bSkip'), 'click', function () { Sound.sfx('tap'); if (!LOCK) { S.i++; if (S.i >= S.target) return settle(); render(); } });

    var body = el.body;
    U.clear(body);
    if (q.k === 'c') renderChoice(q, body);
    else if (q.k === 'i') renderNum(q, body);
    else if (q.k === 'j') renderTF(q, body);
    else if (q.k === 'o') renderOrder(q, body);
    else if (q.k === 'read' || q.k === 'say') renderVoice(q, body);
    else renderChoice(q, body);
  }

  function say(text, lang, slow) {
    if (!text) return;
    Voice.speak({ text: text, lang: lang || 'zh', rate: slow ? 'slow' : (Voice.rate() || 'normal'), id: 'b' + Date.now() });
  }
  function autoPlay(q) {
    if (CONTENT.kindOf(q.ty) === 'listen' && q.aud && Voice.canRead(q.al)) setTimeout(function () { if (S && S.qs[S.i] === q) say(q.aud, q.al); }, 220);
  }

  function renderChoice(q, box) {
    var grid = U.el('div', 'b-opts');
    (q.opts || []).forEach(function (o, i) {
      var b = U.el('button', 'b-opt');
      b.innerHTML = '<span class="b-opt-i">' + 'ABCD'.charAt(i) + '</span><span class="b-opt-t">' + esc(o) + '</span>';
      U.on(b, 'click', function () { answer(i === q.ans, i, b); });
      grid.appendChild(b);
    });
    box.appendChild(grid);
  }

  function renderTF(q, box) {
    var grid = U.el('div', 'b-opts b-opts-2');
    [['✓ 对', 1], ['✗ 错', 0]].forEach(function (p) {
      var b = U.el('button', 'b-opt');
      b.innerHTML = '<span class="b-opt-t">' + p[0] + '</span>';
      U.on(b, 'click', function () { answer(!!q.ans === !!p[1], p[0], b); });
      grid.appendChild(b);
    });
    box.appendChild(grid);
  }

  var numBuf = '';
  function renderNum(q, box) {
    numBuf = '';
    var wrap = U.el('div', 'b-num');
    var view = U.el('div', 'b-num-view'); view.textContent = '—';
    var pad = U.el('div', 'b-num-pad');
    '1234567890'.split('').forEach(function (c) { pad.appendChild(numKey(c, view, q)); });
    var del = U.el('button', 'b-key b-key-fn'); del.textContent = '⌫';
    U.on(del, 'click', function () { numBuf = numBuf.slice(0, -1); view.textContent = numBuf || '—'; Sound.sfx('tap'); });
    var neg = U.el('button', 'b-key b-key-fn'); neg.textContent = '−';
    U.on(neg, 'click', function () { if (!numBuf) numBuf = '-'; view.textContent = numBuf; });
    var ok = U.el('button', 'b-key b-key-go'); ok.textContent = '攻击！';
    U.on(ok, 'click', function () {
      if (!numBuf || numBuf === '-') { U.toast('先填个数字'); return; }
      answer(norm(numBuf) === norm(q.ans), numBuf, null, [ok]);
    });
    pad.appendChild(del); pad.appendChild(neg); pad.appendChild(ok);
    wrap.appendChild(view); wrap.appendChild(pad); box.appendChild(wrap);
  }
  function numKey(c, view, q) {
    var b = U.el('button', 'b-key'); b.textContent = c;
    U.on(b, 'click', function () {
      if (numBuf.replace('-', '').length >= 5) return;
      numBuf += c; view.textContent = numBuf; Sound.sfx('tap');
    });
    return b;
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
      U.on(mic, 'click', function () { Voice.stopListen(); });
      p.then(done, function (e) { done({ fail: true, reason: (e && e.reason) || 'error' }); });
    };
    U.on(mic, 'click', function () { if (!busy) record(); });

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
      U.on(sw, 'click', function () { S.i++; if (S.i >= S.target) return settle(); render(); });
      acts.appendChild(sw);
      var okBtn = U.el('button', 'b-voice-alt'); okBtn.textContent = '✅ 听示范跟读，我自己确认';
      U.on(okBtn, 'click', function () { say(q.aud || q.say, q.al, false); answer(true, 'self', null, [okBtn]); });
      acts.appendChild(okBtn);
      sysFail = 0;
    } else {
      var again = U.el('button', 'b-go'); again.textContent = '再试一次 🎙️';
      U.on(again, 'click', function () { render(); });
      acts.appendChild(again);
    }
  }

  /* ---------------- 判定与反馈 ---------------- */
  function answer(ok, given, btn, extraLock) {
    if (LOCK || !S) return;
    LOCK = true;
    if (extraLock) extraLock.forEach(function (b) { b && (b.disabled = true); });
    var q = S.qs[S.i];
    stopVoiceSoon();

    if (ok) {
      S.right++; S.combo++; S.best = Math.max(S.best, S.combo);
      if (btn) btn.classList.add('good');
      attack(q);
      banner('right', pickYes(), q);
      Sound.sfx('right'); Sound.sfx('hit');
      if (Store.settings().shake && U.vibrate) U.vibrate(S.combo >= 3 ? [10, 24, 10] : [16]);
      Store.addAnswer(true, q);
      if (q.__redo) Store.onRedo(q.id, true);
      Store.bumpCombo(S.best);
      S.coins += 2 + (S.combo >= 3 ? 1 : 0);
    } else {
      S.wrong++; S.combo = 0;
      if (btn) btn.classList.add('bad');
      banner('wrong', q.hint || '差一点点～', q);
      Sound.sfx('wrong');
      Store.addAnswer(false, q);
      try {
        if (q.__redo) Store.onRedo(q.id, false);
        else { q.__mode = S.mode; q.__lv = S.level; Store.addMistake(q, given); }
      } catch (e) {}
      markRight(q);
    }
    Store.addRecord && 0;
    paintHp();
    setTimeout(function () {
      S.i++;
      if (S.i >= S.target) return settle();
      if (S.mon && S.hp <= 0) nextMonster(false);
      render();
    }, 820);
  }

  function stopVoiceSoon() { try { Voice.stopListen(); Voice.stopSpeak(); } catch (e) {} }

  function attack(q) {
    var dmg = 1 + (S.combo >= 3 ? 0.5 : 0);
    S.hp = Math.max(0, S.hp - 1);
    el.hero.classList.add('atk');
    el.mon.classList.add('hit');
    setTimeout(function () { el.hero.classList.remove('atk'); el.mon.classList.remove('hit'); }, 520);
    pop('-' + (dmg % 1 ? dmg.toFixed(1) : dmg) + (S.combo >= 3 ? ' ×1.5' : ''), 0, 0, S.combo >= 3 ? '#FF9F2E' : '#FF5F7E');
    if (S.combo >= 3) pop(S.combo + ' 连击！', 0, -46, '#2FC98A');
    paintHp();
    if (S.hp <= 0) { Store.addMonsters(1); setTimeout(function () { el.mon.classList.add('die'); }, 260); }
  }

  function pop(txt, dx, dy, color) {
    var s = U.el('span', 'b-pop', esc(txt));
    s.style.color = color || '#fff';
    s.style.left = 'calc(50% + ' + dx + 'px)';
    s.style.top = 'calc(38% + ' + dy + 'px)';
    el.fx.appendChild(s);
    setTimeout(function () { s.parentNode && s.parentNode.removeChild(s); }, 900);
  }

  function banner(kind, text, q) {
    var j = el.judge;
    j.hidden = false;
    j.className = 'b-judge ' + kind;
    var html = '<div class="b-judge-main">' + (kind === 'right' ? '⚔️ ' : '💛 ') + esc(text) + '</div>';
    if (kind === 'wrong') {
      html += '<div class="b-judge-ans">正确答案：<b>' + esc(ansText(q)) + '</b></div>';
      if (Store.settings().showAnswer && q.why) html += '<div class="b-judge-why">' + esc(q.why) + '</div>';
      if (Store.settings().showAnswer) html += '<div class="b-judge-tip">已放进入错题本，练两次就掌握啦。</div>';
    }
    j.innerHTML = html;
  }
  function ansText(q) {
    if (q.ansText) return q.ansText;
    if (q.k === 'c') return q.opts[q.ans];
    if (q.k === 'j') return q.ans ? '对' : '错';
    if (q.k === 'o') return (q.ans || []).join(' ');
    return String(q.ans == null ? '' : q.ans);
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
    var rate = S.right / Math.max(1, S.right + S.wrong);
    var stars = rate >= 0.9 ? 3 : (rate >= 0.7 ? 2 : 1);      // 完成题量必为 1★ 以上，不设门槛
    var perfect = S.wrong === 0 && S.target >= 8;
    var rec = {
      t: Date.now(), mode: S.mode, subj: S.subj, mod: S.mod, level: S.level, grade: S.grade, d: S.diff,
      sec: secs, n: S.right + S.wrong, right: S.right, rate: Math.round(rate * 100), combo: S.best, stars: stars
    };
    Store.addRecord(rec);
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
    if (Store.settings().shake && U.vibrate) U.vibrate([12, 40, 12]);
    showResult(stars, coins, gainMin, secs, perfect);
  }

  function showResult(stars, coins, mins, secs, perfect) {
    var o = U.el('div', 'b-over');
    var canNext = S.mode === 'quest' && S.level < CONTENT.levelCount() && Store.isUnlocked(S.subj, S.level + 1);
    var isQuest = S.mode === 'quest';
    o.innerHTML =
      '<div class="b-over-card">' +
      '  <div class="b-over-title">' + (isQuest ? (perfect ? '🌟 全部答对！' : '🎉 通关成功！') : (perfect ? '🌟 全部答对，错题清空！' : '👍 练习完成！')) + '</div>' +
      '  <div class="b-stars">' + U.paintStars(stars) + '</div>' +
      '  <div class="b-over-grid">' +
      '    <div><b>' + S.target + '</b><span>本题量</span></div>' +
      '    <div><b>' + S.right + '</b><span>答对</span></div>' +
      '    <div><b>' + (S.right + S.wrong ? Math.round(S.right / (S.right + S.wrong) * 100) : 0) + '%</b><span>正确率</span></div>' +
      '    <div><b>' + S.best + '</b><span>最高连击</span></div>' +
      '    <div><b>' + U.fmtMin(secs / 60) + '</b><span>用时</span></div>' +
      '    <div><b>+' + coins + '</b><span>金币' + (mins ? ' · +' + mins + '分钟' : '') + '</span></div>' +
      '  </div>' +
      '  <div class="b-over-msg">' + overMsg(stars) + '</div>' +
      '  <div class="b-over-btns">' +
      (canNext ? '    <button class="b-btn main" id="ovNext">下一关 ▶</button>' : '') +
      '    <button class="b-btn' + (isQuest ? ' main' : '') + '" id="ovAgain">' + (S.mode === 'redo' ? '再练一遍错题' : (isQuest ? '重玩本关' : '再来一组')) + '</button>' +
      '    <button class="b-btn" id="ovBack">' + (isQuest ? '返回地图' : '返回') + '</button>' +
      '  </div>' +
      '</div>';
    root.appendChild(o);
    U.on($('ovNext'), 'click', function () { closeOverlay(o); Battle.startLevel(S.subj, S.level + 1); });
    U.on($('ovAgain'), 'click', function () { closeOverlay(o); if (S.mode === 'redo') Mistakes.redo(null); else open(S.cfg); });
    U.on($('ovBack'), 'click', function () { closeOverlay(o); leave(); });
    confetti();
    checkBadges(stars, perfect);
    if (S.wrong === 0 && S.mode === 'quest') { /* 全对在错题本里可能仍留旧题，交给徽章逻辑 */ }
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
    setTimeout(function () { layer.parentNode && layer.parentNode.removeChild(layer); }, 2400);
  }

  function leave() {
    S = null;
    try { Voice.stopListen(); Voice.stopSpeak(); } catch (e) {}
    Sound.stopBgm && Sound.stopBgm();
    App.go('map');
    GameMap.scrollToCurrent && GameMap.scrollToCurrent();
  }

  function startLevel(subj, lv, opts) {
    var cfg = { subj: subj, level: lv, mode: 'quest', difficulty: Store.difficulty(subj, (opts && opts.mod) || null) };
    if (subj === 'math') cfg.mod = (opts && opts.mod) || defaultMathMod();
    return open(cfg);
  }
  function defaultMathMod() {
    var m = Store.settings().modules || {};
    return (m.math && m.math.fun && !m.math.calc) ? 'fun' : 'calc';
  }
  function startPractice(cfg) { return open(cfg); }
  function stop() { S = null; LOCK = false; stopVoiceSoon(); }
  function running() { return !!S; }
  function state() { return S; }

  global.Battle = { open: open, startLevel: startLevel, startPractice: startPractice, stop: stop, running: running, state: state, leave: leave, defaultMathMod: defaultMathMod };
})(window);
