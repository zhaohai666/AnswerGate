/* cdp-eval.js —— 对已安装的包执行一段页面 JS 并打印结果（真机/模拟器通用）
   用法：node tools/cdp-eval.js "JSON.stringify(Store.records().length)"
        node tools/cdp-eval.js --serial emulator-5554 "Store.backupStatus().at"
   前提：应用在前台运行（release 包也已开 WebView 调试）
*/
import { execFileSync } from 'child_process';

const ADB = `${process.env.HOME}/Library/Android/sdk/platform-tools/adb`;
const PKG = 'com.answergate.quest';
const PORT = 9237;
const args = process.argv.slice(2);
let serial = '';
const gi = args.indexOf('--serial');
if (gi >= 0) { serial = args[gi + 1]; args.splice(gi, 2); }
const expr = args[0] || '1+1';
if (!serial) {
  const list = execFileSync(ADB, ['devices'], { encoding: 'utf8' }).split('\n').slice(1)
    .map((l) => l.split('\t')).filter((a) => a[1] === 'device').map((a) => a[0]);
  const real = list.filter((s) => !/^emulator-/.test(s));
  serial = real[0] || list[0] || '';
  if (!serial) { console.error('没有在线设备'); process.exit(2); }
}
const sh = (a) => execFileSync(ADB, ['-s', serial].concat(a), { encoding: 'utf8' }).trim();
const pid = sh(['shell', 'pidof', PKG]).split(/\s+/)[0];
if (!pid) { console.error('应用未运行（先 am start）'); process.exit(3); }
sh(['forward', `tcp:${PORT}`, `localabstract:webview_devtools_remote_${pid}`]);
const list = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json();
const page = list.filter((t) => t.type === 'page')[0];
const ws = new WebSocket(page.webSocketDebuggerUrl);
let mid = 0; const pend = new Map();
ws.onmessage = (e) => {
  let m; try { m = JSON.parse(e.data); } catch (_) { return; }
  if (m.id && pend.has(m.id)) { const p = pend.get(m.id); clearTimeout(p.t); pend.delete(m.id); m.error ? p.rej(new Error(JSON.stringify(m.error))) : p.res(m.result); }
};
const send = (method, params = {}, ms = 20000) => new Promise((res, rej) => {
  const id = ++mid; const t = setTimeout(() => { pend.delete(id); rej(new Error('CDP 超时 ' + method)); }, ms);
  pend.set(id, { res, rej, t }); ws.send(JSON.stringify({ id, method, params }));
});
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = () => rej(new Error('ws 失败')); });
await send('Runtime.enable');
const wrapped = 'JSON.stringify((function(){try{return (' + expr + ')}catch(e){return {__err:String(e&&e.message||e)}}})())';
const r = await send('Runtime.evaluate', { expression: wrapped, returnByValue: true });
console.log(r.result && r.result.value !== undefined ? JSON.parse(r.result.value) : r);
ws.close();
process.exit(0);
