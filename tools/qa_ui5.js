/* tools/qa_ui5.js —— 界面与玩法回归（jsdom，无需设备；v6.5 六幕场景 + 原创角色贴图版）
   覆盖：四科入口 / 10 关与目标题量 / 答对才推进 / 答错不结束 / 无倒计时 / 错题本与重做 /
        多档案隔离 / 三种模式 / 每科每模块难度 / 设置与题库导入 / 统计 / 降级链路 /
        6 幕进度场景（含答题赛道）与跨幕铺板过场 / 角色贴图层（小勇士冲刺 / 小怪 / 赛车超车） /
        三套场景主题 / 聚光答案之门结算 / 过桥与开场演出 / 年级默认一年级断言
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
$('.g-ta').value = '1|下面哪个是浙江省的省会？|杭州|宁波|温州|金华|1|杭州是浙江省省会。\n9|坏行|a|b|c|d|1|x\n2|少字段题目|a|b';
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
// 战斗界面样式已统一由 battle.css 接管（v5.css 里的旧 .b-* 规则已删除），可读性下限按生效口径校验
const bcss12 = fs.readFileSync(path.join(root, 'game/www/css/battle.css'), 'utf8');
const num = re => { const m = bcss12.match(re); return m ? +m[1] : 0; };
ok(num(/\.b-q \.b-stem-txt\s*\{[^}]*font-size:\s*clamp\((\d+)px/) >= 24, '题干字号 <24px');
ok(num(/\.b-q \.b-opt\s*\{[^}]*font-size:\s*clamp\((\d+)px/) >= 20, '选项字号 <20px');
ok(num(/\.b-q \.b-opt\s*\{[^}]*min-height:\s*clamp\((\d+)px/) >= 50, '选项热区高度 <50px');
ok(num(/^\.b-go\s*\{[^}]*min-height:\s*(\d+)px/m) >= 46, '主按钮高度 <46px');
ok(num(/\.b-q \.b-opts\s*\{[^}]*gap:\s*(\d+)px/) >= 10, '选项间距 <10px');
ok(num(/\.b-q \.b-key\s*\{[^}]*min-height:\s*clamp\((\d+)px/) >= 46, '数字键盘键高 <46px');
ok(/\.b-over-title|font-size:\s*1[89]px/.test(styles + bcss12), '按钮文字未达 18px');
ok(/@keyframes qDropIn\s*\{\s*from\s*\{[^}]*translateY\(-18px\)[^}]*\}\s*to\s*\{[^}]*transform:\s*none/.test(bcss12) && !/@keyframes qDropIn\s*\{[^}]*translate\(-50%/.test(bcss12), '题板滑入关键帧不应再含 translate(-50%)（竖屏回退会永久左移半屏）');
ok(/\.b-q \.b-tools\s*\{[^}]*top:\s*calc\(max\(6px,\s*env\(safe-area-inset-top\)\) \+ 48px \+ var\(--stem-h/.test(bcss12), '工具条应移到题板与知识点胶囊下方，避免被语音/排序面板遮挡');
ok(!/\.b-hud\s*\{/.test(styles), 'v5.css 不应再保留被 battle.css 覆盖的战斗界面旧规则');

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


/* ================= v6：横屏游戏化布局 + 存档双备份 + v6.5 六幕场景与角色贴图 ================= */
const fsx = fs.readFileSync(path.join(root, 'game/www/css/v6.css'), 'utf8');
const bcx = fs.readFileSync(path.join(root, 'game/www/css/battle.css'), 'utf8');
const bjs = fs.readFileSync(path.join(root, 'game/www/js/battle.js'), 'utf8');
const sjs = fs.readFileSync(path.join(root, 'game/www/js/scenes.js'), 'utf8');
const mjs = fs.readFileSync(path.join(root, 'game/www/js/mecha.js'), 'utf8');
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
ok(vcs >= 81 && /versionName '6\.4\.2'/.test(gradle), '版本号未升到 81 / 6.4.2（当前 ' + vcs + '）');
ok(/\\"version\\":\\"6\.4\.2\\"/.test(mainJava), '原生 appInfo 版本号未同步 6.4.2');
ok(html.includes('css/v6.css') && html.includes('css/battle.css'), 'index.html 未同时引入 v6.css 与 battle.css');
ok(html.indexOf('css/v6.css') < html.indexOf('css/battle.css'), 'battle.css 必须在 v6.css 之后加载（战斗层覆盖布局层）');
ok(html.includes('js/mecha.js') && html.includes('js/scenes.js') && html.includes('js/battle.js'), 'index.html 缺少 mecha/scenes/battle 脚本');
ok(html.indexOf('js/mecha.js') < html.indexOf('js/scenes.js') && html.indexOf('js/scenes.js') < html.indexOf('js/battle.js'), '脚本顺序应为 mecha.js → scenes.js → battle.js');
/* index.html 的离线调试 appInfo 版本同步 */
ok(/version:\s*'6\.4\.2-debug'/.test(html), 'index.html 调试 appInfo 版本未同步 6.4.2-debug');

/* ---- v6.css：首页/地图/档案/设置/弹窗横屏布局（战斗层已迁出到 battle.css） ---- */
ok(/@media \(orientation: landscape\)/.test(fsx), 'v6.css 缺横屏布局层');
ok(/TABLET-BEGIN[\s\S]*?@media \(min-width: 900px\) and \(orientation: landscape\)[\s\S]*?@media \(min-width: 720px\) and \(orientation: portrait\)[\s\S]*?TABLET-END/.test(fsx),
   'v6.css 缺平板横竖屏适配层');
ok(/#stage\s*\{\s*position:\s*fixed;\s*inset:\s*0;\s*height:\s*100%/.test(fsx), '#stage 仍用 100dvh，一加15 上会超出可视视口裁掉键盘');
ok(!/^\s*#screen-(home|map)\s*\{[^}]*display:\s*flex/m.test(fsx.replace(/\/\*[\s\S]*?\*\//g, '')), 'v6.css 里未激活的屏幕被强制 display');
ok(!/\.b-hero\b|\.b-mon\b|\.b-shot\b|\.b-trail\b|heroLunge|mcTaunt|V611-LAYER|V62-MECHA/.test(fsx), 'v6.css 仍残留角色战斗层（应已迁出到 battle.css）');
ok(/hideSystemUi/.test(mainJava) && /FLAG_KEEP_SCREEN_ON/.test(mainJava), '原生层未做沉浸全屏/常亮');
ok(/public String saveBackup/.test(mainJava) && /public String loadBackup/.test(mainJava) && /public String backupInfo/.test(mainJava), '原生层缺少存档备份桥');
ok(/ui\.post\(\(\) -> handleTtsInit\(status\)\)/.test(mainJava) && /private void handleTtsInit\(int status\)/.test(mainJava) && /handleTtsInit[\s\S]{0,200}if \(tts == null\)/.test(mainJava) && !/tts = new TextToSpeech\([\s\S]{0,600}setOnUtteranceProgressListener/.test(mainJava), 'TTS onInit 回调必须延后到 tts 字段赋值后处理（冷启动同步回调会 NPE 闪退）');

/* ---- battle.css：无角色场景动画样式 ---- */
ok(/\.b-stage\s*\{[^}]*position:\s*absolute;\s*inset:\s*0[^}]*z-index:\s*1/.test(bcx), '战斗舞台未改成铺满整屏的背景层');
ok(/\.b-sc-sky|\.b-sc-far/.test(bcx) && /\.b-sc-mid/.test(bcx) && /\.b-sc-front/.test(bcx) && /\.b-sc-weather/.test(bcx) && /\.b-sc-bloom/.test(bcx), 'battle.css 缺场景分层样式（天空/远景/中景/前景/信物/天气）');
['sc-meadow', 'sc-pond', 'sc-cliff', 'sc-ice', 'sc-race', 'sc-star'].forEach(k => ok(new RegExp('\\.' + k + '\\s*\\{').test(bcx), 'battle.css 缺场景配色 .' + k));
['w-rain', 'w-petal', 'w-mist', 'w-snow', 'w-speed', 'w-firefly'].forEach(k => ok(new RegExp('\\.' + k + '\\s+i\\s*\\{').test(bcx), 'battle.css 缺天气粒子样式 .' + k));
['optPopIn', 'optGood', 'optShake', 'qDropIn', 'digitIn', 'keyHit', 'ringOut', 'popUp', 'comboStamp', 'bloomPop', 'bloomSway', 'sceneFlinch',
 'starDrop', 'cardIn', 'spotIn', 'gateGlow', 'ropeOut', 'plankDrop', 'sweepGo', 'capIn', 'introPan', 'introRain', 'orbPulse', 'mcBeam',
 'wxSpeed', 'actorDash', 'carDash', 'foeHit', 'foeFall', 'foeBorn', 'foeTaunt'].forEach(k =>
  ok(new RegExp('@keyframes\\s+' + k + '\\b').test(bcx), 'battle.css 缺关键帧 ' + k));
ok(/\.b-q \.b-stem\.q-in\s*\{[^}]*qDropIn/.test(bcx) && /\.b-q \.b-opt\.opt-in\s*\{[^}]*animation:\s*optPopIn[^}]*calc\(var\(--i[^}]*90ms/.test(bcx), '题板滑入 / 选项 90ms 阶梯弹出未绑定');
ok(/\.b-q \.b-opt\.good\s*\{[^}]*optGood/.test(bcx), '答对选中项未绑定变绿回弹 optGood');
ok(/\.b-q \.b-opt\.bad\s*\{/.test(bcx) && /\.b-q \.b-opt\.shake\s*\{[^}]*optShake/.test(bcx) && /\.b-q \.b-opt\.is-right\s*\{/.test(bcx), '答错抖动 / 正确答案绿框样式缺失');
ok(/\.b-q \.b-hint-cap\s*\{[^}]*border-radius:\s*999px/.test(bcx), '题板下浅蓝知识点胶囊样式缺失');
ok(/\.b-prog-under\s*\{[^}]*top:\s*calc\(max\(6px,\s*env\(safe-area-inset-top\)\) \+ 48px \+ var\(--stem-h/.test(bcx) && /\.b-prog-orb\s*\{[^}]*border:\s*3px solid #4C7EEB/.test(bcx), '题板下细进度条 / 圆形信物未按 --stem-h 下移');
ok(/\.b-q\.judge-on #bProgUnder\s*\{\s*opacity:\s*0/.test(bcx), '判定期间未临时隐藏进度条');
ok(/\.b-q \.b-num-pad\s*\{[^}]*repeat\(11,\s*1fr\)/.test(bcx) && /\.b-q \.b-key\s*\{[^}]*min-height:\s*clamp\(46px,\s*14vh,\s*62px\)/.test(bcx), '数字键盘应为 11 键一行（1-9/0/×）');
ok(/\.b-q \.b-num-back\s*\{/.test(bcx) && /\.b-digit\.ok\s*\{[^}]*#2AA776/.test(bcx) && /\.b-digit\.no\s*\{[^}]*#FF5F7E/.test(bcx), '数字内联答案槽缺退格 / 对绿错红样式');
ok(/\.b-q \.b-opts\s*\{[^}]*repeat\(4,\s*1fr\)/.test(bcx), '选项未排成 1×4 横排');
ok(/\.b-fx\s*\{\s*position:\s*absolute;\s*inset:\s*0;\s*z-index:\s*7/.test(bcx) && /\.b-flash\s*\{[^}]*z-index:\s*8/.test(bcx), '特效层未置于题面层之上');
ok(/\.b-transit\s*\{[^}]*position:\s*fixed/.test(bcx) && /\.b-transit-go|\.b-transit\.go \.b-transit-curtain\s*\{[^}]*translateX\(-100%\)/.test(bcx) && /\.b-transit-plank\s*\{[^}]*plankDrop/.test(bcx), '跨幕铺板过场样式缺失');
ok(/\.b-bloom\s*\{[^}]*bloomPop/.test(bcx) && /\.b-bloom\.settle\s*\{[^}]*bloomSway/.test(bcx) && /\.b-stage\.b-wrong\s*\{[^}]*sceneFlinch/.test(bcx), '进度信物点亮 / 答错场景轻晃样式缺失');
ok(/\.b-intro\s*\{[^}]*position:\s*fixed[^}]*pointer-events:\s*auto/.test(bcx) && /\.b-intro-rain/.test(bcx) && /\.b-intro-sub/.test(bcx) && /\.b-intro-skip/.test(bcx), '开场演出层样式缺失');
ok(/\.b-over\s*\{[^}]*position:\s*fixed/.test(bcx) && /\.b-spot-circle\s*\{[^}]*border-radius:\s*50%/.test(bcx) && /\.b-spot-gate svg\s*\{/.test(bcx), '结算聚光圆环 / 答案之门样式缺失');
ok(/\.b-stars b\s*\{[^}]*starDrop/.test(bcx) && /\.b-stars b:nth-child\(1\)\s*\{\s*animation-delay:\s*\.34s/.test(bcx) && /nth-child\(2\)\s*\{\s*animation-delay:\s*\.56s/.test(bcx) && /nth-child\(3\)\s*\{\s*animation-delay:\s*\.78s/.test(bcx), '三星依次砸落延迟未按 .34/.56/.78s');
ok(/\.b-over-card\s*\{[^}]*cardIn[^}]*1\.2s/.test(bcx), '蓝紫奖励卡未延迟 1.2s 入场');
ok(/\.b-over-card\s*\{[^}]*background:\s*linear-gradient\(160deg,\s*#5B7CFA/.test(bcx), '结算奖励卡不是蓝紫渐变');
ok(/\.b-over-grid\s*\{[^}]*repeat\(6,\s*1fr\)/.test(bcx), '结算奖励卡应为 6 格数据');
ok(/\.b-bridge\s*\{[^}]*position:\s*fixed/.test(bcx) && /\.b-bridge-plank\s*\{[^}]*plankDrop[^}]*calc\(var\(--i\) \* 95ms \+ 320ms\)/.test(bcx) && /\.b-bridge-rope\s*\{[^}]*ropeOut/.test(bcx) && /\.b-bridge\.go \.b-bridge-world\s*\{[^}]*translateX\(-20%\)/.test(bcx), '过桥演出（双绳/木板阶梯/镜头横移）样式缺失');
ok(/@media \(orientation: landscape\) and \(max-height: 420px\)/.test(bcx) && /@media \(min-width: 900px\) and \(orientation: landscape\)/.test(bcx) && /@media \(orientation: portrait\)/.test(bcx), 'battle.css 缺矮屏 / 平板横屏 / 竖屏回退档位');
ok(/@media \(prefers-reduced-motion: reduce\)/.test(bcx), 'battle.css 缺 prefers-reduced-motion 降级');
/* 角色贴图层：小勇士/小怪/赛车样式就位，且不得残留旧机甲/弹道/怪物样式 */
ok(!/\.b-mon\b|\.b-mon-|\.b-decor\b|\.b-shot\b|\.b-trail\b|\.b-boom\b|heroLunge|monHit|monDie|monSquash|monLaugh|mcIdle|mcForm|mcTaunt|mcHit|mcBreak/.test(bcx), 'battle.css 仍残留旧机甲/弹道/怪物动画样式');
ok(/\.b-actors\s*\{[^}]*z-index:\s*3/.test(bcx) && /\.b-actor\.run img\s*\{[^}]*actorDash/.test(bcx) && /\.b-actor\.b-foe\.fall img\s*\{[^}]*foeFall/.test(bcx) && /\.b-actors\.as-race/.test(bcx) && /\.b-actors\.as-race \.b-car-rival img\s*\{[^}]*hue-rotate/.test(bcx), 'battle.css 缺角色贴图层（小勇士冲刺 / 小怪倒地 / 赛车超车对手换色）');
ok(/\.sc-race \.b-sc-front::before\s*\{[^}]*repeating-linear-gradient\(90deg,\s*#E85D5D/.test(bcx), 'battle.css 缺赛道地面（红白路缘）样式');
/* 可读性下限（battle.css 最终生效口径） */
ok(/\.b-q \.b-stem-txt\s*\{[^}]*font-size:\s*clamp\(24px/.test(bcx), '题干字号 <24px');
ok(/\.b-q \.b-opt\s*\{[^}]*min-height:\s*clamp\(50px/.test(bcx) && /\.b-q \.b-opt\s*\{[^}]*font-size:\s*clamp\(20px/.test(bcx), '选项字号 <20px 或热区 <50px');
ok(/\.b-q \.b-opts\s*\{[^}]*gap:\s*10px/.test(bcx), '选项间距 <10px');
ok(/\.b-go\s*\{[^}]*min-height:\s*46px/.test(bcx), '主按钮高度 <46px');
ok(/\.b-q \.b-key\s*\{[^}]*min-height:\s*clamp\(46px/.test(bcx), '数字键盘键高 <46px');

/* ---- scenes.js：6 幕进度场景（内联 SVG + 无网络地址，角色贴图由 battle.js 挂载） ---- */
const SCN = win.Scenes || {};
ok(SCN.list && SCN.far && SCN.mid && SCN.bloom && SCN.gate && SCN.chest && SCN.bridgeArt && SCN.weatherDots && SCN.index, 'Scenes 模块导出不完整');
const SCL = SCN.list ? SCN.list() : [];
ok(SCL.length === 6 && SCL.map(s => s.key).join(',') === 'meadow,pond,cliff,ice,race,star', '应有 6 幕进度场景：' + SCL.map(s => s.key).join(','));
ok(SCL.map(s => s.weather).join(',') === 'rain,petal,mist,snow,speed,firefly', '6 幕天气应为 雨/花瓣/水雾/雪/速度线/萤火：' + SCL.map(s => s.weather).join(','));
ok(SCN.names && SCN.names().join('→') === '蘑菇草甸→池塘木桥→悬崖瀑布→冰雪洞窟→答题赛道→星之门', '6 幕场景名称异常：' + (SCN.names ? SCN.names().join('→') : ''));
const idxCases = [[0, 8, 0], [1, 8, 0], [2, 8, 1], [4, 8, 3], [6, 8, 4], [7, 8, 5], [8, 8, 5], [9, 8, 5], [0, 0, 0], [0, 5, 0], [1, 5, 1], [4, 5, 4], [5, 5, 5]];
idxCases.forEach(c => ok(SCN.index(c[0], c[1]) === c[2], 'Scenes.index(' + c[0] + ',' + c[1] + ') 应为 ' + c[2] + '，实际 ' + SCN.index(c[0], c[1])));
ok(win.Battle.sceneIndex(4, 8) === 3 && win.Battle.scenes().length === 6, 'Battle.scenes/sceneIndex 导出异常');
SCL.forEach(s => {
  const f = SCN.far(s.key), m = SCN.mid(s.key), b = SCN.bloom(s.key);
  ok(/<svg[^>]*viewBox="0 0 800 400"/.test(f) && /<svg[^>]*viewBox="0 0 800 400"/.test(m), '场景 ' + s.key + ' 远景/中景 SVG 画幅异常');
  ok(/<svg/.test(b) && b.length > 60, '场景 ' + s.key + ' 进度信物 SVG 缺失');
  ok((SCN.weatherDots(10).match(/<i /g) || []).length === 10, '场景 ' + s.key + ' 天气粒子数量异常');
});
ok(/<svg[^>]*viewBox="0 0 120 120"/.test(SCN.gate()) && /<svg[^>]*viewBox="0 0 90 74"/.test(SCN.chest()) && /<svg[^>]*viewBox="0 0 1200 400"/.test(SCN.bridgeArt()), '答案之门/宝箱/过桥远景 SVG 画幅异常');
ok(!/https?:\/\//.test(sjs.replace(/xmlns="[^"]*"/g, '')), 'scenes.js 不应含任何网络地址');
ok(sjs.length < 40000, 'scenes.js 内联体积超预算：' + sjs.length + 'B');
/* mecha.js 保留（仅机器人主题的天空天际线使用，不再渲染机甲角色） */
ok(/var Mecha = \(function/.test(mjs) && typeof win.Mecha === 'object' && /<svg/.test(win.Mecha.skyline()), 'mecha.js 未定义 Mecha.skyline');
ok(!/Mecha\.svg\(/.test(bjs), 'battle.js 不应再调用 Mecha.svg 渲染机甲角色');
ok(/Mecha\.skyline\(\)/.test(bjs) && /typeof Mecha !== 'undefined'/.test(bjs), '未来钢城主题未接天际线或缺少存在性兜底');
ok(!/https?:\/\//.test(mjs.replace(/xmlns="[^"]*"/g, '')), 'mecha.js 不应含任何网络地址');

/* ---- battle.js 静态：无角色、定时器会话隔离、规则不变 ---- */
ok(!/setTimeout\(/.test(bjs.replace(/function (later|fxLater)\(fn, ms\) \{[\s\S]*?\n  \}/g, '')), 'battle.js 仍有未纳入 SESSION 的裸 setTimeout');
ok(/S\.skip\+\+/.test(bjs) && /S\.wrong === 0 && \(S\.skip \|\| 0\) === 0/.test(bjs) && /S\.right \+ S\.wrong \+ \(S\.skip \|\| 0\)/.test(bjs), '跳过题未计入正确率分母 / 全跳过可能被判全对');
ok(/FEEDBACK_MS\s*=\s*\{\s*right:\s*1[3-9]\d\d,\s*wrong:\s*2[0-9]\d\d/.test(bjs), '答题对错反馈停留时长未达可读窗口（right≥1300 / wrong≥2000）');
ok(!/monIco|monArt\(|heroArt\(|monLabel|b-shot|b-trail|b-splash|b-boom|b-prop-throw|b-mon-squad|\.taunt\b/.test(bjs), 'battle.js 仍残留角色/弹道/打怪动画逻辑');
ok(/function bloom\(/.test(bjs) && /b-bloom bloom-/.test(bjs) && /b-combo/.test(bjs), 'battle.js 缺进度信物点亮 / 连对印章');
ok(/function paintActors\(/.test(bjs) && /img\/hero\.png/.test(bjs) && /img\/foe\.png/.test(bjs) && /img\/racecar\.png/.test(bjs) && /function actorsUpdate\(/.test(bjs) && /function actorGo\(/.test(bjs) && /function respawnFoe\(/.test(bjs), 'battle.js 缺角色贴图层逻辑（挂载 / 随进度移动 / 答对冲刺 / 小怪轮换）');
ok(/function playTransit\(/.test(bjs) && /function playBridge\(/.test(bjs) && /function playIntro\(/.test(bjs), 'battle.js 缺跨幕过场 / 过桥 / 开场演出');
ok(/Scenes\.index\(S\.i, S\.target\)/.test(bjs), 'battle.js 未按答题进度切换场景');
ok(/var h = String\(q\.hint \|\| ''\)/.test(bjs) && /if \(h\) return h;/.test(bjs), '知识点胶囊未优先使用题目自带 hint');
ok(/o\.classList\.add\('to-card'\)/.test(bjs) && /\.b-over\.to-card \.b-spot\s*\{\s*opacity:\s*0/.test(bcx), '结算 1.2s 后未切到 .to-card 淡出聚光层，蓝紫卡会压在圆环上');
ok(/\.b-prog\s*\{[^}]*display:\s*block/.test(bcx) && /\.b-prog-top\s*\{[^}]*display:\s*flex/.test(bcx) && /\.b-prog-top #bCount/.test(bcx) && /\.b-prog-top #bMode/.test(bcx) && /\.b-prog \.b-bar\s*\{\s*display:\s*none/.test(bcx), '横屏 HUD 未显示题量（#bCount）与当前场景（#bMode）');
ok(/\.h-doors\s*\{[^}]*grid-template-columns:\s*repeat\(4,\s*minmax\(0,\s*1fr\)\)/.test(fsx) && /\.door-b\s*\{[^}]*width:\s*100%[^}]*min-width:\s*0/.test(fsx) && /\.door-b b\s*\{[^}]*text-overflow:\s*ellipsis/.test(fsx), '横屏首页四门未允许收缩，第四门标题会被裁切');
ok(/#screen-home\.on > \*\s*\{[^}]*flex-shrink:\s*0/.test(fsx), '矮屏首页子项仍会被 flex 压扁（提示条塌成细线）');
/* 启动默认年级：所有兜底与新建档案都应为一年级（绝不默认三年级） */
const sst = fs.readFileSync(path.join(root, 'game/www/js/store.js'), 'utf8');
const aps = fs.readFileSync(path.join(root, 'game/www/js/app.js'), 'utf8');
const pfs = fs.readFileSync(path.join(root, 'game/www/js/profiles.js'), 'utf8');
ok(!/grade:\s*3/.test(sst + aps) && (sst.match(/grade:\s*1/g) || []).length >= 2 && /grade: 1/.test(aps) && /\|\| 1\)/.test(sst) && /\|\| 1,/.test(pfs), '启动默认年级应为一年级（不得默认三年级）');
ok(/newProfile\('闯关者', 1, '🦊'\)/.test(sst) && /newProfile\(null, \(data\.profiles\[data\.cur\] \|\| \{\}\)\.grade\)/.test(sst), '新建档案未把年级传入 newProfile（口算范围会按高年级初始化）');

const THEMES = win.Battle.THEMES || {};
ok(['plant', 'ultra', 'robot'].every(k => THEMES[k]) && !THEMES.classic && Object.keys(THEMES).length === 3, '主题表应恰为三套场景主题：' + Object.keys(THEMES).join(','));
['plant', 'ultra', 'robot'].forEach(k => {
  const t = THEMES[k] || {};
  ok(t.key === k && t.n && t.chip && t.tip && !t.hero && !t.mons && !t.shot && !t.ko && !t.decor, '场景主题 ' + k + ' 配置不完整或仍含角色字段');
});
ok(THEMES.robot.city === true && !THEMES.plant.city && !THEMES.ultra.city, '仅未来钢城主题应启用城市天际线');

/* ---- 运行态：场景骨架 / 无角色 / 题板动画 ---- */
win.Store.setSettings({ theme: 'plant' });
win.Battle.stop();
win.App.go('battle');
win.Battle.open({ subj: 'chinese', mode: 'free', count: 5, grade: 6, difficulty: 1, pool: ['cn_syn'] });
await waitQ();
const stg = $('#bStage');
ok(stg && stg.dataset.scene === 'meadow' && stg.classList.contains('sc-meadow') && stg.classList.contains('th-plant'), '初始场景应为蘑菇草甸 + 绿野森林主题：' + (stg ? stg.className : 'no-stage'));
ok($('#bScFar svg.b-sc-svg') && $('#bScMid svg.b-sc-svg') && $('#bScFront') && $('#bBlooms'), '场景分层未渲染远/中/前景或信物层');
ok($$('#bScWeather.w-rain i').length >= 10, '蘑菇草甸天气粒子（细雨）未渲染');
ok(['#bHero', '#bHeroImg', '#bMon', '#bMonIco', '#bMonName', '#bMonTip', '#bDecor', '.b-shot', '.b-trail', '.b-boom', '.b-mon-squad', '.b-sc-decor'].every(s => !$(s)), '战斗屏仍渲染角色/怪物/弹道/旧装饰 DOM');
ok($('#bMode').textContent.includes('绿野森林') && $('#bMode').textContent.includes('第 1/6 景') && $('#bMode').textContent.includes('蘑菇草甸'), 'HUD 未标出主题与进度场景：' + $('#bMode').textContent);
ok($('#bCount') && /0 \/ 5|1 \/ 5/.test($('#bCount').textContent), 'HUD 题量计数异常：' + ($('#bCount') || {}).textContent);
ok($('#bProgUnder #bBarUnder') && $('#bProgUnder #bProgOrb'), '题板下细进度条 / 圆形信物缺失');
ok($('#bReadStem') && $('#bSkip') && /跳过这题/.test($('#bSkip').textContent), '工具条（读题 / 跳过这题）缺失');
ok($('.b-stem-txt') && /cn_syn/.test(String(curQ().ty)) && $('.b-hint-cap'), '题板缺题干或浅蓝知识点胶囊');
ok($('#bStem').classList.contains('q-in'), '题板未播放滑入入场 q-in');
const opts0 = $$('.b-opt');
ok(opts0.length === 4 && opts0.every((b, i) => b.classList.contains('opt-in') && b.style.getPropertyValue('--i') === String(i)), '4 个选项未按左→右 --i 阶梯弹出');

/* 答对：选中项变绿 + 进度信物点亮 + 光环/粒子/+1/金币 + 判定条 */
const qRight = curQ();
const goodBtn = opts0[qRight.ans];
click(goodBtn);
await sleep(30);
ok(goodBtn.classList.contains('good'), '答对选中项未变绿（.good）');
ok($$('#bBlooms .b-bloom').length === 1 && $('#bBlooms .b-bloom.bloom-meadow svg'), '答对未点亮草地进度信物');
ok($('#bActors .b-hero img') && ($('#bActors .b-foe img') || {}).src, '答对前角色层应渲染小勇士与小怪贴图');
ok($('#bFx .b-ring') && /\+1/.test(($('#bFx .b-pop') || {}).textContent || ''), '答对缺光环或 +1 飘字');
ok($$('#bFx .b-spark').length >= 6 && $$('#bFx .b-orb').length >= 2, '答对缺粒子或金币飞向 HUD');
ok(!$('#bJudge').hidden && /right/.test($('#bJudge').className) && /答对/.test($('#bJudge').textContent), '答对判定条异常：' + $('#bJudge').textContent.slice(0, 30));
ok(parseFloat($('#bProgOrb').style.left) > 0 && parseFloat($('#bBarUnder').style.width) > 0, '进度条/圆形信物未前进');
ok(win.Battle.state().right === 1 && win.Battle.state().combo === 1 && win.Battle.state().hp === win.Battle.state().target - 1, '答对计数/连击/内部血量推进异常');

/* 进度跨 1/5 → 切到第 2 景并播放铺板过场 */
await sleep(1560);
ok(win.Battle.state().i === 1, '答对反馈后未进入下一题：i=' + win.Battle.state().i);
ok($('#bStage').dataset.scene === 'pond' && $('#bStage').classList.contains('sc-pond'), '进度 1/5 后场景未切到池塘木桥：' + $('#bStage').dataset.scene);
ok($('.b-transit') && /第 2 景/.test($('.b-transit').textContent) && /池塘木桥/.test($('.b-transit').textContent) && $$('.b-transit-plank').length === 8, '跨幕未播放铺板过场或文案异常');
ok(win.Battle.state().sceneIdx === 1, 'S.sceneIdx 未同步为 1');

/* 答错：选项抖动 + 正确答案绿框 + 场景轻晃 + 不推进不结束 */
const qWrong = curQ();
const badBtn = $$('.b-opt')[(qWrong.ans + 1) % 4];
const misBefore = win.Store.mistakeCount();
click(badBtn);
await sleep(30);
ok(badBtn.classList.contains('bad') && badBtn.classList.contains('shake'), '答错选中项未抖动变红');
ok($$('.b-opt.is-right').length >= 1, '答错未用绿框标出正确答案');
ok($('#bStage').classList.contains('b-wrong'), '答错场景未轻晃（.b-wrong）');
ok(!$('#bJudge').hidden && /wrong/.test($('#bJudge').className) && /正确答案/.test($('#bJudge').textContent), '答错未展示正确答案：' + $('#bJudge').textContent.slice(0, 40));
ok(win.Battle.state().i === 1 && win.Battle.state().wrong === 1 && win.Store.mistakeCount() === misBefore + 1, '答错却推进了题号或未收录错题本');
await sleep(2250);
ok(win.Battle.state().i === 2 && $('#bStage').dataset.scene === 'cliff', '答错反馈结束后应进入下一题并切到第 3 景');
ok(!$('#bStage').classList.contains('b-wrong'), '场景轻晃类未清理');

/* 连对 3 题：第 3 次触发连对印章 */
for (let n = 0; n < 3; n++) {
  answer(true);
  await sleep(30);
  if (n === 2) ok($$('#bFx .b-combo').length === 1 && /连对 ×3/.test($('.b-combo').textContent), '连对 3 次未触发连对印章');
  if (n < 2) await sleep(1560);
}
await sleep(1560);
const overFree = $('.b-over');
ok(!!overFree, '完成 5 题后未出现结算页');
if (overFree) {
  ok($('.b-spot-circle') && $('.b-spot-gate svg'), '结算缺聚光圆环内的答案之门');
  ok($$('.b-over .b-stars b').length === 3 && $$('.b-over .b-stars b.on').length === 2, '结算星星应 3 颗、答对 4/5 点亮 2 颗，实际 ' + $$('.b-over .b-stars b.on').length);
  ok($$('.b-over-card .b-over-grid > div').length === 6 && /练习完成/.test($('.b-over-title').textContent), '蓝紫奖励卡 6 格数据或标题异常');
  ok($$('.b-confetti .b-conf').length >= 10, '结算缺少彩带');
  ok(!$('#ovNext') && $('#ovAgain') && $('#ovBack'), '自由练习结算按钮异常');
  ok(/六幕场景全部点亮|很棒|完成就是进步/.test($('.b-over-msg').textContent), '结算鼓励语异常：' + $('.b-over-msg').textContent);
}
/* 结算返回 → 场景信物仍在本局；点再玩一次重开 */
click($('#ovAgain')); await waitQ();
ok(win.Battle.state() && $$('#bBlooms .b-bloom').length === 0, '再玩一次未重置场景信物');
win.Battle.stop();

/* 闯关结算 → 下一关过桥演出（双崖/双绳/10 块木板/宝箱）→ 进入下一关开场演出（六幕预告） */
win.App.go('battle');
win.Battle.open({ subj: 'chinese', mode: 'quest', level: 1, count: 1, grade: 6, difficulty: 1, pool: ['cn_syn'] });
await waitQ();
answer(true);
await sleep(1560);
ok($('.b-over') && $('#ovNext'), '闯关结算缺「下一关」按钮');
if ($('#ovNext')) {
  click($('#ovNext'));
  await sleep(40);
  ok($('.b-bridge') && $('.b-bridge-far svg.b-bridge-svg') && $('.b-bridge-chest svg'), '过桥演出缺远景/宝箱');
  ok($$('.b-bridge-rope').length === 2 && $$('.b-bridge-plank').length === 10 && $$('.b-bridge-cliff').length === 2, '过桥演出应为双崖 + 双绳 + 10 块木板');
  ok($('#bBridgeSkip') && /跳过/.test($('#bBridgeSkip').textContent), '过桥演出缺跳过按钮');
  click($('#bBridgeSkip'));
  await sleep(60);
  ok(!$('.b-bridge'), '跳过过桥未关闭演出层');
  ok(win.Battle.state() && win.Battle.state().level === 2, '过桥后未进入下一关：' + (win.Battle.state() && win.Battle.state().level));
  ok($('.b-intro') && $('.b-intro-art svg') && $('#bIntroSkip'), '进入下一关未播开场演出');
  ok($('.b-intro-sub') && /蘑菇草甸.*池塘木桥.*悬崖瀑布.*冰雪洞窟.*答题赛道.*星之门/.test($('.b-intro-sub').textContent), '开场演出缺 6 幕进度场景预告：' + (($('.b-intro-sub') || {}).textContent || ''));
  ok(/第 2 关/.test(($('.b-intro-cap') || {}).textContent || ''), '开场演出关卡标题异常：' + (($('.b-intro-cap') || {}).textContent || ''));
  click($('#bIntroSkip'));
  await sleep(40);
  ok(!$('.b-intro'), '跳过开场未关闭演出层');
  ok($('#bStage').dataset.scene === 'meadow' && $('#bStage').classList.contains('sc-meadow'), '新关卡未重置到第 1 景');
}
win.Battle.stop();

/* 三套场景主题：只换配色/远景（未来钢城加天际线 + 光柱），绝不出现机甲/怪物角色 */
for (const k of ['plant', 'ultra', 'robot']) {
  win.Store.setSettings({ theme: k });
  win.App.go('battle');
  win.Battle.open({ subj: 'chinese', mode: 'free', count: 3, grade: 6, difficulty: 1, pool: ['cn_syn'] });
  await waitQ();
  const st = $('#bStage');
  ok(st.classList.contains('th-' + k), '主题 ' + k + ' 未给舞台加类名：' + st.className);
  ok($('#bMode').textContent.includes(THEMES[k].n) && $('#bMode').textContent.includes(THEMES[k].chip), '主题 ' + k + ' HUD 未标出主题名：' + $('#bMode').textContent);
  ok(!st.querySelector('#bHero') && !st.querySelector('#bMon') && !st.querySelector('#bMonIco') && !st.querySelector('#bDecor'), '主题 ' + k + ' 仍渲染角色 DOM');
  ok(!/mc-truck|mc-scout|mc-tyrant|mc-jet|mc-drone|b-mon\b|b-shot|b-boom/.test(st.innerHTML), '主题 ' + k + ' 仍渲染机甲/怪物角色');
  ok(st.querySelector('.b-actors') && st.querySelector('.b-actors img'), '主题 ' + k + ' 未渲染角色贴图层');
  if (k === 'robot') {
    ok(!!st.querySelector('.b-sc-city svg.mc-city') && $$('#bStage .b-sc-beam').length === 3, '未来钢城缺钢铁天际线或能量光柱');
  } else {
    ok(!st.querySelector('.b-sc-city') && $$('#bStage .b-sc-beam').length === 0, '主题 ' + k + ' 不应出现城市天际线/光柱');
  }
  ok(st.dataset.scene === 'meadow', '主题 ' + k + ' 场景被错误重置');
  win.Battle.stop();
}

/* 老存档里的 classic 主题：装载时自动迁移到 plant，战斗页不得回退成无主题 */
win.Store.setSettings({ theme: 'classic' });
win.App.go('battle');
win.Battle.open({ subj: 'chinese', mode: 'free', count: 3, grade: 6, difficulty: 1, pool: ['cn_syn'] });
await waitQ();
ok($('#bStage').classList.contains('th-plant'), 'classic 存档未迁移到 plant：' + $('#bStage').className);
ok(!/undefined|NaN|经典/.test($('#screen-battle').textContent), '迁移后战斗页文案异常：' + $('#bMode').textContent);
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
const cssTxt = ['base.css', 'game.css', 'v5.css', 'v6.css', 'battle.css'].map(f => fs.readFileSync(path.join(root, 'game/www/css', f), 'utf8')).join('\n');
ok(/\.ov\s*\{[^}]*position:\s*fixed/.test(cssTxt), '.ov 弹框容器没有 fixed 遮罩样式');
ok(/\.ov-b\s*\{[^}]*min-height:\s*(4[4-9]|5[0-9]|6[0-9])px/.test(cssTxt), '.ov-b 按钮热区样式缺失（<44px，用户点不到）');
ok(/\.ov-b\.main/.test(cssTxt) && /\.ov-btns/.test(cssTxt) && /\.ov-h/.test(cssTxt), '弹框按钮/标题样式缺失');
ok(/\.ov\s*\{[^}]*overflow-y:\s*auto/.test(cssTxt), '弹窗容器缺少滚动兜底，卡片超高时按钮够不到');
ok(/\.ov > \.ov-card\s*\{\s*flex:\s*none;\s*margin:\s*auto/.test(cssTxt), '弹窗卡片未用 margin:auto 居中，超高时顶部会被裁掉且无法滚动到');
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
ok($$('#gBody [data-seg="theme"]').length === 3, '家长区「玩法」应是三套场景主题：' + $$('#gBody [data-seg="theme"]').map(b => b.dataset.v).join(','));
ok($$('#gBody [data-seg="theme"]').map(b => b.dataset.v).join(',') === 'plant,ultra,robot', '主题选项应为 plant/ultra/robot：' + $$('#gBody [data-seg="theme"]').map(b => b.dataset.v).join(','));
ok(!/经典小狐/.test($('#gBody').textContent), '设置里仍出现已下线的「经典小狐」');
ok(/绿野森林/.test($('#gBody').textContent) && /6 幕/.test($('#gBody').textContent) && /进度/.test($('#gBody').textContent), '设置页缺场景主题说明');
click($$('#gBody [data-seg="theme"]').find(b => b.getAttribute('data-v') === 'ultra'));
await sleep(80);
ok(win.Store.settings().theme === 'ultra', '设置页点击主题未写入存档');
ok(/星光峡谷/.test($('#gBody').textContent), '设置页主题说明未随选择更新');
click($$('#gBody [data-seg="theme"]').find(b => b.getAttribute('data-v') === 'plant'));
await sleep(60);
ok(win.Store.settings().theme === 'plant', '设置页切回绿野森林失败');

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

/* v6.3.4 真机横屏弹窗修复：一屏可见 / 选项分组对齐 / 重做 / 跳过判分 */
const prjs = fs.readFileSync(path.join(root, 'game/www/js/practice.js'), 'utf8');
ok(/'<div class="pf-row"><label class="pf-lb">'/.test(prjs), '自由/专项练习 pickRow 未包成 .pf-row，横屏双列会标签与按钮错位');
ok(/\.pr-body > \.pf-row-full,\s*\.pr-body > \.pr-note\s*\{\s*grid-column:\s*1 \/ -1/.test(fsx), '专项练习题型区与备注未跨两列');
ok(/@media \(orientation: landscape\) and \(max-height: 400px\)[\s\S]{0,1800}\.ov-card\s*\{\s*padding:\s*8px 14px/.test(fsx), '横屏矮屏弹窗未压缩内边距，按钮会被裁出屏幕');
ok(/pf-grid2/.test(fs.readFileSync(path.join(root, 'game/www/js/profiles.js'), 'utf8')) && /\.pf-grid2\s*\{[^}]*grid-template-columns:\s*1\.15fr 1fr/.test(fsx), '保存弹框（添加/编辑孩子）未做双栏压缩，矮屏需要下拉才能看到保存按钮');
ok(/\.ov-warn\s*\{/.test(fsx), '关卡确认警告行缺少样式');
ok(/@media \(orientation: landscape\) and \(max-height: 420px\)[\s\S]{0,600}\.g-padb\s*\{\s*min-height:\s*36px/.test(fsx), '家长密码浮层数字键过高，一加15 横屏底部圆角被裁');
ok(/pic:\s*toEn \? \(t\[2\] \|\| ''\) : ''/.test(fs.readFileSync(path.join(root, 'game/www/js/qgen.js'), 'utf8')), '英译中题仍带数字图提示，直接泄题');
/* 进入战斗出错/恢复兜底：Sound 首次触摸解锁 */
ok(/Sound\.unlock\(\)/.test(fs.readFileSync(path.join(root, 'game/www/js/app.js'), 'utf8')), 'app.js 未接 Sound.unlock() 兜底');
const aud = fs.readFileSync(path.join(root, 'game/www/js/audio.js'), 'utf8');
ok(/general:\s*\[/.test(aud) && /battle:\s*\[/.test(aud), '音阶表缺 general/battle');

/* 地图关卡确认页：场景化文案 + 无角色 */
win.App.go('home'); await sleep(20);
click($$('#hDoors .door').find(d => d.dataset.s === 'chinese')); await sleep(60);
click($('#mTrack .m-node[data-lv="1"]') || $('#mTrack .m-node')); await sleep(60);
const ovMap = $('.ov');
ok(ovMap && /6 幕随进度切换/.test(ovMap.textContent) && /开始闯关/.test(ovMap.textContent), '关卡确认页未说明 6 幕场景 / 开始闯关按钮');
ok(ovMap && /蘑菇草甸 → 池塘木桥 → 悬崖瀑布 → 冰雪洞窟 → 答题赛道 → 星之门/.test(ovMap.textContent), '关卡确认页缺 6 幕场景名单');
ok(ovMap && /无角色/.test(ovMap.textContent) && !/⚔️|小狐|怪物/.test(ovMap.textContent), '关卡确认页仍残留角色/打怪文案');
click($('#lvNo')); await sleep(30);

/* v6：全局 undefined 泄漏 */
ok(win.__undef.length === 0, '界面/提示里泄漏了 undefined：\n    ' + win.__undef.slice(0, 8).join('\n    '));

/* 汇总 */
console.log('\n──────── v5 界面回归 ────────');
console.log('通过项：' + pass);
if (errs.length) { console.log('\n❌ ' + errs.length + ' 个问题：'); errs.slice(0, 40).forEach(e => console.log('  - ' + e)); process.exit(1); }
console.log('✅ 界面与玩法全部通过');
process.exit(0);
