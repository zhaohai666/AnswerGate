/* profiles.js —— 多学生档案（FRD §5.2）：独立进度/难度/错题/记录，≥6 个，删除二次确认 */
(function (global) {
  'use strict';

  var root;

  function mount() {
    root = document.getElementById('screen-profiles');
    if (!root || root.dataset.v5) return;
    root.dataset.v5 = '1';
    root.innerHTML =
      '<div class="m-head"><button class="m-back" id="pBack">◀</button><div class="m-title">选择玩家</div><span></span></div>' +
      '<div class="pf-tip">每个孩子有自己的关卡、难度、错题本和练习记录，互不影响。<b>完全离线，不联网、不需要账号。</b></div>' +
      '<div class="pf-grid" id="pfGrid"></div>' +
      '<div class="pf-add"><button class="m-btn wide" id="pfNew">＋ 添加孩子</button></div>';
    U.on(document.getElementById('pBack'), 'click', function () { Sound.sfx('tap'); App.back(); });
    U.on(document.getElementById('pfNew'), 'click', function () { Sound.sfx('tap'); edit(null); });
  }

  function show() {
    mount();
    var list = Store.profiles(), curId = Store.profileId(), html = '';
    list.forEach(function (p) {
      var d = Store.all().data[p.id] || {};
      var stars = 0, clears = 0, mis = 0;
      ['chinese', 'math', 'english', 'general'].forEach(function (s) {
        var pr = (d.progress || {})[s] || {};
        Object.keys(pr).forEach(function (k) { stars += (pr[k].stars || 0); if ((pr[k].stars || 0) >= 1) clears++; });
      });
      mis = Object.keys(d.mistakes || {}).length;
      html += '<div class="pf-card' + (p.id === curId ? ' on' : '') + '" data-id="' + p.id + '">' +
        '<div class="pf-av">' + p.avatar + '</div>' +
        '<div class="pf-b"><div class="pf-n">' + esc(p.name) + '<span class="pf-g">' + p.grade + ' 年级</span></div>' +
        '<div class="pf-s">⭐ ' + stars + ' · 通关 ' + clears + ' 关 · 错题 ' + mis + '</div></div>' +
        '<button class="pf-edit" data-edit="' + p.id + '">✎</button>' +
        (list.length > 1 ? '<button class="pf-del" data-del="' + p.id + '">🗑</button>' : '') +
        '</div>';
    });
    document.getElementById('pfGrid').innerHTML = html;
    Array.prototype.forEach.call(document.querySelectorAll('.pf-card'), function (c) {
      U.on(c, 'click', function (e) {
        var id = c.dataset.id;
        if (e && e.target && e.target.dataset.edit) return;
        if (e && e.target && e.target.dataset.del) return;
        Store.switchProfile(id);
        Sound.sfx('ok');
        U.toast('已切换到 ' + (Store.profile() || {}).name);
        setTimeout(function () { App.go('home'); }, 420);
      });
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-edit]'), function (b) {
      U.on(b, 'click', function (e) { e && e.stopPropagation && e.stopPropagation(); edit(b.dataset.edit); });
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-del]'), function (b) {
      U.on(b, 'click', function (e) { e && e.stopPropagation && e.stopPropagation(); del(b.dataset.del); });
    });
  }

  function edit(id) {
    var p = id ? Store.profiles().filter(function (x) { return x.id === id; })[0] : { name: '', grade: (Store.profile() || {}).grade || 3, avatar: Store.avatars[Store.profiles().length % Store.avatars.length] };
    var ov = U.el('div', 'ov');
    ov.innerHTML = '<div class="ov-card">' +
      '<div class="ov-h">' + (id ? '✎ 编辑档案' : '＋ 添加孩子') + '</div>' +
      '<div class="pf-grid2">' +
        '<div class="pf-col">' +
          '<label class="pf-lb">昵称</label><input class="pf-in" id="pfName" maxlength="8" value="' + esc(p.name) + '" placeholder="最多 8 个字">' +
          '<label class="pf-lb">年级（决定出题范围，绝不超纲）</label>' +
          '<div class="pf-gs" id="pfGs">' + [1, 2, 3, 4, 5, 6].map(function (g) { return '<button class="pf-gb' + (g === p.grade ? ' on' : '') + '" data-g="' + g + '">' + g + '</button>'; }).join('') + '</div>' +
          '<div class="pf-gr" id="pfGr">' + (GRADE.capabilityText ? GRADE.capabilityText(p.grade) : '') + '</div>' +
        '</div>' +
        '<div class="pf-col">' +
          '<label class="pf-lb">头像</label><div class="pf-avs" id="pfAvs">' + Store.avatars.map(function (a) { return '<button class="pf-avb' + (a === p.avatar ? ' on' : '') + '" data-a="' + a + '">' + a + '</button>'; }).join('') + '</div>' +
        '</div>' +
      '</div>' +
      '<div class="ov-btns"><button class="ov-b main" id="pfOk">保存</button><button class="ov-b" id="pfNo">取消</button></div>' +
      '</div>';
    document.getElementById('app').appendChild(ov);
    var grade = p.grade, avatar = p.avatar;
    U.on(ov.querySelector('#pfGs'), 'click', function (e) {
      var g = e.target && e.target.dataset.g; if (!g) return;
      grade = +g;
      Array.prototype.forEach.call(ov.querySelectorAll('.pf-gb'), function (b) { b.classList.toggle('on', +b.dataset.g === grade); });
      ov.querySelector('#pfGr').innerHTML = GRADE.capabilityText ? GRADE.capabilityText(grade) : '';
    });
    U.on(ov.querySelector('#pfAvs'), 'click', function (e) {
      var a = e.target && e.target.dataset.a; if (!a) return;
      avatar = a;
      Array.prototype.forEach.call(ov.querySelectorAll('.pf-avb'), function (b) { b.classList.toggle('on', b.dataset.a === a); });
    });
    U.on(ov.querySelector('#pfOk'), 'click', function () {
      var nm = ov.querySelector('#pfName').value.trim();
      if (id) Store.editProfile(id, { name: nm, grade: grade, avatar: avatar });
      else {
        if (Store.profiles().length >= 8) { U.toast('最多 8 个档案'); return; }
        Store.addProfile(nm || '新同学', grade, avatar);
      }
      ov.remove(); Sound.sfx('ok'); show();
    });
    U.on(ov.querySelector('#pfNo'), 'click', function () { ov.remove(); });
  }

  function del(id) {
    var p = Store.profiles().filter(function (x) { return x.id === id; })[0];
    if (!p) return;
    confirm('删除「' + p.name + '」？', '该孩子的关卡进度、错题本、练习记录会被永久清除，其他档案不受影响。', function () {
      Store.removeProfile(id); Sound.sfx('wrong'); U.toast('已删除'); show();
    });
  }

  function confirm(title, body, onOk) {
    var ov = U.el('div', 'ov');
    ov.innerHTML = '<div class="ov-card"><div class="ov-h">' + esc(title) + '</div><div class="ov-txt">' + esc(body) + '</div>' +
      '<div class="ov-btns"><button class="ov-b danger" id="cfYes">确定删除</button><button class="ov-b" id="cfNo">取消</button></div></div>';
    document.getElementById('app').appendChild(ov);
    U.on(ov.querySelector('#cfYes'), 'click', function () { ov.remove(); onOk(); });
    U.on(ov.querySelector('#cfNo'), 'click', function () { ov.remove(); });
  }

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  global.Profiles = { show: show, confirm: confirm };
})(window);
