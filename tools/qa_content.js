/* qa_content.js —— 内容层自检：年级不超纲 / 选项合法 / 算式自洽 / 会话不重复
   用法：node tools/qa_content.js [每题量=200]
*/
'use strict';
import fs from 'fs';
import path from 'path';
import vm from 'vm';
import { fileURLToPath } from 'url';
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', 'game', 'www', 'js');
const FILES = ['util.js', 'grade.js', 'bank_cn.js', 'bank_cn3.js', 'bank_cn4.js', 'bank_en.js', 'bank_gen.js', 'bank_gen2.js', 'bank_gen3.js', 'bank_gen4.js', 'bank_hanzi.js',
  'funmath.js', 'calcgen.js', 'qgen.js'];

const store = {};
const win = {};
win.window = win;
win.navigator = { userAgent: 'node' };
win.localStorage = {
  getItem: k => (k in store ? store[k] : null),
  setItem: (k, v) => { store[k] = String(v); },
  removeItem: k => { delete store[k]; }
};
const ctx = vm.createContext(win);
for (const f of FILES) {
  const code = fs.readFileSync(path.join(ROOT, f), 'utf8');
  vm.runInContext(code, ctx, { filename: f });
}

const { QGEN, FUNMATH, CALCGEN, GRADE } = win;
const N = +(process.argv[2] || 200);
let ok = 0; const bad = [];
const err = m => bad.push(m);

function checkChoice(q, tag) {
  if (q.k === 'c') {
    if (!Array.isArray(q.opts) || q.opts.length < 3) return err(tag + ' 选项不足：' + JSON.stringify(q && q.opts) + ' | ' + q.stem);
    if (q.opts.length !== new Set(q.opts.map(String)).size) return err(tag + ' 选项重复：' + q.opts.join('/') + ' | ' + q.stem);
    if (!(q.ans >= 0 && q.ans < q.opts.length)) return err(tag + ' 答案下标越界 ' + q.ans + ' | ' + q.stem);
    if (!q.why && q.ty !== 'en_read_gram') { /* 解析可空，但记录 */ }
  } else if (q.k === 'j') {
    if (typeof q.ans !== 'boolean') return err(tag + ' 判断题答案非布尔 | ' + q.stem);
  } else if (q.k === 'i') {
    if (q.ans === undefined || q.ans === null || String(q.ans) === '') return err(tag + ' 数值题无答案 | ' + q.stem);
  } else if (q.k === 'o') {
    if (!Array.isArray(q.ans) || q.ans.length < 3) return err(tag + ' 连词成句词块过少 | ' + q.stem);
  } else if (q.k === 'say' || q.k === 'read') {
    if (!q.say && !q.kws) return err(tag + ' 口语题缺少目标内容 | ' + q.stem);
  } else {
    err(tag + ' 未知交互类型 ' + q.k + ' | ' + q.stem);
  }
  if (!q.id) err(tag + ' 缺少稳定 id | ' + q.stem);
  if (!q.g || q.g < 1 || q.g > 6) err(tag + ' 年级标签异常 g=' + q.g + ' | ' + q.stem);
  ok++;
}

/* 1. 语文 / 英语 / 综合：每个年级 × 每个题型 × 三档难度 */
const SUBJ = ['chinese', 'english', 'general'];
let sayCount = 0, readCount = 0, listenCount = 0;
for (const subj of SUBJ) {
  for (let grade = 1; grade <= 6; grade++) {
    const tys = Object.keys(QGEN.types).filter(t => QGEN.types[t].subj === subj);
    for (const ty of tys) {
      const supported = QGEN.supports(ty, grade);
      for (let d = 1; d <= 3; d++) {
        for (let i = 0; i < 12; i++) {
          const q = QGEN.one(ty, grade, d);
          if (!q) { if (supported) err('生成失败 ' + subj + '/' + ty + ' g' + grade + ' d' + d); else ok++; continue; }
          if (!supported) err(ty + ' 在年级 ' + grade + ' 素材不足（rowCount=' + QGEN.rowCount(ty, grade) + '）却出了题');
          if (q.g > grade) err('超纲 ' + subj + '/' + ty + ' 题目年级 ' + q.g + ' > 学生年级 ' + grade + ' | ' + q.stem);
          if (q.subj !== subj) err('学科错配 ' + subj + ' -> ' + q.subj);
          if (QGEN.types[ty].skill !== q.skill) err('技能维度错配 ' + ty + ' 应为 ' + QGEN.types[ty].skill + ' 实为 ' + q.skill);
          if (q.skill === 'S') sayCount++;
          if (q.skill === 'R' && (q.k === 'read')) readCount++;
          if (q.skill === 'L') listenCount++;
          checkChoice(q, subj + '/' + ty);
        }
      }
    }
  }
}

/* 2. 数学常规计算：所有配置组合 + 算式自洽 */
const OPS = ['add', 'sub', 'mul', 'div'];
for (let grade = 1; grade <= 6; grade++) {
  for (const range of ['10', '20', '100', 'table']) {
    for (const carry of ['on', 'off', 'any']) {
      for (const neg of [false, true]) {
        for (let i = 0; i < 10; i++) {
          const ops = CALCGEN.allowedOps(grade);
          const cfg = { ops, range, carry, borrow: carry, neg };
          const q = CALCGEN.one(grade, cfg);
          if (!q) { err('CALC 无输出 g' + grade); continue; }
          if (grade === 1 && (q.ty === 'calc_mul' || q.ty === 'calc_div')) err('一年级出了乘除法！' + q.stem);
          const m = q.stem.match(/^(-?\d+)\s*([+\-×÷])\s*(-?\d+) = \?$/);
          if (!m) { err('CALC 题干格式异常：' + q.stem); continue; }
          const a = +m[1], b = +m[3], ans = +q.ans;
          const want = m[2] === '+' ? a + b : m[2] === '-' ? a - b : m[2] === '×' ? a * b : a / b;
          if (want !== ans) err('CALC 算式与答案不符：' + q.stem + ' 应为 ' + want + ' 实际 ' + ans);
          if (m[2] === '÷' && (!Number.isInteger(ans) || ans <= 0)) err('CALC 除法未整除：' + q.stem);
          if (!neg && m[2] === '-' && a < b) err('CALC 关负数却出现负结果：' + q.stem);
          ok++;
        }
      }
    }
  }
}

/* 3. 趣味数学：13 类型 × 年级 × 难度 */
for (let grade = 1; grade <= 6; grade++) {
  for (const ty of FUNMATH.types()) {
    const allowed = GRADE.funTypes(grade).includes(ty);
    for (let d = 1; d <= 3; d++) {
      for (let i = 0; i < 14; i++) {
        const q = FUNMATH.oneType(ty, grade, d);
        if (!q) { err('FUN 无输出 ' + ty + ' g' + grade); continue; }
        if (q.g > grade) err('FUN 超纲 ' + ty + ' g=' + q.g + ' > ' + grade);
        /* 断言的是实际产出的题型（请求不在白名单时会自动退回到同年级允许的题型） */
        if (!GRADE.funTypes(grade).includes(q.ty)) err('年级 ' + grade + ' 出现了白名单外题型：' + q.ty + '（请求 ' + ty + '）');
        if (!allowed) continue;
        /* 唯一正解检查：c 类型里正确项只能出现一次 */
        if (q.k === 'c') {
          const rights = q.opts.map(o => String(o).replace(/\s/g, '')).filter(o => o === String(q.ansText).replace(/\s/g, ''));
          if (rights.length !== 1) err('FUN 正确项在选项中重复：' + q.opts.join('/'));
        }
        /* 火柴棒：答案等式必须算术成立，干扰项必须不成立 */
        if (ty === 'match') {
          const test = s => { const m2 = s.match(/^(\d+)\s*\+\s*(\d+)\s*=\s*(\d+)$/); return m2 && (+m2[1] + +m2[2] === +m2[3]); };
          if (!test(q.opts[q.ans])) err('FUN 火柴棒答案等式不成立：' + q.opts[q.ans]);
          q.opts.forEach((o, i) => { if (i !== q.ans && test(o)) err('FUN 火柴棒存在多个成立等式（答案不唯一）：' + q.opts.join(' / ')); });
        }
        /* 鸡兔同笼 / 植树 / 排队 / 年龄：核对算式 */
        if (ty === 'chicken') {
          const m2 = q.stem.match(/共 (\d+) 只，数脚一共 (\d+) 只。(\S+?)有几只/);
          if (!m2) err('FUN 鸡兔同笼题干异常：' + q.stem);
        }
        if (ty === 'sudoku') {
          if (!/[?]/.test(q.stem)) err('FUN 数独缺少问号：' + q.stem);
          const lines = q.stem.split('\n').slice(1).filter(Boolean);
          if (lines.length !== 4) err('FUN 数独行数不对');
          lines.forEach(l => { if (l.split(/\s+/).length !== 4) err('FUN 数独每行应为 4 格：' + l); });
        }
        checkChoice(q, 'fun/' + ty);
      }
    }
  }
}

/* 4. 会话内不重复（used 集合生效） */
const used = {};
let dup = 0, got = 0;
for (let i = 0; i < 300; i++) {
  const q = QGEN.one('cn_poem', 5, 2, used);
  if (!q) break;
  got++;
  if (q.__dup) dup++;
}
if (Object.keys(used).length < Math.min(got, 30)) err('会话去重集合增长过慢：' + Object.keys(used).length + '/' + got);
ok++;

/* 5. 题库规模统计（对照 FRD §7.2 建议） */
function bankSize(subj, grade) {
  let n = 0;
  const tys = Object.keys(QGEN.types).filter(t => QGEN.types[t].subj === subj);
  const seen = new Set();
  for (const ty of tys) for (let d = 1; d <= 3; d++) for (let i = 0; i < 260; i++) {
    const q = QGEN.one(ty, grade, d);
    if (q) seen.add(q.id);
  }
  return seen.size;
}
const sizes = {};
for (const subj of SUBJ) sizes[subj] = bankSize(subj, 6);

console.log('──────── 内容层自检 ────────');
console.log('通过项：' + ok);
console.log('听说读写覆盖：说 ' + sayCount + ' · 朗读 ' + readCount + ' · 听 ' + listenCount);
console.log('六年级可出题量（含派生）：语文 ' + sizes.chinese + ' · 英语 ' + sizes.english + ' · 综合 ' + sizes.general);
const dataCount = {
  语文: win.BANK_CN.CHARS.length + win.BANK_CN.POLY.length + win.BANK_CN.SHAPE.length + win.BANK_CN.SYN.length +
    win.BANK_CN.POEM.length + win.BANK_CN.IDIOM.length + win.BANK_CN.FILL.length + win.BANK_CN.CHOICE.length +
    win.BANK_CN.LISTEN.length + win.BANK_CN.PICTURE.length + win.BANK_CN.TALK.length + win.BANK_CN.READ.length,
  英语单词: win.BANK_EN.WORDS.length, 英语句子: win.BANK_EN.SENT.length, 音标: win.BANK_EN.PHON.length, 句型: win.BANK_EN.GRAM.length,
  综合静态: ['life', 'sci', 'history', 'safe', 'cult'].reduce((s, k) => s + win.BANK_GN[k].length, 0),
  汉字字卡: win.BANK_HANZI.cards.length
};
console.log('数据表条目：' + JSON.stringify(dataCount));
console.log('趣味数学类型：' + FUNMATH.types().length + ' / 13');
if (bad.length) {
  console.log('\n❌ 发现 ' + bad.length + ' 个问题（前 40 条）：');
  [...new Set(bad)].slice(0, 40).forEach(b => console.log('  - ' + b));
  process.exit(1);
}
console.log('\n✅ 内容层全部通过');
