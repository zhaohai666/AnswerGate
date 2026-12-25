/* stats.js —— 练习记录与统计（FRD §5.3）：大数字卡 + 简单柱状图 + 历史可删可清 */
(function (global) {
  'use strict';

  var root;

  function mount() {
    root = document.getElementById('screen-stats');
    if (!root || root.dataset.v5) return;
    root.dataset.v5 = '1';
    root.innerHTML =
      '<div class="m-head"><button class="m-back" id="stBack">◀</button><div class="m-title">📊 学习档案</div><span></span></div>' +
      '<div class="st-body" id="stBody"></div>';
    U.on(document.getElementById('stBack'), 'click', function () { Sound.sfx('tap'); App.back(); });
  }

  function show() {
    mount();
    var d = Store.all().data[Store.profileId()] || {};
    var s = d.stats || {}, recs = Store.records();
    var tot = s.right + s.wrong, rate = tot ? Math.round(s.right / tot * 100) : 0;
    var mins = recs.reduce(function (a, r) { return a + (r.sec || 0); }, 0) / 60;
    var mis = Store.mistakeCount();
    var today = recs.filter(function (r) { return new Date(r.t).toDateString() === new Date().toDateString(); });

    var h = '<div class="st-cards">' +
      card(tot, '累计答题') + card(rate + '%', '总体正确率', rateMsg(rate)) +
      card(s.bestCombo || 0, '最高连击') + card(s.clears || 0, '通关次数') +
      card(s.days || 0, '打卡天数') + card(mins.toFixed(0) + '′', '累计用时') +
      card(mis, '待复习错题', mis ? '答对 2 次自动掌握' : '没有积压，很好') +
      card(Store.coins(), '金币 🪙', '娱乐时长 ' + Store.minutes() + ' 分钟') +
      '</div>';

    h += '<div class="st-sec">各科目正确率</div><div class="st-bars">';
    ['chinese', 'math', 'english', 'general'].forEach(function (k) {
      var n = 0, r = 0;
      Object.keys(d.types || {}).forEach(function (ty) {
        var t = QGEN.types[ty];
        /* 数学常规计算（calc_*）与 13 类趣味数学不在 QGEN.types 中，必须一并归入数学，否则正确率恒「未练」 */
        var sub = t ? t.subj : (/^custom/.test(ty) ? 'custom' : 'math');
        if (sub !== k) return;
        n += d.types[ty].n; r += d.types[ty].r;
      });
      var pct = n ? Math.round(r / n * 100) : 0;
      h += '<div class="st-bar"><span class="st-bar-n">' + CONTENT.subject(k).ico + ' ' + CONTENT.subject(k).name.slice(0, 2) + '</span>' +
        '<span class="st-bar-t"><i style="width:' + (n ? pct : 0) + '%;background:' + CONTENT.subject(k).color + '"></i></span>' +
        '<b>' + (n ? pct + '%' : '未练') + '</b></div>';
    });
    h += '</div>';

    var weak = Object.keys(d.types || {}).filter(function (ty) { return d.types[ty].n >= 4; })
      .map(function (ty) { return { ty: ty, n: d.types[ty].n, r: d.types[ty].r / d.types[ty].n }; })
      .sort(function (a, b) { return a.r - b.r; }).slice(0, 5);
    if (weak.length) {
      h += '<div class="st-sec">最需要练的题型</div><div class="st-weak">';
      weak.forEach(function (w) {
        var t = QGEN.types[w.ty] || { n: FUNMATH.cnName(w.ty) || '口算练习', subj: 'math' };
        h += '<button class="st-wk" data-ty="' + w.ty + '" data-subj="' + (t.subj || 'math') + '">' +
          '<span>' + esc(t.n || w.ty) + '</span><b>' + Math.round(w.r * 100) + '% (' + w.n + '题)</b></button>';
      });
      h += '</div><div class="st-note">点一下可以直接针对这个题型专项练习。</div>';
    }

    h += '<div class="st-sec">最近练习（用时仅事后统计，答题时没有倒计时）</div>';
    h += '<div class="st-hist">' + (recs.length ? recs.slice(0, 30).map(function (r, i) {
      var sub = CONTENT.subject(r.subj) || { ico: '📕', name: '错题' };
      return '<div class="st-row" data-i="' + i + '"><span class="st-row-d">' + new Date(r.t).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) + '</span>' +
        '<span class="st-row-m">' + sub.ico + ' ' + ({ quest: '第' + (r.level || 1) + '关', free: '自由', spec: '专项', redo: '错题' }[r.mode] || r.mode) + ' · ' + ['简单', '普通', '困难'][(r.d || 2) - 1] + ' · ' + r.grade + '年级</span>' +
        '<span class="st-row-v">' + r.right + '/' + r.n + ' · ' + r.rate + '% · ' + U.fmtMin((r.sec || 0) / 60) + '</span>' +
        '<span class="st-row-s">' + new Array((r.stars || 1) + 1).join('★') + '</span></div>';
    }).join('') : '<div class="pr-empty">还没有练习记录，先去打一关吧。</div>') + '</div>';
    if (recs.length) h += '<div class="st-acts"><button class="m-btn" id="stClr">清空当前档案的记录</button></div>';

    var body = document.getElementById('stBody');
    body.innerHTML = h;
    Array.prototype.forEach.call(body.querySelectorAll('.st-wk'), function (b) {
      U.on(b, 'click', function () { Sound.sfx('tap'); Spec.open(b.dataset.subj, null, b.dataset.ty); });
    });
    Array.prototype.forEach.call(body.querySelectorAll('.st-row'), function (r) {
      U.on(r, 'click', function () {
        var rec = Store.records()[+r.dataset.i]; if (!rec) return;
        detail(rec);
      });
    });
    U.on(document.getElementById('stClr'), 'click', function () {
      Profiles.confirm('清空练习记录？', '只删除这个孩子的历史练习记录，关卡进度与错题本保留。', function () { Store.clearRecords(); show(); });
    });
  }

  function card(v, label, sub) {
    return '<div class="st-card"><b>' + v + '</b><span>' + label + '</span>' + (sub ? '<i>' + esc(sub) + '</i>' : '') + '</div>';
  }
  function rateMsg(r) { return r >= 90 ? '非常稳' : (r >= 75 ? '很不错' : (r ? '继续加油' : '')); }
  function detail(r) {
    var ov = U.el('div', 'ov');
    ov.innerHTML = '<div class="ov-card"><div class="ov-h">' + new Date(r.t).toLocaleString('zh-CN') + '</div>' +
      '<div class="ov-row"><span>科目</span><b>' + CONTENT.subject(r.subj).name + (r.mod ? ' · ' + (r.mod === 'fun' ? '趣味数学' : '常规计算') : '') + '</b></div>' +
      '<div class="ov-row"><span>模式</span><b>' + ({ quest: '闯关 第' + r.level + '关', free: '自由练习', spec: '专项练习', redo: '错题重打' }[r.mode] || r.mode) + '</b></div>' +
      '<div class="ov-row"><span>难度/年级</span><b>' + ['简单', '普通', '困难'][(r.d || 2) - 1] + ' · ' + r.grade + ' 年级</b></div>' +
      '<div class="ov-row"><span>成绩</span><b>答对 ' + r.right + ' / 共 ' + r.n + '（' + r.rate + '%）· 最高连击 ' + r.combo + '</b></div>' +
      '<div class="ov-row"><span>用时</span><b>' + U.fmtMin((r.sec || 0) / 60) + '（' + (r.sec || 0) + ' 秒）</b></div>' +
      '<div class="ov-btns"><button class="ov-b danger" id="stDel">删除这条</button><button class="ov-b" id="stNo">关闭</button></div></div>';
    document.getElementById('app').appendChild(ov);
    U.on(ov.querySelector('#stDel'), 'click', function () { Store.removeRecord(Store.records().indexOf(r)); ov.remove(); show(); });
    U.on(ov.querySelector('#stNo'), 'click', function () { ov.remove(); });
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  global.Stats = { show: show };
})(window);
