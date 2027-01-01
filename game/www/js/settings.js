/* settings.js —— 设置与家长区（FRD §6.3 / §7）：音效·麦克风·语速·答案提示·数学配置·重开·题库导入 */
(function (global) {
  'use strict';

  var root, locked = true, unlocked = false, tab = 'play';

  var TABS = [{ k: 'play', n: '🎮 玩法' }, { k: 'math', n: '🧮 数学' }, { k: 'time', n: '⏳ 时长' }, { k: 'bank', n: '📚 题库' }, { k: 'data', n: '🗂 数据' }];

  function mount() {
    root = document.getElementById('screen-settings');
    if (!root || root.dataset.v5) return;
    root.dataset.v5 = '1';
    root.innerHTML =
      '<div class="m-head"><button class="m-back" id="gBack">◀</button><div class="m-title">⚙️ 设置</div><span></span></div>' +
      '<div id="gLock" class="g-lock"></div>' +
      '<div id="gMain" hidden><div class="g-tabs" id="gTabs"></div><div class="g-body" id="gBody"></div></div>';
    U.on(document.getElementById('gBack'), 'click', function () { Sound.sfx('tap'); if (!locked) return App.back(); App.go('home'); });
  }

  /** 重新上锁（回归用例 / 家长主动退出时用；正常离开设置页不会重复要密码） */
  function relock() { unlocked = false; }

  function show() {
    mount();
    /* 本次已经进入过家长区就不再重复要密码（否则刚解锁就被 show() 打回锁屏） */
    locked = !unlocked && !!Store.settings().pin;
    document.getElementById('gMain').hidden = locked;
    document.getElementById('gLock').hidden = !locked;
    if (locked) renderLock(); else { renderTabs(); render(); }
  }

  /* ---------- 家长密码 ---------- */
  function renderLock() {
    var box = document.getElementById('gLock');
    var keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', '\u232B'];
    /* 横屏弹出系统键盘会盖住按钮（用户反馈「输完密码点不到」），所以自带数字键盘，输入框只读 */
    box.innerHTML = '<div class="g-pin"><div class="g-pin-t">🔒 家长区</div><div class="g-pin-d">改题库、年级、清空数据需要 4 位密码。<br>默认密码 <b>2580</b>（「数据」里可改），点下面的数字键盘输入，满 4 位自动进入。</div>' +
      '<input class="g-pin-i" id="pinIn" type="password" readonly maxlength="4" placeholder="• • • •">' +
      '<div class="g-pad" id="pinPad">' + keys.map(function (d) { return '<button class="g-padb" data-d="' + d + '">' + d + '</button>'; }).join('') + '</div>' +
      '<div class="ov-btns"><button class="ov-b main" id="pinOk">进入设置</button><button class="ov-b" id="pinSkip">直接玩，不进设置</button></div></div>';
    var inp = box.querySelector('#pinIn');
    function tryOpen() {
      var v = inp.value || '';
      if (v === (Store.settings().pin || '2580')) { unlocked = true; Sound.sfx('ok'); show(); return true; }
      Sound.sfx('wrong'); U.toast('密码不对，再试一次');
      inp.value = '';
      return false;
    }
    U.on(box.querySelector('#pinPad'), 'click', function (e) {
      var b = e.target && e.target.closest ? e.target.closest('.g-padb') : null;
      if (!b) return;
      var d = b.getAttribute('data-d');
      if (d === 'C') { inp.value = ''; Sound.sfx('tap'); return; }
      if (d === '\u232B') { inp.value = inp.value.slice(0, -1); Sound.sfx('tap'); return; }
      if (inp.value.length >= 4) return;
      inp.value += d; Sound.sfx('tap');
      if (inp.value.length === 4) setTimeout(tryOpen, 240);
    });
    U.on(box.querySelector('#pinOk'), 'click', tryOpen);
    U.on(inp, 'keydown', function (e) { if (e.key === 'Enter') tryOpen(); });
    U.on(box.querySelector('#pinSkip'), 'click', function () { App.go('home'); });
  }

  function renderTabs() {
    var box = document.getElementById('gTabs');
    box.innerHTML = TABS.map(function (t) { return '<button class="g-tab' + (t.k === tab ? ' on' : '') + '" data-k="' + t.k + '">' + t.n + '</button>'; }).join('');
    U.on(box, 'click', function (e) { var k = e.target && e.target.dataset.k; if (k) { tab = k; Sound.sfx('tap'); renderTabs(); render(); } });
  }

  function render() {
    var body = document.getElementById('gBody');
    var h = '';
    if (tab === 'play') {
      h += '<div class="g-sec">🎬 闯关动画（进度场景风格）</div>' +
        seg('theme', '动画主题', [
          { v: 'plant', n: '🌿 绿野森林' },
          { v: 'ultra', n: '✨ 星光峡谷' },
          { v: 'robot', n: '🏙️ 未来钢城' }
        ]) + themeNote() +
        sw('sfx', '音效', '答对/通关提示音') + sw('bgm', '背景音乐', '轻音乐循环') + sw('shake', '震动反馈', '答对与通关时轻震') +
        sw('mic', '麦克风与听说题', '关闭后自动跳过听说题，其余功能照常') +
        seg('rate', '朗读语速', [{ v: 'slow', n: '慢' }, { v: 'normal', n: '正常' }]) +
        sw('showAnswer', '答案提示', '答错时展示正确答案与解析（关闭仍会记入错题本）') +
        sw('autoRemoveMistake', '掌握后自动移出错题本', '错题答对 2 次视为掌握') +
        sw('reviewLower', '允许向下取材复习低年级', '任何时候都不会出高年级的题') +
        '<div class="g-note">🔒 本应用完全离线：不申请网络权限、不上传任何数据；录音只在本机即时评测，不做留存。</div>';
    } else if (tab === 'math') {
      var c = Store.calcCfg();
      h += '<div class="g-sec">常规计算（数学之门 · 常规计算模块）</div>' +
        seg('ops', '运算类型', [{ v: 'add', n: '＋加' }, { v: 'sub', n: '－减' }, { v: 'mul', n: '×乘' }, { v: 'div', n: '÷除' }], true) +
        seg('range', '数字范围', [{ v: '10', n: '10 以内' }, { v: '20', n: '20 以内' }, { v: '100', n: '100 以内' }, { v: 'table', n: '表内乘法' }]) +
        seg('carry', '加法进位', [{ v: 'any', n: '不限' }, { v: 'on', n: '必须有进位' }, { v: 'off', n: '不要进位' }]) +
        seg('borrow', '减法退位', [{ v: 'any', n: '不限' }, { v: 'on', n: '必须有退位' }, { v: 'off', n: '不要退位' }]) +
        sw('neg', '允许负数结果', '关闭时保证被减数 ≥ 减数') +
        '<div class="g-note">除法强制整除（小学阶段不出现余数）；一年级不会出现乘除法，超出年级的范围会被自动夹到年级上限。</div>' +
        '<div class="g-sec">数学模块开关</div>' +
        sw('mod_calc', '常规计算', '') + sw('mod_fun', '趣味数学', '找规律、等量代换、鸡兔同笼等 13 类');
    } else if (tab === 'time') {
      h += '<div class="g-sec">奖励与时长（不是答题限制）</div>' +
        '<div class="g-big">娱乐时长钱包：<b>' + Store.minutes() + '</b> 分钟　金币：<b>' + Store.coins() + '</b> 🪙</div>' +
        num('minPerLevel', '每关通关奖励（分钟）') + num('minPerBoss', 'BOSS 关奖励（分钟）') +
        num('timeLimitPerDay', '每日可用娱乐时长（0 = 不限）') +
        '<div class="g-btns"><button class="m-btn" id="gAdd">＋ 手动加 10 分钟</button><button class="m-btn" id="gUse">孩子使用 10 分钟</button></div>' +
        '<div class="g-note">答题本身永不限时；这里的时长只是完成练习后的奖励额度。</div>';
    } else if (tab === 'bank') {
      h += '<div class="g-sec">内置题库规模（本机）</div><div class="g-tbl">' + bankInfo() + '</div>' +
        '<div class="g-sec">导入自定义题目（TXT 行格式）</div>' +
        '<div class="g-note">每行一题，用 <b>|</b> 分隔：<br>年级|题干|选项1|选项2|选项3|选项4|答案序号(1-4)|解析<br>例：<br><code>2|中国的首都是哪里？|上海|北京|广州|深圳|2|北京是我们国家的首都。</code></div>' +
        '<textarea class="g-ta" id="impTa" rows="5" placeholder="把题目一行一行贴进来，也可以从手机文件里复制"></textarea>' +
        '<div class="g-btns"><button class="m-btn" id="impBtn">校验并导入</button><button class="m-btn" id="impClr">清空已导入（' + Store.customBank().length + ' 题）</button></div>' +
        '<div class="g-imp" id="impMsg"></div>';
    } else {
      h += '<div class="g-sec">当前档案</div><div class="g-big">' + (Store.profile() || {}).avatar + ' ' + (Store.profile() || {}).name + ' · ' + (Store.profile() || {}).grade + ' 年级</div>' +
        '<div class="g-sec">家长密码</div>' +
        '<div class="g-btns"><input class="pf-in" id="pinNew" type="password" inputmode="numeric" maxlength="4" placeholder="新 4 位密码" style="max-width:120px"><button class="m-btn" id="pinSet">修改密码</button></div>' +
        '<div class="g-btns"><button class="m-btn" id="gProf">👧 切换 / 管理孩子</button></div>' +
        '<div class="g-sec">存档备份（换机 / 重装不丢记录）</div>' +
        '<div class="g-note" id="bakInfo">' + bakInfoHtml() + '</div>' +
        '<div class="g-btns"><button class="m-btn" id="bakNow">💾 立即备份</button><button class="m-btn" id="bakRestore">♻️ 从备份恢复</button></div>' +
        '<div class="g-btns"><button class="m-btn" id="bakExport">📤 导出存档文本</button><button class="m-btn" id="bakImport">📥 导入存档文本</button></div>' +
        '<textarea class="g-ta" id="bakTa" rows="3" placeholder="导出后这里会出现一串 AGSAVE1: 开头的存档文本，复制到备忘录或发给自己；换机后把它粘回来再点「导入」"></textarea>' +
        '<div class="g-imp" id="bakMsg"></div>' +
        '<div class="g-note">备份写在本机应用私有目录（<code>Android/data/com.answergate.quest/files/answergate_save.json</code>），' +
        '<b>覆盖安装、重启手机、杀进程都不会丢</b>；只有「卸载」或「设置里清除数据」才会清掉，' +
        '那种情况可先「导出存档文本」留一份，或重装后用文件里的备份恢复。</div>' +
        '<div class="g-sec">危险操作</div>' +
        '<div class="g-btns"><button class="m-btn" id="gRestart">🔄 重新开局（不清记录）</button><button class="m-btn danger" id="gResetWipe">🧨 清空本档案全部数据</button></div>' +
        '<div class="g-note">「重新开局」只重置关卡进度与当前会话；历史记录和错题本仍保留，可在「数据」里单独清空。</div>' +
        '<div class="g-sec">关于</div><div class="g-about" id="gAbout"></div>';
    }
    body.innerHTML = h;
    bind(body);
    if (tab === 'data') about();
  }

  function bakInfoHtml() {
    var st = { bridge: false, at: 0, files: [] };
    try { st = Store.backupStatus() || st; } catch (e) {}
    var t = st.at ? new Date(st.at).toLocaleString('zh-CN', { hour12: false }) : '尚未备份';
    var f = (st.files || []).filter(function (x) { return x.exists; })
      .map(function (x) { return x.where + ' ' + Math.round((x.bytes || 0) / 1024) + ' KB'; }).join(' · ');
    return '上次备份：<b>' + t + '</b>' + (f ? '<br>本机文件：' + f : (st.bridge ? '<br>本机文件：还没有写出（答完一题就会自动写）' : '<br>当前环境无原生备份通道（网页预览态）'));
  }
  function refreshBak() {
    var b = document.getElementById('bakInfo');
    if (b) b.innerHTML = bakInfoHtml();
  }
  function sw(k, label, note) {
    var st = Store.settings();
    var v = k.indexOf('mod_') === 0 ? !!(st.modules && st.modules.math && st.modules.math[k.slice(4)]) : !!st[k];
    return '<label class="g-sw"><span><b>' + label + '</b>' + (note ? '<i>' + esc(note) + '</i>' : '') + '</span>' +
      '<button class="g-toggle' + (v ? ' on' : '') + '" data-sw="' + k + '">' + (v ? '开' : '关') + '</button></label>';
  }
  /** 主题说明：让孩子/家长看清每套场景主题换了什么（配色与远景，无角色） */
  function themeNote() {
    var T = (window.Battle && window.Battle.THEMES) || {};
    var cur = Store.settings().theme || 'plant', t = T[cur] || T.plant || {};
    var SC = (window.Scenes && window.Scenes.names) ? window.Scenes.names() : ['蘑菇草甸', '池塘木桥', '悬崖瀑布', '冰雪洞窟', '星之门'];
    return '<div class="g-note g-theme">当前：<b>' + (t.chip || '🌿') + ' ' + (t.n || '绿野森林') + '</b>' +
      (t.tip ? '　' + t.tip : '') + '<br>进度场景（5 幕）：<b>' + SC.join(' → ') + '</b><br>' +
      '每答对一题推进一步并点亮一处进度信物，进度跨过 1/5 自动切换场景并播放铺板过场；' +
      '结算为聚光答案之门 + 三星砸落，下一关走过桥铺板演出。全程无打怪角色动画，切换后下一关生效。</div>';
  }

  function seg(k, label, items, multi) {
    var st = Store.settings(), cur = k === 'ops' ? (Store.calcCfg().ops || []) : st[k];
    return '<div class="g-seg"><span class="g-seg-l">' + label + '</span><div class="g-seg-b">' + items.map(function (it) {
      var on = multi ? cur.indexOf(it.v) >= 0 : cur === it.v;
      return '<button class="g-chip' + (on ? ' on' : '') + '" data-seg="' + k + '" data-v="' + it.v + '" data-m="' + (multi ? 1 : 0) + '">' + it.n + '</button>';
    }).join('') + '</div></div>';
  }
  function num(k, label) {
    return '<label class="g-num"><span>' + label + '</span><input type="number" min="0" max="180" data-num="' + k + '" value="' + (Store.settings()[k] || 0) + '"></label>';
  }

  /* 委托监听只挂一次：render() 只替换 #gBody 内容，重复 bind 会让一次点击执行多遍 */
  function bind(body) {
    if (body.dataset.bound) return;
    body.dataset.bound = '1';
    U.on(body, 'click', function (e) {
      var st = Store.settings();
      var t = e.target; if (!t || !t.dataset) return;
      if (t.dataset.sw) {
        var k = t.dataset.sw;
        if (k.indexOf('mod_') === 0) {
          var mk = k.slice(4), m = st.modules || { math: { calc: true, fun: true } };
          m.math = m.math || {}; m.math[mk] = !m.math[mk];
          if (!m.math.calc && !m.math.fun) m.math[mk] = true;      // 至少留一个模块
          Store.setSettings({ modules: m });
        } else st[k] = !st[k], Store.setSettings((function (o) { o[k] = st[k]; return o; })({}));
        Sound.sfx('tap'); render();
        if (k === 'mic') {
          if (!st.mic) U.toast('已关闭听说题，答题时不会出现麦克风');
          else Voice.askMic && Voice.askMic();
        }
      } else if (t.dataset.seg) {
        var key = t.dataset.seg, v = t.dataset.v, multi = t.dataset.m === '1';
        if (key === 'ops') {
          var ops = Store.calcCfg().ops || [];
          if (ops.indexOf(v) >= 0) { if (ops.length > 1) ops = ops.filter(function (x) { return x !== v; }); else return U.toast('至少选一种运算'); }
          else ops = ops.concat([v]);
          Store.setCalcCfg({ ops: ops });
        } else if (key === 'range' || key === 'carry' || key === 'borrow' || key === 'neg') {
          Store.setCalcCfg((function (o) { o[key] = key === 'neg' ? (o[key] === true ? false : true) : v; return o; })({ range: Store.calcCfg().range, carry: Store.calcCfg().carry, borrow: Store.calcCfg().borrow, neg: Store.calcCfg().neg }));
        } else Store.setSettings((function (o) { o[key] = v; return o; })({}));
        Sound.sfx('tap'); render();
      } else if (t.id === 'gProf') { App.go('profiles'); Profiles.show(); }
      else if (t.id === 'bakNow') {
        var r = Store.backupNow();
        document.getElementById('bakMsg').textContent = r && r.ok ? ('已备份 ' + Math.round((r.bytes || 0) / 1024) + ' KB 到本机文件') : ('备份失败：' + ((r && r.err) || '未知'));
        refreshBak();
      }
      else if (t.id === 'bakRestore') {
        var rr = Store.restoreBackup();
        document.getElementById('bakMsg').textContent = rr.ok ? ('已恢复 ' + rr.profiles + ' 个档案，正在重载…') : ('没有可用备份：' + (rr.err || ''));
        if (rr.ok) setTimeout(function () { location.reload(); }, 700);
      }
      else if (t.id === 'bakExport') {
        var tx = Store.exportText();
        var ta = document.getElementById('bakTa'); if (ta) ta.value = tx;
        try { GateBridge.copyText(tx); } catch (e) {}
        document.getElementById('bakMsg').textContent = '已生成 ' + Math.round(tx.length / 1024) + ' KB 存档文本，可长按复制';
      }
      else if (t.id === 'bakImport') {
        var v = (document.getElementById('bakTa') || {}).value || '';
        var ri = Store.importText(v);
        document.getElementById('bakMsg').textContent = ri.ok ? ('导入成功，' + ri.profiles + ' 个档案，正在重载…') : ('导入失败：' + ri.err);
        if (ri.ok) setTimeout(function () { location.reload(); }, 700);
      }
      else if (t.id === 'pinSet') {
        var nv = ((body.querySelector('#pinNew') || {}).value || '').trim();
        if (!/^\d{4}$/.test(nv)) { U.toast('请输入 4 位数字密码'); return; }
        Store.setSettings({ pin: nv }); Sound.sfx('ok'); U.toast('家长密码已修改'); render();
      }
      else if (t.id === 'gAdd') { Store.addMinutes(10); Sound.sfx('coin'); render(); }
      else if (t.id === 'gUse') { if (Store.minutes() >= 10) { Store.useMinutes(10); U.toast('已扣除 10 分钟'); } else U.toast('余额不足'); render(); }
      else if (t.id === 'impBtn') doImport();
      else if (t.id === 'impClr') Profiles.confirm('清空导入题库？', '自定义导入的题目会全部删除，内置题库不受影响。', function () { Store.clearCustom(); render(); });
      else if (t.id === 'gRestart') Profiles.confirm('重新开局？', '当前孩子的关卡星级与进度会重置为第 1 关，练习记录与错题本保留。', function () {
        Store.resetProgress(); U.toast('已重新开局'); App.go('home');
      });
      else if (t.id === 'gResetWipe') Profiles.confirm('清空这个孩子的全部数据？', '关卡进度、错题本、统计记录、金币时长都会被永久删除，其他孩子不受影响。', function () {
        Store.resetProgress(); App.go('home');
      });
    });
    U.on(body, 'change', function (e) {
      var t = e.target;
      if (t && t.dataset && t.dataset.num) { Store.setSettings((function (o) { o[t.dataset.num] = Math.max(0, Math.min(180, +t.value || 0)); return o; })({})); U.toast('已保存'); }
    });
  }

  function bankInfo() {
    var g = (Store.profile() || {}).grade || 3;
    var rows = [['语文', 'chinese'], ['英语', 'english'], ['综合', 'general']].map(function (x) {
      var tys = Object.keys(QGEN.types).filter(function (t) { return QGEN.types[t].subj === x[1] && QGEN.supports(t, g); });
      var n = tys.reduce(function (a, t) { return a + QGEN.rowCount(t, g); }, 0);
      return '<div class="g-tr"><span>' + x[0] + '</span><b>' + tys.length + ' 类题型</b><i>可出题池 ≈ ' + n + '（含派生变体，' + g + ' 年级以内）</i></div>';
    });
    rows.push('<div class="g-tr"><span>数学·常规</span><b>生成器</b><i>题量不限，按年级与配置夹范围</i></div>');
    rows.push('<div class="g-tr"><span>数学·趣味</span><b>' + FUNMATH.available(g).length + ' / 13 类</b><i>程序自动出题 + 唯一解校验</i></div>');
    rows.push('<div class="g-tr"><span>自定义导入</span><b>' + Store.customBank().length + ' 题</b><i>仅在年级匹配时参与出题</i></div>');
    return rows.join('');
  }

  /* ---------- 自定义题库导入 + 校验 ---------- */
  function doImport() {
    var raw = document.getElementById('impTa').value || '';
    var lines = raw.split(/\r?\n/).map(function (l) { return l.trim(); }).filter(Boolean);
    var grade = (Store.profile() || {}).grade || 3;
    var ok = [], bad = [];
    var seen = {};
    (Store.customBank() || []).forEach(function (r) { seen[r.g + '|' + r.stem] = 1; });
    lines.forEach(function (l, i) {
      var p = l.split('|').map(function (x) { return x.trim(); });
      if (p.length < 7) return bad.push((i + 1) + ' 行：字段不足（需要 年级|题干|4 个选项|答案序号）');
      var g = +p[0], ans = +p[6] - 1;
      if (!(g >= 1 && g <= 6)) return bad.push((i + 1) + ' 行：年级必须是 1-6');
      if (!(ans >= 0 && ans < 4)) return bad.push((i + 1) + ' 行：答案序号必须是 1-4');
      if (!p[1] || !p[2] || !p[3] || !p[4] || !p[5]) return bad.push((i + 1) + ' 行：题干或 4 个选项不能为空');
      if (new Set([p[2], p[3], p[4], p[5]]).size !== 4) return bad.push((i + 1) + ' 行：4 个选项不能重复');
      if (g > grade) return bad.push((i + 1) + ' 行：' + g + ' 年级高于当前档案（' + grade + '），按不超纲规则拒绝');
      var sig = g + '|' + p[1];
      if (seen[sig]) return bad.push((i + 1) + ' 行：题目已导入，已跳过重复');
      seen[sig] = 1;
      ok.push({
        id: 'custom-' + Math.abs(hash(sig)), subj: 'custom', ty: 'custom', k: 'c', skill: 'R', g: g, d: 2,
        stem: p[1], opts: [p[2], p[3], p[4], p[5]], ans: ans, ansText: p[2 + ans],
        hint: '看看哪个更合适～', why: p[7] || '', kp: '自定义题', custom: true
      });
    });
    var msg = document.getElementById('impMsg');
    if (ok.length) Store.addCustom(ok);
    msg.innerHTML = '<b>导入 ' + ok.length + ' 题</b>' + (bad.length ? '，拒收 ' + bad.length + ' 行：<br>' + bad.slice(0, 8).map(esc).join('<br>') : '，格式全部通过。') +
      (ok.length ? '<br>已并入自建题库（不覆盖内置题库），只在该年级及以下参与出题。' : '');
    document.getElementById('impTa').value = '';
    Sound.sfx(ok.length ? 'ok' : 'wrong');
    setTimeout(render, 1200);
  }
  function hash(s) { var h = 0; for (var i = 0; i < s.length; i++) { h = ((h << 5) - h + s.charCodeAt(i)) | 0; } return h; }

  function about() {
    var info = {};
    try { info = JSON.parse(GateBridge.appInfo()) || {}; } catch (e) {}
    document.getElementById('gAbout').innerHTML =
      '版本 <b>v' + (info.version || '6.2.2') + '</b>　Android API <b>' + (info.api || '-') + '</b>　分辨率 <b>' + (info.wpx || '-') + '×' + (info.hpx || '-') + '</b><br>' +
      '语音能力：' + jn(info) +
      '<div class="g-perm">已申请权限：<b>RECORD_AUDIO（仅听说题使用时申请，可拒绝）</b>、VIBRATE。未申请任何网络权限，可在系统「应用信息 → 权限」中核对。</div>';
  }
  function jn(info) {
    var c = Voice.cap || {};
    return 'TTS ' + yes(c.tts) + '（中文 ' + yes(c.ttsZh) + ' / 英文 ' + yes(c.ttsEn) + '）· 离线识别 ' + yes(c.recognizer) + ' · 麦克风 ' + yes(c.hasMic) + ' · 权限 ' + (c.perm || 'undecided');
  }
  function yes(v) { return v ? '可用' : '不可用'; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  global.Settings = { show: show, render: render, isLocked: function () { return !unlocked; }, unlock: function () { unlocked = true; }, relock: relock };
})(window);
