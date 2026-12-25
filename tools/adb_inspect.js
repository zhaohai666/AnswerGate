/* adb_inspect.js —— 在真机/模拟器的 App WebView 里直接执行 JS，用于线上排查
   前提：装的是 debug 包（MainActivity 会开 setWebContentsDebuggingEnabled）
   用法：
     node tools/adb_inspect.js "JSON.stringify({a:1+1})"
     node tools/adb_inspect.js --screenshot-info
     node tools/adb_inspect.js --css-issues          检查关键节点的可见性与样式
     node tools/adb_inspect.js --log                 打开 console 转发，持续打印页面日志
*/
import { execFileSync } from 'child_process';

const ADB = process.env.ADB || `${process.env.HOME}/Library/Android/sdk/platform-tools/adb`;
const PKG = 'com.answergate.quest';
const PORT = 9222;

function sh(cmd, args) { return execFileSync(cmd, args, { encoding: 'utf8' }).trim(); }

function connect() {
  const pid = sh(ADB, ['shell', 'pidof', PKG]).split(/\s+/)[0];
  if (!pid) throw new Error(`应用未运行：${PKG}（先 adb shell am start -n ${PKG}/.MainActivity）`);
  sh(ADB, ['forward', `tcp:${PORT}`, `localabstract:webview_devtools_remote_${pid}`]);
  return pid;
}

async function targets() {
  const r = await fetch(`http://127.0.0.1:${PORT}/json`);
  return (await r.json()).filter(t => t.type === 'page');
}

async function cdp(wsUrl, method, params = {}, timeout = 12000) {
  const ws = new WebSocket(wsUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = () => rej(new Error('CDP 连接失败')); });
  const id = Math.floor(Math.random() * 1e6);
  ws.send(JSON.stringify({ id, method, params }));
  const out = await new Promise((res, rej) => {
    const t = setTimeout(() => rej(new Error(`CDP 超时: ${method}`)), timeout);
    ws.onmessage = ev => {
      const m = JSON.parse(ev.data);
      if (m.id === id) { clearTimeout(t); res(m); ws.close(); }
    };
  });
  if (out.error) throw new Error(out.error.message);
  return out.result;
}

async function evaluate(expr) {
  connect();
  const list = await targets();
  if (!list.length) throw new Error('没有可调试的 WebView 页面');
  const res = await cdp(list[0].webSocketDebuggerUrl, 'Runtime.evaluate',
    { expression: `(function(){try{return JSON.stringify(${expr});}catch(e){return 'ERR:'+e.message;}})()`, returnByValue: true });
  const v = res.result?.value ?? JSON.stringify(res);
  try { return JSON.parse(v); } catch { return v; }
}

/* 原生壳信息：WebView 在屏幕上的偏移（状态栏/导航栏会让 CSS 坐标和 input tap 坐标不一致） */
let native0 = null;
async function nativeInfo() {
  if (native0) return native0;
  const v = await evaluate(`window.GateBridge ? GateBridge.appInfo() : '{}'`);
  try { native0 = typeof v === 'string' ? JSON.parse(v) : v; } catch { native0 = {}; }
  native0.offsetX = native0.offsetX || 0; native0.offsetY = native0.offsetY || 0;
  return native0;
}

/* --tap <css 选择器>：把页面元素中心换算成屏幕像素后用 adb 真实点击（走完整触摸链路） */
async function tap(sel) {
  const box = await evaluate(`(() => { const n = document.querySelector(${JSON.stringify(sel)});
    if (!n) return null; const r = n.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, dpr: devicePixelRatio, t: (n.textContent || '').trim().slice(0, 12) }; })()`);
  if (!box) throw new Error('找不到元素：' + sel);
  const inf = await nativeInfo();
  const r = await tapAt(box);
  console.log(`已点击 ${sel} 「${r.t}」 → 屏幕坐标 ${r.dx},${r.dy}（偏移 ${native0.offsetX},${native0.offsetY}）`);
}

/* 屏幕坐标点击（带原生偏移换算） */
async function tapAt(box) {
  const inf = await nativeInfo();
  const dpr = box.dpr || inf.density || 1;
  const dx = Math.round(inf.offsetX + box.x * dpr), dy = Math.round(inf.offsetY + box.y * dpr);
  sh(ADB, ['shell', 'input', 'tap', String(dx), String(dy)]);
  return { dx, dy, t: box.t };
}

/* --answer：读取当前题目的正确答案，用真实触摸点出来（支持选择/判断/数字/连词成句） */
async function answer() {
  const info = await evaluate(`(() => { const q = Quiz.list[Quiz.idx]; return q ? { t: q.t, a: q.a, o: q.o || null } : null; })()`);
  if (!info) return console.log('当前不在答题中');
  const rectOf = expr => evaluate(`(() => { const n = (${expr}); if (!n) return null; const r = n.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, dpr: devicePixelRatio, t: (n.textContent || '').trim().slice(0, 12) }; })()`);
  let steps = [];
  if (info.t === 'c') steps = [`document.querySelectorAll('#qarea .opt')[${info.a}]`];
  else if (info.t === 'j') steps = [`document.querySelectorAll('#qarea .opt')[${info.a ? 0 : 1}]`];
  else if (info.t === 'i') steps = [...String(info.a)].map(d =>
    `Array.from(document.querySelectorAll('#qarea .pad button')).find(b => b.textContent === '${d}')`)
    .concat([`Array.from(document.querySelectorAll('#qarea .pad button')).find(b => b.textContent === '确定')`]);
  else if (info.t === 'o') steps = info.a.map(w =>
    `Array.from(document.querySelectorAll('#qarea .order-pool .w')).find(b => b.textContent === '${w}' && !b.classList.contains('used'))`)
    .concat([`document.querySelectorAll('#qarea .order-acts .btn')[1]`]);
  for (const st of steps) {
    const box = await rectOf(st);
    if (!box) { console.log('!! 找不到点击目标：' + st); return; }
    const r = await tapAt(box);
    console.log(`  点击「${r.t}」→ ${r.dx},${r.dy}`);
    await new Promise(res => setTimeout(res, 260));
  }
}

const PRESETS = {
  '--screenshot-info': `({
    url: location.href, title: document.title, vw: innerWidth, vh: innerHeight, dpr: devicePixelRatio,
    screen: document.body.dataset.screen, ua: navigator.userAgent.slice(0, 60),
    onScreens: Array.from(document.querySelectorAll('.screen.on')).map(n => n.id),
    overlayHidden: document.getElementById('overlay').hidden,
    ovCardH: document.getElementById('ovCard').getBoundingClientRect().height,
    ovChildren: document.getElementById('ovCard').childElementCount,
    coins: document.getElementById('coinNum').textContent
  })`,
  /* 找出屏幕正中间到底是什么元素（排查「白块」类问题） */
  '--css-issues': `(() => {
    const cx = innerWidth / 2, cy = innerHeight / 2;
    const hit = document.elementsFromPoint(cx, cy).slice(0, 5).map(n => {
      const s = getComputedStyle(n), r = n.getBoundingClientRect();
      return { tag: n.tagName.toLowerCase(), cls: n.className, id: n.id,
        z: s.zIndex, pos: s.position, op: s.opacity, vis: s.visibility, disp: s.display,
        w: Math.round(r.width), h: Math.round(r.height), text: (n.textContent || '').trim().slice(0, 18) };
    });
    const bad = [];
    ['home', 'map', 'quiz', 'result', 'settings', 'badges'].forEach(k => {
      const n = document.getElementById('screen-' + k);
      if (!n) bad.push('缺少屏 screen-' + k);
    });
    return { hitAtCenter: hit, missing: bad, font: getComputedStyle(document.body).fontFamily.slice(0, 40) };
  })()`,
  '--store': `({ raw: (localStorage.getItem('answergate_quest_v1') || '').length, keys: Object.keys(localStorage) })`
};

(async () => {
  const arg = process.argv[2];
  if (!arg) { console.log('用法：node tools/adb_inspect.js "<JS 表达式>" | --screenshot-info | --css-issues | --store'); return; }
  if (arg === '--log') {
    connect();
    const list = await targets();
    const ws = new WebSocket(list[0].webSocketDebuggerUrl);
    ws.onopen = () => ws.send(JSON.stringify({ id: 1, method: 'Runtime.enable' }));
    ws.onmessage = ev => {
      const m = JSON.parse(ev.data);
      if (m.method === 'Runtime.consoleAPICalled')
        console.log('[' + m.params.type + ']', m.params.args.map(a => a.value ?? a.description ?? a.type).join(' '));
      if (m.method === 'Runtime.exceptionThrown')
        console.log('!! 异常', m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
    };
    console.log('已接管页面 console，Ctrl+C 退出');
    return;
  }
  if (arg === '--tap') { await tap(process.argv[3]); process.exit(0); }
  if (arg === '--answer') { await answer(); process.exit(0); }
  if (arg === '--tap-expr') {
    connect();
    const list = await targets();
    const r = await cdp(list[0].webSocketDebuggerUrl, 'Runtime.evaluate', {
      expression: `(function(){const n=${process.argv[3]};const b=n.getBoundingClientRect();return JSON.stringify({x:b.left+b.width/2,y:b.top+b.height/2,dpr:devicePixelRatio,t:(n.textContent||'').trim().slice(0,14)});})()`,
      returnByValue: true });
    const p2 = JSON.parse(r.result.value);
    sh(ADB, ['shell', 'input', 'tap', String(Math.round(p2.x * p2.dpr)), String(Math.round(p2.y * p2.dpr))]);
    console.log(`点击「${p2.t}」`);
    process.exit(0);
  }
  const expr = PRESETS[arg] || arg;
  const out = await evaluate(expr);
  console.log(typeof out === 'string' ? out : JSON.stringify(out, null, 2));
  process.exit(0);
})().catch(e => { console.error('失败：', e.message); process.exit(1); });
