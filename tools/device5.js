/* device5.js —— v5 模拟器 / 真机验收驱动（WebView CDP 真实点击 + 截图）
   真机：node tools/device5.js --serial <序列号> --out docs/screenshots5-device [--mic]
   用法：node tools/device5.js              跑全部 16 步
        node tools/device5.js --only 1,4   只跑指定编号
   前提：安装 debug 包且应用在前台（release 包不开 CDP）；截图输出 docs/screenshots5/
*/
import { execFileSync } from 'child_process';
import fs from 'fs';

const ADB = `${process.env.HOME}/Library/Android/sdk/platform-tools/adb`;
const PKG = 'com.answergate.quest';
const ARGS = process.argv.slice(2);
const arg = (k) => { const i = ARGS.indexOf(k); return i >= 0 ? ARGS[i + 1] : ''; };
// 设备选择：--serial 指定；未指定时自动挑「非模拟器」的真机，没有真机则用唯一设备
const online = () => execFileSync(ADB, ['devices'], { encoding: 'utf8' })
  .split('\n').slice(1).map((l) => l.split('\t')).filter((a) => a[1] === 'device').map((a) => a[0]);
let SERIAL = arg('--serial');
if (!SERIAL) {
  const d = online();
  const real = d.filter((s) => !/^emulator-/.test(s));
  if (real.length === 1) SERIAL = real[0];
  else if (d.length === 1) SERIAL = d[0];
  else if (!d.length) { console.error('没有在线设备：adb devices 为空'); process.exit(2); }
  else { console.error('多台设备，请用 --serial 指定：' + d.join(', ')); process.exit(2); }
}
const PORT = Number(arg('--port') || 9230);
const OUT = arg('--out') || (SERIAL && !/^emulator-/.test(SERIAL) ? 'docs/screenshots5-device' : 'docs/screenshots5');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sh = (a) => execFileSync(ADB, ['-s', SERIAL].concat(a), { encoding: 'utf8' }).trim();

let ws, mid = 0; const pend = new Map();
function send(method, params = {}, timeout = 25000) {
  const id = ++mid;
  return new Promise((res, rej) => {
    const t = setTimeout(() => { pend.delete(id); rej(new Error('CDP 超时 ' + method)); }, timeout);
    pend.set(id, { res, rej, t });
    ws.send(JSON.stringify({ id, method, params }));
  });
}
async function connect() {
  let page = null;
  for (let i = 0; i < 12 && !page; i++) {
    try {
      const pid = sh(['shell', 'pidof', PKG]).split(/\s+/)[0];
      if (!pid) { sh(['shell', 'am', 'start', '-n', PKG + '/.MainActivity']); await sleep(3000); continue; }
      sh(['forward', `tcp:${PORT}`, `localabstract:webview_devtools_remote_${pid}`]);
      const list = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json();
      page = list.filter((t) => t.type === 'page')[0] || null;
    } catch (_) { page = null; }
    if (!page) await sleep(1500);
  }
  if (!page) throw new Error('CDP 端口迟迟不可用');
  ws = new WebSocket(page.webSocketDebuggerUrl);
  ws.onmessage = (e) => {
    let m; try { m = JSON.parse(e.data); } catch (_) { return; }
    if (m.id && pend.has(m.id)) { const p = pend.get(m.id); clearTimeout(p.t); pend.delete(m.id); m.error ? p.rej(new Error(JSON.stringify(m.error))) : p.res(m.result); }
  };
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = () => rej(new Error('ws 失败')); });
  await send('Runtime.enable'); await send('Page.enable');
}
async function evl(expr) {
  const wrapped = 'JSON.stringify((function(){try{return (' + expr + ')}catch(e){return {__err:String(e&&e.message||e)}}})())';
  const r = await send('Runtime.evaluate', { expression: wrapped, returnByValue: true });
  if (r.exceptionDetails) throw new Error('页面异常 ' + JSON.stringify(r.exceptionDetails).slice(0, 140));
  if (typeof r.result.value !== 'string') throw new Error('表达式无返回 ' + JSON.stringify(r.result).slice(0, 100));
  const v = JSON.parse(r.result.value);
  if (v && v.__err) throw new Error(v.__err);
  return v;
}
async function shot(name) {
  const r = await send('Page.captureScreenshot', { format: 'png' }, 40000);
  fs.writeFileSync(`${OUT}/${name}.png`, Buffer.from(r.data, 'base64'));
}
async function click(text, scope) {
  return (await evl(`(function(){var root=${scope ? `document.querySelector(${JSON.stringify(scope)})` : 'document'};if(!root)return 0;
    var hit=[].slice.call(root.querySelectorAll('button,.h-chip,.door,.m-node,.g-tab,.pf-gb,.pr-type,.b-opt,.b-btn,.b-go,.b-chip,.b-voice-alt,.ov-b,[data-redo]'))
      .filter(function(e){return (e.textContent||'').replace(/\\s+/g,' ').indexOf(${JSON.stringify(text)})>=0 && e.getBoundingClientRect().width>0;});
    if(!hit.length)return 0;hit[0].click();return 1;})()`)) === 1;
}
const tap = (sel) => evl(`(function(){var e=document.querySelector(${JSON.stringify(sel)});if(!e)return 0;e.click();return 1;})()`).then((n) => n === 1);
const type = (sel, val) => evl(`(function(){var e=document.querySelector(${JSON.stringify(sel)});if(!e)return 0;e.value=${JSON.stringify(val)};e.dispatchEvent(new Event('input',{bubbles:true}));return 1;})()`);
const screen = () => evl(`(document.querySelector('.screen.on')||{}).id||''`);

/* -------- 作答（真实点击页面控件） -------- */
const curQ = () => evl(`(function(){var S=Battle.state();return S.qs[S.i]||null})()`);
async function answerRight() {
  const q = await curQ();
  if (!q) return 'NOQ';
  if (q.k === 'c') return evl(`(function(){var S=Battle.state(),q=S.qs[S.i],o=document.querySelectorAll('#bBody .b-opt');o[q.ans].click();return 'C:'+q.ans;})()`);
  if (q.k === 'j') return evl(`(function(){var S=Battle.state(),q=S.qs[S.i],o=document.querySelectorAll('#bBody .b-opt');o[q.ans?0:1].click();return 'J:'+(q.ans?'对':'错');})()`);
  if (q.k === 'i') return evl(`(function(){var S=Battle.state(),q=S.qs[S.i],v=document.querySelectorAll('#bBody .b-key'),s=String(q.ans);
    for(var i=0;i<s.length;i++){var ch=s[i]==='-'?'−':s[i];[].slice.call(v).filter(function(b){return b.textContent.trim()===ch;})[0].click();}
    [].slice.call(v).filter(function(b){return b.className.indexOf('b-key-go')>=0;})[0].click();return 'I:'+s;})()`);
  if (q.k === 'o') return evl(`(function(){var S=Battle.state(),q=S.qs[S.i];
    (q.ans||[]).forEach(function(w){[].slice.call(document.querySelectorAll('.b-order-pool .b-chip')).some(function(b){if(b.textContent.trim()===String(w)){b.click();return true;}return false;});});
    var g=document.querySelector('#bBody .b-go');if(g)g.click();return 'O:'+(q.ans||[]).join('');})()`);
  return evl(`(function(){var b=document.querySelector('#bBody .b-go');if(b){b.click();return 'VOICE:'+b.textContent.trim();}return 'VOICE-NONE';})()`);
}
async function answerWrong() {
  const q = await curQ();
  if (!q) return 'NOQ';
  if (q.k === 'c') return evl(`(function(){var S=Battle.state(),q=S.qs[S.i],o=document.querySelectorAll('#bBody .b-opt');o[(q.ans+1)%o.length].click();return 'C-wrong';})()`);
  if (q.k === 'j') return evl(`(function(){var S=Battle.state(),q=S.qs[S.i],o=document.querySelectorAll('#bBody .b-opt');o[q.ans?1:0].click();return 'J-wrong';})()`);
  if (q.k === 'i') return evl(`(function(){var S=Battle.state(),q=S.qs[S.i],v=document.querySelectorAll('#bBody .b-key'),s=String((q.ans|0)+1);
    for(var i=0;i<s.length;i++){[].slice.call(v).filter(function(b){return b.textContent.trim()===s[i];})[0].click();}
    [].slice.call(v).filter(function(b){return b.className.indexOf('b-key-go')>=0;})[0].click();return 'I-wrong';})()`);
  return 'SKIP';
}
/* 一路答到某一状态 */
async function playUntil(stop, maxStep = 30) {
  for (let i = 0; i < maxStep; i++) {
    if (await stop()) return i;
    const q = await curQ().catch(() => null);
    if (!q) { await sleep(500); continue; }
    if (q.k === 'read' || q.k === 'say') {
      if (!await click('我读完了')) if (!await click('我说完了')) { await click('听示范跟读'); await click('换一道题'); }
      await sleep(950); continue;
    }
    await answerRight(); await sleep(1000);
  }
  return -1;
}

const results = []; let no = 0;
const onlyArg = (() => { const i = process.argv.indexOf('--only'); return i > 0 ? process.argv[i + 1].split(',').map(Number) : null; })();
async function S(title, fn) {
  no++;
  if (onlyArg && !onlyArg.includes(no)) return;
  console.log('… ' + title);
  try { const note = await fn(); results.push(`✅ ${title}${note ? ' ｜ ' + note : ''}`); console.log('   ✅ ' + (note || 'ok')); }
  catch (e) { results.push(`❌ ${title} ｜ ${e.message}`); console.log('   ❌ ' + e.message); }
}
const must = (cond, msg) => { if (!cond) throw new Error(msg); };
/* 确保处于战斗页（单独跑某一步时也能自洽） */
async function ensureBattle(subj) {
  if (await screen() === 'screen-battle') return;
  if (await screen() !== 'screen-map') { await click('\u25c0'); await sleep(400); await tap(`#hDoors .door[data-s="${subj || 'chinese'}"]`); await sleep(900); }
  if (await screen() !== 'screen-map') throw new Error('无法到达地图页，当前 ' + await screen());
  await tap('#mTrack .m-node:not(.lock)'); await sleep(800);
  if (!await tap('#lvGo')) throw new Error('关卡确认弹窗未出现');
  await sleep(1400);
  if (await screen() !== 'screen-battle') throw new Error('未进入战斗页');
}

if (!fs.existsSync(OUT)) fs.mkdirSync(OUT, { recursive: true });
await connect();

await S('1 首页：四大学科门与离线声明', async () => {
  must(await screen() === 'screen-home', '当前页 ' + await screen());
  const h = await evl(`({doors:[].slice.call(document.querySelectorAll('#hDoors .door')).map(function(d){return d.getAttribute('data-s')}),chips:[].slice.call(document.querySelectorAll('#hChips .h-chip')).map(function(c){return c.textContent.replace(/\\s+/g,'')}),tip:document.getElementById('hTip').textContent.replace(/\\s+/g,' ').trim().slice(0,60)})`);
  await shot('01-home');
  must(h.doors.length === 4, '学科门 ' + h.doors.length);
  return `${h.doors.join('/')}｜${h.chips.join(' ')}｜${h.tip}`;
});

await S('2 多学生档案：添加孩子 + 年级对照', async () => {
  await tap('#hWho'); await sleep(600);
  must(await screen() === 'screen-profiles', '未进档案页');
  const b = await evl(`Store.profiles().length`);
  await tap('#pfNew'); await sleep(600);
  await type('#pfName', '小豆'); await tap('#pfGs .pf-gb[data-g="2"]'); await sleep(200);
  await shot('02-profile-form');
  await tap('#pfOk'); await sleep(800);
  const a = await evl(`({n:Store.profiles().length,name:(Store.profile()||{}).name,g:Store.grade(),cards:document.querySelectorAll('#pfGrid .pf-card').length,tip:document.getElementById('screen-profiles').textContent.replace(/\\s+/g,' ').slice(0,40)})`);
  await shot('03-profile-list');
  must(a.n === b + 1 && a.name === '小豆', '新建结果 ' + JSON.stringify(a));
  await tap('#pBack'); await sleep(500);
  return `${b}→${a.n} 个档案，当前「${a.name} ${a.g} 年级」｜${a.tip}`;
});

await S('3 闯关地图：10 关 / BOSS / 独立难度', async () => {
  await tap('#hDoors .door[data-s="chinese"]'); await sleep(800);
  must(await screen() === 'screen-map', '未进地图');
  const m = await evl(`({nodes:document.querySelectorAll('#mTrack .m-node').length,lock:document.querySelectorAll('#mTrack .m-node.lock').length,boss:document.querySelectorAll('#mTrack .m-node.boss').length,diff:(document.querySelector('#mDiff .m-diff-b.on')||{}).textContent,mods:document.querySelectorAll('#mMods .m-mod').length,txt:(document.querySelector('#mTrack .m-node')||{}).textContent.replace(/\\s+/g,' ').trim()})`);
  await shot('04-map');
  must(m.nodes === 10, '关卡数 ' + m.nodes);
  must(m.boss === 1, 'BOSS 标记 ' + m.boss);
  return `${m.nodes} 关（锁定 ${m.lock}，BOSS ${m.boss}）｜难度「${m.diff}」｜首关「${m.txt.slice(0, 34)}」｜模块切换 ${m.mods}`;
});

await S('4 进入战斗：HUD 不存在任何倒计时', async () => {
  await tap('#mTrack .m-node:not(.lock)'); await sleep(900);
  const cf = await evl(`(document.querySelector('.ov-card')||{}).textContent.replace(/\\s+/g,' ').trim().slice(0,150)`);
  await shot('04b-level-confirm');
  must(/答对才攻击/.test(cf) && /不设正确率门槛/.test(cf), '关卡确认缺少玩法说明：' + cf);
  await tap('#lvGo'); await sleep(1400);
  must(await screen() === 'screen-battle', '未进战斗，当前 ' + await screen());
  const b = await evl(`({count:document.getElementById('bCount').textContent,mode:document.getElementById('bMode').textContent,tip:document.getElementById('bMonTip').textContent,stem:document.getElementById('bStem').textContent,timers:document.querySelectorAll('#screen-battle .timer,.ring,#quizTime,[id*=time i],[class*=countdown]').length,k:(function(){var S=Battle.state();return S.qs[S.i].ty+'/'+S.qs[S.i].k})()})`);
  await shot('05-battle-question');
  must(!b.timers, '存在计时控件 ' + b.timers);
  must(!/剩余|倒计|\d+\s*秒|\d+s/.test(b.count + b.mode + b.tip), '文案含限时：' + b.tip);
  return `确认页「${cf.slice(0, 40)}…」｜进度「${b.count}」模式「${b.mode}」题型 ${b.k}｜${b.tip}`;
});

/* v6 攻击是分阶段演出（命中约在点击后 320ms），瞬时采样容易漏帧，改用 MutationObserver 记录全程 */
async function watchFx() {
  await evl(`(function(){var F={hit:0,pop:[],spark:0,boom:0,shot:0,trail:0,atk:0,flash:0,quake:0,coins:0,combo:0,taunt:0,die:0};window.__fx=F;
    function cls(el,cb){new MutationObserver(function(ms){ms.forEach(cb);}).observe(el,{attributes:true,attributeFilter:['class']});}
    var mon=document.getElementById('bMon'),fx=document.getElementById('bFx'),hero=document.getElementById('bHero'),fl=document.getElementById('bFlash'),st=document.getElementById('bStage');
    cls(mon,function(){if(mon.classList.contains('hit'))F.hit++;if(mon.classList.contains('taunt'))F.taunt++;if(mon.classList.contains('die'))F.die++;});
    cls(hero,function(){if(hero.className.indexOf('atk')>=0)F.atk++;});
    cls(fl,function(){if(fl.classList.contains('go'))F.flash++;});
    cls(st,function(){if(st.className.indexOf('quake')>=0||st.className.indexOf('hot')>=0)F.quake++;});
    new MutationObserver(function(ms){ms.forEach(function(m){[].slice.call(m.addedNodes).forEach(function(n){if(!n.classList)return;
      if(n.classList.contains('b-pop'))F.pop.push((n.textContent||'').replace(/\\s+/g,''));
      if(n.classList.contains('b-spark'))F.spark++;if(n.classList.contains('b-boom'))F.boom++;
      if(n.classList.contains('b-shot'))F.shot++;if(n.classList.contains('b-trail'))F.trail++;
      if(n.classList.contains('b-coin'))F.coins++;if(n.classList.contains('b-combo'))F.combo++;});});}).observe(fx,{childList:true,subtree:true});
    return 1;})()`);
}
const readFx = () => evl('window.__fx');

await S('5 答对 → 一次攻击 + 掉血 + 伤害飘字', async () => {
  await ensureBattle();
  const s0 = await evl(`({hp:Battle.state().hp,right:Battle.state().right,com:Battle.state().combo})`);
  await watchFx();
  const how = await answerRight();
  const s1 = await evl(`({hp:Battle.state().hp,right:Battle.state().right,combo:Battle.state().combo,fx:document.querySelectorAll('#bFx .b-pop').length,judge:document.getElementById('bJudge').className,jtxt:document.getElementById('bJudge').textContent.replace(/\\s+/g,' ').trim(),hero:document.getElementById('bHero').className,bar:document.getElementById('bMonHp').style.width})`);
  must(s1.right === s0.right + 1, '答对未计数（' + how + '）');
  must(s1.hp === s0.hp - 1, `血量 ${s0.hp}→${s1.hp}`);
  must(/right/.test(s1.judge), '无攻击反馈：' + s1.judge);
  await sleep(1600);
  const fx = await readFx();
  must(fx.shot > 0, '答对后没有弹道');
  must(fx.pop.some((t) => t.indexOf('-1') >= 0), '无伤害飘字：' + JSON.stringify(fx.pop));
  await shot('06-battle-attack');
  return `${how}｜血 ${s0.hp}→${s1.hp}，飘字 ${fx.pop.join('/') || s1.fx}，弹道 ${fx.shot} 拖尾 ${fx.trail} 爆星 ${fx.spark}，反馈「${s1.jtxt.slice(0, 26)}」，血条 ${s1.bar}`;
});

await S('6 答错 → 不攻击不结束 + 正确答案 + 收错题', async () => {
  await ensureBattle(); await sleep(1100);
  for (let i = 0; i < 10; i++) {
    const q = await curQ();
    if (q && q.k === 'c') break;
    await answerRight(); await sleep(1050);
  }
  const s0 = await evl(`({hp:Battle.state().hp,wrong:Battle.state().wrong,mist:Store.mistakeCount(),on:(document.querySelector('.screen.on')||{}).id})`);
  must(s0.on === 'screen-battle', '中途离开战斗页');
  await evl(`(function(){Battle.state().combo=4;return 1;})()`);
  const how = await answerWrong();
  must(how !== 'SKIP', '当前题型无法答错');
  await sleep(260);
  const s1 = await evl(`({hp:Battle.state().hp,wrong:Battle.state().wrong,combo:Battle.state().combo,mist:Store.mistakeCount(),jtxt:document.getElementById('bJudge').textContent.replace(/\\s+/g,' ').trim(),mark:document.querySelectorAll('#bBody .is-right').length,good:document.querySelectorAll('#bBody .b-opt.good').length,over:!!document.querySelector('#screen-battle .b-over'),on:(document.querySelector('.screen.on')||{}).id})`);
  must(s1.wrong === s0.wrong + 1, '答错未计数');
  must(s1.hp === s0.hp, '答错竟然掉血');
  must(s1.mist > s0.mist, '错题未入库');
  must(!s1.over && s1.on === 'screen-battle', '答错结束了游戏');
  must(/正确答案/.test(s1.jtxt), '未给正确答案：' + s1.jtxt);
  must(s1.mark >= 1, '未标出正确选项');
  await shot('07-battle-wrong');
  return `${how}｜血不变 ${s1.hp}，连击 4→${s1.combo}，错题 ${s0.mist}→${s1.mist}｜「${s1.jtxt.slice(0, 46)}」`;
});

await S('7 打满目标题量 → 通关结算 + 解锁下一关', async () => {
  await ensureBattle();
  const n = await playUntil(() => evl(`!!document.querySelector('#screen-battle .b-over')`), 34);
  must(n >= 0, '未到结算页');
  const r = await evl(`({title:(document.querySelector('.b-over-title')||{}).textContent||'',grid:(document.querySelector('.b-over-grid')||{}).textContent.replace(/\\s+/g,' ').trim(),btns:[].slice.call(document.querySelectorAll('.b-over-btns .b-btn')).map(function(b){return b.textContent.trim()}),stars:(document.querySelector('.b-stars')||{}).textContent||''})`);
  await shot('08-result-clear');
  must(!/失败|没打过|游戏结束/.test(r.title), '出现失败结算：' + r.title);
  await tap('#ovBack'); await sleep(1000);
  const un = await evl(`({lv2:Store.isUnlocked('chinese',2),clears:Store.clearsOf('chinese'),coins:Store.coins(),rec:Store.records().length,on:(document.querySelector('.screen.on')||{}).id})`);
  await shot('09-map-unlocked');
  must(un.lv2, '第 2 关未解锁');
  return `「${r.title}」${r.stars}｜${r.grid.slice(0, 70)}｜按钮 ${r.btns.join('/')}｜通关 ${un.clears} 关，金币 ${un.coins}，记录 ${un.rec} 局`;
});

await S('8 错题本：筛选 + 错题重打 + 掌握', async () => {
  await tap('#mBack'); await sleep(500);
  await tap('#btnMistake'); await sleep(800);
  must(await screen() === 'screen-mistakes', '未进错题本');
  const l = await evl(`({n:Store.mistakeCount(),rows:document.querySelectorAll('#mkList [data-redo]').length,flt:[].slice.call(document.querySelectorAll('#mkFlt button,#mkFlt select')).map(function(e){return e.textContent.replace(/\\s+/g,'').trim()}).slice(0,8),tip:document.getElementById('mkTip').textContent.replace(/\\s+/g,' ').trim().slice(0,50)})`);
  await shot('10-mistakes');
  must(l.n > 0, '错题本为空');
  await tap('#mkRedo'); await sleep(1400);
  must(await screen() === 'screen-battle', '未进入错题重打');
  const st = await evl(`({mode:Battle.state().mode,target:Battle.state().target,ty:Battle.state().qs.map(function(q){return q.ty}).slice(0,5)})`);
  await shot('11-mistake-redo');
  await answerRight(); await sleep(1100);
  const mk = await evl(`(function(){var m=Store.mistakes()[0];return m?{ty:m.ty,wr:m.wr,ok:m.ok,mastered:!!m.mastered}:null})()`);
  await click('🏠'); await sleep(800);
  return `${l.n} 条｜筛选 ${l.flt.join('/') || '无'}｜「${l.tip}」｜重打 ${st.mode}×${st.target}（${st.ty.join(',')}）｜答对后 ${JSON.stringify(mk)}`;
});

await S('9 学习档案：用时/题量/正确率/分项/历史', async () => {
  await click('◀'); await sleep(500);
  await tap('#btnStats'); await sleep(900);
  must(await screen() === 'screen-stats', '未进统计页');
  const t = await evl(`({cards:[].slice.call(document.querySelectorAll('.st-card')).map(function(c){return c.textContent.replace(/\\s+/g,'').trim().slice(0,12)}),bars:document.querySelectorAll('.st-bar').length,hist:document.querySelectorAll('.st-hist .st-row,.st-hist .ov-row').length,txt:document.getElementById('screen-stats').textContent.replace(/\\s+/g,' ').slice(0,70)})`);
  await shot('12-stats');
  must(t.cards.length >= 3, '统计卡片不足');
  return `卡片 ${t.cards.join(' / ')}｜分项图 ${t.bars}｜历史 ${t.hist} 条`;
});

await S('10 家长区：PIN 门禁 + 分模块难度 + 数学配置', async () => {
  await tap('#stBack') || await click('◀'); await sleep(500);
  await tap('#btnSettings'); await sleep(800);
  const g = await evl(`({locked:!!document.getElementById('gLock'),pin:!!document.getElementById('pinIn'),mainHidden:document.getElementById('gMain').hidden})`);
  await shot('13-settings-lock');
  must(g.locked && g.pin && g.mainHidden, '未出现 PIN 门禁 ' + JSON.stringify(g));
  await type('#pinIn', '2580'); await tap('#pinOk'); await sleep(900);
  const u = await evl(`({mainHidden:document.getElementById('gMain').hidden,tabs:[].slice.call(document.querySelectorAll('#gTabs .g-tab')).map(function(b){return b.textContent.trim()})})`);
  await shot('14-settings-main');
  must(!u.mainHidden, 'PIN 解锁失败');
  await click('数学', '#gTabs'); await sleep(600);
  const d = await evl(`({body:document.getElementById('gBody').textContent.replace(/\\s+/g,' ').trim().slice(0,120),boxes:document.querySelectorAll('#gBody input,#gBody .g-sw,#gBody .g-chip').length})`);
  await shot('15-settings-math');
  const diff = await evl(`({calc:Store.difficulty('chinese',null),fun:Store.difficulty('math','fun'),cfg:Store.calcCfg()})`);
  return `分组 ${u.tabs.join('/')}｜数学项 ${d.boxes} 个｜「${d.body.slice(0, 70)}」｜难度 ${JSON.stringify(diff)}｜配置 ${JSON.stringify(diff.cfg)}`;
});

await S('11 自定义题库导入与校验', async () => {
  await tap('#gTabs .g-tab:last-child'); await sleep(400);
  const has = await evl(`!!document.getElementById('impTa')`) ? true : await click('题库', '#gTabs');
  await sleep(400);
  const txt = '2|小猫咪最喜欢做什么？|睡觉|游泳|飞上天|开飞机|1|猫咪一天要睡十几个小时\n2|一年大约有多少个星期？|7个|30个|52个|120个|3|一年 365 天，约 52 个星期\n2|下面哪个是水果？|橡皮|梨子|铁锅|粉笔|2|梨子是可以吃的水果\n2|正确的刷牙习惯是？|每天早晚各一次|一周刷一次|只用清水|不用刷牙|1|早晚各刷一次，饭后漱口\n9|超纲的题应当被拒收|甲|乙|丙|丁|1|年级 9 不在 1-6 范围\n2|答案序号越界也应当被拒收|甲|乙|丙|丁|7|答案必须落在 1-4';
  await type('#impTa', txt);
  await tap('#impBtn'); await sleep(900);
  const n = await evl(`({msg:document.getElementById('impMsg').textContent.replace(/\\s+/g,' ').trim().slice(0,90),bank:Store.customBank().length})`);
  await shot('16-settings-import');
  must(n.bank > 0, '导入失败：' + n.msg);
  must(/拒收 2 行/.test(n.msg), '越界行未被拒收：' + n.msg);
  return `${n.msg.replace(/<br>/g, ' ')}｜入库 ${n.bank} 题`;
});

await S('12 自定义题进入出题池', async () => {
  await tap('#gBack'); await sleep(600);
  await tap('#hDoors .door[data-s="general"]'); await sleep(800);
  await tap('#mTrack .m-node:not(.lock)'); await sleep(700);
  await tap('#lvGo'); await sleep(1500);
  const qs = await evl(`(function(){var S=Battle.state();return S?{n:S.target,ty:S.qs.map(function(q){return q.ty}).slice(0,10)}:null})()`);
  await shot('17-general-custom');
  await click('🏠'); await sleep(800);
  return `综合之门 ${qs.n} 题，题型 ${qs.ty.join(',')}（含 custom=${qs.ty.indexOf('custom') >= 0}）`;
});

await S('13 专项练习：听/说/读/写 + 题型数量', async () => {
  await tap('#hDoors .door[data-s="chinese"]'); await sleep(800);
  await tap('#mSpec'); await sleep(900);
  const sp = await evl(`({dims:[].slice.call(document.querySelectorAll('[data-pick="sk"] .pf-gb')).map(function(b){return b.getAttribute('data-v')+b.textContent.trim()}),types:[].slice.call(document.querySelectorAll('#spTypes .pr-type')).map(function(b){return b.getAttribute('data-v')+':'+b.textContent.replace(/\\s+/g,'').trim()}),note:(document.getElementById('spNote')||{}).textContent||''})`);
  await shot('18-spec');
  must(sp.dims.length >= 4, '维度筛选 ' + sp.dims.length);
  await click('写', '[data-pick="sk"]'); await sleep(500);
  const after = await evl(`document.querySelectorAll('#spTypes .pr-type').length`);
  await click('古诗词', '#spTypes') || await tap('#spTypes .pr-type');
  await tap('#prGo'); await sleep(1300);
  const q = await evl(`(function(){var S=Battle.state();return S?S.qs[S.i].ty+'/'+S.qs[S.i].skill+'/'+S.qs.length:null})()`);
  await shot('19-spec-battle');
  await click('🏠'); await sleep(800);
  return `维度 ${sp.dims.join(' ')}｜全部题型 ${sp.types.length} 个，「写」维度 ${after} 个｜进入后首题 ${q}`;
});

await S('14 听说维度：无识别能力时自动跳过且不判错', async () => {
  const vs = await evl(`GateBridge.voiceStatus()`);
  const can = await evl(`({say:Voice.canSay(),read:Voice.canRead('zh'),level:Voice.level()})`);
  await click('🏠'); await sleep(500);
  await tap('#hDoors .door[data-s="chinese"]'); await sleep(900);
  await tap('#mTrack .m-node:not(.lock)'); await sleep(900);
  const cf = await evl(`(document.querySelector('.ov-card')||{}).textContent.replace(/\\s+/g,' ').trim()`);
  const warn = /语音识别不可用|麦克风被关闭/.test(cf);
  await tap('#lvGo'); await sleep(1400);
  const qs = await evl(`(function(){var S=Battle.state();return {types:S.qs.map(function(q){return q.ty}),voice:S.qs.filter(function(q){return q.k==='say'||q.k==='read'}).length,grade:Math.max.apply(null,S.qs.map(function(q){return q.g||0}))}})()`);
  await shot('20-voice-skip');
  const g = await evl(`Store.grade()`);
  must(qs.grade <= g, '出现超纲题：题目最高年级 ' + qs.grade + ' > 档案 ' + g);
  if (!can.say) { must(qs.voice === 0, '设备不支持却仍出听说题 ' + JSON.stringify(qs.types)); must(warn, '确认页未提示语音降级'); }
  if (can.say && process.argv.indexOf('--mic') >= 0) {
    await evl(`Battle.open({subj:'chinese',grade:Store.grade(),mode:'spec',pool:['cn_talk'],difficulty:'easy',count:2})`); await sleep(1300);
    const m0 = await evl(`({mist:Store.mistakeCount(),wrong:Battle.state().wrong})`);
    await tap('#bBody .b-mic'); await sleep(2500);
    const f1 = await evl(`({mist:Store.mistakeCount(),wrong:Battle.state().wrong,heard:(document.querySelector('.b-voice-heard')||{}).textContent.replace(/\\s+/g,' ').trim()})`);
    must(f1.mist === m0.mist && f1.wrong === m0.wrong, '识别失败被判成答错');
    await tap('#bBody .b-mic'); await sleep(2500);
    const f2 = await evl(`[].slice.call(document.querySelectorAll('#bBody .b-voice-alt,#bBody .b-go')).map(function(b){return b.textContent.replace(/\\s+/g,' ').trim()})`);
    await shot('21-voice-degrade');
    must(f2.length >= 2, '连续 2 次失败未给降级入口 ' + JSON.stringify(f2));
    return `真按麦克风：失败提示「${f1.heard.slice(0, 20)}」不计错，降级 ${f2.join(' / ')}`;
  }
  return `voiceStatus ${JSON.stringify(vs)}｜canSay=${can.say} 等级=${can.level}｜确认页降级提示=${warn}｜本关 ${qs.types.length} 题里听说题 ${qs.voice} 道，题目最高年级 ${qs.grade} ≤ 档案 ${g} ✅ 不超纲`;
});

await S('15 自由练习：不限时、答对仍攻击', async () => {
  await tap('#hDoors .door[data-s="math"]'); await sleep(800);
  const mods = await evl(`[].slice.call(document.querySelectorAll('#mMods .m-mod')).map(function(b){return b.textContent.replace(/\\s+/g,'').trim()})`);
  await tap('#mFree'); await sleep(900);
  const opts = await evl(`({n:document.querySelectorAll('.ov [data-pick] .pf-gb').length,go:!!document.getElementById('prGo')})`);
  await shot('23-free');
  await tap('#prGo'); await sleep(1400);
  const b = await evl(`({count:document.getElementById('bCount').textContent,mode:document.getElementById('bMode').textContent,target:Battle.state().target,ghost:Battle.state().mons[0].ghost,hp:Battle.state().hp})`);
  await answerRight(); await sleep(400);
  const c = await evl(`({hp:Battle.state().hp,right:Battle.state().right})`);
  await shot('24-free-battle');
  await click('🏠'); await sleep(900);
  return `数学模块 ${mods.join('/')}｜练习项 ${opts.n} 组｜目标 ${b.target} 题，靶怪 ghost=${b.ghost}，答对后血 ${b.hp}→${c.hp}`;
});

await S('16 存档与离线：本地写入 + 权限清单', async () => {
  const a = await evl(`({probe:Date.now(),ls:Object.keys(localStorage),bytes:(localStorage.getItem('answergate_quest_v5')||localStorage.getItem('answergate_quest_v1')||'').length})`);
  await evl(`(function(){var d=Store.all();d.__probe='v5-'+${a.probe};Store.save();return 1;})()`);
  const back = await evl(`(function(){return (JSON.parse(localStorage.getItem('answergate_quest_v5')||localStorage.getItem('answergate_quest_v1')||'{}')).__probe})()`);
  const s = await evl(`({lv:Object.keys(Store.all().data||{}).length,prof:Store.profiles().length,mist:Store.mistakeCount(),rec:Store.records().length,coins:Store.coins(),min:Store.minutes()})`);
  must(back === 'v5-' + a.probe, '存档写回失败：' + back);
  return `localStorage ${a.ls.join(',')}，${a.bytes} 字节｜档案 ${s.prof}，错题 ${s.mist}，记录 ${s.rec}，金币 ${s.coins}，娱乐时长 ${s.min}′`;
});
/* ---------- 17 麦克风权限被拒：听说题自动跳过 ---------- */
async function reconnect() {
  try { ws.close(); } catch (_) {}
  pend.clear(); await sleep(1500); await connect();
}
await S('17 拒绝麦克风权限 → 听说题自动跳过、其余不受影响', async () => {
  sh(['shell', 'pm', 'revoke', PKG, 'android.permission.RECORD_AUDIO']);
  sh(['shell', 'am', 'force-stop', PKG]); await sleep(1200);
  sh(['shell', 'am', 'start', '-n', PKG + '/.MainActivity']);
  await reconnect(); await sleep(2500);
  const v = await evl(`({st:GateBridge.voiceStatus(),say:Voice.canSay(),level:Voice.level(),on:(document.querySelector('.screen.on')||{}).id})`);
  must(v.st.perm !== 'granted', '撤销权限后仍 granted：' + JSON.stringify(v.st));
  must(v.say === false, '无权限却仍判定可口语作答');
  must(v.level !== 'full', 'Voice.level 未降级：' + v.level);
  await tap('#hDoors .door[data-s="chinese"]'); await sleep(1000);
  await tap('#mTrack .m-node:not(.lock)'); await sleep(1000);
  const cf = await evl(`(document.querySelector('.ov-card')||{}).textContent.replace(/\\s+/g,' ').trim()`);
  await shot('25-mic-denied-confirm');
  must(/语音识别不可用|麦克风被关闭/.test(cf), '确认页未提示听说题将跳过：' + cf.slice(0, 60));
  await tap('#lvGo'); await sleep(1600);
  const q = await evl(`(function(){var S=Battle.state();return S?{voice:S.qs.filter(function(x){return x.k==='say'||x.k==='read'}).length,n:S.target}:null})()`);
  must(q && q.voice === 0, '无麦克风仍出听说题：' + JSON.stringify(q));
  await playUntil(() => evl(`!!document.querySelector('#screen-battle .b-over')`), 12);
  const ok = await evl(`!!document.querySelector('.b-over-title')`);
  await click('🏠'); await sleep(700);
  sh(['shell', 'pm', 'grant', PKG, 'android.permission.RECORD_AUDIO']);
  return `voiceStatus ${JSON.stringify(v.st)}｜level=${v.level}｜本关 ${q.n} 题听说题 ${q.voice} 道｜仍能正常通关=${ok}`;
});

/* ---------- 18 杀进程重启：存档不丢 ---------- */
await S('18 杀进程重启后存档与进度完整', async () => {
  const a = await evl(`({coins:Store.coins(),clears:Store.clearsOf('chinese'),mist:Store.mistakeCount(),rec:Store.records().length,prof:Store.profiles().length,cur:(Store.profile()||{}).name,min:Store.minutes()})`);
  sh(['shell', 'am', 'force-stop', PKG]); await sleep(1200);
  sh(['shell', 'am', 'start', '-n', PKG + '/.MainActivity']);
  await reconnect(); await sleep(1800);
  const b = await evl(`({coins:Store.coins(),clears:Store.clearsOf('chinese'),mist:Store.mistakeCount(),rec:Store.records().length,prof:Store.profiles().length,cur:(Store.profile()||{}).name,min:Store.minutes(),on:(document.querySelector('.screen.on')||{}).id})`);
  await shot('26-after-kill');
  ['coins', 'clears', 'mist', 'rec', 'prof', 'cur', 'min'].forEach((k) => { if (a[k] !== b[k]) throw new Error(k + ' 丢失：' + a[k] + '→' + b[k]); });
  return `金币 ${b.coins}｜语文通关 ${b.clears}｜错题 ${b.mist}｜记录 ${b.rec}｜档案 ${b.prof}（${b.cur}）｜娱乐时长 ${b.min}′ 全部保留`;
});

/* ---------- 19 飞行模式全流程 ---------- */
await S('19 飞行模式下全流程可用', async () => {
  /* 普通 shell 无权发 AIRPLANE_MODE 广播，改用 svc 关 Wi-Fi / 蜂窝，效果等价（全离线） */
  try { sh(['shell', 'cmd', 'connectivity', 'airplane-mode', 'enable']); } catch (_) {}
  sh(['shell', 'svc', 'wifi', 'disable']); sh(['shell', 'svc', 'data', 'disable']);
  await sleep(2000);
  const net = sh(['shell', 'settings', 'get', 'global', 'airplane_mode_on']).trim() + '/' + sh(['shell', 'settings', 'get', 'global', 'wifi_on']).trim();
  const t0 = Date.now();
  await tap('#hDoors .door[data-s="english"]'); await sleep(1000);
  await tap('#mTrack .m-node:not(.lock)'); await sleep(1000);
  await tap('#lvGo'); await sleep(1600);
  const n = await playUntil(() => evl(`!!document.querySelector('#screen-battle .b-over')`), 26);
  const t1 = Date.now();
  const r = await evl(`({title:(document.querySelector('.b-over-title')||{}).textContent||'',voice:(function(){var S=Battle.state();return S?S.qs.filter(function(x){return x.k==='say'||x.k==='read'}).length:0})(),tts:GateBridge.voiceStatus()})`);
  await shot('27-airplane-clear');
  await click('🏠'); await sleep(700);
  sh(['shell', 'svc', 'wifi', 'enable']); sh(['shell', 'svc', 'data', 'enable']);
  try { sh(['shell', 'cmd', 'connectivity', 'airplane-mode', 'disable']); } catch (_) {}
  if (!/^1|0$/.test(net) && net.indexOf('0') < 0) throw new Error('网络状态未变更：' + net);
  must(n >= 0 && /通关|答对|全部答对/.test(r.title), '断网后未能通关：' + r.title);
  return `airplane=${net}｜本关听说题 ${r.voice} 道，TTS=${JSON.stringify(r.tts).slice(0, 70)}｜${n + 1} 步打完耗时 ${((t1 - t0) / 1000).toFixed(1)}s｜结算「${r.title}」`;
});

/* ---------- 20 性能 ---------- */
await S('20 性能：冷启动与出题耗时', async () => {
  sh(['shell', 'am', 'force-stop', PKG]); await sleep(1200);
  const w = sh(['shell', 'am', 'start', '-W', '-n', PKG + '/.MainActivity']);
  const ms = (w.match(/TotalTime:\s*(\d+)/) || [])[1];
  await reconnect(); await sleep(2000);
  const t = await evl(`(function(){var t0=performance.now();var ok=Battle.open({subj:'math',mod:'calc',grade:Store.grade(),mode:'free',count:12});var t1=performance.now();Battle.stop();return {open:+(t1-t0).toFixed(1),ok:!!ok};})()`);
  const per = await evl(`(function(){var t=[];for(var i=0;i<30;i++){var a=performance.now();CONTENT.questions({subj:'chinese',grade:Store.grade(),count:1,mode:'quest',level:5,caps:{canSay:true,canRead:true}});t.push(performance.now()-a);}t.sort(function(x,y){return x-y;});return {p50:+t[15].toFixed(2),max:+t[29].toFixed(2)};})()`);
  return `冷启动 ${ms} ms｜生成 12 道口算 ${t.open} ms｜语文抽 1 题 p50 ${per.p50} ms / max ${per.max} ms`;
});

/* ---------- v6 新增步骤（横屏 / 动画 / 存档双备份） ---------- */
await S('21 横屏视口与两栏战斗版式', async () => {
  await evl('(function(){App.go("home");return 1})()'); await sleep(700);
  const home = await evl('({w:innerWidth,h:innerHeight,on:(document.querySelector(".screen.on")||{}).id,app:Math.round(document.getElementById("app").getBoundingClientRect().height),screens:[].filter.call(document.querySelectorAll(".screen"),function(e){return e.classList.contains("on")}).length})');
  must(home.w > home.h, '视口仍是竖屏：' + home.w + '×' + home.h);
  must(home.on === 'screen-home' && home.screens === 1, '首页未独占屏幕：' + home.on + '/' + home.screens);
  must(Math.abs(home.app - home.h) < 4, '首页高度未铺满：' + home.app + ' vs ' + home.h);
  await evl('(function(){Battle.open({subj:"chinese",mode:"quest",level:1,grade:Store.grade()});return 1})()'); await evl('(function(){App.go("battle");return 1})()'); await sleep(1200);
  const j = await evl('({w:innerWidth,h:innerHeight,stage:Math.round(document.getElementById("bStage").getBoundingClientRect().width),q:Math.round(document.querySelector(".b-q").getBoundingClientRect().width),decor:document.querySelectorAll("#bDecor i").length,clouds:document.querySelectorAll(".b-sc-cloud").length,hero:!!document.querySelector("#bHero .b-hero-img, #bHero .b-hero-emoji"),ground:!!document.querySelector(".b-sc-ground"),mon:!!document.querySelector("#bMonIco"),timer:[].slice.call(document.querySelectorAll(".b-top,.b-q,#bBody")).filter(function(e){return /倒计时|剩余.*秒/.test(e.textContent||"")}).length})');
  await shot('30-battle-landscape');
  await evl('(function(){Battle.leave();return 1})()'); await sleep(500);
  must(Math.abs(j.stage - j.w * 0.41) < 100, '战斗屏未形成左右两栏：stage=' + j.stage + ' / w=' + j.w);
  must(j.q > 0 && j.q > j.stage, '题面栏过窄：' + j.q);
  must(j.decor >= 4 && j.clouds === 3, '场景层不足：decor=' + j.decor + ' clouds=' + j.clouds);
  must(j.hero && j.ground && j.mon, '主角/草地/怪物形象缺失');
  must(j.timer === 0, '战斗界面出现倒计时文案');
  return `横屏 ${j.w}×${j.h}｜舞台 ${j.stage}px + 题面 ${j.q}px｜云朵 ${j.clouds} 装饰 ${j.decor}｜主角+草地+怪物 ✓｜计时文案 ${j.timer}`;
});

await S('22 攻击演出：弹道→命中→击退→伤害飘字', async () => {
  await evl('(function(){App.go("home");return 1})()'); await sleep(500);
  await evl('(function(){Battle.open({subj:"chinese",mode:"quest",level:1,grade:Store.grade()});return 1})()');
  await evl('(function(){App.go("battle");return 1})()'); await sleep(1200);
  const before = await evl('Battle.state().hp');
  let right = await evl('(function(){var S=Battle.state(),q=S.qs[S.i];return q&&q.k==="c"?String(q.ans):""})()');
  for (let k = 0; k < 6 && right === ''; k++) { await evl('(function(){Battle.next();return 1})()'); await sleep(800); right = await evl('(function(){var S=Battle.state(),q=S.qs[S.i];return q&&q.k==="c"?String(q.ans):""})()'); }
  must(right !== '', '连续 7 题没有选择题，无法演攻击');
  await watchFx();
  for (let k = 0; k < 12; k++) {
    await evl(`(function(){var o=document.querySelectorAll('#bBody .b-opt');if(o[${right}])o[${right}].click();return 1})()`);
    await sleep(700);
    if ((await readFx()).shot > 0) break;
  }
  await sleep(500);
  const fx = await readFx();
  await shot('31-battle-attack');
  const after = await evl('Battle.state().hp');
  await evl('(function(){if(window.__fx)window.__fx=null;Battle.leave();return 1})()'); await sleep(500);
  must(fx.shot === 1 && fx.trail >= 3, `弹道/拖尾不足：shot=${fx.shot} trail=${fx.trail}`);
  must(fx.atk >= 1, '主角未做冲刺动作');
  must(fx.hit >= 1, '命中时怪物无 hit 受击类');
  must(fx.spark >= 8 || fx.boom >= 1, `命中无爆星：spark=${fx.spark} boom=${fx.boom}`);
  must(fx.flash >= 1, '命中白闪未触发');
  must(fx.pop.some((t) => t.indexOf('-1') >= 0), '无伤害飘字：' + JSON.stringify(fx.pop));
  must(after === before - 1, `血量未按答案变化：${before}→${after}`);
  return `冲刺 ${fx.atk}｜弹道 ${fx.shot} + 拖尾 ${fx.trail}｜爆星 ${fx.spark} 冲击圈 ${fx.boom} 白闪 ${fx.flash}｜飘字 ${fx.pop.join('/')}｜血 ${before}→${after}`;
});

await S('23 存档双备份：原生文件落盘 + 导出文本', async () => {
  await evl('(function(){App.go("home");return 1})()'); await sleep(400);
  const st = await evl('Store.backupStatus()');
  must(st.bridge, '原生备份桥未生效（bridge=false）');
  must(st.at > 0, '尚未写出备份：' + JSON.stringify(st));
  must((st.files || []).some((f) => f.exists && f.bytes > 100), '备份文件缺失或过小：' + JSON.stringify(st.files));
  const txt = await evl('(function(){var t=Store.exportText();return t.slice(0,8)+"|"+t.length})()');
  must(/^AGSAVE1:\|\d+$/.test(txt), '导出文本异常：' + txt);
  const bak = await evl('Store.backupNow ? typeof Store.backupNow : "missing"');
  must(bak === 'function', 'Store.backupNow 未暴露');
  // 家长区「数据」分组的备份区块可见可用
  await tap('#hHome .chip') || await evl('(function(){App.go("home");return 1})()'); await sleep(500);
  await tap('#btnSettings'); await sleep(900);
  if (await evl('!!document.getElementById("pinIn")')) { await type('#pinIn', '2580'); await tap('#pinOk'); await sleep(900); }
  await click('数据', '#gTabs'); await sleep(700);
  const ui = await evl('({info:(document.getElementById("bakInfo")||{}).textContent,btns:[].map.call(document.querySelectorAll("#gMain [id^=bak]"),function(b){return b.id}).join(","),ta:!!document.getElementById("bakTa")})');
  await shot('32-settings-backup');
  await evl('(function(){App.go("home");return 1})()'); await sleep(400);
  must(/上次备份|还没有备份/.test(ui.info || ''), '备份状态未显示：' + (ui.info || '').slice(0, 40));
  must(/bakNow/.test(ui.btns) && /bakRestore/.test(ui.btns) && /bakExport/.test(ui.btns) && /bakImport/.test(ui.btns), '备份按钮不全：' + ui.btns);
  must(ui.ta, '缺少存档文本输入框');
  return `备份时间 ${new Date(st.at).toLocaleTimeString('zh-CN')}｜${(st.files || []).map((f) => f.where + ' ' + (f.exists ? Math.round(f.bytes / 1024) + 'KB' : '无')).join(' + ')}｜导出文本 ${txt.split('|')[1]} 字符`;
});

await S('24 家长门：真点数字键盘解锁 + 弹框热区', async () => {
  await evl('(function(){App.go("home");return 1})()'); await sleep(400);
  await evl('(function(){Settings.relock&&Settings.relock();return 1})()');
  await tap('#btnSettings'); await sleep(1000);
  const geo = await evl(`(function(){
    var pad=[].slice.call(document.querySelectorAll('#pinPad .g-padb'));
    var bs=[].slice.call(document.querySelectorAll('#gLock .ov-btns .ov-b'));
    var small=[], sizes=[];
    pad.forEach(function(b){var r=b.getBoundingClientRect();sizes.push(Math.round(Math.min(r.width, r.height)));if(r.width<40||r.height<40)small.push(b.textContent);});
    bs.forEach(function(b){var r=b.getBoundingClientRect();sizes.push(Math.round(Math.min(r.width, r.height)));if(r.width<60||r.height<44)small.push((b.id||b.textContent)+':'+Math.round(r.width)+'x'+Math.round(r.height));});
    var c=document.querySelector('#gLock .g-pin'), rc=c?c.getBoundingClientRect():null;
    return {pad:pad.length, small:small, minH:Math.min.apply(null,sizes), card:rc?{t:Math.round(rc.top),b:Math.round(rc.bottom),w:Math.round(rc.width)}:null, vh:innerHeight, vw:innerWidth, ro:!!(document.getElementById('pinIn')&&document.getElementById('pinIn').readOnly)};
  })()`);
  await shot('33-parent-pin');
  must(geo.pad === 12, 'PIN 数字键盘键数不为 12：' + geo.pad);
  must(geo.ro, 'PIN 输入框未设为只读（横屏会弹系统键盘遮挡按钮）');
  must(!geo.small.length, '按钮热区过小：' + geo.small.join(' , '));
  must(geo.card && geo.card.t >= 0 && geo.card.b <= geo.vh + 1, 'PIN 卡超出横屏视口：' + JSON.stringify(geo.card) + ' vh=' + geo.vh);
  const tapKey = async (d) => { await evl(`(function(){var b=[].filter.call(document.querySelectorAll('#pinPad .g-padb'),function(x){return x.getAttribute('data-d')==='${d}'})[0];if(b)b.click();return !!b})()`); await sleep(140); };
  for (const d of ['1', '2', '3', '4']) await tapKey(d);
  await sleep(800);
  const bad = await evl(`({lock:!document.getElementById('gLock').hidden,val:(document.getElementById('pinIn')||{}).value||''})`);
  must(bad.lock === true, '错误密码 1234 竟然解锁了家长区');
  must(bad.val === '', '密码错误后未清空输入框');
  for (const d of ['2', '5', '8', '0']) await tapKey(d);
  await sleep(1100);
  const un = await evl(`({lock:document.getElementById('gLock').hidden,main:!document.getElementById('gMain').hidden,tab:(document.querySelector('#gTabs .g-tab.on')||{}).textContent||''})`);
  must(un.lock === true && un.main === true, '默认密码 2580 用数字键盘进不去设置：' + JSON.stringify(un));
  return `12 键｜最小热区 ≥${geo.minH}px｜卡高 ${geo.card.b - geo.card.t}/${geo.vh}｜错码拦截✓ 清空✓｜2580 解锁✓（分组 ${un.tab}）`;
});

await S('25 闯关动画主题：三套打怪演出生效', async () => {
  await click('玩法', '#gTabs'); await sleep(700);
  const chips = await evl(`[].map.call(document.querySelectorAll('#gBody [data-seg="theme"]'),function(b){return b.getAttribute('data-v')}).join(',')`);
  must(chips === 'classic,plant,ultra,robot', '主题选项不全：' + chips);
  const note = await evl(`(document.querySelector('.g-theme')||{}).textContent||''`);
  must(/主角/.test(note) && /弹道/.test(note), '主题说明未展示主角/弹道：' + note.slice(0, 40));
  const T = await evl('Battle.THEMES');
  const picked = async (k) => { await evl(`(function(){var b=[].filter.call(document.querySelectorAll('#gBody [data-seg="theme"]'),function(x){return x.getAttribute('data-v')==='${k}'})[0];if(b)b.click();return !!b})()`); await sleep(500); };
  const log = [];
  for (const k of ['plant', 'ultra', 'robot']) {
    await picked(k);
    must((await evl('Store.settings().theme')) === k, '主题 ' + k + ' 未写入存档');
    await shot('34-theme-' + k);
    await evl('(function(){App.go("home");Battle.stop&&Battle.stop();return 1})()'); await sleep(400);
    await evl('(function(){Battle.open({subj:"chinese",mode:"quest",level:1,grade:Store.grade()});return 1})()');
    await evl('(function(){App.go("battle");return 1})()'); await sleep(1300);
    const v = await evl(`({cls:document.getElementById('bStage').className,hero:(document.querySelector('.b-hero-emoji')||{}).textContent||'',mon:document.getElementById('bMonIco').textContent,mode:document.getElementById('bMode').textContent,decor:[].map.call(document.querySelectorAll('#bDecor i'),function(n){return n.textContent})})`);
    must(new RegExp('th-' + k).test(v.cls), '主题 ' + k + ' 舞台类名未生效：' + v.cls);
    must(v.hero === T[k].hero, '主题 ' + k + ' 主角未换：' + v.hero);
    must(T[k].mons.indexOf(v.mon.trim()) >= 0, '主题 ' + k + ' 敌人牌面未换：' + v.mon);
    must(v.mode.indexOf(T[k].n) >= 0, '主题 ' + k + ' HUD 未标注：' + v.mode);
    must(v.decor.some((d) => T[k].decor.indexOf(d) >= 0), '主题 ' + k + ' 场景装饰未换：' + v.decor.join(''));
    let right = await evl('(function(){var S=Battle.state(),q=S.qs[S.i];return q&&q.k==="c"?String(q.ans):""})()');
    for (let i = 0; i < 6 && right === ''; i++) { await evl('(function(){Battle.next();return 1})()'); await sleep(800); right = await evl('(function(){var S=Battle.state(),q=S.qs[S.i];return q&&q.k==="c"?String(q.ans):""})()'); }
    await watchFx();
    let shotTxt = '';
    for (let i = 0; i < 10; i++) {
      await evl(`(function(){var o=document.querySelectorAll('#bBody .b-opt');if(o[${right}])o[${right}].click();return 1})()`);
      await sleep(120);
      shotTxt = await evl(`[].map.call(document.querySelectorAll('.b-shot'),function(n){return n.textContent}).join('')`);
      if (shotTxt) break;
      if ((await readFx()).shot > 0) break;
    }
    await sleep(400);
    const fx = await readFx();
    if (shotTxt) must(T[k].shot.indexOf(Array.from(shotTxt)[0]) >= 0, '主题 ' + k + ' 弹道符号未换：' + shotTxt);
    else must(fx.shot >= 1, '主题 ' + k + ' 无弹道节点');
    await shot('35-battle-' + k);
    await evl('(function(){if(window.__fx)window.__fx=null;Battle.leave();return 1})()'); await sleep(600);
    log.push(`${T[k].chip}${T[k].n}：主角${v.hero} 敌人${v.mon.trim()} 弹道${shotTxt || '⭐'} 特效${fx.spark}/${fx.boom}`);
  }
  /* 主题要随存档持久化：杀进程重启后仍是所选主题 */
  await evl('(function(){App.go("home");Store.setSettings({theme:"robot"});return 1})()'); await sleep(500);
  sh(['shell', 'am', 'force-stop', PKG]); await sleep(1200);
  sh(['shell', 'am', 'start', '-n', PKG + '/.MainActivity']); await sleep(2600); await reconnect();
  const back = await evl('(function(){return Store.settings().theme})()');
  await evl('(function(){Store.setSettings({theme:"classic"});Store.backupNow&&Store.backupNow();return 1})()'); await sleep(400);
  must(back === 'robot', '重启后主题未保持：' + back);
  return log.join('｜') + `｜重启后主题=${back}`;
});

console.log('\n======== v6 模拟器/真机验收（FRD 口径） ========');
console.log(results.join('\n'));
const bad = results.filter((r) => r.startsWith('❌')).length;
console.log(`\n通过 ${results.length - bad} / ${results.length}${bad ? '，失败 ' + bad + ' 项 ⚠️' : '，全部通过 ✅'}`);
process.exit(bad ? 1 : 0);
