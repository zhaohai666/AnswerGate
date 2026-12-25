/* settings.js —— 家长设置（PIN 锁 + 奖励规则 + 进度总览 + 清空存档） */
(function (global) {
  'use strict';

  var $ = U.$;
  var pinBuf = '';
  var unlocked = false;

  var Settings = {
    mounted: false,

    /** 路由进入本页时调用：已解锁则直接刷新内容 */
    refresh: function () { if (unlocked) Settings.render(); },

    open: function () {
      pinBuf = '';
      Settings.mountKeypad();
      Settings.paintPin();
      $('#settingsBody').innerHTML = '';
      $('#pinGate').hidden = !!unlocked;
      if (unlocked) Settings.render();
    },

    mountKeypad: function () {
      var pad = $('#pinKeypad');
      if (pad.childElementCount) return;
      ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'clr', '0', 'del'].forEach(function (k) {
        var b = U.el('button', k === 'clr' || k === 'del' ? 'fn' : '', k === 'clr' ? '清空' : (k === 'del' ? '删除' : k));
        U.on(b, 'click', function () {
          Sound.sfx('tap');
          if (k === 'clr') { pinBuf = ''; }
          else if (k === 'del') { pinBuf = pinBuf.slice(0, -1); }
          else if (pinBuf.length < 4) pinBuf += k;
          Settings.paintPin();
          if (pinBuf.length === 4) setTimeout(check, 160);
        });
        pad.appendChild(b);
      });
    },

    paintPin: function () {
      U.$$('#pinInput i').forEach(function (dot, i) { dot.classList.toggle('on', i < pinBuf.length); });
    },

    render: function () {
      var st = Store.get('settings');
      var body = $('#settingsBody');
      U.clear(body);

      body.appendChild(section('游戏反馈'));
      body.appendChild(swRow('音效', '答对、答错、星星提示音', 'sfx'));
      body.appendChild(swRow('背景音乐', '闯关时的轻快循环旋律', 'bgm'));
      body.appendChild(swRow('震动反馈', '手机震动（需手机支持）', 'shake'));

      body.appendChild(section('奖励规则'));
      body.appendChild(stepRow('每关奖励时长', '通关后奖励的娱乐分钟数，0 = 关闭奖励', 'minPerLevel', 0, 60, 5, '′'));
      body.appendChild(stepRow('BOSS 关奖励', '击败 BOSS 额外奖励时长', 'minPerBoss', 0, 60, 5, '′'));
      body.appendChild(stepRow('每日时长上限', '0 表示不限制', 'timeLimitPerDay', 0, 240, 15, '′'));
      body.appendChild(swRow('顶栏显示剩余时长', '方便孩子自己掌握时间', 'showTimer'));

      body.appendChild(section('学习进度'));
      var table = U.el('div', 'srow');
      var html = '';
      CONTENT.order.forEach(function (k) {
        var s = CONTENT.subject(k);
        html += '<div style="flex:1;text-align:center"><small style="opacity:.7;font-size:11px">' + s.ico + ' ' + s.name +
          '</small><div style="font-weight:900;color:var(--accent);font-size:16px">' + Store.starsOf(k) + '★</div></div>';
      });
      table.innerHTML = html;
      body.appendChild(table);

      body.appendChild(section('账号与数据'));
      var pinRow = U.el('div', 'srow');
      pinRow.innerHTML = '<div class="lab">家长密码<small>用于进入本页与修改奖励规则，4 位数字</small></div>';
      var pb = U.el('button', 'mini-btn', '修改');
      U.on(pb, 'click', function () { changePin(); });
      pinRow.appendChild(pb);
      body.appendChild(pinRow);

      var expRow = U.el('div', 'srow');
      expRow.innerHTML = '<div class="lab">进度导出 / 导入<small>换手机时可先备份（复制到剪贴板）</small></div>';
      var eb = U.el('button', 'mini-btn', '复制存档');
      U.on(eb, 'click', function () { exportSave(); });
      expRow.appendChild(eb);
      body.appendChild(expRow);

      var resetRow = U.el('div', 'srow');
      resetRow.innerHTML = '<div class="lab">清空闯关进度<small>星级、金币、时长、勋章全部归零</small></div>';
      var rb = U.el('button', 'mini-btn danger-btn', '清空');
      var armed = false;
      U.on(rb, 'click', function () {
        if (!armed) { armed = true; rb.textContent = '再点一次确认'; setTimeout(function () { armed = false; rb.textContent = '清空'; }, 3000); return; }
        Store.resetProgress();
        App.refreshTop();
        App.renderDoors();
        rb.textContent = '已清空 ✓';
        U.toast('进度已清空');
      });
      resetRow.appendChild(rb);
      body.appendChild(resetRow);

      var about = U.el('div', 'srow');
      about.innerHTML = '<div class="lab">答案之门 · 智慧大闯关 <small>v4.0 闯关版 · 语文/英语/数学/科普 共 48 关 · 纯离线运行</small></div>';
      body.appendChild(about);
    }
  };

  function section(t) {
    var h = U.el('div', 'hint');
    h.innerHTML = '<b style="font-size:13px">' + t + '</b>';
    h.style.margin = '14px 2px 2px';
    return h;
  }

  function swRow(label, desc, key) {
    var row = U.el('div', 'srow');
    row.innerHTML = '<div class="lab">' + label + '<small>' + desc + '</small></div>';
    var sw = U.el('div', 'switch' + (Store.get('settings')[key] ? ' on' : ''));
    U.on(sw, 'click', function () {
      var st = Store.get('settings');
      st[key] = !st[key];
      Store.set('settings', st);
      sw.classList.toggle('on', st[key]);
      Sound.sfx('tap');
      if (key === 'bgm') { st.bgm ? Sound.bgm(App.bgmKey()) : Sound.stopBgm(); }
    });
    row.appendChild(sw);
    return row;
  }

  function stepRow(label, desc, key, min, max, step, unit) {
    var row = U.el('div', 'srow');
    row.innerHTML = '<div class="lab">' + label + '<small>' + desc + '</small></div>';
    var box = U.el('div', 'stepper');
    var val = U.el('span', 'val', Store.get('settings')[key] + (unit || ''));
    var minus = U.el('button', null, '−'), plus = U.el('button', null, '+');
    U.on(minus, 'click', function () { bump(-step); });
    U.on(plus, 'click', function () { bump(step); });
    function bump(d) {
      var st = Store.get('settings');
      st[key] = U.clamp((st[key] || 0) + d, min, max);
      Store.set('settings', st);
      val.textContent = st[key] + (unit || '');
      Sound.sfx('tap');
      App.refreshTop();
    }
    box.appendChild(minus); box.appendChild(val); box.appendChild(plus);
    row.appendChild(box);
    return row;
  }

  /* ---------- PIN 校验与修改 ---------- */
  function check() {
    var st = Store.get('settings');
    if (pinBuf === String(st.pin)) {
      unlocked = true;
      $('#pinGate').hidden = true;
      pinBuf = '';
      Settings.paintPin();
      Settings.render();
      Sound.sfx('unlock');
      U.toast('已进入家长设置');
    } else {
      pinBuf = '';
      Settings.paintPin();
      Sound.sfx('wrong');
      U.vibrate([60, 40, 60]);
      var hint = $('#pinHint');
      hint.innerHTML = '密码不对，再试一次（初始密码 <b>2580</b>）';
      $('#pinInput').animate ? $('#pinInput').animate([{ transform: 'translateX(-8px)' }, { transform: 'translateX(8px)' }, { transform: 'none' }], 220) : 0;
    }
  }

  function changePin() {
    var digits = '';
    var ov = U.el('div', '', '');
    ov.id = 'ovTemp';
    ov.style.cssText = 'position:fixed;inset:0;z-index:60;background:rgba(8,4,24,.8);display:flex;align-items:center;justify-content:center';
    var card = U.el('div', 'ov-card');
    card.innerHTML = '<div class="big">🔒</div><div class="t1">设置新密码</div><div class="t2">依次点按 4 个数字，然后保存</div>' +
      '<div class="pin-input" style="margin:8px 0 14px"><i></i><i></i><i></i><i></i></div>';
    var pad = U.el('div', 'keypad');
    ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'clr', '0', 'ok'].forEach(function (k) {
      var b = U.el('button', k === 'clr' || k === 'ok' ? 'fn' : '', k === 'clr' ? '清空' : (k === 'ok' ? '保存' : k));
      U.on(b, 'click', function () {
        Sound.sfx('tap');
        if (k === 'clr') digits = '';
        else if (k === 'ok') {
          if (digits.length !== 4) { U.toast('必须是 4 位数字'); return; }
          var st = Store.get('settings'); st.pin = digits; Store.set('settings', st);
          U.toast('密码已更新 ✓'); document.body.removeChild(ov); return;
        } else if (digits.length < 4) digits += k;
        U.$$('#ovTemp .pin-input i').forEach(function (d, i) { d.classList.toggle('on', i < digits.length); });
      });
      pad.appendChild(b);
    });
    var cancel = U.el('button', 'btn ghost', '取消');
    cancel.style.marginTop = '12px';
    U.on(cancel, 'click', function () { document.body.removeChild(ov); });
    card.appendChild(pad); card.appendChild(cancel);
    ov.appendChild(card);
    document.body.appendChild(ov);
  }

  function exportSave() {
    var txt = JSON.stringify(Store.all());
    var done = false;
    try {
      var ta = U.el('textarea');
      ta.value = txt; ta.style.cssText = 'position:fixed;left:-9999px';
      document.body.appendChild(ta); ta.select();
      done = document.execCommand && document.execCommand('copy');
      document.body.removeChild(ta);
    } catch (e) { done = false; }
    if (nativeCopy(done, txt)) return;
  }
  function nativeCopy(done, txt) {
    if (done) { U.toast('存档已复制到剪贴板 📋'); return true; }
    if (global.GateBridge && global.GateBridge.copyText) {
      try { global.GateBridge.copyText(txt); U.toast('存档已复制 📋'); return true; } catch (e) {}
    }
    prompt('长按选择复制存档：', txt.slice(0, 200) + '…');
    return false;
  }

  global.Settings = Settings;
})(window);
