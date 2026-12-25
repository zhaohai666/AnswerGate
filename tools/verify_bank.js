/* 自检脚本：在 Node 里加载题库与出题器，校验结构、答案自洽、选项唯一、题量足够
   用法：node tools/verify_bank.js */
import { createRequire } from 'module';
import path from 'path';
import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, '..', 'game', 'www', 'js');

/* ---- 最小 DOM / 环境桩 ---- */
const noop = () => {};
const fakeNode = () => ({
  style: {}, dataset: {}, classList: { add: noop, remove: noop, toggle: noop, contains: () => false },
  appendChild: noop, removeChild: noop, addEventListener: noop, querySelector: () => null,
  querySelectorAll: () => [], firstChild: null, childElementCount: 0, innerHTML: '', textContent: ''
});
global.window = global;
try { Object.defineProperty(global, 'navigator', { value: { userAgent: 'node-verify' }, configurable: true }); } catch (e) {}
global.localStorage = { _d: {}, getItem(k) { return this._d[k] || null; }, setItem(k, v) { this._d[k] = v; }, removeItem(k) { delete this._d[k]; } };
global.document = {
  createElement: fakeNode, querySelector: () => null, querySelectorAll: () => [],
  addEventListener: noop, removeEventListener: noop, body: fakeNode(), documentElement: fakeNode()
};
global.AudioContext = undefined;

['util.js', 'store.js', 'content.js', 'bank_chinese.js', 'bank_english.js', 'bank_science.js', 'mathgen.js']
  .forEach(f => require(path.join(root, f)));

const CONTENT = global.CONTENT, Store = global.Store, U = global.U;
const problems = [];
const stat = { total: 0, bySubject: {}, byType: {} };

function checkQuestion(q, where) {
  stat.total++;
  stat.byType[q.t] = (stat.byType[q.t] || 0) + 1;
  if (!q.q || !String(q.q).trim()) problems.push(`${where}: 题干为空`);
  if (q.t === 'c') {
    if (!Array.isArray(q.o) || q.o.length < 2) problems.push(`${where}: 选项少于 2 个`);
    if (typeof q.a !== 'number' || q.a < 0 || q.a >= q.o.length) problems.push(`${where}: 正确答案下标越界 ${q.a}/${q.o.length}`);
    const seen = new Set(q.o.map(s => String(s).trim()));
    if (seen.size !== q.o.length) problems.push(`${where}: 选项重复 -> ${q.o.join(' | ')}`);
    if (q.o.some(s => String(s).trim() === '')) problems.push(`${where}: 存在空选项`);
  } else if (q.t === 'i') {
    if (q.a === undefined || q.a === null || q.a === '') problems.push(`${where}: 缺少答案`);
    const m = String(q.q).match(/(\d+)\s*([+\-−×÷])\s*(\d+)\s*=/);
    if (m) {
      const x = +m[1], op = m[2], y = +m[3];
      const r = op === '+' ? x + y : (op === '-' || op === '−') ? x - y : op === '×' ? x * y : x / y;
      if (String(r) !== String(q.a)) problems.push(`${where}: 算式与答案不符 ${q.q} -> ${q.a}（应为 ${r}）`);
    }
    if (!/^[0-9.]+$/.test(String(q.a))) problems.push(`${where}: 答案不是纯数字，键盘无法输入 -> ${q.a}`);
  } else if (q.t === 'j') {
    if (typeof q.a !== 'boolean') problems.push(`${where}: 判断题答案必须是 true/false`);
  } else if (q.t === 'o') {
    if (!Array.isArray(q.a) || q.a.length < 2) problems.push(`${where}: 排序题词块太少`);
    if (q.w && q.w.join('') === q.a.join('')) problems.push(`${where}: 打乱后的词块顺序与答案一致，等于直接给出答案`);
  } else {
    problems.push(`${where}: 未知题型 ${q.t}`);
  }
  if (q.e && /undefined|NaN/.test(String(q.e))) problems.push(`${where}: 解析含 undefined/NaN`);
}

/* 1) 原始题库结构校验 */
['chinese', 'english', 'science'].forEach(sub => {
  const bank = global.BANK[sub];
  if (!bank) { problems.push(`${sub}: 题库缺失`); return; }
  Object.keys(bank).forEach(lv => {
    (bank[lv] || []).forEach((q, i) => checkQuestion(q, `${sub} L${lv}#${i + 1}`));
  });
});

/* 2) 每关实际出题数量与稳定性 */
const SUBS = ['chinese', 'english', 'math', 'science'];
SUBS.forEach(sub => {
  let n = 0;
  for (let lv = 1; lv <= 12; lv++) {
    const need = CONTENT.questionCount(sub, lv);
    const qs = CONTENT.questions(sub, lv, 0);
    if (qs.length < need) problems.push(`${sub} L${lv}: 只有 ${qs.length} 题，需要 ${need} 题`);
    qs.forEach((q, i) => checkQuestion(q, `${sub} 实际出卷 L${lv}#${i + 1}`));
    const again = CONTENT.questions(sub, lv, 0);
    if (JSON.stringify(qs) !== JSON.stringify(again)) problems.push(`${sub} L${lv}: 同参数出题不稳定`);
    if (sub !== 'math') n += (global.BANK[sub][lv] || []).length;
    stat.bySubject[sub] = (stat.bySubject[sub] || 0) + qs.length;
  }
  if (sub !== 'math') console.log(`  ${sub} 手工题量: ${n}`);
});

/* 3) 数学答案抽样复核：解析里的等式与答案一致 */
for (let lv = 1; lv <= 12; lv++) {
  CONTENT.questions('math', lv, 0).forEach(q => {
    if (q.t !== 'i') return;
    const m = String(q.e).match(/(\d+)\s*[+＋\-−]\s*(\d+)\s*＝\s*(\d+)/);
    if (m) {
      const a = +m[1], b = +m[2], r = +m[3];
      const ok = (a + b === r) || (a - b === r);
      if (!ok) problems.push(`math L${lv}: 解析等式不成立 ${q.e}`);
    }
  });
}

/* 4) 数学口算题重复率（同关 10 题内不应出现完全相同题干） */
for (let lv = 1; lv <= 12; lv++) {
  const pool = lv === 4 || lv === 8 || lv === 12 ? global.MathGen.pool([1, 2, 3]) : global.MathGen.level(lv);
  const s = new Set(pool.map(q => q.q));
  if (s.size !== pool.length) problems.push(`math L${lv}: 生成池存在重复题干`);
}

console.log('\n===== 校验结果 =====');
console.log('实际出题总数（48 关 × 每题）:', stat.total);
console.log('题型分布:', stat.byType);
if (problems.length) {
  console.log('\n发现问题 ' + problems.length + ' 条:');
  problems.slice(0, 40).forEach(p => console.log(' - ' + p));
  process.exit(1);
} else {
  console.log('\n✅ 全部通过：题干/选项/答案/算式自洽，48 关出题数量达标');
}
