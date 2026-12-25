/* quiz.js —— 闯关答题引擎：倒计时、生命、连击、道具、四种题型、结算 */
(function (global) {
  'use strict';

  var $ = U.$, el = U.el;
  var RING = 276.4;

  var Q = {
    subj: null, lv: 1, meta: null, list: [], idx: 0,
    lives: 3, maxLives: 3, correct: 0, total: 0,
    score: 0, combo: 0, maxCombo: 0,
    sec: 20, remain: 0, ticker: null, locked: false,
    props: { half: false, time: false, shield: false }, shieldOn: false,
    attempt: 0
  };

  /* ============ 生命周期 ============ */
  Q.start = function (subj, lv) {
    Q.subj = subj; Q.lv = lv;
    Q.meta = CONTENT.levelMeta(subj, lv);
    Q.list = CONTENT.questions(subj, lv, Q.attempt || 0);
    if (!Q.list.length) { U.toast('题组为空，暂时无法开始'); App.go('map'); return; }
    Q.total = Q.list.length;
    Q.idx = 0; Q.correct = 0; Q.score = 0; Q.combo = 0; Q.maxCombo = 0;
    Q.maxLives = CONTENT.lives(subj, lv); Q.lives = Q.maxLives;
    Q.sec = CONTENT.secPerQ(subj, lv);
    Q.props = { half: false, time: false, shield: false };
    Q.shieldOn = false; Q.locked = false;

    $('#qTotal').textContent = Q.total;
    paintLives();
    paintProps();
    if (Q.meta.boss) { Sound.sfx('boss'); U.vibrate([40, 40, 40]); }
    App.go('quiz');
    render();
  };

  Q.retry = function () { Q.attempt++; Q.start(Q.subj, Q.lv); };
  Q.stop = function () { stopTimer(); Q.locked = true; var t = $('#popLayer .tipbox'); if (t && t.parentNode) t.parentNode.removeChild(t); };

  /* ============ 渲染 ============ */
  function render() {
    var q = Q.list[Q.idx];
    Q.locked = false;
    $('#qNow').textContent = Q.idx + 1;
    $('#scoreNum').textContent = Q.score;
    $('#qLevel').textContent = (Q.meta.boss ? '👑 ' : '第 ') + (!Q.meta.boss ? Q.lv + ' 关' : 'BOSS');
    $('#qTag').textContent = ({ c: '选择题', j: '判一判', i: '算一算', o: '连一连' })[q.t] || '选择题';
    $('#qText').innerHTML = escapeHtml(q.q);
    var vis = $('#qVisual');
    if (q.v) { vis.hidden = false; vis.innerHTML = escapeHtml(q.v); } else { vis.hidden = true; }
    $('#answerSlot').hidden = true;
    U.clear($('#combo')); $('#combo').hidden = true;
    stopTimer();
    buildArea(q);
    startTimer(q);
  }

  function escapeHtml(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (m) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m];
    });
  }

  function buildArea(q) {
    var area = $('#qarea');
    U.clear(area);
    if (q.t === 'c') {
      var grid = el('div', 'opts');
      var KEYS = ['A', 'B', 'C', 'D', 'E'];
      q.o.forEach(function (text, i) {
        var b = el('button', 'opt' + (String(text).length > 12 ? ' small-txt' : ''),
          '<span class="key">' + KEYS[i] + '</span><span>' + escapeHtml(text) + '</span>');
        b.dataset.i = i;
        U.on(b, 'click', function () { answer(b, i === q.a, q); });
        grid.appendChild(b);
      });
      area.appendChild(grid);
    } else if (q.t === 'j') {
      var jg = el('div', 'judge-opts');
      [['✔', true], ['✘', false]].forEach(function (pair) {
        var b = el('button', 'opt', '<span>' + pair[0] + '</span>');
        U.on(b, 'click', function () { answer(b, pair[1] === q.a, q); });
        jg.appendChild(b);
      });
      area.appendChild(jg);
    } else if (q.t === 'i') {
      area.appendChild(buildKeypad(q));
    } else if (q.t === 'o') {
      area.appendChild(buildOrder(q));
    }
  }

  /* 数字键盘 */
  function buildKeypad(q) {
    var wrap = el('div', 'num-wrap');
    var show = el('div', 'num-show', '<span class="val"></span><span class="caret"></span>');
    var pad = el('div', 'pad');
    var buf = '';
    ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'del', '0', 'ok'].forEach(function (k) {
      var b = el('button', k === 'del' ? 'del' : (k === 'ok' ? 'ok' : ''),
        k === 'del' ? '⌫' : (k === 'ok' ? '确定' : k));
      U.on(b, 'click', function () {
        if (Q.locked) return;
        Sound.sfx('tap');
        if (k === 'del') buf = buf.slice(0, -1);
        else if (k === 'ok') { if (!buf) return; answer(show, buf === String(q.a), q, buf); return; }
        else if (buf.length < 5) buf += k;
        show.querySelector('.val').textContent = buf;
      });
      pad.appendChild(b);
    });
    wrap.appendChild(show); wrap.appendChild(pad);
    return wrap;
  }

  /* 连词成句 / 拼单词 */
  function buildOrder(q) {
    var wrap = el('div');
    var slot = $('#answerSlot');
    slot.hidden = false;
    U.clear(slot);
    slot.appendChild(el('span', 'ph', '按顺序点下面的字块 ↓'));
    var pool = el('div', 'order-pool');
    var chosenWords = [], chosenNodes = [];
    q.w.forEach(function (word) {
      var w = el('button', 'w', escapeHtml(word));
      U.on(w, 'click', function () {
        if (Q.locked || w.classList.contains('used')) return;
        Sound.sfx('tap');
        w.classList.add('used');
        chosenWords.push(word); chosenNodes.push(w);
        slot.appendChild(el('span', 'slot-word', escapeHtml(word)));
      });
      pool.appendChild(w);
    });
    var acts = el('div', 'order-acts');
    var back = el('button', 'btn ghost', '退一步');
    U.on(back, 'click', function () {
      if (Q.locked || !chosenNodes.length) return;
      chosenNodes.pop().classList.remove('used');
      chosenWords.pop();
      var kids = U.$$('.slot-word', slot);
      if (kids.length) slot.removeChild(kids[kids.length - 1]);
      Sound.sfx('tap');
    });
    var ok = el('button', 'btn gold', '提交答案');
    U.on(ok, 'click', function () {
      if (Q.locked || chosenWords.length !== q.a.length) { U.toast('还差几个字块哦'); return; }
      answer(ok, sameSeq(chosenWords, q.a), q, chosenWords.join(''));
    });
    acts.appendChild(back); acts.appendChild(ok);
    wrap.appendChild(pool); wrap.appendChild(acts);
    return wrap;
  }
  function sameSeq(a, b) { if (a.length !== b.length) return false; for (var i = 0; i < a.length; i++) if (a[i] !== b[i]) return false; return true; }

  /* ============ 计时（可变总时长，支持道具延时） ============ */
  var T = { left: 0, total: 20 };

  function paintRing() {
    var ratio = T.total > 0 ? U.clamp(T.left / T.total, 0, 1) : 0;
    $('#ringFg').style.strokeDashoffset = (RING * (1 - ratio)).toFixed(1);
    $('#ringTxt').textContent = Math.ceil(Math.max(0, T.left));
    $('#ring').classList.toggle('danger', ratio < 0.28);
  }

  function startTimer(q) {
    T.total = Q.sec; T.left = Q.sec;
    paintRing();
    var lastTick = Math.ceil(T.left);
    Q.ticker = setInterval(function () {
      T.left -= 0.1;
      var c = Math.ceil(Math.max(0, T.left));
      if (c !== lastTick) {
        lastTick = c;
        if (c <= 3 && c > 0) Sound.sfx('tick');
      }
      paintRing();
      if (T.left <= 0) { stopTimer(); onTimeout(q); }
    }, 100);
  }
  function stopTimer() { if (Q.ticker) { clearInterval(Q.ticker); Q.ticker = null; } }
  Q.addTime = function (s) { T.left += s; T.total += s; paintRing(); };
  Q.remainRatio = function () { return T.total > 0 ? U.clamp(T.left / T.total, 0, 1) : 0; };

  /* ============ 判定 ============ */
  function answer(node, ok, q, given) {
    if (Q.locked) return;
    Q.locked = true;
    stopTimer();
    var remainRatio = Q.remainRatio();
    if (ok) onRight(node, q, remainRatio);
    else onWrong(node, q, given);
  }

  function onRight(node, q, remainRatio) {
    Q.combo++;
    Q.maxCombo = Math.max(Q.maxCombo, Q.combo);
    Q.correct++;
    Store.addAnswer(true);
    Store.bumpCombo(Q.combo);
    var base = 100 + Math.round(40 * remainRatio);
    var gain = Math.round(base * (1 + Math.min(10, Q.combo - 1) * 0.1));
    Q.score += gain;
    $('#scoreNum').textContent = Q.score;
    node.classList.add('right');
    markRight(q);
    flash('ok');
    var rect = node.getBoundingClientRect(), host = $('#screen-quiz').getBoundingClientRect();
    U.pop('+' + gain + (Q.combo > 1 ? '  🔥x' + Q.combo : ''), rect.left - host.left + rect.width / 2 - 40, rect.top - host.top - 10);
    Sound.sfx(Q.combo >= 3 ? 'combo' : 'ok', Q.combo);
    U.vibrate(18);
    paintCombo();
    setTimeout(function () { showTip(q, true); }, 260);
    setTimeout(next, 1250);
  }

  function onWrong(node, q, given) {
    Q.combo = 0;
    Store.addAnswer(false);
    paintCombo();
    if (Q.shieldOn) {
      Q.shieldOn = false;
      node.classList.add('wrong');
      flash('no');
      U.pop('🛡️ 护盾挡住！', node.getBoundingClientRect().left, node.getBoundingClientRect().top - 40, '#8DF3C0');
      Sound.sfx('prop');
      markRight(q);
      setTimeout(function () { showTip(q, false, given); }, 240);
      setTimeout(next, 1600);
      return;
    }
    Q.lives--;
    node.classList.add('wrong');
    markRight(q);
    flash('no');
    Sound.sfx('wrong');
    U.vibrate([30, 40, 60]);
    paintLives(true);
    setTimeout(function () { showTip(q, false, given); }, 240);
    if (Q.lives <= 0) { setTimeout(function () { finish(false); }, 1500); }
    else setTimeout(next, 1750);
  }

  function onTimeout(q) {
    if (Q.locked) return;
    Q.locked = true;
    Q.combo = 0; paintCombo();
    Store.addAnswer(false);
    var area = $('#qarea');
    area.classList.add('shakeArea');
    if (Q.shieldOn) {
      Q.shieldOn = false; Sound.sfx('prop');
      U.pop('🛡️ 护盾救场', 120, 200, '#8DF3C0');
      markRight(q);
      setTimeout(function () { showTip(q, false); }, 200);
      setTimeout(next, 1600);
      return;
    }
    Q.lives--; paintLives(true); Sound.sfx('wrong'); U.vibrate([50, 30, 50]);
    markRight(q);
    setTimeout(function () { showTip(q, false, null, true); }, 200);
    if (Q.lives <= 0) setTimeout(function () { finish(false); }, 1500);
    else setTimeout(next, 1750);
  }

  function markRight(q) {
    if (q.t === 'c') {
      var opts = U.$$('#qarea .opt');
      if (opts[q.a]) opts[q.a].classList.add('right');
    } else if (q.t === 'j') {
      var jo = U.$$('#qarea .opt');
      var want = q.a ? 0 : 1;
      if (jo[want]) jo[want].classList.add('right');
    }
  }

  function paintCombo() {
    var box = $('#combo');
    if (Q.combo >= 2) { box.hidden = false; U.clear(box);
      box.appendChild(el('b', null, 'x' + Q.combo));
      box.appendChild(el('span', null, 'COMBO'));
    } else { box.hidden = true; }
  }

  function paintLives(broke) {
    var box = $('#lives');
    U.clear(box);
    for (var i = 0; i < Q.maxLives; i++) {
      var h = el('i', i < Q.lives ? '' : 'dead', '❤️');
      if (broke && i === Q.lives) h.classList.add('breaking');
      box.appendChild(h);
    }
  }

  function flash(kind) {
    var layer = $('#popLayer');
    var f = el('div', 'flash ' + kind);
    layer.appendChild(f);
    setTimeout(function () { if (f.parentNode) f.parentNode.removeChild(f); }, 480);
  }

  function showTip(q, ok, given, timeout) {
    var layer = $('#popLayer');
    var right = answerText(q, given);
    var html = '<span class="tt">' + (timeout ? '⌛ 时间到！' : (ok ? '✅ 答对啦！' : '❌ 正确答案')) + '</span>' + right;
    if (q.e) html += '<div style="opacity:.85;margin-top:4px">💡 ' + escapeHtml(q.e) + '</div>';
    var box = el('div', 'tipbox', html);
    layer.appendChild(box);
    setTimeout(function () { if (box.parentNode) box.parentNode.removeChild(box); }, 1500);
  }
  function answerText(q, given) {
    if (q.t === 'c') return '「' + escapeHtml(q.o[q.a]) + '」';
    if (q.t === 'j') return q.a ? '「✔ 对」' : '「✘ 错」';
    if (q.t === 'i') return '「' + escapeHtml(String(q.a)) + '」' + (given != null && String(given) !== String(q.a) ? '（你填了 ' + escapeHtml(String(given)) + '）' : '');
    if (q.t === 'o') return '「' + escapeHtml(q.a.join('')) + '」';
    return '';
  }

  function next() {
    var tip = $('#popLayer .tipbox');
    if (tip && tip.parentNode) tip.parentNode.removeChild(tip);
    Q.idx++;
    if (Q.idx >= Q.total) finish(true);
    else render();
  }

  /* ============ 道具 ============ */
  Q.useProp = function (kind) {
    var q = Q.list[Q.idx];
    if (Q.locked || !q) return;
    var cost = { half: 20, time: 15, shield: 30 }[kind];
    if (Q.props[kind]) { U.toast('这关已经用过啦'); return; }
    if (kind === 'half' && q.t !== 'c') { U.toast('这个题型用不了剪刀'); return; }
    if (!Store.spendCoins(cost)) { U.toast('金币不够，先多闯关攒金币 🪙'); return; }
    Q.props[kind] = true;
    if (kind === 'half') {
      var opts = U.$$('#qarea .opt'), wrongs = [];
      opts.forEach(function (o, i) { if (i !== q.a) wrongs.push(o); });
      U.shuffle(wrongs).slice(0, 2).forEach(function (o) { o.classList.add('dim'); });
    } else if (kind === 'time') {
      Q.addTime(15); Sound.sfx('prop');
      U.pop('+15 秒', window.innerWidth / 2 - 40, 160, '#8DF3C0');
    } else if (kind === 'shield') {
      Q.shieldOn = true; Sound.sfx('prop');
      U.pop('🛡️ 护盾已开启', window.innerWidth / 2 - 60, 160, '#8DF3C0');
    }
    paintProps();
  };
  function paintProps() {
    U.$$('#propRow .prop').forEach(function (b) {
      var k = b.dataset.prop;
      b.classList.toggle('used', !!Q.props[k]);
      b.classList.toggle('off', Store.coins() < ({ half: 20, time: 15, shield: 30 })[k]);
    });
  }

  /* ============ 结算 ============ */
  function finish(ran_out_of_time_free) {
    stopTimer();
    var done = ran_out_of_time_free;             // true = 打完全部题
    var need = Math.max(1, Math.ceil(Q.total * 0.6));
    var stars = 0;
    if (done && Q.correct >= need) {
      stars = (Q.correct === Q.total) ? 3 : (Q.correct >= Q.total - 1 ? 2 : 1);
    }
    var perfect = stars === 3;

    /* 金币与奖励时长 */
    var coins = stars * 6 + (perfect ? 10 : 0) + (Q.meta.boss ? 12 : 0);
    var res = Store.recordResult(Q.subj, Q.lv, stars, Q.score, perfect);
    if (res.firstClear && stars >= 1) {
      var st = Store.get('settings');
      var mins = Q.meta.boss ? st.minPerBoss : st.minPerLevel;
      Store.addMinutes(mins);
      coins += 5;
    }
    Store.addCoins(coins);
    App.refreshTop();
    App.checkBadges(Q.maxCombo, Q.subj);

    App.showResult({
      subj: Q.subj, lv: Q.lv, meta: Q.meta, stars: stars, score: Q.score,
      correct: Q.correct, total: Q.total, combo: Q.maxCombo, coins: coins,
      pass: stars >= 1, perfect: perfect, firstClear: res.firstClear, allPerfect: allThreeStar(Q.subj)
    });
  }

  /* 本科 12 关是否全部三星（供 app.js 判定「学科学霸」勋章） */
  function allThreeStar(subj) {
    var n = (global.CONTENT && CONTENT.levelCount(subj)) || 12, got = 0;
    for (var i = 1; i <= n; i++) { var li = Store.levelInfo(subj, i); if (li && li.stars >= 3) got++; }
    return got === n;
  }

  global.Quiz = Q;
})(window);
