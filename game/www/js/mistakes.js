/* mistakes.js —— 错题本（FRD §5.1）：自动收集、筛选、重做、掌握标记、删除 */
(function (global) {
  'use strict';

  var root, flt = { subj: '', skill: '', mastered: false };

  function mount() {
    root = document.getElementById('screen-mistakes');
    if (!root || root.dataset.v5) return;
    root.dataset.v5 = '1';
    root.innerHTML =
      '<div class="m-head"><button class="m-back" id="mkBack">◀</button><div class="m-title">📕 错题本</div><span></span></div>' +
      '<div class="mk-tip" id="mkTip"></div>' +
      '<div class="mk-flt" id="mkFlt"></div>' +
      '<div class="mk-list" id="mkList"></div>' +
      '<div class="m-foot"><button class="m-btn" id="mkRedo">⚔️ 错题重打</button><button class="m-btn" id="mkClr">清空</button></div>';
    U.on(document.getElementById('mkBack'), 'click', function () { Sound.sfx('tap'); App.back(); });
    U.on(document.getElementById('mkRedo'), 'click', function () { Sound.sfx('tap'); redo(null); });
    U.on(document.getElementById('mkClr'), 'click', function () {
      Profiles.confirm('清空错题本？', '当前孩子的全部错题记录会被删除，关卡进度不受影响。', function () { Store.clearMistakes(); render(); });
    });
  }

  function open(subj) { mount(); App.go('mistakes'); flt.subj = subj || ''; render(); }

  function render() {
    var all = Store.mistakes({});
    var subjN = { chinese: 0, math: 0, english: 0, general: 0 };
    all.forEach(function (m) { subjN[m.subj] = (subjN[m.subj] || 0) + 1; });
    var mastered = all.filter(function (m) { return m.mastered; }).length;
    document.getElementById('mkTip').innerHTML = all.length
      ? '共 <b>' + all.length + '</b> 道待复习，已掌握 <b>' + mastered + '</b> 道。答对 2 次自动标记掌握' + (Store.settings().autoRemoveMistake ? '并移出' : '') + '。'
      : '还没有错题，太棒了！答错才会收进来，而且不会因此扣分或失败。';
    document.getElementById('mkFlt').innerHTML =
      chip('', '全部', subjN && !flt.subj) +
      ['chinese', 'math', 'english', 'general'].map(function (k) { return chip(k, CONTENT.subject(k).ico + (subjN[k] || 0), flt.subj === k); }).join('') +
      '<span class="mk-sep"></span>' +
      chipS('', '听读写说全部', !flt.skill) +
      ['L', 'S', 'R', 'W'].map(function (k) { return chipS(k, { L: '👂听', S: '🗣说', R: '📖读', W: '✍️写' }[k], flt.skill === k); }).join('') +
      chipS2('mastered', '已掌握', flt.mastered === true) +
      chipS2('unmastered', '待复习', flt.mastered === false);
    bindFilter();
    var list = Store.mistakes(flt);
    document.getElementById('mkList').innerHTML = list.length ? list.map(row).join('') : '<div class="pr-empty">这里空空如也～</div>';
    Array.prototype.forEach.call(document.querySelectorAll('[data-redo]'), function (b) {
      U.on(b, 'click', function () { Sound.sfx('tap'); redo([b.dataset.redo]); });
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-rm]'), function (b) {
      U.on(b, 'click', function () { Sound.sfx('tap'); Store.removeMistake(b.dataset.rm); render(); });
    });
  }

  function chip(v, n, on) { return '<button class="mk-c' + (on ? ' on' : '') + '" data-f-subj="' + v + '">' + n + '</button>'; }
  function chipS(v, n, on) { return '<button class="mk-c sm' + (on ? ' on' : '') + '" data-f-skill="' + v + '">' + n + '</button>'; }
  function chipS2(v, n, on) { return '<button class="mk-c sm' + (on ? ' on' : '') + '" data-f-m="' + v + '">' + n + '</button>'; }

  function bindFilter() {
    var box = document.getElementById('mkFlt');
    U.on(box, 'click', function (e) {
      var t = e.target; if (!t || !t.dataset) return;
      if (t.dataset.fSubj !== undefined) { flt.subj = t.dataset.fSubj; render(); }
      else if (t.dataset.fSkill !== undefined) { flt.skill = t.dataset.fSkill; render(); }
      else if (t.dataset.fM !== undefined) { flt.mastered = t.dataset.fM === 'mastered'; render(); }
    });
  }

  function row(m) {
    var sub = CONTENT.subject(m.subj) || { ico: '❓', color: '#888' };
    var kind = m.k || (m.opts ? 'c' : 'i');
    var preview = kind === 'c' && m.opts ? m.opts.map(function (o, i) {
      return '<span class="mk-o' + (i === m.ans ? ' right' : (String(o) === String(m.given) ? ' wrong' : '')) + '">' + esc(o) + '</span>';
    }).join('') : '<span class="mk-o right">' + esc(m.ansText || m.a || '') + '</span>';
    return '<div class="mk-item">' +
      '<div class="mk-h"><span class="mk-sub" style="background:' + sub.color + '">' + sub.ico + sub.name.slice(0, 2) + '</span>' +
      '<span>' + esc(m.kp || m.ty) + '</span><span class="mk-g">' + (m.g || '') + '年级 · 错' + m.wrong + '次 · 对' + (m.right || 0) + '次</span>' +
      (m.mastered ? '<span class="mk-ok">已掌握</span>' : '') + '</div>' +
      (m.pic ? '<div class="mk-pic">' + esc(m.pic) + '</div>' : '') +
      '<div class="mk-stem">' + esc(m.stem) + '</div>' +
      '<div class="mk-opts">' + preview + '</div>' +
      (m.why ? '<div class="mk-why">💡 ' + esc(m.why) + '</div>' : '') +
      '<div class="mk-acts"><button class="mk-b" data-redo="' + m.id + '">重做这题</button><button class="mk-b g" data-rm="' + m.id + '">移出</button></div>' +
      '</div>';
  }

  /** 单题/全部重做：从错题记录还原成可作答对象 */
  function redo(ids) {
    var list = (ids ? Store.mistakes({}).filter(function (m) { return ids.indexOf(m.id) >= 0; }) : Store.mistakes({ mastered: false })).slice(0, 20);
    list = list.length ? list : Store.mistakes({}).slice(0, 20);
    if (!list.length) { U.toast('没有错题可以重做'); return; }
    var qs = list.map(function (m) {
      var q = JSON.parse(JSON.stringify(m));
      q.k = m.k || (m.opts && m.opts.length === 4 ? 'c' : (m.say && m.kws ? 'say' : (m.say ? 'read' : (Array.isArray(m.ans) ? 'o' : 'i'))));
      q.__redo = true;
      return q;
    });
    App.go('battle');
    Battle.startPractice({ subj: qs[0].subj, mode: 'redo', redoList: qs, grade: (Store.profile() || {}).grade, difficulty: 2 });
  }

  function esc(s2) { return String(s2 == null ? '' : s2).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  global.Mistakes = { open: open, render: render, redo: redo };
})(window);
