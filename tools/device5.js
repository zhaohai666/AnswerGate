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
  if (r.exceptionDetails) throw new Error('页面异常 ' + String((r.exceptionDetails.exception && r.exceptionDetails.exception.description) || JSON.stringify(r.exceptionDetails)).slice(0, 180) + ' @ ' + String(expr).replace(/\s+/g, ' ').slice(0, 80));
  if (typeof r.result.value !== 'string') throw new Error('表达式无返回 ' + JSON.stringify(r.result).slice(0, 80) + ' @ ' + String(expr).replace(/\s+/g, ' ').slice(0, 90));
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
    await answerRight(); await sleep(1600);
  }
  return -1;
}

const results = []; let no = 0;
const onlyArg = (() => { const i = process.argv.indexOf('--only'); return i > 0 ? process.argv[i + 1].split(',').map(Number) : null; })();
/* WebView 渲染进程可能被系统回收后自动重载，等全局脚本就绪再继续（真机低内存同样受益） */
async function appReady() {
  for (let i = 0; i < 20; i++) {
    try { if (await evl('typeof App!=="undefined"&&typeof Battle!=="undefined"&&!!document.body')) return true; } catch (_) {}
    await sleep(800);
  }
  throw new Error('页面 App 未就绪（重载超时）');
}
async function S(title, fn) {
  no++;
  if (onlyArg && !onlyArg.includes(no)) return;
  console.log('… ' + title);
  const run = async () => { try { return { note: await fn() }; } catch (e) { return { err: e }; } };
  let r = await run();
  if (r.err) {   /* 瞬态失败（页面重载/CDP 抖动）自动重试一次 */
    console.log('   ↻ 首次失败：' + r.err.message + '，等待页面就绪后重试');
    await sleep(2500);
    try { await appReady(); } catch (_) {}
    r = await run();
  }
  if (r.err) { results.push(`❌ ${title} ｜ ${r.err.message}`); console.log('   ❌ ' + r.err.message); }
  else { results.push(`✅ ${title}${r.note ? ' ｜ ' + r.note : ''}`); console.log('   ✅ ' + (r.note || 'ok')); }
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
  await evl(`(function(){var F={hit:0,pop:[],spark:0,boom:0,shot:0,trail:0,atk:0,flash:0,quake:0,coins:0,combo:0,taunt:0,die:0,popGap:-1};window.__fx=F;F.shotTxt='';
    function cls(el,cb){new MutationObserver(function(ms){ms.forEach(cb);}).observe(el,{attributes:true,attributeFilter:['class']});}
    var mon=document.getElementById('bMon'),fx=document.getElementById('bFx'),hero=document.getElementById('bHero'),fl=document.getElementById('bFlash'),st=document.getElementById('bStage');
    cls(mon,function(){if(mon.classList.contains('hit'))F.hit++;if(mon.classList.contains('taunt'))F.taunt++;if(mon.classList.contains('die'))F.die++;});
    cls(hero,function(){if(hero.className.indexOf('atk')>=0)F.atk++;});
    cls(fl,function(){if(fl.classList.contains('go'))F.flash++;});
    cls(st,function(){if(st.className.indexOf('quake')>=0||st.className.indexOf('hot')>=0)F.quake++;});
    new MutationObserver(function(ms){ms.forEach(function(m){[].slice.call(m.addedNodes).forEach(function(n){if(!n.classList)return;
      if(n.classList.contains('b-pop')){F.pop.push((n.textContent||'').replace(/\\s+/g,''));
        /* 锚点校验：飘字生成 90ms 后与怪物中心的水平偏差 */
        setTimeout(function(){var pr=n.getBoundingClientRect(),mc=document.getElementById('bMonIco');
          if(!pr.width||!mc)return;var mr=mc.getBoundingClientRect();
          F.popGap=Math.round(Math.abs((pr.left+pr.width/2)-(mr.left+mr.width/2)));},90);}
      if(n.classList.contains('b-spark'))F.spark++;if(n.classList.contains('b-boom'))F.boom++;
      if(n.classList.contains('b-shot')){F.shot++;if(n.textContent)F.shotTxt=n.textContent;}if(n.classList.contains('b-trail'))F.trail++;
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
    await answerRight(); await sleep(1600);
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
  await answerRight(); await sleep(1600);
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
  await evl('(function(){if(typeof Settings!=="undefined")Settings.relock();App.go("home");return 1})()'); await sleep(500);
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
  /* 上轮跑完存档里已有同题面：不先清库，4 行会被判「重复」拒收，越界拒收口径就变成 6 行 */
  await evl('(function(){Store.clearCustom&&Store.clearCustom();return 1})()'); await sleep(300);
  /* 单独跑（--only 11）时家长门可能未解锁，先自行进设置并解 PIN */
  await evl('(function(){App.go("home");return 1})()'); await sleep(400);
  await tap('#btnSettings'); await sleep(800);
  if (await evl('(function(){return !document.getElementById("gMain")||document.getElementById("gMain").hidden})()')) {
    await type('#pinIn', '2580'); await tap('#pinOk'); await sleep(900);
  }
  await tap('#gTabs .g-tab:last-child'); await sleep(400);
  const has = await evl(`!!document.getElementById('impTa')`) ? true : await click('题库', '#gTabs');
  await sleep(400);
  const txt = '2|小猫咪最喜欢做什么？|睡觉|游泳|飞上天|开飞机|1|猫咪一天要睡十几个小时\n2|一年大约有多少个星期？|7个|30个|52个|120个|3|一年 365 天，约 52 个星期\n2|下面哪个是水果？|橡皮|梨子|铁锅|粉笔|2|梨子是可以吃的水果\n2|正确的刷牙习惯是？|每天早晚各一次|一周刷一次|只用清水|不用刷牙|1|早晚各刷一次，饭后漱口\n9|超纲的题应当被拒收|甲|乙|丙|丁|1|年级 9 不在 1-6 范围\n2|答案序号越界也应当被拒收|甲|乙|丙|丁|7|答案必须落在 1-4';
  await type('#impTa', txt);
  await tap('#impBtn'); await sleep(600);   // 导入提示 1.2s 后会被自动重绘清空，需在此前读取
  const n = await evl(`({msg:document.getElementById('impMsg').textContent.replace(/\\s+/g,' ').trim().slice(0,90),bank:Store.customBank().length})`);
  await shot('16-settings-import');
  must(n.bank > 0, '导入失败：' + n.msg);
  must(/拒收 2 行/.test(n.msg), '越界行未被拒收：' + n.msg);
  const after = await evl(`({bank:Store.customBank().length,msgGone:document.getElementById('impMsg').textContent.length})`);
  must(after.bank >= n.bank, '导入后自建题量减少：' + JSON.stringify(after));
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
await S('21 横屏视口与半透明背景演出版式', async () => {
  await evl('(function(){App.go("home");return 1})()'); await sleep(700);
  const home = await evl('({w:innerWidth,h:innerHeight,on:(document.querySelector(".screen.on")||{}).id,app:Math.round(document.getElementById("app").getBoundingClientRect().height),screens:[].filter.call(document.querySelectorAll(".screen"),function(e){return e.classList.contains("on")}).length})');
  must(home.w > home.h, '视口仍是竖屏：' + home.w + '×' + home.h);
  must(home.on === 'screen-home' && home.screens === 1, '首页未独占屏幕：' + home.on + '/' + home.screens);
  must(Math.abs(home.app - home.h) < 4, '首页高度未铺满：' + home.app + ' vs ' + home.h);
  await evl('(function(){Battle.open({subj:"chinese",mode:"quest",level:1,grade:Store.grade()});return 1})()'); await evl('(function(){App.go("battle");return 1})()'); await sleep(2600); /* 等开场演出 + optPopIn 逐个入场播完再测版式 */
  const j = await evl(`(function(){
    var R=function(e){var r=e.getBoundingClientRect();return {l:Math.round(r.left),t:Math.round(r.top),r:Math.round(r.right),b:Math.round(r.bottom),w:Math.round(r.width),h:Math.round(r.height)}};
    var st=R(document.getElementById('bStage')), qe=document.querySelector('.b-q'), q=R(qe), cs=getComputedStyle(qe);
    var mono=document.getElementById('bMon'), mon=R(mono), her=R(document.getElementById('bHero')), fx=R(document.getElementById('bFx'));
    return {w:innerWidth,h:innerHeight,stage:st,q:q,mon:mon,hero:her,fxw:fx.w,
      bf:(cs.backdropFilter||cs.webkitBackdropFilter||'none'), qbg:cs.backgroundImage.slice(0,46), pos:cs.position,
      stem:(function(){var s=document.querySelector('#screen-battle .b-q .b-stem');if(!s)return null;var r=s.getBoundingClientRect(),c=getComputedStyle(s);
        return {w:Math.round(r.width),h:Math.round(r.height),t:Math.round(r.top),b:Math.round(r.bottom),cx:Math.round(r.left+r.width/2),bg:c.backgroundColor,br:c.borderRadius};})(),
      hill:!!document.querySelector('.b-sc-hill'), ground:!!document.querySelector('.b-sc-ground'),
      stageRadius:getComputedStyle(document.getElementById('bStage')).borderRadius,
      stageBg:getComputedStyle(document.getElementById('bStage')).backgroundImage.slice(0,70),
      bgVis:(function(){var b=document.getElementById('bg');var cs=getComputedStyle(b);return cs.display!=='none'&&cs.visibility!=='hidden'&&parseFloat(cs.opacity)>0})(),
      decorOp:getComputedStyle(document.querySelector('.b-sc-decor')).opacity,
      decor:document.querySelectorAll('#bDecor i').length, clouds:document.querySelectorAll('.b-sc-cloud').length,
      heroIco:!!document.querySelector('#bHero .b-hero-img, #bHero .b-hero-emoji, #bHero .b-hero-art svg'), monIco:!!document.querySelector('#bMonIco'),
      behind:(function(){var r=qe.getBoundingClientRect();
        return [].some.call(document.querySelectorAll('.b-sc-city,.b-sc-beam,.b-sc-hill,.b-sc-ground,.b-hero,.b-mon'),function(e){
          var b2=e.getBoundingClientRect();if(!b2.width)return false;
          return b2.left<r.right-4&&b2.right>r.left+4&&b2.top<r.bottom-4&&b2.bottom>r.top+4;});})(),
      stemFont:Math.round(parseFloat(getComputedStyle(document.getElementById('bStem')).fontSize)),
      optH:Math.round(document.querySelector('#bBody .b-opt')?document.querySelector('#bBody .b-opt').getBoundingClientRect().height:0),
      rows:(function(){var o=document.querySelectorAll('#bBody .b-opt');if(o.length<3)return -1;var ts={};[].forEach.call(o,function(e){ts[Math.round(e.getBoundingClientRect().top)]=1});return Object.keys(ts).length})(),
      timer:[].slice.call(document.querySelectorAll('.b-hud,.b-q,#bBody')).filter(function(e){return /倒计时|剩余.*秒/.test(e.textContent||'')}).length,
      zst:+(getComputedStyle(document.getElementById('bStage')).zIndex||0), zq:+cs.zIndex,
      zfx:+(getComputedStyle(document.getElementById('bFx')).zIndex||0),
      zhud:+(getComputedStyle(document.querySelector('.b-hud')).zIndex||0),
      hud:Math.round(document.querySelector('.b-hud').getBoundingClientRect().bottom),
      city:(function(){var c=document.querySelector('.b-sc-city');if(!c)return null;var r=c.getBoundingClientRect();
        return {t:Math.round(r.top),b:Math.round(r.bottom),w:Math.round(r.width)}})(),
      heroName:(function(){var n=document.querySelector('.b-hero-name');return n?getComputedStyle(n).display:'none'})()};
  })()`);
  await shot('30-battle-landscape');
  await evl('(function(){Battle.leave();return 1})()'); await sleep(500);
  must(j.stage.w === j.w && j.stage.h === j.h && j.stage.l === 0 && j.stage.t === 0,
    '舞台未整屏出血：' + j.stage.w + '×' + j.stage.h + ' 左上(' + j.stage.l + ',' + j.stage.t + ') / 视口 ' + j.w + '×' + j.h);
  must(j.stageRadius === '0px', '舞台仍是带圆角的小方框：' + j.stageRadius);
  /* V67 版式（视频复刻）：.b-q 是 inset:0 透明容器，题干是顶部白色大题板，不再有底部玻璃条 */
  must(j.bf === 'none' && j.qbg === 'none', '题面容器未透明化（V67 应 background:none + backdrop-filter:none）：bf=' + j.bf + ' bg=' + j.qbg);
  must(j.q.l === 0 && j.q.t === 0 && j.q.w === j.w && j.q.h === j.h, '题面容器不是 inset:0 全屏层：' + JSON.stringify(j.q));
  must(j.stem && j.stem.bg === 'rgb(255, 255, 255)', '题板不是白卡底：' + (j.stem && j.stem.bg));
  must(j.stem && j.stem.br !== '0px', '题板没有圆角：' + (j.stem && j.stem.br));
  must(j.stem && Math.abs(j.stem.cx - j.w / 2) <= 8, '题板未水平居中：中心 ' + (j.stem && j.stem.cx) + ' / ' + Math.round(j.w / 2));
  must(j.stem && j.stem.w <= j.w * 0.6, '题板过宽，挡住演出区：' + (j.stem && j.stem.w) + ' / ' + j.w);
  must(j.stem && j.stem.t <= j.h * 0.12, '题板未贴顶部：top=' + (j.stem && j.stem.t) + ' / ' + j.h);
  must(j.stem && j.stem.h <= j.h * 0.22, '题板过高，压缩演出区：高 ' + (j.stem && j.stem.h) + ' / ' + j.h);
  must(j.h - j.hud >= 150, 'HUD 以下演出带不足：HUD底 ' + j.hud + ' / 屏高 ' + j.h);
  must(j.pos === 'absolute', '题面不是浮在舞台上的绝对定位层：' + j.pos);
  must(j.mon.t >= j.hud - 2, '反派名牌/血条顶到 HUD 文字：mon.top=' + j.mon.t + ' HUD底=' + j.hud);
  must(j.hero.t >= j.hud - 2, '主角顶到 HUD：hero.top=' + j.hero.t + ' HUD底=' + j.hud);
  must(j.heroName === 'none', '横屏主角名牌应让位给 HUD，实际 display=' + j.heroName);
  /* 天际线是机甲主题专属场景；plant/ultra 用山丘+地面（V67 视频复刻的双悬崖土层），二者必居其一 */
  must(j.city ? (j.city.w >= j.w - 2 && j.city.t >= 0) : (j.hill || j.ground), '场景层缺失（天际线/山丘/地面均无）');
  must(j.behind === true, '题面后方没有可透出的动画元素（天际线/光柱/角色未穿到卡下）');
  must(j.hero.l >= 0 && j.hero.b <= j.h + 2 && j.hero.w > 40, '主角不在可见区：' + JSON.stringify(j.hero));
  must(j.fxw >= j.w - 2, '特效层未随舞台铺满：' + j.fxw);
  must(parseFloat(j.decorOp) <= 0.8, '场景装饰未压透明度：' + j.decorOp);
  must(/rgba\(/.test(j.stageBg), '舞台底色仍是实色渐变，全局背景透不出来：' + j.stageBg);
  must(j.bgVis === true, '全局背景层 #bg 不可见');
  must(j.decor >= 4 && j.clouds === 3, '场景层不足：decor=' + j.decor + ' clouds=' + j.clouds);
  must(j.heroIco && j.monIco, '主角/怪物形象缺失');
  must(j.stemFont >= 24 && j.optH >= 52, '题干或选项过小：stem=' + j.stemFont + ' opt=' + j.optH);
  must(j.rows === 1, '选项未排成 1×4 横排（会挤掉动画高度）：行数=' + j.rows);
  must(j.zq === 5 && j.zfx >= 7 && j.zhud >= 9 && j.zst === 1, 'z-index 栈不符合前后分层契约：' + [j.zst, j.zq, j.zfx, j.zhud].join('/'));
  must(j.timer === 0, '战斗界面出现倒计时文案');
  return `横屏 ${j.w}×${j.h}｜演出带 HUD底 ${j.hud} → 屏底 ${j.h}（${j.h - j.hud}px）｜场景 ${j.city ? ('天际线 ' + j.city.t + '~' + j.city.b) : (j.hill ? '山丘' : '') + (j.ground ? (j.hill ? '+' : '') + '地面' : '')}｜主角 ${j.hero.t}~${j.hero.b}｜反派 ${j.mon.t}~${j.mon.b}｜舞台整屏 ${j.stage.w}×${j.stage.h}（radius ${j.stageRadius}·#bg 可见）｜白卡题板 ${j.stem.w}×${j.stem.h}px 顶部居中（bg ${j.stem.bg}·radius ${j.stem.br}）｜题面容器 inset:0 透明（${j.bf}）｜后层穿卡可见 ${j.behind}｜z栈 舞台${j.zst}/题面${j.zq}/特效${j.zfx}/HUD${j.zhud}｜特效层 ${j.fxw}px｜装饰 ${j.decorOp}｜题干 ${j.stemFont}px 选项 ${j.optH}px×${j.rows} 行`;
});

await S('22 攻击演出：弹道→命中→击退→伤害飘字', async () => {
  await evl('(function(){App.go("home");return 1})()'); await sleep(500);
  await evl('(function(){Battle.open({subj:"chinese",mode:"quest",level:1,grade:Store.grade()});return 1})()');
  await evl('(function(){App.go("battle");return 1})()'); await sleep(1200);
  const before = await evl('Battle.state().hp');
  let right = await evl('(function(){var S=Battle.state(),q=S.qs[S.i];return q&&q.k==="c"?String(q.ans):""})()');
  for (let k = 0; k < 6 && right === ''; k++) { await tap('#bSkip'); await sleep(900); right = await evl('(function(){var S=Battle.state(),q=S.qs[S.i];return q&&q.k==="c"?String(q.ans):""})()'); }
  must(right !== '', '连续 7 题没有选择题，无法演攻击');
  await watchFx();
  for (let k = 0; k < 12; k++) {
    await evl(`(function(){var o=document.querySelectorAll('#bBody .b-opt');var ri=${right || -1};if(o[ri])o[ri].click();return 1})()`);
    await sleep(700);
    if ((await readFx()).shot > 0) break;
  }
  await sleep(500);
  const fx = await readFx();
  const anchor = await evl(`(function(){var h=document.getElementById('bHero'),m=document.getElementById('bMonIco'),p=document.querySelector('.b-pop');
    var rh=h.getBoundingClientRect(),rm=m.getBoundingClientRect();var rp=p?p.getBoundingClientRect():null;
    return {lx:h.style.getPropertyValue('--lunge-x'),ly:h.style.getPropertyValue('--lunge-y'),
      span:Math.round((rm.left+rm.width/2)-(rh.left+rh.width/2)),w:innerWidth,
      gap:rp?Math.round(Math.abs((rp.left+rp.width/2)-(rm.left+rm.width/2))):-1,pop:p?p.textContent:''}})()`);
  must(anchor.span > anchor.w * 0.45, `弹道未横穿全屏：主角到反派水平距离 ${anchor.span}px / 视口 ${anchor.w}px`);
  must(/^\d+px$/.test(anchor.lx || '') && /^-?\d+px$/.test(anchor.ly || ''), '主角冲刺距离未动态化：' + JSON.stringify(anchor));
  const gap = fx.popGap >= 0 ? fx.popGap : anchor.gap;
  must(gap >= 0, '未采到伤害飘字位置');
  must(gap <= 45, `飘字未锚定怪物受击点：水平偏差 ${gap}px`);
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
  return `冲刺 ${fx.atk}｜弹道 ${fx.shot} + 拖尾 ${fx.trail}｜横穿距离 ${anchor.span}px（占屏 ${Math.round(anchor.span / anchor.w * 100)}%）｜爆星 ${fx.spark} 冲击圈 ${fx.boom} 白闪 ${fx.flash}｜飘字 ${fx.pop.join('/')}（锚点偏差 ${gap}px）｜冲刺位移 ${anchor.lx}/${anchor.ly}｜血 ${before}→${after}`;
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
  /* 单独跑这一步时可能还在家长锁外，先自行解锁（--only 25 也要能验） */
  await evl('(function(){App.go("home");return 1})()'); await sleep(400);
  await tap('#btnSettings'); await sleep(900);
  if (await evl('(function(){return !document.getElementById("gLock").hidden})()')) { await type('#pinIn', '2580'); await tap('#pinOk'); await sleep(900); }
  await click('玩法', '#gTabs'); await sleep(700);
  const chips = await evl(`[].map.call(document.querySelectorAll('#gBody [data-seg="theme"]'),function(b){return b.getAttribute('data-v')}).join(',')`);
  must(chips === 'plant,ultra,robot', '主题选项不全（经典小狐应已下线）：' + chips);
  const note = await evl(`(document.querySelector('.g-theme')||{}).textContent||''`);
  must(/主角/.test(note) && /弹道/.test(note), '主题说明未展示主角/弹道：' + note.slice(0, 40));
  const T = await evl('Battle.THEMES');
  must(!T.classic, '经典主题未从主题表下线：' + Object.keys(T).join(','));
  must(T.plant && T.ultra && T.robot, '三套主题定义不全：' + Object.keys(T).join(','));
  const picked = async (k) => { await evl(`(function(){var b=[].filter.call(document.querySelectorAll('#gBody [data-seg="theme"]'),function(x){return x.getAttribute('data-v')==='${k}'})[0];if(b)b.click();return !!b})()`); await sleep(500); };
  const log = [];
  for (const k of ['plant', 'ultra', 'robot']) {
    await picked(k);
    must((await evl('Store.settings().theme')) === k, '主题 ' + k + ' 未写入存档');
    await shot('34-theme-' + k);
    await evl('(function(){App.go("home");Battle.stop&&Battle.stop();return 1})()'); await sleep(400);
    await evl('(function(){Battle.open({subj:"chinese",mode:"quest",level:1,grade:Store.grade()});return 1})()');
    await evl('(function(){App.go("battle");return 1})()'); await sleep(2600); /* 等开场演出与入场动画播完 */
    const v = await evl(`({cls:document.getElementById('bStage').className,hero:(document.querySelector('.b-hero-emoji')||{}).textContent||'',
      heroSvg:(document.querySelector('#bHero .b-hero-art svg.mc')||{className:{baseVal:''}}).className.baseVal,
      heroNameTxt:(document.querySelector('#bHero .b-hero-name')||{}).textContent||'',
      monSvg:(document.querySelector('#bMonIco svg.mc')||{className:{baseVal:''}}).className.baseVal,
      monMecha:document.getElementById('bMon').classList.contains('mecha'),
      city:!!document.querySelector('#bStage .b-sc-city svg.mc-city'),beams:document.querySelectorAll('#bStage .b-sc-beam').length,
      heroName:(function(){var n=document.querySelector('.b-hero-name');return n?getComputedStyle(n).display:'none'})(),
      monTop:Math.round(document.getElementById('bMon').getBoundingClientRect().top),
      band:(function(){var hd=document.querySelector('.b-hud').getBoundingClientRect();return Math.round(innerHeight-hd.bottom)})(),
      heroVisible:(function(){var h=document.getElementById('bHero').getBoundingClientRect();return h.width>0&&h.top>=0&&h.bottom<=innerHeight+2})(),
      monVisible:(function(){var m=document.getElementById('bMon').getBoundingClientRect();return m.width>0&&m.top>=0&&m.bottom<=innerHeight+2})(),
      mon:document.getElementById('bMonIco').textContent,mode:document.getElementById('bMode').textContent,decor:[].map.call(document.querySelectorAll('#bDecor i'),function(n){return n.textContent})})`);
    must(new RegExp('th-' + k).test(v.cls), '主题 ' + k + ' 舞台类名未生效：' + v.cls);
    if (T[k].heroArt) {
      must(/^mc mc-(truck|scout)$/.test(v.heroSvg) && T[k].heroArt.indexOf(v.heroSvg.replace('mc mc-','')) >= 0, '主题 ' + k + ' 主角不是具名矢量机甲：' + v.heroSvg);
      must(/[\u4e00-\u9fa5]{2,}/.test(v.heroNameTxt) && !/undefined/.test(v.heroNameTxt), '主题 ' + k + ' 主角名牌异常：' + v.heroNameTxt);
      must(v.monMecha && /^mc mc-(jet|drone|tyrant)$/.test(v.monSvg), '主题 ' + k + ' 反派不是矢量机甲：' + v.monSvg);
      must(v.heroName === 'none' && v.monTop >= 42, '主题 ' + k + ' 名牌与顶栏冲突：heroName=' + v.heroName + ' monTop=' + v.monTop);
      must(v.city === true && v.beams === 3, '主题 ' + k + ' 城市天际线/能量光柱缺失：city=' + v.city + ' beams=' + v.beams);
      must(v.band >= 120 && v.heroVisible && v.monVisible, '主题 ' + k + ' 动画可视区不足：band=' + v.band + 'px hero=' + v.heroVisible + ' mon=' + v.monVisible);
    } else {
      must(v.hero === T[k].hero, '主题 ' + k + ' 主角未换：' + v.hero);
      must((T[k].mons || []).indexOf(v.mon.trim()) >= 0 || (T[k].levelIcos || []).indexOf(v.mon.trim()) >= 0,
        '主题 ' + k + ' 敌人牌面未换：' + v.mon);
      must(!v.monMecha && !v.city, '主题 ' + k + ' 不应出现机甲层');
    }
    must(v.mode.indexOf(T[k].n) >= 0, '主题 ' + k + ' HUD 未标注：' + v.mode);
    must(v.decor.some((d) => T[k].decor.indexOf(d) >= 0), '主题 ' + k + ' 场景装饰未换：' + v.decor.join(''));
    let right = await evl('(function(){var S=Battle.state(),q=S.qs[S.i];return q&&q.k==="c"?String(q.ans):""})()');
    for (let i = 0; i < 6 && right === ''; i++) { await tap('#bSkip'); await sleep(900); right = await evl('(function(){var S=Battle.state(),q=S.qs[S.i];return q&&q.k==="c"?String(q.ans):""})()'); }
    await watchFx();
    let shotTxt = '';
    for (let i = 0; i < 10; i++) {
      await evl(`(function(){var o=document.querySelectorAll('#bBody .b-opt');var ri=${right || -1};if(o[ri])o[ri].click();return 1})()`);
      await sleep(120);
      shotTxt = await evl(`(window.__fx&&window.__fx.shotTxt)||''`);
      if (shotTxt) break;
      if ((await readFx()).shot > 0) break;
    }
    await sleep(400);
    const fx = await readFx();
    if (shotTxt) must(T[k].shot.indexOf(Array.from(shotTxt)[0]) >= 0, '主题 ' + k + ' 弹道符号未换：' + shotTxt);
    else must(fx.shot >= 1, '主题 ' + k + ' 无弹道节点');
    await shot('35-battle-' + k);
    await evl('(function(){if(window.__fx)window.__fx=null;Battle.leave();return 1})()'); await sleep(600);
    log.push(`${T[k].chip}${T[k].n}：主角${v.hero} 敌人${v.mon.trim()} 弹道${shotTxt || '未捕获'} 特效${fx.spark}/${fx.boom}`);
  }
  /* 主题要随存档持久化：杀进程重启后仍是所选主题 */
  await evl('(function(){App.go("home");Store.setSettings({theme:"robot"});return 1})()'); await sleep(500);
  sh(['shell', 'am', 'force-stop', PKG]); await sleep(1200);
  sh(['shell', 'am', 'start', '-n', PKG + '/.MainActivity']); await sleep(2600); await reconnect();
  const back = await evl('(function(){return Store.settings().theme})()');
  await evl('(function(){App.go("home");Store.setSettings({theme:"plant"});Store.backupNow&&Store.backupNow();return 1})()'); await sleep(400);
  must(back === 'robot', '重启后主题未保持：' + back);
  /* 老存档兼容：把 theme 写成已下线的 classic，重启后应自动迁移到 plant 而不是崩。
     前置：force-stop 后再删原生双备份（internal+external）——若在运行中删，防抖落盘会立即重建，
     备份恢复会把 classic 改写覆盖，测不到迁移路径 */
  await evl('(function(){var d=JSON.parse(localStorage.getItem("answergate_quest_v5"));Object.keys(d.profiles).forEach(function(k){d.profiles[k].settings=d.profiles[k].settings||{};d.profiles[k].settings.theme="classic"});localStorage.setItem("answergate_quest_v5",JSON.stringify(d));try{Store.setSettings({theme:"classic"})}catch(e){}return 1})()');
  await sleep(2200); /* WebView 的 localStorage 是 leveldb 异步落盘，立即 force-stop 会丢写 → 重启读回旧值 robot */
  sh(['shell', 'am', 'force-stop', PKG]); await sleep(1200);
  sh(['shell', 'run-as', PKG, 'rm', '-f', 'files/save_internal.json']);
  sh(['shell', 'rm', '-f', '/sdcard/Android/data/' + PKG + '/files/answergate_save.json']);
  const leftFiles = sh(['shell', 'run-as', PKG, 'ls', 'files/']).trim();
  if (leftFiles.indexOf('save_internal') >= 0) console.log('   ⚠ force-stop 后 internal 备份仍在：' + leftFiles);
  sh(['shell', 'am', 'start', '-n', PKG + '/.MainActivity']); await sleep(2600); await reconnect();
  const mig = await evl('Store.settings().theme');
  const lsNow = await evl('(function(){try{var d=JSON.parse(localStorage.getItem("answergate_quest_v5"));return d.profiles[d.cur].settings.theme+" cur="+d.cur}catch(e){return String(e&&e.message||e)}})()');
  must(mig === 'plant', '老存档 classic 主题未迁移到 plant：' + mig + '｜localStorage.theme=' + lsNow);
  await evl('(function(){Store.backupNow&&Store.backupNow();return 1})()'); await sleep(300);
  return log.join('｜') + `｜重启后主题=${back}｜老档 classic→${mig}`;
});
/* ---------- 26. 各题型控件不溢出（半透明浮层改版后必须重测） ---------- */
await S('26 一屏可用：四学科各题型的控件都在屏内且热区≥40px', async () => {
  const bad = [], seen = {};
  const measure = async (tag) => {
    const m = await evl(`(function(){
      var Sx=Battle.state();if(!Sx)return {none:1};
      var q=Sx.qs[Sx.i];
      var ns=[].slice.call(document.querySelectorAll('#bBody button,#bBody .b-opt,#bTools button,.b-judge button,.b-over button')).filter(function(n){return !(n.classList&&(n.classList.contains('b-opt-say')||n.classList.contains('b-tool')));});
      var H=innerHeight,W=innerWidth,out=[];
      ns.forEach(function(n){var r=n.getBoundingClientRect();if(!r.width)return;
        if(r.bottom>H-2||r.top<0||r.right>W-2||r.left<0)out.push(((n.textContent||'').trim().slice(0,5))+'@'+Math.round(r.top)+'-'+Math.round(r.bottom));});
      var hs=ns.map(function(n){return Math.round(n.getBoundingClientRect().height)}).filter(function(v){return v>0});
      return {k:q&&q.k?q.k:'?',n:ns.length,out:out,minH:hs.length?Math.min.apply(null,hs):0};
    })()`);
    if (m.none) return null;
    if (m.k !== '?') seen[m.k] = (seen[m.k] || 0) + 1;
    if (m.n === 0) bad.push(`${tag} 没有可点控件`);
    if (m.out.length) bad.push(`${tag}/${m.k} 控件溢出：${m.out.slice(0, 3).join(' ')}`);
    if (m.minH && m.minH < 40) bad.push(`${tag}/${m.k} 最小热区 ${m.minH}px < 40`);
    return m;
  };
  /* 判断题 j 只在英语 grade≥3 出题（o 在 grade≤2）：把当前孩子临时切到 grade 4 才能在实测里凑齐
     c/i/o/j 四种题型，测完恢复原年级。Battle.open 的 grade 参数不控出题（state.grade 只作记录） */
  const gOrig = await evl('Store.grade()');
  await evl('(function(){var pid=Store.profileId();Store.editProfile(pid,{grade:4});return Store.grade()})()');
  for (const subj of ['chinese', 'math', 'english', 'general']) {
    await evl('(function(){App.go("home");Battle.leave();return 1})()'); await sleep(400);
    await evl(`(function(){Battle.open({subj:"${subj}",mode:"quest",level:2,grade:Store.grade(),count:${subj === 'english' ? 14 : 9}});return 1})()`);
    await evl('(function(){App.go("battle");return 1})()'); await sleep(2600); /* 等 optPopIn 入场播完，避免动画瞬态误判溢出/热区 */
    for (let i = 0; i < (subj === 'english' ? 12 : 9); i++) {
      const m = await measure(subj);
      if (!m) break;
      if (i === 0) await shot('36-q-' + subj);
      if (i === 0 && (m.k === 'c' || m.k === 'j')) {   /* 首题验一次答错解析面板 */
        await evl(`(function(){var o=document.querySelectorAll('#bBody .b-opt');var Sx=Battle.state(),q=Sx.qs[Sx.i];var right=Number(q.ans);
          for(var t=0;t<o.length;t++){if(t!==right)o[t].click();}return o.length})()`); await sleep(700);
        const w = await evl(`(function(){var ns=[].slice.call(document.querySelectorAll('.b-judge button,#bBody button'));var H=innerHeight,out=[];
          ns.forEach(function(n){var r=n.getBoundingClientRect();if(r.width&&r.bottom>H-2)out.push(((n.textContent||'').trim().slice(0,5))+'@'+Math.round(r.bottom))});
          var jd=document.querySelector('.b-judge');
          return {out:out,txt:jd?jd.textContent.replace(/\s+/g,' ').slice(0,30):''}})()`);
        if (w.out.length) bad.push(`${subj}/${m.k} 答错解析溢出：${w.out.slice(0, 3).join(' ')}`);
        if (/undefined|null/.test(w.txt)) bad.push(`${subj}/${m.k} 解析出现 undefined：${w.txt}`);
        await shot('37-wrong-' + subj);
        await sleep(1500);
      }
      const prev = await evl('(function(){return Battle.state()?Battle.state().i:-1})()');
      if (prev < 0) break;
      await tap('#bSkip'); await sleep(650);
      let now = prev, tries = 0;
      while (now === prev && tries++ < 4) { await sleep(600); now = await evl('(function(){return Battle.state()?Battle.state().i:-1})()'); }
      if (now < 0 || now === prev) break;
    }
    await evl('(function(){App.go("home");Battle.leave();return 1})()'); await sleep(300);
  }
  must(!bad.length, '控件溢出/过小/文案异常：\n    ' + bad.slice(0, 8).join('\n    '));
  /* 数字键盘整块校验：0-9 + × 共 11 个键全在屏内，键盘底 ≤ 视口底 - 2，卡片未裁切 */
  await evl('(function(){App.go("home");Battle.leave();return 1})()'); await sleep(400);
  await evl('(function(){Battle.open({subj:"math",mode:"quest",level:2,grade:Store.grade()});return 1})()');
  await evl('(function(){App.go("battle");return 1})()'); await sleep(1200);
  let num = null;
  for (let k = 0; k < 7 && !num; k++) {
    num = await evl(`(function(){var Sx=Battle.state();if(!Sx)return null;var q=Sx.qs[Sx.i];if(!q||q.k!=='i')return null;
      var qe=document.getElementById('bQ'), keys=[].slice.call(document.querySelectorAll('#bBody .b-key'));
      var qr=qe.getBoundingClientRect(), H=innerHeight, W=innerWidth;
      var outside=keys.filter(function(b){var r=b.getBoundingClientRect();return !r.width||r.bottom>H-2||r.top<0||r.right>W-2||r.left<0});
      var hs=keys.map(function(b){return Math.round(b.getBoundingClientRect().height)});
      var pad=document.querySelector('#bBody .b-num-pad'), view=document.querySelector('#bBody .b-num-view');
      return {keys:keys.length, out:outside.length, minH:hs.length?Math.min.apply(null,hs):0, H:H,
        cardH:Math.round(qr.height), cardB:Math.round(qr.bottom), padB:pad?Math.round(pad.getBoundingClientRect().bottom):0,
        padT:pad?Math.round(pad.getBoundingClientRect().top):0, viewW:view?Math.round(view.getBoundingClientRect().width):0,
        band:Math.round((H-document.querySelector('.b-hud').getBoundingClientRect().bottom)), numCls:qe.classList.contains('num-q')};})()`);
    if (!num) { await tap('#bSkip'); await sleep(850); }
  }
  must(num, '连续 8 题没有口算/填空题，无法校验数字键盘');
  must(num.numCls, '数字键盘题型未给卡片加 num-q 类');
  must(num.keys === 11, '数字键盘键数不对（应为 0-9 + × 共 11 键）：' + num.keys);
  must(num.out === 0, '数字键盘有 ' + num.out + ' 个键在屏幕外');
  must(num.padB <= num.H - 2 && num.cardB <= num.H, '数字键盘底部被裁切：pad底 ' + num.padB + ' 卡底 ' + num.cardB + ' / 屏高 ' + num.H);
  must(num.minH >= 40, '数字键盘键高不足：' + num.minH + 'px');
  await shot('36-num-keypad');
  await evl('(function(){App.go("home");Battle.leave();return 1})()'); await sleep(300);
  const kinds = Object.keys(seen).sort();
  /* battle 出题按孩子年级随机抽题：c(选择)/i(键盘输入)/o(排序) 可稳定实测；
     j(判断) 版式与 c 同构（同为 .b-opt），已在 qa_ui5 无头层验证，此处不依赖随机抽中 */
  must(kinds.length >= 3 && kinds.indexOf('c') >= 0 && kinds.indexOf('i') >= 0,
    `题型覆盖不足（仅 ${kinds.join('/')}），需 c/i/o 至少 3 种`);
  await evl(`(function(){Store.editProfile(Store.profileId(),{grade:${gOrig}});return Store.grade()})()`);
  return `四学科遍历 ${Object.values(seen).reduce((a, b) => a + b, 0)} 题·题型 ${kinds.map((k) => k + '×' + seen[k]).join(' ')}｜控件全在屏内·热区≥40px·答错解析无 undefined｜数字键盘 ${num.keys} 键全在屏内（键高 ${num.minH}px·键盘底 ${num.padB}·卡底 ${num.cardB}·屏高 ${num.H}px·演出带 ${num.band}px）`;
});

/* 一加15 极矮横屏（792×363）：数字键盘 13 键必须全在屏内，不得被 100dvh 偏差或 overflow:hidden 裁掉 */
await S('26b 一加15 792×363 极矮横屏数字键盘', async () => {
  await send('Emulation.setDeviceMetricsOverride', { width: 792, height: 363, deviceScaleFactor: 3, mobile: true });
  await sleep(800);
  await evl('(function(){Battle.open({subj:"math",mode:"quest",level:1,grade:1,mod:"calc",count:8});App.go("battle");return 1})()');
  await sleep(1200);
  let k = null;
  for (let t = 0; t < 8 && !k; t++) {
    k = await evl(`(function(){var Sx=Battle.state();if(!Sx)return null;var q=Sx.qs[Sx.i];if(!q||q.k!=='i')return null;
      var keys=[].slice.call(document.querySelectorAll('#bBody .b-key')), qe=document.getElementById('bQ');
      var H=innerHeight, W=innerWidth, rs=keys.map(function(b){return b.getBoundingClientRect()});
      var out=rs.filter(function(r){return !r.width||r.bottom>H-2||r.top<0||r.right>W-2||r.left<0});
      return {keys:keys.length,out:out.length,minH:Math.round(Math.min.apply(null,rs.map(function(r){return r.height}))),
        maxB:Math.round(Math.max.apply(null,rs.map(function(r){return r.bottom}))),
        cardB:Math.round(qe.getBoundingClientRect().bottom),H:H,W:W,stageH:Math.round(document.getElementById('stage').getBoundingClientRect().height)};})()`);
    if (!k) { await tap('#bSkip'); await sleep(850); }
  }
  must(k, '连续 8 题没有口算/填空题，无法校验一加15 键盘');
  must(k.keys === 11, '一加15 数字键盘键数不对（应为 0-9 + × 共 11 键）：' + k.keys);
  must(k.out === 0, '一加15 数字键盘有 ' + k.out + ' 个键在屏幕外');
  must(k.stageH <= k.H + 2, '一加15 #stage 超出可视视口：' + k.stageH + ' / ' + k.H);
  must(k.cardB <= k.H, '一加15 题面卡底部被裁：' + k.cardB + ' / ' + k.H);
  must(k.maxB <= k.H - 2, '一加15 数字键盘键底被裁：键底 ' + k.maxB + ' / ' + k.H);
  must(k.minH >= 38, '一加15 数字键盘键高不足：' + k.minH + 'px');
  await shot('37-oneplus15-num-keypad');
  await evl('(function(){App.go("home");Battle.leave();return 1})()'); await sleep(300);
  return `${k.W}×${k.H}｜11 键全在屏内｜键高 ${k.minH}px·键底 ${k.maxB}·卡底 ${k.cardB}·#stage ${k.stageH}`;
});

await S('27 平板 1280×800 版式：浮层比例与控件可见性', async () => {
  const real0 = await evl('innerWidth + "x" + innerHeight');   /* 设备原生视口（平板 1280×800 / 手机 802×393） */
  await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 2, mobile: true });
  await sleep(1000);
  await evl('(function(){App.go("home");return 1})()'); await sleep(400);
  await evl('(function(){Battle.open({subj:"chinese",mode:"quest",level:1,grade:Store.grade()});App.go("battle");return 1})()'); await sleep(1300);
  const t = await evl(`(function(){
    var R=function(e){var r=e.getBoundingClientRect();return {l:Math.round(r.left),t:Math.round(r.top),r:Math.round(r.right),b:Math.round(r.bottom),w:Math.round(r.width),h:Math.round(r.height)}};
    var st=R(document.getElementById('bStage')), qe=document.querySelector('.b-q'), q=R(qe);
    var mon=R(document.getElementById('bMon')), her=R(document.getElementById('bHero')), fx=R(document.getElementById('bFx'));
    var opts=[].slice.call(document.querySelectorAll('#bBody .b-opt'));
    var rows={};opts.forEach(function(o){rows[Math.round(o.getBoundingClientRect().top)]=1});
    var out=[];[].slice.call(document.querySelectorAll('#bBody button')).forEach(function(b){var r=b.getBoundingClientRect();
      if(r.width&&(r.bottom>innerHeight-2||r.right>innerWidth-2||r.top<0||r.left<0))out.push((b.textContent||'').trim().slice(0,5));});
    return {vp:[innerWidth,innerHeight],st:st,q:q,mon:mon,her:her,fxw:fx.w,ratio:+(q.w/innerWidth).toFixed(3),
      stem:(function(){var s=document.querySelector('#screen-battle .b-q .b-stem');if(!s)return null;var r=s.getBoundingClientRect();return {w:Math.round(r.width),h:Math.round(r.height),t:Math.round(r.top),cx:Math.round(r.left+r.width/2)};})(),
      rows:Object.keys(rows).length,optH:opts.length?Math.round(opts[0].getBoundingClientRect().height):0,
      bf:(getComputedStyle(qe).backdropFilter||getComputedStyle(qe).webkitBackdropFilter||'none'),out:out};
  })()`);
  await shot('38-battle-tablet');
  await evl('(function(){Battle.leave();return 1})()'); await sleep(400);
  /* 极矮横屏：一加15 竖屏 1272×2772 / density 3.5 ≈ 792×363 CSS 横屏，验数字键盘与选项整块可见 */
  await send('Emulation.setDeviceMetricsOverride', { width: 792, height: 363, deviceScaleFactor: 3.5, mobile: true });
  await sleep(1000);
  await evl('(function(){App.go("home");Battle.leave();return 1})()'); await sleep(400);
  await evl('(function(){Battle.open({subj:"math",mode:"quest",level:2,grade:Store.grade()});return 1})()');
  await evl('(function(){App.go("battle");return 1})()'); await sleep(1300);
  let sh = null;
  for (let k = 0; k < 7 && !sh; k++) {
    sh = await evl(`(function(){var Sx=Battle.state();if(!Sx)return null;var q=Sx.qs[Sx.i];if(!q||q.k!=='i')return null;
      var keys=[].slice.call(document.querySelectorAll('#bBody .b-key')), H=innerHeight, W=innerWidth;
      var qr=document.getElementById('bQ').getBoundingClientRect();
      var out=keys.filter(function(b){var r=b.getBoundingClientRect();return !r.width||r.bottom>H-2||r.top<0||r.right>W-2||r.left<0});
      var hs=keys.map(function(b){return Math.round(b.getBoundingClientRect().height)});
      return {vp:W+'x'+H, n:keys.length, out:out.length, minH:hs.length?Math.min.apply(null,hs):0,
        cardT:Math.round(qr.top), cardB:Math.round(qr.bottom), padB:Math.round(document.querySelector('.b-num-pad').getBoundingClientRect().bottom),
        band:Math.round(H-document.querySelector('.b-hud').getBoundingClientRect().bottom)};})()`);
    if (!sh) { await tap('#bSkip'); await sleep(900); }
  }
  await shot('38b-battle-short-792x363');
  await evl('(function(){App.go("home");Battle.leave();return 1})()'); await sleep(400);
  await send('Emulation.clearDeviceMetricsOverride', {}); await sleep(900);
  const back = await evl('innerWidth + "x" + innerHeight');
  must(sh && sh.vp === '792x363', '极矮屏 792×363 未模拟成功：' + JSON.stringify(sh));
  must(sh.out === 0, '一加15 口径 792×363 下数字键盘有 ' + sh.out + ' 个键在屏外');
  must(sh.padB <= 361 && sh.cardB <= 363, '一加15 口径下数字键盘底部被裁：pad底 ' + sh.padB + ' 卡底 ' + sh.cardB + ' / 363');
  must(sh.cardB - sh.padB <= 12, '一加15 口径下键盘底部无留白：' + (sh.cardB - sh.padB) + 'px');
  must(sh.minH >= 38, '一加15 口径下键高不足：' + sh.minH + 'px');
  must(sh.band >= 90, '一加15 口径下动画带被压没：' + sh.band + 'px');
  must(t.vp[0] === 1280 && t.vp[1] === 800, '视口模拟未生效：' + JSON.stringify(t.vp));
  must(t.st.w === 1280 && t.st.h === 800 && t.st.l === 0 && t.st.t === 0, '平板上舞台未整屏出血：' + JSON.stringify(t.st));
  /* V67 口径：题面容器 inset:0 全屏透明，真正的题板是顶部白卡 .b-stem */
  must(t.q.w === 1280 && t.q.h === 800 && t.q.l === 0 && t.q.t === 0, '平板题面容器不是 inset:0 全屏：' + JSON.stringify(t.q));
  must(t.stem && t.stem.w <= 1280 * 0.6, '平板白卡题板过宽：' + (t.stem && t.stem.w));
  must(t.stem && t.stem.h <= 800 * 0.25, '平板白卡题板过高：' + (t.stem && t.stem.h));
  must(t.stem && Math.abs(t.stem.cx - 640) <= 10, '平板白卡题板未居中：中心 ' + (t.stem && t.stem.cx));
  must(t.stem && t.stem.t <= 120, '平板白卡题板未贴顶：top=' + (t.stem && t.stem.t));
  must(t.her.t >= 0 && t.her.b <= 802 && t.mon.t >= 0 && t.mon.b <= 802, '平板上主角/反派不在视口内：hero=' + JSON.stringify(t.her) + ' mon=' + JSON.stringify(t.mon));
  must(t.fxw === 1280, '平板特效层未铺满：' + t.fxw);
  must(t.out.length === 0, '平板上有控件溢出：' + t.out.join(','));
  must(t.optH >= 54, '平板选项过小：' + t.optH);
  must(back === real0, '解除模拟后视口未复原：' + back + ' / 原生 ' + real0);
  return `1280×800｜舞台 ${t.st.w}×${t.st.h}｜题面容器 inset:0 全屏透明（${t.bf}）｜白卡题板 ${t.stem.w}×${t.stem.h}px 顶部居中（动画带 44→800px）｜主角底 ${t.her.b} / 反派底 ${t.mon.b}｜特效层 ${t.fxw}px｜选项 ${t.optH}px×${t.rows} 行｜溢出控件 ${t.out.length}｜极矮屏792×363数字键盘 ${sh.n}键全在屏内（键 ${sh.minH}px·键盘底 ${sh.padB}·留白 ${sh.cardB - sh.padB}·演出带 ${sh.band}px）｜复原 ${back}`;
});

await S('28 机甲矢量演出：五态动画 + 天际线 + 帧率', async () => {
  await evl('(function(){App.go("home");return 1})()'); await sleep(400);
  await evl('(function(){Store.setSettings({theme:"robot"});return 1})()'); await sleep(300);
  await evl('(function(){Battle.open({subj:"chinese",mode:"quest",level:1,grade:Store.grade()});return 1})()');
  await evl('(function(){App.go("battle");return 1})()'); await sleep(1400);
  const idle = await evl(`(function(){
    var h=document.querySelector('#bHero .b-hero-art svg.mc'), m=document.querySelector('#bMonIco svg.mc');
    var ch=document.querySelector('#bHero .mc-core'), db=document.querySelector('#bMonIco .mc-debris');
    var rh=h?h.getBoundingClientRect():{width:0,height:0}, rm=m?m.getBoundingClientRect():{width:0,height:0};
    return {hAnim:h?getComputedStyle(h).animationName:'',mAnim:m?getComputedStyle(m).animationName:'',
      core:ch?getComputedStyle(ch).animationName:'',debrisOp:db?getComputedStyle(db).opacity:'none',
      hw:Math.round(rh.width),hh:Math.round(rh.height),mw:Math.round(rm.width),mh:Math.round(rm.height),
      eyes:document.querySelectorAll('#bMonIco [data-p="eye"]').length,parts:document.querySelectorAll('#bMonIco .mc-debris > *').length,
      cityW:Math.round((document.querySelector('.b-sc-city')||{getBoundingClientRect:function(){return{width:0}}}).getBoundingClientRect().width),
      cityH:Math.round((document.querySelector('.b-sc-city')||{getBoundingClientRect:function(){return{height:0}}}).getBoundingClientRect().height),
      beams:[].map.call(document.querySelectorAll('.b-sc-beam'),function(b){return Math.round(b.getBoundingClientRect().width)}),
      hAnim2:h?getComputedStyle(h).animationName:''}})()`);
  must(/mcIdle/.test(idle.hAnim) && /mcIdle/.test(idle.mAnim), '待机态动画未生效：hero=' + idle.hAnim + ' mon=' + idle.mAnim);
  must(/mcPulse/.test(idle.core), '能量核脉冲未生效：' + idle.core);
  must(idle.debrisOp === '0', '待机时击破零件不应可见：opacity=' + idle.debrisOp);
  /* mcIdle 待机动画自带缩放相位，单次采样会量到缩至最小的帧：连采 10 次取最大 */
  for (let t = 0; t < 10 && !(idle.hw >= 80 && idle.hh >= 100 && idle.mw >= 80 && idle.mh >= 60); t++) {
    idle = Object.assign(idle, await evl(`(function(){
      var h=document.querySelector('#bHero .b-hero-art svg.mc'), m=document.querySelector('#bMonIco svg.mc');
      var rh=h?h.getBoundingClientRect():{width:0,height:0}, rm=m?m.getBoundingClientRect():{width:0,height:0};
      return {hw:Math.round(rh.width),hh:Math.round(rh.height),mw:Math.round(rm.width),mh:Math.round(rm.height)}})()`));
    await sleep(320);
  }
  must(idle.hw >= 80 && idle.hh >= 100, '主角机甲尺寸过小：' + idle.hw + '×' + idle.hh);
  must(idle.mw >= 80 && idle.mh >= 60, '反派机甲尺寸过小：' + idle.mw + '×' + idle.mh);
  must(idle.eyes === 1 && idle.parts === 5, '机甲部件结构不全：eyes=' + idle.eyes + ' parts=' + idle.parts);
  must(idle.cityW >= 800 && idle.cityH > 60, '天际线未铺满舞台：' + idle.cityW + '×' + idle.cityH);
  must(idle.beams.length === 3 && idle.beams.every((w) => w > 40), '能量光柱异常：' + idle.beams.join(','));
  await shot('39-mecha-idle');
  /* 帧率：连续答对期间采样 rAF */
  await evl('(function(){window.__fps=0;window.__t0=performance.now();(function L(){window.__fps++;requestAnimationFrame(L)})();return 1})()');
  let right = await evl('(function(){var S=Battle.state(),q=S.qs[S.i];return q&&q.k==="c"?String(q.ans):""})()');
  for (let k = 0; k < 8 && right === ''; k++) { await tap('#bSkip'); await sleep(900); right = await evl('(function(){var S=Battle.state(),q=S.qs[S.i];return q&&q.k==="c"?String(q.ans):""})()'); }
  must(right !== '', '找不到选择题，无法演机甲五态');
  /* 冲刺/变形态 */
  const atk = await evl(`(function(){var h=document.getElementById('bHero'),m=document.getElementById('bMon');
    h.classList.add('atk');m.classList.add('hit');
    var a=getComputedStyle(document.querySelector('#bHero .b-hero-art svg.mc')).animationName;
    var b=getComputedStyle(document.querySelector('#bMonIco svg.mc')).animationName;
    var c=getComputedStyle(document.querySelector('#bHero .mc-core')).animationName;
    h.classList.remove('atk');m.classList.remove('hit');return {hero:a,mon:b,core:c}})()`);
  must(/mcForm/.test(atk.hero), '冲刺/变形态未接管主角动画：' + atk.hero);
  must(/mcCoreRush|mcPulse/.test(atk.core), '冲刺时能量核未加强：' + atk.core);
  must(/mcHit/.test(atk.mon), '受击态未接管反派动画：' + atk.mon);
  /* 举盾挑衅（答错不结束） */
  await evl(`(function(){var o=document.querySelectorAll('#bBody .b-opt');var S=Battle.state(),q=S.qs[S.i];var r=Number(q.ans);
    for(var t=0;t<o.length;t++){if(t!==r)o[t].click();}return 1})()`);
  let tn = { cls: '' };
  for (let t = 0; t < 8; t++) {
    await sleep(90);
    tn = await evl(`(function(){var m=document.getElementById('bMon');
      var sd=document.querySelector('.b-shield');
      return {cls:m.className,anim:getComputedStyle(document.querySelector('#bMonIco svg.mc')).animationName,run:Battle.running(),shield:sd?getComputedStyle(sd).opacity:'none'}})()`);
    if (/taunt/.test(tn.cls)) break;
  }
  must(/taunt/.test(tn.cls), '答错未触发反派举盾：' + tn.cls + ' 盾透明度 ' + tn.shield);
  must(tn.run === true, '答错后游戏意外结束');
  /* 击破态：全题型真答对（c/j 点正确项，i 键盘逐位输入，o 按序点词）直到血量归零。
     quest 模式 hp=剩余题量，打满目标题量会直接跳通关结算、看不到 die 演出——必须切自由练习（hp=怪血） */
  await evl('(function(){Battle.leave();Battle.open({subj:"chinese",mode:"free",level:1,grade:Store.grade()});App.go("battle");return 1})()'); await sleep(2600);
  let boom = { die: false };
  for (let k = 0; k < 30 && !boom.die; k++) {
    const how = await evl(`(function(){
      var S=Battle.state();if(!S)return 'end';var q=S.qs[S.i];if(!q)return 'end';
      function ck(el){if(el)el.click()}
      if(q.k==='c'||q.k==='j'){var o=[].slice.call(document.querySelectorAll('#bBody .b-opt'));
        if(q.k==='j'){var want=q.ans?'✓ 对':'✗ 错';ck(o.filter(function(x){return x.textContent.trim()===want})[0]||o[0])}
        else ck(o[Number(q.ans)]);
        return 'opt'}
      if(q.k==='i'){var keys=[].slice.call(document.querySelectorAll('#bBody .b-key'));
        String(q.ans).split('').forEach(function(ch){ck(keys.filter(function(b){return b.textContent.trim()===ch})[0])});
        ck(document.querySelector('#bBody .b-key-go'));return 'pad'}
      if(q.k==='o'){var pool=[].slice.call(document.querySelectorAll('.b-order-pool .b-chip'));
        (q.ans||[]).forEach(function(word){ck(pool.filter(function(b){return b.textContent===word})[0])});return 'order'}
      return 'skip'})()`);
    if (how === 'end') break;
    if (how === 'skip') { await tap('#bSkip'); await sleep(850); continue; }
    for (let t = 0; t < 16; t++) {
      await sleep(130);
      boom = await evl(`(function(){var m=document.getElementById('bMon');if(!m.classList.contains('die'))return {die:false};
        var db=document.querySelector('#bMonIco .mc-debris');var cs=getComputedStyle(document.querySelector('#bMonIco svg.mc'));
        var p=db?db.querySelector('*'):null;
        return {die:true,op:db?getComputedStyle(db).opacity:'none',brk:cs.animationName,fly:p?getComputedStyle(p).animationName:''}})()`);
      /* die 类出现的瞬间 svg 动画可能还是上一帧（mcTaunt 残留），要采到 mcBreak 才算击破演出完整 */
      if (boom.die && /mcBreak/.test(boom.brk || '')) break;
    }
  }
  const fps = await evl('Math.round(window.__fps*1000/(performance.now()-window.__t0))');
  must(boom.die, '连续答对 30 次仍未击破反派（击破态无法验证）');
  must(parseFloat(boom.op) > 0, '击破时零件未炸开：opacity=' + boom.op);
  must(/mcBreak/.test(boom.brk), '击破时机体未解体：' + boom.brk);
  must(/mcFly/.test(boom.fly), '零件飞散动画未启动：' + boom.fly);
  await shot('40-mecha-boom');
  must(fps >= 20, '全屏磨砂 + 机甲动画下帧率过低：' + fps + 'fps');
  await evl('(function(){Battle.leave();App.go("home");return 1})()'); await sleep(400);
  return `主角 ${idle.hw}×${idle.hh}｜反派 ${idle.mw}×${idle.mh}｜部件 目镜${idle.eyes} 零件${idle.parts}｜天际线 ${idle.cityW}×${idle.cityH}｜光柱 ${idle.beams.join('/')}px｜五态 mcIdle→mcForm(${atk.hero})→mcHit(${atk.mon})→mcTaunt→mcBreak+${boom.fly}｜零件炸开 opacity ${boom.op}｜帧率 ${fps}fps`;
});

console.log('\n======== v6 模拟器/真机验收（FRD 口径） ========');
console.log(results.join('\n'));
const bad = results.filter((r) => r.startsWith('❌')).length;
console.log(`\n通过 ${results.length - bad} / ${results.length}${bad ? '，失败 ' + bad + ' 项 ⚠️' : '，全部通过 ✅'}`);
process.exit(bad ? 1 : 0);
