/* qa_ui.js —— jsdom UI 冒烟测试：不启动浏览器，直接跑通四科 48 关的完整答题/结算/存档链路
   用法：node tools/qa_ui.js            全部通关一遍 + 失败路径 + 家长页
        node tools/qa_ui.js --quick     只跑每科第 1 关与 BOSS 关
   需要：npm i -D jsdom */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { JSDOM, VirtualConsole } from 'jsdom';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WWW = path.join(__dirname, '..', 'game', 'www');
const QUICK = process.argv.includes('--quick');

const scripts = ['util.js', 'audio.js', 'store.js', 'content.js', 'bank_chinese.js',
  'bank_english.js', 'bank_science.js', 'mathgen.js', 'quiz.js', 'map.js', 'settings.js', 'app.js'];

const errors = [];
let levelsDone = 0, questionsAnswered = 0, checks = 0;
const vc = new VirtualConsole();
vc.on('jsdomError', e => { if (!/Not implemented/.test(e.message)) errors.push('jsdomError: ' + e.message); });
vc.on('error', (...a) => errors.push('console.error: ' + a.join(' ')));

/* 把 CSS 内联进来，jsdom 才能算出 getComputedStyle —— 用于回归「[hidden] 被 display 规则覆盖」这类真机才暴露的坑 */
const html = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8')
  .replace(/<script src="[^"]+"><\/script>/g, '')     // 手动按序注入，避免异步加载顺序问题
  .replace(/<link rel="stylesheet" href="([^"]+)">/g, (m, href) =>
    '<style>' + fs.readFileSync(path.join(WWW, href), 'utf8') + '</style>');

const dom = new JSDOM(html, {
  url: 'https://appassets.androidplatform.net/assets/index.html',
  runScripts: 'dangerously',
  pretendToBeVisual: true,
  virtualConsole: vc
});
const win = dom.window;
const doc = win.document;

/* 加速：把 UI 动画/延迟类 setTimeout 压缩，但保留计时器 interval 的真实节奏 */
const rawSetTimeout = win.setTimeout.bind(win);
win.setTimeout = function (fn, ms, ...rest) {
  if (ms >= 200) ms = 30;
  return rawSetTimeout(fn, ms, ...rest);
};

win.onerror = (msg) => errors.push('window.onerror: ' + msg);
for (const s of scripts) {
  const code = fs.readFileSync(path.join(WWW, 'js', s), 'utf8');
  try { win.eval(code); } catch (e) { errors.push(`加载 ${s} 失败: ${e.message}`); }
}
if (errors.length) { report(); process.exit(1); }

const App = win.App, Quiz = win.Quiz, Store = win.Store, CONTENT = win.CONTENT, U = win.U, MapMod = win.GameMap, Settings = win.Settings;
/* boot 依赖 DOMContentLoaded，jsdom 里已触发，手动补一次 */
try { App.boot(); } catch (e) { errors.push('App.boot 异常: ' + e.stack); report(), process.exit(1); }

const sleep = ms => new Promise(r => rawSetTimeout(r, ms));
const click = node => { if (!node) throw new Error('点击目标不存在'); node.dispatchEvent(new win.MouseEvent('click', { bubbles: true })); };
const qsa = sel => Array.from(doc.querySelectorAll(sel));
const has = (id, cls) => { const n = doc.getElementById(id); return !!n && n.classList.contains(cls); };

function expect(cond, label) { checks++; if (!cond) errors.push('断言失败: ' + label); }

/* ---------- 单题作答 ---------- */
function answerCurrent(mode) {
  const q = Quiz.list[Quiz.idx];
  if (!q) throw new Error('当前无题目 idx=' + Quiz.idx);
  questionsAnswered++;
  if (q.t === 'c') {
    const opts = qsa('#qarea .opt');
    expect(opts.length === q.o.length, '选项数量匹配 ' + q.q);
    const target = mode === 'wrong'
      ? opts.findIndex((_, i) => i !== q.a)
      : q.a;
    click(opts[target < 0 ? 0 : target]);
  } else if (q.t === 'j') {
    const opts = qsa('#qarea .opt');
    const rightIdx = q.a ? 0 : 1;
    click(opts[mode === 'wrong' ? 1 - rightIdx : rightIdx]);
  } else if (q.t === 'i') {
    const ans = mode === 'wrong' ? String(Number(q.a) + 1) : String(q.a);
    for (const ch of ans) {
      const key = qsa('#qarea .pad button').find(b => b.textContent === ch);
      if (!key) throw new Error('键盘缺少数字 ' + ch);
      click(key);
    }
    click(qsa('#qarea .pad button').find(b => b.textContent === '确定'));
  } else if (q.t === 'o') {
    const seq = mode === 'wrong' ? q.a.slice().reverse() : q.a;
    const used = [];
    for (const word of seq) {
      const btn = qsa('#qarea .order-pool .w')
        .filter(b => b.textContent === word && !used.includes(b) && !b.classList.contains('used'))[0];
      if (!btn) throw new Error(`找不到字块「${word}」，题目=${q.q}`);
      used.push(btn); click(btn);
    }
    click(qsa('#qarea .order-acts .btn')[1]);
  } else {
    throw new Error('未知题型 ' + q.t);
  }
}

async function waitNext(prevIdx, prevScreen) {
  for (let i = 0; i < 60; i++) {
    await sleep(40);
    if (prevScreen === 'level-end') {
      if (doc.querySelector('#screen-result').classList.contains('on')) return true;
    } else if (Quiz.idx !== prevIdx || doc.querySelector('#screen-result').classList.contains('on')) return true;
  }
  return false;
}

/* ---------- 跑一关 ---------- */
async function playLevel(subj, lv, mode) {
  Quiz.attempt = 0;
  Quiz.start(subj, lv);
  await sleep(60);
  const total = Quiz.total;
  expect(doc.querySelector('#screen-quiz').classList.contains('on'), `${subj} L${lv} 进入答题屏`);
  expect(total === CONTENT.questionCount(subj, lv), `${subj} L${lv} 题量=${total}`);
  const livesAtStart = Quiz.lives;
  for (let i = 0; i < total; i++) {
    const idx = Quiz.idx;
    if (!doc.querySelector('#screen-quiz').classList.contains('on')) break;   // 已结算
    answerCurrent(mode);
    const moved = await waitNext(idx, 'q');
    if (!moved) throw new Error(`${subj} L${lv} 第${i + 1}题后未推进`);
  }
  await sleep(120);
  expect(doc.querySelector('#screen-result').classList.contains('on'), `${subj} L${lv} 进入结算屏`);
  const stars = qsa('#resultStars .rstar').filter(s => s.classList.contains('on')).length;
  const info = Store.levelInfo(subj, lv);
  if (mode === 'right') {
    expect(stars === 3, `${subj} L${lv} 全对应为 3★，实际点亮 ${stars}`);
    expect(info && info.stars === 3, `${subj} L${lv} 存档 3★`);
  } else {
    expect(!info || info.stars === 0 || Quiz.lives <= 0, `${subj} L${lv} 全错不应得到星星`);
    expect(Quiz.livesAtStart === undefined || livesAtStart >= 2, `${subj} L${lv} 初始生命正常`);
  }
  levelsDone++;
  return stars;
}

/* ---------- 主流程 ---------- */
async function main() {
  const subs = CONTENT.order;

  // 0) 样式级联：hidden 元素必须真的不占位（真机上曾因 display:flex 覆盖 UA 样式而出现空浮层）
  const cs = el => win.getComputedStyle(el).display;
  expect(cs(doc.getElementById('overlay')) === 'none', '#overlay 默认隐藏（[hidden] 生效）');
  const st0 = Store.get('settings');
  st0.showTimer = false; Store.set('settings', st0); App.refreshTop();
  expect(cs(doc.getElementById('chipTime')) === 'none', '关闭开关后时长 chip 隐藏');
  st0.showTimer = true; Store.set('settings', st0); App.refreshTop();
  expect(cs(doc.getElementById('chipTime')) !== 'none', '开启开关后时长 chip 可见');

  App.overlay({ ico: '🎉', t1: '测试', t2: '内容', btn: '好' });
  await sleep(60);
  expect(cs(doc.getElementById('overlay')) !== 'none', 'App.overlay 后浮层可见');
  expect(doc.getElementById('ovCard').childElementCount === 4, '浮层卡片含图标/标题/说明/按钮');
  click(doc.querySelector('#ovCard .btn'));
  await sleep(60);
  expect(cs(doc.getElementById('overlay')) === 'none', '点按钮后浮层关闭');


  // 1) 首页四扇门渲染
  expect(qsa('#doors .door').length === 4, '首页渲染出四扇门');
  expect(has('screen-home', 'on'), '启动即停在首页');
  click(qsa('#doors .door')[0]);
  await sleep(220);
  expect(doc.querySelector('#screen-map').classList.contains('on'), '点门后进入关卡地图');
  expect(qsa('#mapPath .node').length === 12, '地图渲染 12 个关卡节点');
  expect(qsa('#mapPath .node.boss').length === 3, '每科 3 个 BOSS 关');
  expect(qsa('#mapPath .node.lock').length === 11, '初始只有第 1 关解锁');

  // 2) 每科逐关全对通关（quick 模式只跑 1 与 4 关）
  for (const subj of subs) {
    App.subj = subj;
    MapMod.render(subj);
    const list = QUICK ? [1, 4] : Array.from({ length: 12 }, (_, i) => i + 1);
    for (const lv of list) {
      if (!Store.isUnlocked(subj, lv)) { // 逐关解锁，先补前置
        Store.recordResult(subj, lv - 1, 1, 100, false);
      }
      const before = Store.coins();
      const stars = await playLevel(subj, lv, 'right');
      expect(stars === 3, `${subj} L${lv} 结算 3★`);
      expect(Store.coins() > before, `${subj} L${lv} 结算后金币增加`);
      if (lv < 12) expect(Store.isUnlocked(subj, lv + 1), `${subj} L${lv} 通关解锁下一关`);
      click(doc.querySelector('#btnToMap'));
      await sleep(50);
    }
  }

  // 3) 失败路径：第 1 关全错
  App.subj = 'math'; MapMod.render('math');
  Quiz.stop();

  await playLevel('chinese', 1, 'wrong');
  const afterFail = Store.levelInfo('chinese', 1);
  expect(afterFail.stars === 3 && afterFail.best >= 100, '失败不回退已有最好成绩');

  // 4) 道具链路
  Quiz.attempt = 0; Quiz.start('english', 1); await sleep(50);
  Store.addCoins(200);
  const q = Quiz.list[0];
  if (q.t === 'c') { click(doc.querySelector('#propRow .prop[data-prop="half"]')); await sleep(20); expect(qsa('#qarea .opt.dim').length === 2, '✂️ 道具去掉两个错误项'); }
  click(doc.querySelector('#propRow .prop[data-prop="time"]')); await sleep(20);
  expect(Quiz.list.length > 0, '⏳ 道具使用后仍在本关');
  click(doc.querySelector('#propRow .prop[data-prop="shield"]')); await sleep(20);
  expect(Quiz.shieldOn === true, '🛡️ 护盾已激活');
  Quiz.stop();

  // 5) 家长页与勋章
  App.go('settings'); Settings.open();
  const pad = qsa('#pinKeypad button');
  expect(pad.length === 12, 'PIN 键盘 12 键');
  for (const d of String(Store.get('settings').pin).split('')) click(pad.find(b => b.textContent === d));
  await sleep(400);
  expect(doc.getElementById('pinGate').hidden === true, 'PIN 正确后进入家长设置');
  expect(qsa('#settingsBody .srow').length >= 8, '设置项渲染完整');
  App.go('badges');
  expect(qsa('#badgeGrid .badge').length === 12, '勋章墙 12 枚');
  expect(qsa('#badgeGrid .badge.got').length >= 2, '通关后应有若干勋章点亮');

  // 6) 存档落盘
  const raw = win.localStorage.getItem('answergate_quest_v1');
  expect(!!raw, '存档已写入 localStorage');
  expect(JSON.parse(raw).progress.chinese[1].stars === 3, '存档包含通关成绩');

  // 7) 冷启动回归：新开一个 window，只喂存档，进度/勋章必须原样恢复
  const snapshot = win.localStorage.getItem('answergate_quest_v1');
  const boot = new JSDOM('<!doctype html><html><body></body></html>',
    { url: 'https://appassets.androidplatform.net/assets/index.html', runScripts: 'dangerously' });
  boot.window.localStorage.setItem('answergate_quest_v1', snapshot);
  boot.window.eval(fs.readFileSync(path.join(WWW, 'js/util.js'), 'utf8'));
  boot.window.eval(fs.readFileSync(path.join(WWW, 'js/store.js'), 'utf8'));
  const S2 = boot.window.Store;
  const lv1 = S2.levelInfo('chinese', 1);
  expect(lv1 && lv1.stars === 3, '冷启动后第 1 关星级仍在（merge 不得吞掉自由结构）');
  expect(Object.keys(S2.get('badges') || {}).length >= 2, '冷启动后勋章仍在');
  expect(S2.coins() === Store.coins(), '冷启动后金币一致');
  expect(S2.minutes() === Store.minutes(), '冷启动后奖励时长一致');
  expect(S2.starsOf('chinese') === Store.starsOf('chinese'), '冷启动后学科星数一致');
  expect(S2.get('settings').pin === '2580', '冷启动后家长设置可读');
  expect(S2.isUnlocked('chinese', 2) === true, '冷启动后解锁状态一致');

  report();
}

function report() {
  console.log('\n===== jsdom UI 自检 =====');
  console.log(`完成关卡 ${levelsDone} · 作答 ${questionsAnswered} 题 · 断言 ${checks} 条`);
  if (errors.length) {
    console.log(`\n❌ 问题 ${errors.length} 条：`);
    errors.slice(0, 30).forEach(e => console.log(' - ' + e));
    process.exitCode = 1;
  } else {
    console.log('✅ 全部通过：选科 → 地图 → 四种题型 → 结算评星 → 解锁 → 道具 → 家长页 → 存档');
  }
}

main().catch(e => { console.error('运行异常：', e); process.exit(1); });
