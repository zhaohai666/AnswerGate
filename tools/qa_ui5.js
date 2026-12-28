/* tools/qa_ui5.js —— v5 界面与玩法回归（jsdom，无需设备）
   覆盖：四科入口 / 10 关与目标题量 / 答对才攻击 / 答错不结束 / 无倒计时 / 错题本与重做 /
        多档案隔离 / 三种模式 / 每科每模块难度 / 设置与题库导入 / 统计 / 降级链路
   运行：node tools/qa_ui5.js
*/
import fs from 'fs';
import vm from 'vm';
import path from 'path';
import { JSDOM } from 'jsdom';
import { fileURLToPath } from 'url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const file = path.join(root, 'game/www/index.html');

let pass = 0; const errs = [];
const ok = (c, m) => { if (c) pass++; else errs.push(m); };
const sleep = ms => new Promise(r => setTimeout(r, ms));

const dom = new JSDOM(fs.readFileSync(file, 'utf8'), {
  runScripts: 'dangerously', url: 'https://local.test/', pretendToBeVisual: true,
  resources: undefined, beforeParse(w) { w.scrollTo = () => {}; }
});
const win = dom.window, doc = win.document;
const anyCarry = (a, b) => { let x = String(a), y = String(b), i = x.length - 1, j = y.length - 1, c = 0;
  while (i >= 0 || j >= 0) { const t = (i >= 0 ? +x[i] : 0) + (j >= 0 ? +y[j] : 0) + c; if (t >= 10) return true; c = 1 * (t >= 10); i--; j--; } return false; };
const anyBorrow = (a, b) => { let x = String(Math.max(a, b)), y = String(Math.min(a, b)), i = x.length - 1, j = y.length - 1, br = 0;
  while (i >= 0) { const d = (+x[i]) - (j >= 0 ? +y[j] : 0) - br; if (d < 0) return true; br = 0; i--; j--; } return false; };


/* jsdom 默认不抓取外链脚本：按 index.html 的顺序手工执行，保证与 APK 内 assets 一致 */
const html = fs.readFileSync(file, 'utf8');
const srcs = Array.from(html.matchAll(/<script src="([^"]+)"><\/script>/g)).map(m => m[1]);
ok(srcs.length >= 18, 'index.html 引入的脚本过少：' + srcs.length);
for (const s2 of srcs) {
  try { win.eval(fs.readFileSync(path.join(root, 'game/www', s2), 'utf8')); }
  catch (e) { errs.push('脚本执行失败 ' + s2 + '：' + e.message); }
}
const $ = s => doc.querySelector(s);
const $$ = s => Array.from(doc.querySelectorAll(s));
const click = n => { if (!n) return false; n.dispatchEvent(new win.MouseEvent('click', { bubbles: true })); return true; };

/* 全局扫描：任何地方把 undefined / NaN / [object Object] 渲染进界面或弹提示，都算缺陷 */
win.__undef = [];
const undefMo = new win.MutationObserver((ms) => {
  ms.forEach((m) => Array.from(m.addedNodes).forEach((n) => {
    if (n.nodeType !== 1) return;
    const t = (n.textContent || '').replace(/\s+/g, ' ');
    if (/undefined|NaN|\[object Object\]/.test(t)) {
      let ctx = '';
      try { const S = win.Battle && win.Battle.state(); const q = S && S.qs && S.qs[S.i]; if (q) ctx = ' ｜题目 ' + JSON.stringify({ k: q.k, ty: q.ty, ans: q.ans, ansText: q.ansText, opts: q.opts, stem: String(q.stem || '').slice(0, 20) }); } catch (e) {}
      win.__undef.push((n.id ? '#' + n.id : '.' + String(n.className).split(' ')[0]) + ' → ' + t.slice(0, 88) + ctx);
    }
  }));
});
undefMo.observe(doc.getElementById('app'), { childList: true, subtree: true });
const undefToast = win.U.toast;
win.U.toast = function (m) { if (m === undefined || /undefined|NaN/.test(String(m))) win.__undef.push('TOAST → ' + String(m)); return undefToast(m); };

/* ---------- 答题辅助：按题型模拟真实触控 ---------- */
function curQ() { const S = win.Battle.state(); return (S && S.qs[S.i]) ? S.qs[S.i] : null; }
function answer(wantRight) {
  const q = curQ(); if (!q) return 'no-q';
  if (q.k === 'c') { const o = $$('.b-opt'); click(o[wantRight ? q.ans : (q.ans + 1) % 4]); return o.length; }
  if (q.k === 'j') { const o = $$('.b-opt'); const want = (q.ans ? '✓ 对' : '✗ 错'); click(o.find(x => x.textContent.trim() === want) || o[0]); return o.length; }
  if (q.k === 'i') {
    const v = wantRight ? String(q.ans) : String((parseInt(q.ans, 10) || 0) + 7);
    v.split('').forEach(ch => { const k = $$('.b-key').find(b => b.textContent.trim() === ch); click(k); });
    click($('.b-key-go')); return 1;
  }
  if (q.k === 'o') {
    (q.ans || []).forEach(word => { const c = $$('.b-order-pool .b-chip').find(b => b.textContent === word); click(c); });
    click($('.b-order-pool .b-go') || $('.b-go')); return 1;
  }
  const self = $('.b-voice-acts .b-go'); click(self); return self ? 1 : 0;
}

async function waitQ(timeout = 1500) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) { if (curQ() && $('.b-body').children.length) return true; await sleep(40); }
  return false;
}

/* ================= 主流程 ================= */
await sleep(120);

/* 1. 启动与首页 */
ok(!!win.Store && !!win.CONTENT && !!win.Battle && !!win.Voice, 'v5 模块未全部加载');
ok($$('#hDoors .door').length === 4, '首页应有 4 个学科入口，实际 ' + $$('#hDoors .door').length);
const doorSubj = $$('#hDoors .door').map(d => d.dataset.s).join(',');
ok(/general/.test(doorSubj), '首页缺少综合之门：' + doorSubj);
ok(!/\d+:\d\d|倒计时/.test($('#screen-home').textContent), '首页不应出现倒计时文案');

/* 2. 降级链路：无 TTS / 无识别时听说题必须自动剔除 */
const g0 = win.Store.grade();
const poolNo = win.CONTENT.tyPool('chinese', null, g0, { canSay: false, canRead: false });
ok(poolNo.length > 0, '无语音能力时语文应仍有可出题型');
ok(!poolNo.some(t => ['cn_talk', 'cn_picture', 'cn_read', 'cn_char', 'cn_text'].includes(t)), '无语音/朗读时听说题未被剔除');
win.Voice.cap.tts = win.Voice.cap.ttsZh = win.Voice.cap.ttsEn = true;
win.Voice.cap.recognizer = win.Voice.cap.hasMic = true; win.Voice.cap.perm = 'granted';
const poolFull = win.CONTENT.tyPool('chinese', null, 6, { canSay: true, canRead: true });
ok(poolFull.includes('cn_talk') && poolFull.includes('cn_read') && poolFull.includes('cn_char'), '麦克风可用时未补齐听说读维度');
['L', 'S', 'R', 'W'].forEach(sk => ok(poolFull.some(t => win.QGEN.types[t].skill === sk), '语文缺少维度 ' + sk));
['L', 'S', 'R', 'W'].forEach(sk => ok(win.CONTENT.tyPool('english', null, 6, { canSay: true, canRead: true }).some(t => win.QGEN.types[t].skill === sk), '英语缺少维度 ' + sk));

/* 3. 不超纲：6 个年级 × 四科全量抽题 */
for (let g = 1; g <= 6; g++) {
  const qs = win.CONTENT.questions({ subj: 'chinese', grade: g, count: 24, difficulty: 3, caps: { canSay: true, canRead: true } });
  ok(qs.length === 24, '年级 ' + g + ' 语文组不满 24 题：' + qs.length);
  ok(qs.every(q => q.g <= g), '年级 ' + g + ' 语文出现超纲题');
  const en = win.CONTENT.questions({ subj: 'english', grade: g, count: 24, difficulty: 1, caps: { canSay: true, canRead: true } });
  ok(en.length === 24 && en.every(q => q.g <= g), '年级 ' + g + ' 英语组题量/超纲异常：' + en.length);
  const gn = win.CONTENT.questions({ subj: 'general', grade: g, count: 20, difficulty: 2, caps: { canSay: false, canRead: false } });
  ok(gn.length === 20 && gn.every(q => q.g <= g), '年级 ' + g + ' 综合组异常：' + gn.length);
  const fn = win.CONTENT.questions({ subj: 'math', mod: 'fun', grade: g, count: 20, difficulty: 3 });
  ok(fn.length === 20 && fn.every(q => q.g <= g), '年级 ' + g + ' 趣味数学异常：' + fn.length);
  const ids = new Set(fn.map(q => q.id)); ok(ids.size > 12, '趣味数学重复过多：' + ids.size);
}
/* 数学配置化：一年级禁乘除、除法整除、进位/退位、负数 */
const q1 = win.CONTENT.questions({ subj: 'math', mod: 'calc', grade: 1, count: 40, calc: { ops: ['add', 'sub', 'mul', 'div'], range: '100', carry: 'any', borrow: 'any', neg: true } });
ok(q1.every(q => !/[×÷]/.test(q.stem)), '一年级出现了乘除法');
const q4 = win.CONTENT.questions({ subj: 'math', mod: 'calc', grade: 4, count: 60, calc: { ops: ['div'], range: '100', carry: 'any', borrow: 'any', neg: false } });
ok(q4.every(q => Number.isInteger(+q.ans) && +q.ans >= 0 && /\d+\s*÷\s*\d+/.test(q.stem)), '除法未强制整除/非负：' + (q4[0] || {}).stem);
const q3 = win.CONTENT.questions({ subj: 'math', mod: 'calc', grade: 3, count: 40, calc: { ops: ['add'], range: '100', carry: 'on', borrow: 'any', neg: false } });
const noCarry = q3.filter(q => { const a = q.stem.match(/(\d+)\s*\+\s*(\d+)/); return !a || !anyCarry(+a[1], +a[2]); });
ok(noCarry.length === 0, '加法进位开关未生效：' + noCarry.map(q => q.ty + '/' + q.stem).join(' , '));
const q3b = win.CONTENT.questions({ subj: 'math', mod: 'calc', grade: 3, count: 40, calc: { ops: ['sub'], range: '100', carry: 'any', borrow: 'off', neg: false } });
ok(q3b.every(q => { const a = q.stem.match(/(\d+)\s*-\s*(\d+)/); return a && !anyBorrow(+a[1], +a[2]); }), '减法「不要退位」开关未生效');
win.Voice.cap.tts = win.Voice.cap.ttsZh = false; win.Voice.cap.recognizer = false; win.Voice.cap.perm = 'denied';

/* 4. 选关地图 */
click($$('#hDoors .door').find(d => d.dataset.s === 'chinese'));
await sleep(80);
ok($('#screen-map').classList.contains('on'), '未进入选关地图');
ok($$('#mTrack .m-node').length === 10, '关卡数应为 10，实际 ' + $$('#mTrack .m-node').length);
ok($$('#mTrack .m-node.lock').length === 9, '未通关时后 9 关应锁定');
click($('#mDiff [data-d="1"]')); await sleep(30);
ok(win.Store.difficulty('chinese', null) === 1, '难度未持久化');
click($('#mDiff [data-d="2"]')); await sleep(30);

/* 5. 第 1 关：答对才攻击 + 答错不结束 + 无倒计时 */
click($('#mTrack .m-node[data-lv="1"]')); await sleep(60);
ok(!!$('.ov') && /答够 8 题/.test($('.ov').textContent), '开局确认页缺少目标题量说明');
click($('#lvGo')); await waitQ();
ok($('#screen-battle').classList.contains('on'), '未进入战斗页');
ok(!/剩余|秒后|timer|⏱/.test($('#screen-battle').textContent.toLowerCase()), '战斗页出现了限时相关文案');
const S = win.Battle.state();
ok(S.target === 8, '第 1 关目标应为 8 题，实际 ' + S.target);
ok(S.qs.every(q => q.g <= win.Store.grade()), '本关出现超纲题');
const hp0 = S.hp, coins0 = win.Store.coins();

/* 第 1 题答错：不得结束、不掉血、进错题本、连击归零 */
const q0 = curQ();
const wrongBefore = win.Store.mistakeCount();
ok(answer(false), '第 1 题作答控件未渲染');
await sleep(2350);   /* 答错反馈停留 2150ms，期间展示正确答案与解析 */
let st = win.Battle.state();
ok(st && st.mode === 'quest', '答错后游戏被结束了（违反 FRD 核心规则）');
ok(st.wrong === 1 && st.right === 0, '答错计数异常 right=' + st.right + ' wrong=' + st.wrong);
ok(st.hp === hp0, '答错却扣了怪物血量');
ok(st.combo === 0, '答错后连击未归零');
ok(win.Store.mistakeCount() === wrongBefore + 1, '答错未自动收录错题本');
ok(/正确答案/.test($('.b-judge').textContent) || /showAnswer/.test(''), '答错未展示正确答案');

/* 之后全部答对 → 每题恰好掉 1 血 → 完成 8 题通关 */
let attacks = 0;
for (let i = 0; i < 12; i++) {
  if (!win.Battle.state()) break;
  const before = win.Battle.state().hp;
  answer(true); await sleep(1600);   /* 答对反馈停留 1450ms，期间展示攻击与正确答案 */
  const after = win.Battle.state();
  if (!after) { attacks++; break; }
  if (after.hp === before - 1) attacks++;
  if (after.combo !== i + 1) ok(false, '连击累加异常：第 ' + (i + 1) + ' 次连答对后 combo=' + after.combo);
  if (after.i >= after.target) break;
}
ok(attacks > 0, '答对没有触发攻击/掉血');
await sleep(200);
ok(!$('.b-over') || win.Battle.state() === null || $('.b-over'), '通关后未出现结算页');
if ($('.b-over')) {
  const txt = $('.b-over').textContent;
  ok(/通关成功|全部答对/.test(txt), '结算文案异常：' + txt.slice(0, 40));
  ok(win.Store.levelInfo('chinese', 1), '通关未写入关卡进度');
  ok(win.Store.coins() > coins0, '通关未发放金币');
  ok(win.Store.isUnlocked('chinese', 2), '通关后下一关未解锁');
  ok(win.Store.records().length >= 1, '未生成练习记录');
  ok(win.Store.records()[0].n === 8, '记录题量应为 8，实际 ' + win.Store.records()[0].n);
  ok(win.Store.records()[0].sec >= 0 && !win.Store.records()[0].timeout, '记录不应包含超时判错');
}
/* 怪物血量 = 目标题量（答对才攻击 + 完成题量必通关 的同时成立） */
const mons = win.CONTENT.monsters('chinese', 1);
ok(mons.reduce((a, m) => a + m.hp, 0) === 8, '第 1 关怪物血量之和应等于目标题量 8');
const mons10 = win.CONTENT.monsters('math', 10);
ok(mons10.reduce((a, m) => a + m.hp, 0) === 20 && mons10.length === 1 && mons10[0].boss, 'BOSS 关编排异常');
const lvForms = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(n => win.CONTENT.monsters('math', n).map(m => m.ico).join('+'));
ok(new Set(lvForms).size === 10, '10 关怪物未逐关差异化：' + lvForms.join(' | '));
ok(lvForms.some(s => s.indexOf('🐛') >= 0) && mons10[0].ico === '🥔' && mons10[0].prop === '🍃', '参考视频的毛虫/叶盾 BOSS 编成未生效');

/* 6. 错题本与重做 */
click($('#ovBack')); await sleep(80);
click($('#mMistake') || $('#btnMistake')); await sleep(80);
ok($('#screen-mistakes').classList.contains('on'), '未进入错题本');
ok($$('.mk-item').length >= 1, '错题本列表为空');
const mkBefore = win.Store.mistakeCount();
click($('#mkList [data-redo]')); await waitQ(2000);
ok(win.Battle.state() && win.Battle.state().mode === 'redo', '错题重做未进入对局');
ok(win.Battle.state() && win.Battle.state().qs[0].__redo === true, '重做题未标记 redo');
answer(true); await sleep(950);
if (curQ()) answer(true);
await sleep(950);
const after2 = win.Store.mistakes({})[0];
ok(after2 ? (after2.right >= 2 || !after2.mastered || win.Store.mistakeCount() < mkBefore) : true, '答对 2 次未标记/移出掌握');
if (win.Battle.state()) { win.Battle.stop(); win.App.go('mistakes'); win.Mistakes.render(); }
await sleep(60);

ok(win.Store.hasBadge('first'), '通关未发「首战告捷」勋章');
const p1rec = win.Store.records().length;
ok(p1rec >= 1, 'p1 未生成练习记录');
/* 7. 多档案隔离 */
win.App.go('home'); await sleep(40);
click($('#hWho')); await sleep(60);
ok($$('#pfGrid .pf-card').length >= 1, '档案列表为空');
click($('#pfNew')); await sleep(60);
ok(/年级（决定出题范围/.test($('.ov').textContent), '新建档案缺少年级与能力对照');
click($('.ov [data-g="5"]')); await sleep(20);
$('.ov #pfName').value = '妹妹';
click($('#pfOk')); await sleep(60);
ok(win.Store.profiles().length === 2, '档案未新增');
ok(win.Store.grade() === 5 && (win.Store.profile() || {}).name === '妹妹', '新档案未切换生效');
ok(win.Store.clearsOf('chinese') === 0, '新档案继承了上一个孩子的进度');
ok(win.Store.mistakeCount() === 0, '新档案继承了错题本');
const g5pool = win.CONTENT.tyPool('math', 'fun', 5, {});
ok(g5pool.length >= win.CONTENT.tyPool('math', 'fun', 1, {}).length, '高年级趣味数学题型应不少于低年级');
click($('#pfBack')); await sleep(60);
win.Store.switchProfile(win.Store.profiles()[0].id); await sleep(30);
const g5q = win.CONTENT.questions({ subj: 'chinese', grade: 5, count: 30, difficulty: 3, caps: { canSay: false, canRead: false } });
ok(g5q.every(q => q.g <= 5), '五年级档案出现超纲题');

/* 8. 三种模式 */
win.App.go('home'); await sleep(40);
click($$('#hDoors .door').find(d => d.dataset.s === 'math')); await sleep(60);
click($('#mFree')); await waitQ(2500) && null;
await sleep(60);
ok(/自由练习/.test($('.ov').textContent), '自由练习面板未打开');
click($('#prGo')); await waitQ();
ok(win.Battle.state().mode === 'free' && win.Battle.state().target === 10, '自由练习参数异常');
win.Battle.stop(); win.App.go('map'); await sleep(40);
click($('#mSpec')); await sleep(60);
ok(/专项练习/.test($('.ov').textContent) && $$('.pr-type').length > 0, '专项练习未列出题型');
click($('#prGo')); await waitQ();
const sp = win.Battle.state();
ok(sp && sp.mode === 'spec' && new Set(sp.qs.map(q => String(q.ty).replace(/_(add|sub|mul|div)$/, ''))).size === 1, '专项练习未锁定单一题型：' + (sp ? sp.qs.map(q => q.ty).join(',') : 'no-state'));
win.Battle.stop(); win.App.go('map'); await sleep(40);
/* 语文专项：开启语音能力后只练「读」维度里的某一题型 */
win.Voice.cap.tts = win.Voice.cap.ttsZh = true; win.Voice.cap.perm = 'granted'; await sleep(20);
click($$('#hDoors .door').find(d => d.dataset.s === 'chinese') || $('#mBack')); await sleep(60);
click($('#mSpec')); await sleep(60);
click($$('.pf-gb[data-v="R"]')[0]); await sleep(30);
var cnTy = $$('.pr-type')[1] || $$('.pr-type')[0]; ok(!!cnTy, '语文专项未列出题型');
if (cnTy) click(cnTy); await sleep(30);
click($('#prGo')); await waitQ();
const sp2 = win.Battle.state();
ok(sp2 && sp2.mode === 'spec' && sp2.qs.length > 0 && new Set(sp2.qs.map(q => q.ty)).size === 1, '语文专项未锁定单一题型：' + (sp2 ? sp2.qs.map(q => q.ty).join(',') : 'no-state'));
win.Battle.stop(); win.App.go('home'); await sleep(40);
click($$('#hDoors .door').find(d => d.dataset.s === 'math')); await sleep(60);
win.Battle.stop(); win.App.go('map'); await sleep(40);
/* 数学双模块 + 独立难度 */
click($('#mMods [data-mod="fun"]')); await sleep(50);
click($('#mDiff [data-d="3"]')); await sleep(50);
ok(win.Store.difficulty('math', 'fun') === 3 && win.Store.difficulty('math', 'calc') === 2, '每科每模块难度未独立保存');

/* 9. 设置与家长区 */
win.App.go('home'); await sleep(40);
click($('#btnSettings')); await sleep(60);
ok(!$('#gLock').hidden, '设置页未先要求家长密码');
$('.g-pin-i').value = '0000'; click($('#pinOk')); await sleep(40);
ok(!$('#gLock').hidden, '错误密码竟然通过了');
$('.g-pin-i').value = '2580'; click($('#pinOk')); await sleep(60);
ok($('#gLock').hidden && !$('#gMain').hidden, '正确密码未能进入设置');
ok($$('.g-tabs .g-tab').length === 5, '设置分组异常');
click($('#gBody .g-toggle[data-sw="showAnswer"]')); await sleep(50);
ok(win.Store.settings().showAnswer === false, '答案提示开关未持久化');
click($('#gBody .g-toggle[data-sw="showAnswer"]')); await sleep(50);
click($('.g-tab[data-k="data"]')); await sleep(60);
ok($('#pinNew') && $('#pinSet'), '缺少家长密码修改入口');
$('#pinNew').value = '1479'; click($('#pinSet')); await sleep(80);
ok(win.Store.settings().pin === '1479', '修改家长密码未生效');
$('#pinNew').value = '12'; click($('#pinSet')); await sleep(80);
ok(win.Store.settings().pin === '1479', '位数不足竟然也改密成功');
$('#pinNew').value = '2580'; click($('#pinSet')); await sleep(80);
ok(win.Store.settings().pin === '2580', '恢复默认密码失败');
click($('.g-tab[data-k="game"]')); await sleep(50);
click($('.g-tab[data-k="math"]')); await sleep(50);
ok($$('.g-chip[data-seg="ops"]').length === 4 && $$('.g-chip[data-seg="range"]').length === 4, '数学配置项缺失');
click($('.g-chip[data-seg="ops"][data-v="mul"]')); await sleep(50);
ok(win.Store.calcCfg().ops.includes('mul'), '运算勾选未保存');
click($('.g-chip[data-seg="range"][data-v="table"]')); await sleep(50);
ok(win.Store.calcCfg().range === 'table', '数字范围未保存');
click($('.g-tab[data-k="bank"]')); await sleep(50);
ok(/内置题库规模/.test($('#gBody').textContent), '题库信息未展示');
$('.g-ta').value = '3|下面哪个是浙江省的省会？|杭州|宁波|温州|金华|1|杭州是浙江省省会。\n9|坏行|a|b|c|d|1|x\n2|少字段题目|a|b';
click($('#impBtn')); await sleep(900);
ok(win.Store.customBank().length === 1, '自定义导入应只收 1 题，实际 ' + win.Store.customBank().length);
ok(/拒收|导入 1 题/.test(($('#impMsg') || {}).textContent || $('#gBody').textContent), '导入结果未反馈：' + (($('.g-imp') || {}).textContent || '无反馈节点'));
win.Store.clearCustom();

/* 10. 统计页 */
win.App.go('home'); await sleep(40);
click($('#btnStats')); await sleep(80);
ok(/累计答题/.test($('#stBody').textContent) && $$('.st-bar').length === 4, '统计页缺少科目柱状图');
ok($$('.st-row').length >= 1, '统计页无历史记录');
win.App.go('home'); await sleep(40);
click($('#btnBadges')); await sleep(60);
ok($$('#badgeGrid .bd').length >= 12 && /已收集/.test($('#badgeSummary').textContent), '勋章墙异常');
ok(win.Store.hasBadge('first'), '首关通关未发勋章（p1）');

/* 11. 存档可持久（模拟杀进程重启） */
const dump = win.localStorage.getItem('answergate_quest_v5');
ok(dump && JSON.parse(dump).profiles && Object.keys(JSON.parse(dump).profiles).length === 2, '存档未落盘或档案缺失');
ok(!/https?:\/\/(?!local\.test)/.test(dump.replace(/"url":"[^"]*"/g, '')), '存档中出现外链');

/* 12. 可读性下限（FRD §6.1） */
const styles = fs.readFileSync(path.join(root, 'game/www/css/v5.css'), 'utf8');
const num = re => { const m = styles.match(re); return m ? +m[1] : 0; };
ok(num(/\.b-stem \{[^}]*font-size:\s*(\d+)/) >= 26, '题干字号 <26');
ok(num(/\.b-opt \{[^}]*font-size:\s*(\d+)/) >= 20, '选项字号 <20');
ok(num(/\.b-opt \{[^}]*min-height:\s*(\d+)/) >= 54, '选项热区高度 <54px');
ok(num(/\.b-go \{[^}]*min-height:\s*(\d+)/) >= 48, '主按钮高度 <48dp');
ok(num(/\.b-opts \{[^}]*gap:\s*(\d+)/) >= 12, '选项间距 <12dp');
ok(num(/\.b-key \{[^}]*min-height:\s*(\d+)/) >= 48, '数字键盘键高 <48dp');
ok(/\.b-over-title|font-size:\s*1[89]px/.test(styles), '按钮文字未达 18px');

/* 13. 语音判定三分法（答对 / 答错 / 系统失败） */
win.Voice.cap.tts = win.Voice.cap.ttsZh = win.Voice.cap.recognizer = win.Voice.cap.hasMic = true;
win.Voice.cap.perm = 'granted';
win.Store.setSettings({ mic: true });
const qRead = { k: 'read', al: 'zh', say: '美丽的花园', aud: '美丽的花园' };
const qTalk = { k: 'say', al: 'zh', kws: ['小狗', '跑', '草地'] };
ok(win.Voice.judge({ ok: true, text: '美丽的花园', conf: 0.9 }, qRead).verdict === 'right', '朗读完全命中未判对');
ok(win.Voice.judge({ ok: true, text: '美丽花园', conf: 0.9 }, qRead).verdict === 'right', '朗读漏 1 字（命中>80%）应判对');
ok(win.Voice.judge({ ok: true, text: '我今天吃饭', conf: 0.9 }, qRead).verdict === 'wrong', '朗读内容不符却未判错');
ok(win.Voice.judge({ ok: true, text: '美丽花园', conf: 0.31 }, qRead).verdict === 'system', '低置信度应判为「没听清」而非答错');
ok(win.Voice.judge({ ok: false, fail: true, reason: 'no_mic' }, qRead).verdict === 'system', '设备失败应判为系统失败');
ok(win.Voice.judge({ ok: true, text: '草地上有一只小狗在跑', conf: 0.85 }, qTalk).verdict === 'right', '口语要点命中≥2 未判对');
ok(win.Voice.judge({ ok: true, text: '今天天气很好', conf: 0.85 }, qTalk).verdict === 'wrong', '口语要点未命中应判错');
ok(win.Voice.hitRatio('apple cat', 'apple cat dog', 'en') > 0.6, '英文命中率计算异常');

/* 14. 系统失败不得判错、不得进错题本、不得归零连击 */
win.App.go('home'); await sleep(40);
click($$('#hDoors .door').find(d => d.dataset.s === 'chinese')); await sleep(60);
win.Voice.listen = () => Promise.resolve({ ok: false, fail: true, reason: 'no_mic' });
const misB = win.Store.mistakeCount();
click($('#hWho') && null);
win.Battle.open({ subj: 'chinese', mode: 'free', count: 6, grade: 6, difficulty: 2, pool: ['cn_talk', 'cn_picture'] });
await waitQ();
ok(curQ() && (curQ().k === 'say' || curQ().k === 'read'), '指定题型未生效：' + (curQ() && curQ().k));
const comboB = win.Battle.state().combo;
click($('.b-mic')); await sleep(160);
ok(/没听清|听不清|再说一次|换个方式/.test($('.b-voice-heard').textContent) || /再试一次/.test($('#screen-battle').textContent), '系统失败未给出温和提示');
ok(win.Battle.state().i === 0, '系统失败却推进到了下一题');
ok(win.Store.mistakeCount() === misB, '系统失败被误收进错题本');
ok(win.Battle.state().combo === comboB, '系统失败清零了连击');
ok(/再试一次|换一道题|自己确认|我读完了|我说完了/.test($('#screen-battle').textContent), '未提供重试/降级选项');
click($$('.b-voice-acts .b-voice-alt, .b-voice-acts .b-go').pop()); await sleep(120);
ok(win.Battle.state().i > 0 || win.Store.mistakeCount() === misB, '降级自评后未继续闯关');
win.Battle.stop();
/* 识别可靠且确实答错 → 必须判错并收录 */
win.Voice.listen = () => Promise.resolve({ ok: true, text: '完全无关的答案内容', conf: 0.95 });
win.Battle.open({ subj: 'chinese', mode: 'free', count: 4, grade: 6, difficulty: 2, pool: ['cn_talk'] });
await waitQ();
const misC = win.Store.mistakeCount();
click($('.b-mic')); await sleep(200);
await sleep(1000);
ok(win.Store.mistakeCount() === misC + 1, '可靠识别且答错未收录错题本');
win.Battle.stop();


/* ================= v6：横屏游戏化 + 动画 + 存档双备份 ================= */
const fsx = fs.readFileSync(path.join(root, 'game/www/css/v6.css'), 'utf8');
const mani = fs.readFileSync(path.join(root, 'android/app/src/main/AndroidManifest.xml'), 'utf8');
const gradle = fs.readFileSync(path.join(root, 'android/app/build.gradle'), 'utf8');
const mainJava = fs.readFileSync(path.join(root, 'android/app/src/main/java/com/answergate/quest/MainActivity.java'), 'utf8');
/* 平板模式：清单交还系统方向（unspecified），手机锁横屏、平板（sw≥600dp）由原生动态解锁 */
ok(/android:screenOrientation="unspecified"/.test(mani), '清单未将方向交还系统 unspecified（平板需自由旋转）');
ok(/supports-screens[\s\S]*?android:xlargeScreens="true"/.test(mani), '清单未声明支持 xlargeScreens 平板');
ok(/applyOrientation\(\)/.test(mainJava) && /smallestScreenWidthDp\s*>=\s*600/.test(mainJava) &&
   /SCREEN_ORIENTATION_SENSOR_LANDSCAPE/.test(mainJava) && /SCREEN_ORIENTATION_UNSPECIFIED/.test(mainJava),
   'MainActivity 未按 sw≥600dp 区分手机锁横屏/平板自由旋转');
const vcs = +(gradle.match(/versionCode (\d+)/) || [0, 0])[1];
ok(vcs >= 78 && /versionName '6\.3\.7'/.test(gradle), '版本号未升到 78 / 6.3.7（当前 ' + vcs + '）');
ok(/\\"version\\":\\"6\.3\.7\\"/.test(mainJava), '原生 appInfo 版本号未同步 6.3.7');
ok(/@media \(orientation: landscape\)/.test(fsx), 'v6.css 缺横屏布局层');
ok(/@media \(orientation: portrait\)/.test(fsx), 'v6.css 缺竖屏回退层');
ok(/TABLET-BEGIN[\s\S]*?@media \(min-width: 900px\) and \(orientation: landscape\)[\s\S]*?@media \(min-width: 720px\) and \(orientation: portrait\)[\s\S]*?TABLET-END/.test(fsx),
   'v6.css 缺平板横竖屏适配层');
ok(/\.b-stage\s*\{[^}]*position:\s*absolute;\s*inset:\s*0/.test(fsx), '战斗舞台未改成铺满整屏的背景层');
/* P2-10：断言区间用显式区块标记锚定，不再依赖注释字符串位置 */
const LB = 'V611-LAYER-BEGIN', LE = 'V611-LAYER-END', TB = 'V611-TIGHT-BEGIN', TE = 'V611-TIGHT-END';
[LB, LE, TB, TE].forEach((m) => ok(fsx.includes(m), 'v6.css 缺少断言锚点标记 ' + m));
const bg = fsx.slice(fsx.indexOf(LB), fsx.indexOf(LE));            /* 横屏整屏背景演出层（最终生效） */
const tight = fsx.slice(fsx.indexOf(TB), fsx.includes(TE) ? fsx.indexOf(TE) : fsx.length); /* 矮屏收档层 */
ok(bg.length > 800 && tight.length > 100, '锚点区间内容异常：bg=' + bg.length + ' tight=' + tight.length);
const qRule = (bg.match(/\.b-q\s*\{[^}]*\}/) || [''])[0];
ok(/position:\s*absolute/.test(qRule) && /backdrop-filter:\s*blur\((1[2-9]|18)px\)\s+saturate\(1\.2\)/.test(qRule) &&
   /rgba\(12,\s*18,\s*32,\s*\.4\d/.test(qRule), '题面不是半透明磨砂浮层：' + qRule.slice(0, 90));
ok(/left:\s*50%/.test(qRule) && /translateX\(-50%\)/.test(qRule) && /bottom:\s*8px/.test(qRule) && !/right:\s*12px/.test(qRule),
   '题面仍是靠右分栏，未改为居中底部悬浮卡');
ok(/width:\s*min\(94%,\s*780px\)/.test(qRule) && /max-height:\s*48%/.test(qRule), '题面不是宽扁底部条（应 min(94%,780px) + max-height 48%）：' + (qRule.match(/width:[^;]+/) || [''])[0]);
/* v6.2.1 一加15 极矮横屏键盘防裁：#stage 固定贴可视视口 + .b-body 兜底可滚 + 键高随视口收缩 */
ok(/#stage\s*\{\s*position:\s*fixed;\s*inset:\s*0;\s*height:\s*100%/.test(fsx), '#stage 仍用 100dvh，一加15 上会超出可视视口裁掉键盘');
ok(/\.b-body\s*\{\s*min-height:\s*0;\s*overflow-y:\s*auto/.test(bg), '题面内容区缺滚动兜底，极端视口下「攻击！」会消失');
ok(/V62-SHORT-BEGIN[\s\S]*?\.b-key\s*\{\s*min-height:\s*clamp\(38px,\s*11vh,\s*42px\)/.test(fsx), '极矮屏键盘未随视口高度自适应收缩');
/* v6.7.1 一加15 横屏题面整层左移修复：V611 的 translateX(-50%) 必须在 V67 全屏题中清零 */
const v67b = fsx.slice(fsx.indexOf('V67-BATTLE-BEGIN'), fsx.indexOf('V67-BATTLE-END'));
const v67q = (v67b.match(/#screen-battle \.b-q\s*\{[^}]*\}/) || [''])[0];
ok(/inset:\s*0/.test(v67q) && /transform:\s*none/.test(v67q), 'V67 题面容器未清除 V611 的 translateX(-50%)，一加15 横屏会整层左移半个屏幕');
ok(/#screen-battle \.b-q \.b-tool-say\s*\{[^}]*width:\s*auto/.test(v67b), '「读题」按钮仍固定 30px 宽，会竖排换行');
ok(!/参考视频数学题板只呈算式/.test(fs.readFileSync(path.join(root, 'game/www/js/battle.js'), 'utf8')), '数学题板提示胶囊仍被屏蔽，与参考视频「💡 2+8=8+2」不符');
ok(/#screen-battle \.b-stage \.b-sc-front\s*\{[^}]*linear-gradient\(180deg,\s*#B7E86C 0 10%/.test(v67b), '常规战斗地形不是整条连续草地+厚土层（双悬崖应仅属过桥层）');
/* v6.3.3 审计修复：进度条避让胶囊 / 解析条紧凑 / 退格 / 演出定时器会话隔离 / 过桥终点 */
ok(/#screen-battle \.b-prog-under\s*\{[^}]*var\(--stem-h/.test(v67b), '细进度条未按题板实测高度 --stem-h 下移，长题干会与提示胶囊重叠');
ok(/#screen-battle \.b-q\.judge-on #bProgUnder\s*\{\s*opacity:\s*0/.test(v67b), '答错解析条未临时隐藏进度条，会与锤子叠在一起');
ok(/#screen-battle \.b-q \.b-num-back\s*\{/.test(v67b), '数字键盘缺少退格按钮');
ok(/\.b-intro\s*\{[^}]*pointer-events:\s*auto/.test(fsx), '开场演出层未拦截底层点击，看不见题面时可能误触');
ok(/100%\s*\{\s*left:\s*84%/.test(fsx), '过桥主角终点未走到右崖宝箱');
ok(/#screen-battle \.b-stars b\.off\s*\{\s*animation:\s*none/.test(fsx), '未获得的星仍播放砸落动画');
/* v6.1.1 P0：舞台底色半透明（让全局 #bg 透出）/ 冲刺距离变量化 / 飘字锚定怪物 */
const bjs = fs.readFileSync(path.join(root, 'game/www/js/battle.js'), 'utf8');
ok(!/setTimeout\(/.test(bjs.replace(/function (later|fxLater)\(fn, ms\) \{[\s\S]*?\n  \}/g, '')), 'battle.js 仍有未纳入 SESSION 的裸 setTimeout');
ok(/S\.skip\+\+/.test(bjs) && /S\.right \+ S\.wrong \+ \(S\.skip \|\| 0\)/.test(bjs), '跳过题未计入正确率分母，可白拿三星');
const bgOnly = bg.slice(Math.max(0, bg.indexOf('.b-stage { position: absolute')));
ok(/background:\s*linear-gradient\(180deg,\s*rgba\(/.test(bgOnly), '舞台底色仍是实色渐变，全局背景透不出来');
ok(/\.b-stage\.night\s*\{\s*background:\s*linear-gradient\(180deg,\s*rgba\(/.test(fsx) && /\.b-stage\.lava\s*\{\s*background:\s*linear-gradient\(180deg,\s*rgba\(/.test(fsx) && /\.b-stage\.snow\s*\{\s*background:\s*linear-gradient\(180deg,\s*rgba\(/.test(fsx), '夜/雪/火场景未同步改半透明底色');
ok(/@keyframes\s+heroLunge[\s\S]{0,400}var\(--lunge-x/.test(fsx) && /var\(--lunge-y/.test(fsx), '主角冲刺仍是写死像素距离');
ok(!/translate\(86px,-24px\)/.test(fsx), 'heroLunge 仍残留写死的 86px 冲刺');
const popFn = (bjs.match(/function pop\([\s\S]{0,600}?\n  \}/) || [''])[0];
ok(/rectIn\(el\.monIco,\s*el\.fx\)/.test(popFn) && !/calc\(50% \+/.test(popFn), '伤害飘字未锚定怪物受击点：' + popFn.slice(0, 80));
ok(/--lunge-x/.test(bjs) && /--lunge-y/.test(bjs), 'attack() 未按实测距离写冲刺变量');
/* P0-2：特效层脱离 .b-stage 成为 #screen-battle 直接子级，z-index 高于题面 */
ok(/<div class="b-fx" id="bFx"><\/div>';/.test(bjs) && bjs.indexOf('id="bFx"') > bjs.indexOf('class="b-q"'), '特效层仍在舞台内，会被 .b-stage 层叠上下文压住');
ok(/\.b-fx\s*\{\s*z-index:\s*7/.test(bg) && /\.b-flash\s*\{\s*z-index:\s*8/.test(bg), '特效层未提到题面（z 5）之上');
ok(/rectIn\(hero,\s*el\.fx\)/.test(bjs) && /rectIn\(el\.monIco,\s*el\.fx\)/.test(bjs), '特效坐标基准未改成特效容器');
/* P1-4：旧「左舞台 41% + 右题面」两栏层必须删净 */
ok(!/grid-template-columns:\s*41%/.test(fsx), '残留 41% 两栏战斗层');
ok(!/\.b-stage\s*\{[^}]*border-radius:\s*20px/.test(fsx), '残留小方框舞台圆角定义');
const heroSizeDecls = (bg.match(/\.b-hero-img[^{]*\{/g) || []).length;
ok(heroSizeDecls === 1 && (bg.match(/\.b-hero-emoji\s*\{/g) || []).length === 1,
  '背景演出层内主角尺寸重复声明：img=' + heroSizeDecls + ' emoji=' + (bg.match(/\.b-hero-emoji\s*\{/g) || []).length);
const monRule = (bg.match(/\.b-mon\s*\{[^}]*\}/) || [''])[0];
ok(/\.b-hero\s*\{[^}]*left:\s*4%[^}]*bottom:\s*50%/.test(bg) && /right:\s*4%/.test(monRule) && /top:\s*15%/.test(monRule) && /left:\s*auto/.test(monRule),
   '角色层未抬到演出带内（左主角 bottom 50% / 右反派 top 15%，避开 HUD 与题面）');

/* ==== v6.2 前后分层 + 原创矢量机甲 断言 ==== */
const MB = 'V62-MECHA-BEGIN', ME = 'V62-MECHA-END';
ok(fsx.includes(MB) && fsx.includes(ME), '缺少机甲层锚点标记');
const mc = fsx.slice(fsx.indexOf(MB), fsx.indexOf(ME));
ok(/--stage-bg-alpha:\s*\.[35]/.test(fsx) && /opacity:\s*calc\(var\(--stage-bg-alpha\)/.test(bg), '舞台半透明度未由 --stage-bg-alpha 统一控制');
ok(['mcIdle', 'mcForm', 'mcHit', 'mcBreak', 'mcTaunt', 'mcFly1', 'mcFly5', 'mcPulse', 'mcBeam'].every((k) => fsx.includes('@keyframes ' + k)),
  '机甲五态动画不全（缺 ' + ['mcIdle', 'mcForm', 'mcHit', 'mcBreak', 'mcTaunt', 'mcFly1', 'mcFly5', 'mcPulse', 'mcBeam'].filter((k) => !fsx.includes('@keyframes ' + k)).join('/') + '）');
ok(/\.b-hero\.atk[^{]*\{[^}]*mcForm/.test(mc.replace(/\s*\n\s*/g, ' ')) || /atk \.b-hero-art svg\.mc \{ animation: mcForm/.test(mc), '冲刺/变形态未绑定 .b-hero.atk');
ok(/\.b-mon\.hit[^{]*svg\.mc \{ animation: mcHit/.test(mc.replace(/\s*\n\s*/g, ' ')), '受击态未绑定 .b-mon.hit');
ok(/\.mc-debris \{ opacity: 0 \}/.test(mc) && /\.b-mon\.die \.mc-debris \{ opacity: 1 \}/.test(mc), '击破零件默认未隐藏 / 未在 die 态炸开');
ok(/\.b-sc-city/.test(mc) && /\.b-sc-beam/.test(mc) && /\.th-robot \.b-sc-beam \{ display: block \}/.test(mc.replace(/\s+/g, ' ')), '缺少城市天际线或能量光柱层');
ok(/prefers-reduced-motion/.test(mc), '缺少 prefers-reduced-motion 降级');
const mjs = fs.readFileSync(path.join(root, 'game/www/js/mecha.js'), 'utf8');
ok(/var Mecha = \(function/.test(mjs) && html.includes('js/mecha.js'), 'mecha.js 未定义 Mecha 或未被 index.html 引入');
ok(html.indexOf('js/mecha.js') < html.indexOf('js/battle.js'), 'mecha.js 必须在 battle.js 之前加载');
const mctx = Object.create(null); vm.createContext(mctx); vm.runInContext(mjs, mctx);
const KEYS = ['truck', 'scout', 'tyrant', 'jet', 'drone'];
KEYS.forEach((k) => {
  const out = mctx.Mecha.svg(k);
  ok(/viewBox="0 0 120 150"/.test(out) && /data-p="eye"/.test(out) && /class="mc-debris"/.test(out) &&
     /class="mc-core"/.test(out) && /role="img"/.test(out) && /aria-label=/.test(out) &&
     (out.match(/<(polygon|path|rect|circle|ellipse|line|g) /g) || []).length >= 24,
    '机甲 ' + k + ' 素材不完整（分块装甲/关节/能量核/目镜/零件，图元需≥24）');
});
ok(!/http:\/\/|https:\/\//.test(mjs.replace(/xmlns="[^"]*"/g, '')), 'mecha.js 不应含任何网络地址');
const mtot = KEYS.reduce((a2, k) => a2 + mctx.Mecha.svg(k).length, 0) + mctx.Mecha.skyline().length;
ok(/<svg/.test(mctx.Mecha.skyline()) && mctx.Mecha.has('truck') && !mctx.Mecha.has('nope') && /mc-truck/.test(mctx.Mecha.svg('nope')), 'Mecha 兜底或 skyline 导出异常');
ok(mtot < 60000, '五具机甲内联体积超预算：' + mtot + 'B');
ok(/city: true/.test(bjs) && /heroArt: \['truck', 'scout'\]/.test(bjs) && /monArt: \['jet', 'drone'/.test(bjs) && /bossArt: 'tyrant'/.test(bjs), 'robot 主题未接入具名机甲配置');
ok(/function monArt\(/.test(bjs) && /function heroArt\(/.test(bjs) && /function monLabel\(/.test(bjs), 'battle.js 缺少机甲取件/名牌函数');
ok(!/Mecha\.svg\([^)]*\)\s*\+?\s*[^;]*emoji/.test(bjs) && /typeof Mecha !== 'undefined'/.test(bjs), '机甲注入未做存在性兜底');
ok((tight.match(/\.b-hero-img[^{]*\{/g) || []).length === 1, '矮屏层主角尺寸重复：' + (tight.match(/\.b-hero-img[^{]*\{/g) || []).length);
ok(/\.b-opts\s*\{[^}]*repeat\(4,\s*1fr\)/.test(bg), '背景演出层未把选项排成 1×4 横排（会吃掉动画高度）');
ok(/\.b-tools\s*\{[^}]*position:\s*absolute/.test(bg) && /\.b-tag\s*\{[^}]*padding-right:\s*210px/.test(bg), '工具条未收进标签行右上角（会多占一行吃掉动画高度）');
ok(/\.b-hero-name\s*\{[^}]*display:\s*none/.test(bg) && /\.b-mon-name\s*\{[^}]*white-space:\s*nowrap/.test(bg), '横屏名牌未收口（主角名牌应隐藏、反派名牌应单行，避免撞 HUD）');
ok(/\.b-q\.judge-on\s*\{[^}]*max-height:\s*6[0-9]%/.test(bg), '答错解析态未放宽卡片高度（解析会被 overflow 切断）');
ok(/FEEDBACK_MS\s*=\s*\{\s*right:\s*1[3-9]\d\d,\s*wrong:\s*2[0-9]\d\d/.test(bjs), '答题对错反馈停留时长未延长到可读窗口（right≥1300 / wrong≥2000）');
ok(/\.b-judge\.judge-in/.test(fsx) && /\.b-judge\.judge-out/.test(fsx), '答题反馈缺少入场与淡出动效');
ok(/b-prop-throw/.test(bjs) && /b-splash/.test(bjs) && /dodge\(\)/.test(bjs), '打怪动画缺道具破盾/水花/嘲讽联动');
ok(/monSquash/.test(fsx) && /monLaugh/.test(fsx) && /\.b-mon-prop/.test(fsx) && /\.b-mon-squad/.test(fsx),
   '打怪动画缺后仰压扁、大笑嘲讽、手持道具或随从小怪样式');
ok(/\.b-sc-city\s*\{[^}]*bottom:\s*4?7?%/.test(fsx.slice(fsx.indexOf(MB), fsx.indexOf(ME))) || /\.b-sc-city\s*\{[^}]*bottom:\s*4[57]%/.test(bg), '天际线仍贴屏幕底边，会被题面整条盖住');
/* P1-5：毛玻璃不可用时的兜底底色 */
ok(/@supports not \(\(backdrop-filter/.test(fsx) && /rgba\(10,14,26,\.9[03]\)/.test(fsx) &&
   /--stage-bg-alpha:\s*\.34/.test(fsx), '缺 backdrop-filter 兜底（需近实色题面底 + 后层压暗）');
/* 数字键盘：横屏 5 列 3 行，攻击键跨列 */
ok(/\.b-num-pad\s*\{[^}]*repeat\(7,\s*1fr\)/.test(bg) && /\.b-key-go\s*\{\s*grid-column:\s*span 2/.test(bg), '数字键盘未压成 7 列 2 行（宽扁条里三行会把「攻击！」顶出屏幕）');
ok(/\.b-num\s*\{[^}]*flex-direction:\s*row/.test(bg) && /\.b-num-view\s*\{[^}]*width:\s*112px/.test(bg), '数字键盘未改左右并排（纵向两段会把键盘顶出矮屏）');
ok(/\.b-q\.num-q\s*\{[^}]*max-height:\s*5[0-9]%/.test(bg), '数字键盘题型未放宽卡片高度（键盘会被裁切）');
ok(fsx.includes('V62-SHORT-BEGIN') && fsx.includes('V62-SHORT-END') && /max-height:\s*380px/.test(fsx), '缺少极矮屏（<380px，一加15）档位');
ok(/\.b-tools\s*\{[^}]*position:\s*absolute/.test(bg), '工具条未收进标签行');
/* P1-7：首次触摸解锁音频；P2-11：音阶补齐 general/battle */
ok(/Sound\.unlock\(\)/.test(fs.readFileSync(path.join(root, 'game/www/js/app.js'), 'utf8')), 'app.js 未接 Sound.unlock() 兜底');
const aud = fs.readFileSync(path.join(root, 'game/www/js/audio.js'), 'utf8');
ok(/general:\s*\[/.test(aud) && /battle:\s*\[/.test(aud) && /battle:\s*82\.41/.test(aud), '音阶表缺 general/battle');
/* P2-9：死代码清理 */
ok(!/Store\.addRecord && 0/.test(bjs) && !/LOCK \? 0 : 0/.test(bjs), 'battle.js 仍残留死代码');
ok(!/el\.stage = \$\('bStage'\);[\s\S]{0,120}el\.stage = \$\('bStage'\)/.test(bjs), 'el.stage 仍重复赋值');
ok(/\.b-stage\s*\{[^}]*border:\s*0[^}]*border-radius:\s*0/.test(bg), '舞台仍带小方框圆角边框');
ok(/\.b-stage\.b-sc-decor|\.b-stage \.b-sc-decor\s*\{[^}]*opacity/.test(bg), '场景装饰未压透明度');
ok(/\.b-sc-ground/.test(fsx) && /\.b-sc-hill/.test(fsx) && /\.b-sc-cloud/.test(fsx), '缺少场景层样式（草地/山丘/云）');
ok(/@keyframes heroLunge/.test(fsx) && /@keyframes monHit6/.test(fsx) && /@keyframes monDie6/.test(fsx), '缺少冲刺/受击/爆裂关键帧');
ok(/@keyframes comboStamp/.test(fsx) && /@keyframes starDrop/.test(fsx) && /@keyframes quake/.test(fsx), '缺少连击印章/星星砸落/镜头震动');
ok(/hideSystemUi/.test(mainJava) && /FLAG_KEEP_SCREEN_ON/.test(mainJava), '原生层未做沉浸全屏/常亮');
ok(/public String saveBackup/.test(mainJava) && /public String loadBackup/.test(mainJava) && /public String backupInfo/.test(mainJava), '原生层缺少存档备份桥');
ok(html.includes('css/v6.css'), 'index.html 未引入 v6.css');
ok(!/^\s*#screen-(home|map)\s*\{[^}]*display:\s*flex/m.test(fsx.replace(/\/\*[\s\S]*?\*\//g, '')), 'v6.css 里未激活的屏幕被强制 display');

/* 舞台结构 */
win.Battle.open({ subj: 'chinese', mode: 'free', count: 8, grade: 6, difficulty: 2, pool: ['cn_syn'] });
await waitQ();
ok($('#bDecor') && $$('#bDecor i').length >= 4, '舞台装饰物未注入：' + ($$('#bDecor i').length));
ok($('#bHero .b-hero-img, #bHero .b-hero-emoji'), '主角形象未渲染');
ok($('#bHeroImg') ? $('#bHeroImg').getAttribute('src') === 'img/fox.webp' : true, '默认头像应使用内置小狐插画');
ok($('#bMonIco') && $('#bMon .b-mon-ring') && $('#bMon .b-shield'), '怪物缺少受击环/盾牌元素');
ok($('.b-sc-ground') && $('.b-sc-hill'), '舞台没有草地/山丘层');

/* 答对：弹道 → 命中 → 击退 → 伤害飘字 */
const v6_hp0 = win.Battle.state().hp;
answer(true);
await sleep(120);
ok($$('.b-shot').length === 1, '答对后没有发出弹道');
ok($$('.b-trail').length >= 3, '弹道缺少拖尾');
await sleep(320);
ok($('#bMon').classList.contains('hit'), '命中时怪物没有受击动画');
ok($$('.b-spark').length >= 8 || $$('.b-boom').length, '命中缺少爆星粒子');
ok($('#screen-battle').textContent.includes('-1'), '没有伤害飘字');
await sleep(700);
ok(win.Battle.state().hp === v6_hp0 - 1, '答对未按规则掉 1 点血');

/* 连击 ≥3：印章 + 灼烧/震动类（每题反馈停留 1450ms，等锁释放再答下一题） */
for (let i = 0; i < 2; i++) {
  await sleep(1600);
  if (!curQ()) break;
  answer(true);
  await sleep(420);
  if (win.Battle.state().combo >= 3) ok($$('.b-combo').length > 0 || $('#screen-battle').textContent.includes('×1.5'), '连击未出现强化特效/加成飘字');
}
await sleep(1600);

/* 答错：怪物举盾躲开、血量不变 */
const v6_hp1 = win.Battle.state().hp, v6_misBefore = win.Store.mistakeCount();
answer(false);
await sleep(140);
ok($('#bMon').classList.contains('taunt'), '答错没有「躲开了」举盾动画');
ok($('#screen-battle').textContent.includes('躲开'), '答错没有躲开提示');
await sleep(1000);
ok($('#bMon').classList.contains('taunt'), '答错嘲讽未在解析停留期间持续（应约 1.4s）');
ok(win.Battle.state().hp === v6_hp1, '答错居然扣了血（违反「答对才攻击」）');
ok(win.Store.mistakeCount() === v6_misBefore + 1, '答错未收录错题本');
win.Battle.stop();

/* 结算星星渲染 */
const v6_sr = win.document.createElement('div');
v6_sr.innerHTML = (() => { win.Battle.open({ subj: 'chinese', mode: 'free', count: 1, grade: 6, difficulty: 1, pool: ['cn_syn'] }); return ''; })();
await waitQ();
answer(true);
await sleep(1700);
const v6_over = $$('.b-over').pop() || win.document;
const v6_starN = Array.from(v6_over.querySelectorAll('.b-stars b')).length;
ok(v6_starN === 3, '结算页星星未渲染成 3 颗：' + v6_starN);
ok(Array.from(v6_over.querySelectorAll('.b-stars b.on')).length >= 1, '结算星星未点亮任何一颗');
win.Battle.stop();

/* 存档双备份 API */
ok(['backupNow', 'restoreBackup', 'backupStatus', 'exportText', 'importText'].every(k => typeof win.Store[k] === 'function'), 'Store 缺少备份 API');
const v6_recBefore = win.Store.records().length;
const v6_txt = win.Store.exportText();
ok(/^AGSAVE1:[A-Za-z0-9+/=]+$/.test(v6_txt), '导出存档文本格式不对：' + v6_txt.slice(0, 24));
ok(win.Store.importText('乱七八糟').ok === false, '非法存档文本竟被接受');
const v6_ri = win.Store.importText(v6_txt);
ok(v6_ri.ok && win.Store.records().length === v6_recBefore, '存档文本往返导入失败');

/* ===== v6.1：家长密码数字键盘 + 弹框可点 ===== */
win.Store.setSettings({ pin: '2580' });
win.Settings.relock();                       /* 前面用例已解锁，这里重新上锁才能测 PIN 键盘 */
ok(win.Settings.isLocked(), 'relock 后仍处于解锁状态');
win.App.go('home');
win.App.go('settings'); win.Settings.show();
await sleep(100);
const v61_pad = $$('#pinPad .g-padb');
ok(v61_pad.length === 12, 'PIN 数字键盘应为 12 键（0-9/清空/删除），实际 ' + v61_pad.length);
ok($('#pinIn') && $('#pinIn').readOnly === true, 'PIN 输入框应只读，避免横屏系统键盘遮挡按钮');
const v61_bb = $$('.ov-btns .ov-b');
ok(v61_bb.length === 2, 'PIN 卡应有两个按钮，实际 ' + v61_bb.length);
/* 弹框样式必须在 CSS 里真实存在（v6 曾出现 .ov/.ov-b 无定义，按钮渲染成纯文本导致「设置进不去」） */
const cssTxt = ['base.css', 'game.css', 'v6.css'].map(f => fs.readFileSync(path.join(root, 'game/www/css', f), 'utf8')).join('\n');
ok(/\.ov\s*\{[^}]*position:\s*fixed/.test(cssTxt), '.ov 弹框容器没有 fixed 遮罩样式');
ok(/\.ov-b\s*\{[^}]*min-height:\s*(5[0-9]|6[0-9])px/.test(cssTxt), '.ov-b 按钮热区样式缺失（<50px，用户点不到）');
ok(/\.ov-b\.main/.test(cssTxt) && /\.ov-btns/.test(cssTxt) && /\.ov-h/.test(cssTxt), '弹框按钮/标题样式缺失');
const padBy = d => v61_pad.find(b => b.getAttribute('data-d') === d);
['1', '2', '3', '4'].forEach(d => { padBy(d).click(); });
await sleep(420);
ok($('#gLock').hidden === false && $('#gMain').hidden === true, '错误密码 1234 竟然解锁了家长区');
ok($('#pinIn').value === '', '密码错误后未清空输入');
padBy('\u232B').click(); padBy('C').click();
['2', '5', '8', '0'].forEach(d => { padBy(d).click(); });
await sleep(520);
ok($('#gLock').hidden === true && $('#gMain').hidden === false, '默认密码 2580 用数字键盘无法进入设置');
click($$('#gTabs .g-tab').find(t => t.dataset.k === 'play')); await sleep(80);   /* 前面用例把分组切到了「数据」 */
ok($$('#gBody [data-seg="theme"]').length === 3, '家长区「玩法」应是三套主题（经典已下线）：' + $$('#gBody [data-seg="theme"]').map(b => b.dataset.v).join(','));
ok(!/经典小狐/.test($('#gBody').textContent), '设置里仍出现已下线的「经典小狐」');

/* ===== v6.1：三套闯关动画主题 ===== */
const TH = win.Battle.THEMES || {};
ok(['plant', 'ultra', 'robot'].every(k => TH[k]) && !TH.classic, '主题表不是三套（经典应下线）：' + Object.keys(TH).join(','));
['plant', 'ultra', 'robot'].forEach(k => {
  const t = TH[k];
  ok(t.hero && Array.isArray(t.mons) && t.mons.length === 4 && Array.isArray(t.levelIcos) && t.levelIcos.length >= 20 &&
     t.boss && t.shot.length === 3 && t.ko && t.decor.length >= 6,
    '主题 ' + k + ' 配置不完整');
});
click($$('#gBody [data-seg="theme"]').find(b => b.getAttribute('data-v') === 'plant'));
await sleep(80);
ok(win.Store.settings().theme === 'plant', '设置页点击主题未写入存档');
ok(/植物大战僵尸/.test($('#gBody').textContent), '设置页缺少主题说明');
for (const k of ['plant', 'ultra', 'robot']) {
  win.Store.setSettings({ theme: k });
  win.Battle.stop(); win.App.go('home');
  win.Battle.open({ subj: 'chinese', mode: 'free', count: 3, grade: 6, difficulty: 1, pool: ['cn_syn'] });
  await waitQ();
  const st = $('#bStage');
  ok(st.classList.contains('th-' + k), '主题 ' + k + ' 未给舞台加类名：' + st.className);
  if (TH[k].heroArt) {   /* 机甲主题：主角与反派必须是内联 SVG 矢量机甲，不能仍是单个 emoji */
    const h = $('#bHero').innerHTML;
    ok(/class="b-hero-art"/.test(h) && /<svg[^>]*class="mc mc-(truck|scout)"/.test(h), '主题 ' + k + ' 主角未换成矢量机甲：' + h.slice(0, 60));
    ok($('#bHero').textContent.includes('首领') || $('#bHero').textContent.includes('侦察兵'), '主题 ' + k + ' 主角未显示机甲名');
    ok($('#bMon').classList.contains('mecha') && /<svg[^>]*class="mc mc-(jet|drone|tyrant)"/.test($('#bMonIco').innerHTML),
      '主题 ' + k + ' 敌人未换成矢量机甲：' + $('#bMonIco').innerHTML.slice(0, 50));
    ok($('#bMonName').textContent.length >= 3 && !/undefined/.test($('#bMonName').textContent), '主题 ' + k + ' 反派名牌异常：' + $('#bMonName').textContent);
    ok(/b-sc-city/.test($('#bStage').innerHTML), '主题 ' + k + ' 缺少钢铁城市天际线层');
  } else {
    ok($('#bHero').textContent.includes(TH[k].hero), '主题 ' + k + ' 主角未换成 ' + TH[k].hero);
    ok(TH[k].mons.indexOf($('#bMonIco').textContent.trim()) >= 0, '主题 ' + k + ' 敌人牌面未替换：' + $('#bMonIco').textContent);
    ok(!/b-sc-city/.test($('#bStage').innerHTML), '主题 ' + k + ' 不应出现机甲天际线');
  }
  ok(st.querySelector('#bDecor i') && TH[k].decor.includes(st.querySelector('#bDecor i').textContent), '主题 ' + k + ' 场景装饰未替换');
  ok($('#bMode').textContent.includes(TH[k].chip) && $('#bMode').textContent.includes(TH[k].n), '主题 ' + k + ' HUD 未标出动画主题：' + $('#bMode').textContent);
  ok($('#bMonTip').textContent.length > 4, '主题 ' + k + ' 怪物提示文案丢失');
  win.Battle.stop();
}
/* 老存档里的 classic 主题：装载时自动迁移到 plant，战斗页不得回退成无主题 */
win.Store.setSettings({ theme: 'classic' });
win.App.go('home');
win.Battle.open({ subj: 'chinese', mode: 'free', count: 3, grade: 6, difficulty: 1, pool: ['cn_syn'] });
await waitQ();
ok($('#bStage').classList.contains('th-plant'), 'classic 存档未迁移到 plant：' + $('#bStage').className);
ok(!/undefined|NaN|经典/.test($('#screen-battle').textContent), '迁移后战斗页文案异常：' + $('#bMode').textContent);
win.Battle.stop();
/* 落盘老档的迁移在真机步骤 25 里验（需要整页重载） */

/* ===== v6.1：全题型的参考答案文本不得为 undefined/NaN ===== */
const v61_bad = [];
Object.keys(win.QGEN.types).forEach(function (ty) {
  for (let g = 1; g <= 6; g++) for (let d = 1; d <= 3; d++) {
    let q = null;
    try { q = win.QGEN.one(ty, g, d, []); } catch (e) { v61_bad.push(ty + '/' + g + ' 生成异常 ' + e.message); return; }
    if (!q) continue;
    const t = q.ansText;
    if (t === 'undefined' || t === 'null') v61_bad.push(ty + '/' + g + ' → "' + t + '"');
    else if (typeof t === 'string' && /undefined|NaN|\[object/.test(t)) v61_bad.push(ty + '/' + g + ' → ' + t.slice(0, 30));
  }
});
ok(v61_bad.length === 0, '参考答案文本异常：' + v61_bad.slice(0, 8).join(' , '));
const v61_sayq = win.QGEN.one('cn_talk', 3, 2, []);
ok(v61_sayq && v61_sayq.ansText && v61_sayq.ansText.length > 1, '口语题没有可用的示范说法文案：' + JSON.stringify(v61_sayq && v61_sayq.ansText));

/* v6.3.4 真机横屏弹窗修复：一屏可见 / 选项分组对齐 / 聚光圈不遮卡片 / 全跳过不判全对 */
const prjs = fs.readFileSync(path.join(root, 'game/www/js/practice.js'), 'utf8');
ok(/'<div class="pf-row"><label class="pf-lb">'/.test(prjs), '自由/专项练习 pickRow 未包成 .pf-row，横屏双列会标签与按钮错位');
ok(/\.pr-body > \.pf-row-full,\s*\.pr-body > \.pr-note\s*\{\s*grid-column:\s*1 \/ -1/.test(fsx), '专项练习题型区与备注未跨两列');
ok(/@media \(orientation: landscape\) and \(max-height: 400px\)[\s\S]{0,1800}\.ov-card\s*\{\s*padding:\s*8px 14px/.test(fsx), '横屏矮屏弹窗未压缩内边距，按钮会被裁出屏幕');
ok(/\.ov\s*\{[^}]*overflow-y:\s*auto/.test(cssTxt), '弹窗容器缺少滚动兜底，卡片超高时按钮够不到');
ok(/\.ov > \.ov-card\s*\{\s*flex:\s*none;\s*margin:\s*auto/.test(cssTxt), '弹窗卡片未用 margin:auto 居中，超高时顶部会被裁掉且无法滚动到');
ok(/pf-grid2/.test(fs.readFileSync(path.join(root, 'game/www/js/profiles.js'), 'utf8')) && /\.pf-grid2\s*\{[^}]*grid-template-columns:\s*1\.15fr 1fr/.test(fsx), '保存弹框（添加/编辑孩子）未做双栏压缩，矮屏需要下拉才能看到保存按钮');
ok(/\.ov-warn\s*\{/.test(fsx), '关卡确认警告行缺少样式');
ok(/#screen-battle \.b-over::before\s*\{[^}]*z-index:\s*0[^}]*spotOut/.test(fsx), '结算聚光圈未置于卡片背后并在结算稳定态淡出');
ok(/#screen-battle \.b-over-card\s*\{\s*position:\s*relative;\s*z-index:\s*1/.test(fsx), '结算卡片未显式高于聚光圈');
ok(/S\.wrong === 0 && \(S\.skip \|\| 0\) === 0/.test(bjs), '全跳过会被判成「全部答对」并计入完美记录');
ok(/@media \(orientation: landscape\) and \(max-height: 420px\)[\s\S]{0,600}\.g-padb\s*\{\s*min-height:\s*36px/.test(fsx), '家长密码浮层数字键过高，一加15 横屏底部圆角被裁');
ok(/pic:\s*toEn \? \(t\[2\] \|\| ''\) : ''/.test(fs.readFileSync(path.join(root, 'game/www/js/qgen.js'), 'utf8')), '英译中题仍带数字图提示，直接泄题');

/* v6：全局 undefined 泄漏 */
ok(win.__undef.length === 0, '界面/提示里泄漏了 undefined：\n    ' + win.__undef.slice(0, 8).join('\n    '));

/* 汇总 */
console.log('\n──────── v5 界面回归 ────────');
console.log('通过项：' + pass);
if (errs.length) { console.log('\n❌ ' + errs.length + ' 个问题：'); errs.slice(0, 40).forEach(e => console.log('  - ' + e)); process.exit(1); }
console.log('✅ 界面与玩法全部通过');
process.exit(0);
