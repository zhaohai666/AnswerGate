/* qgen.js —— 题型派生引擎
   把 bank_cn / bank_en / bank_gen 的紧凑数据表派生成统一题面；一次只生成 1 题，
   按「年级 + 难度 + 题型 + 技能维度」筛选，会话内用 used 集合避免重复（FRD §7.3）。

   题面统一字段：
     id  subj  mod  ty  skill(L/S/R/W)  g  d  k(c|j|i|o|say|read)
     stem opts ans ansText hint why  aud al pic svg say kws
*/
(function (global) {
  'use strict';

  var R = function (a, b) { return a + Math.floor(Math.random() * (b - a + 1)); };
  var pick = function (a) { return a[Math.floor(Math.random() * a.length)]; };
  function shuf(a) { return global.U ? U.shuffle(a) : a.slice(); }

  /* 题型注册表：专项练习按 subj / skill / ty 三级筛选 */
  var TYPES = {
    /* 语文（15 类） */
    cn_py_base:     { n: '拼音基础·声母韵母', subj: 'chinese', skill: 'R' },
    cn_pinyin:      { n: '汉字注音', subj: 'chinese', skill: 'R' },
    cn_write:       { n: '看拼音写汉字', subj: 'chinese', skill: 'W' },
    cn_char:        { n: '听音辨字·听写词语', subj: 'chinese', skill: 'L' },
    cn_text:        { n: '听短文回答问题', subj: 'chinese', skill: 'L' },
    cn_picture:     { n: '看图说话·课文复述', subj: 'chinese', skill: 'S' },
    cn_talk:        { n: '口语交际', subj: 'chinese', skill: 'S' },
    cn_read:        { n: '字词古诗朗读', subj: 'chinese', skill: 'R' },
    cn_poly:        { n: '多音字', subj: 'chinese', skill: 'R' },
    cn_shape:       { n: '形近字辨析', subj: 'chinese', skill: 'R' },
    cn_syn:         { n: '近反义词', subj: 'chinese', skill: 'W' },
    cn_poem:        { n: '古诗词填空', subj: 'chinese', skill: 'W' },
    cn_idiom:       { n: '成语填空', subj: 'chinese', skill: 'W' },
    cn_fill:        { n: '词语填空·量词', subj: 'chinese', skill: 'W' },
    cn_wrong:       { n: '病句与标点判断', subj: 'chinese', skill: 'W' },
    /* 英语（12 类） */
    en_letter:      { n: '字母基础·认读配对', subj: 'english', skill: 'R' },
    en_listen_word: { n: '听音选词·听音选图', subj: 'english', skill: 'L' },
    en_listen_sent: { n: '听句选义·听对话选答语', subj: 'english', skill: 'L' },
    en_say_word:    { n: '单词跟读', subj: 'english', skill: 'S' },
    en_say_sent:    { n: '句子跟读·情景口语', subj: 'english', skill: 'S' },
    en_read_pic:    { n: '单词认读·看图识词', subj: 'english', skill: 'R' },
    en_read_ipa:    { n: '音标认读', subj: 'english', skill: 'R' },
    en_read_gram:   { n: '基础句型判断', subj: 'english', skill: 'R' },
    en_read_phon:   { n: '自然拼读入门', subj: 'english', skill: 'R' },
    en_write_spell: { n: '字母拼写', subj: 'english', skill: 'W' },
    en_write_trans: { n: '单词英译汉·汉译英', subj: 'english', skill: 'W' },
    en_write_order: { n: '连词成句', subj: 'english', skill: 'W' },
    /* 综合（5 类常识 + 3 类汉字识字，参考「汉语字典 / 偏旁部首 / 启蒙字卡」） */
    gn_life:        { n: '生活常识', subj: 'general', skill: 'R' },
    gn_sci:         { n: '科学知识', subj: 'general', skill: 'R' },
    gn_history:     { n: '历史小知识', subj: 'general', skill: 'R' },
    gn_safe:        { n: '安全知识', subj: 'general', skill: 'R' },
    gn_cult:        { n: '传统文化', subj: 'general', skill: 'R' },
    gn_hanzi:       { n: '汉语字典·看字拼拼音', subj: 'general', skill: 'R' },
    gn_radical:     { n: '偏旁部首·汉字结构', subj: 'general', skill: 'R' },
    gn_word:        { n: '组词识字·字卡例句', subj: 'general', skill: 'R' }
  };

  var TAIL = {
    right: ['你真棒！', '答对啦！', '就是这样！', '攻击成功！'],
    soft: ['差一点点，看看正确答案～', '没关系，记住它下次就会了。', '再想想这个空怎么填～', '一起看看正确答案吧。']
  };

  function mk(o) {
    o.hint = o.hint || pick(TAIL.soft);
    /* 选择题必须 4 个互不相同的选项 + 合法答案下标，否则视为素材不足（上层会换题型重试） */
    if (o.k === 'c') {
      if (!Array.isArray(o.opts) || o.opts.length !== 4) return null;
      if (new Set(o.opts.map(String)).size !== 4) return null;
      if (!(o.ans >= 0 && o.ans < 4)) return null;
      if (o.ansText && String(o.ansText) !== String(o.opts[o.ans])) o.ansText = String(o.opts[o.ans]);
    }
    if (!o.ansText) {
      /* 参考答案文本：选择题取正确选项，判断题取对/错，排序题取序列，口语/朗读题取示范说法 */
      if (o.k === 'c') o.ansText = String((o.opts || [])[o.ans] == null ? '' : o.opts[o.ans]);
      else if (o.k === 'j') o.ansText = o.ans ? '对' : '错';
      else if (Array.isArray(o.ans)) o.ansText = o.ans.join(' ');
      else if (o.say || o.al) o.ansText = String(o.say || o.al);
      else o.ansText = String(o.ans == null ? '' : o.ans);
      if (o.ansText === 'undefined' || o.ansText === 'null') o.ansText = '';
    }
    if (!o.id) o.id = o.subj + '-' + o.ty + '-' + String(o.stem).replace(/\s/g, '').slice(0, 40);
    return o;
  }

  /* 干扰项工具：从候选池挑 n 个与答案不同的项 */
  function distract(pool, not, n) {
    var out = [], guard = 0;
    var p = shuf(pool.slice());
    for (var i = 0; i < p.length && out.length < n && guard++ < 400; i++) {
      var v = p[i];
      if (v == null) continue;
      if (String(v) === String(not)) continue;
      if (out.some(function (x) { return String(x) === String(v); })) continue;
      out.push(v);
    }
    return out;      /* 不足时返回短列表，由 mk() 判定为素材不足 */
  }

  /* ================= 语文 ================= */

  function cnChars(grade) { return BANK_CN.CHARS.filter(function (c) { return c[2] <= grade; }); }

  function cnPinyin(grade, d) {
    var cs = cnChars(grade); if (cs.length < 4) return null;
    var t = pick(cs);
    /* 双向出题：给字选拼音 / 给拼音选字，属于两个不同知识点练习（题面与 id 均不同） */
    if (d >= 2 && Math.random() < 0.45) {
      var opts2 = shuf([t[0]].concat(distract(cs.map(function (c) { return c[0]; }), t[0], 3)));
      return mk({ subj: 'chinese', ty: 'cn_pinyin', skill: 'R', g: Math.min(t[2], grade), d: d, k: 'c',
        stem: '「' + t[1] + '」对应的是哪个字？', opts: opts2, ans: opts2.indexOf(t[0]),
        aud: t[0], al: 'zh', why: t[1] + ' 对应的字是“' + t[0] + '”（' + t[3] + '）。',
        hint: '先读准拼音的声母和声调。' });
    }
    var opts = shuf([t[1]].concat(distract(cs.map(function (c) { return c[1]; }), t[1], 3)));
    return mk({ subj: 'chinese', ty: 'cn_pinyin', skill: 'R', g: Math.min(t[2], grade), d: d, k: 'c',
      stem: '「' + t[0] + '」的正确拼音是哪一个？', opts: opts, ans: opts.indexOf(t[1]),
      aud: t[0], al: 'zh', why: t[0] + ' 读 ' + t[1] + '，词语：' + t[3] + '。',
      hint: '注意声母是平舌还是翘舌，声调是第几声。' });
  }

  function cnWrite(grade, d) {
    var cs = cnChars(grade); if (cs.length < 4) return null;
    var t = pick(cs);
    /* 变体：把字放进词语里挖空（同一素材的第三种问法，题面与 id 均不同） */
    var at = String(t[3]).indexOf(t[0]);
    if (d >= 2 && at >= 0 && Math.random() < 0.4) {
      var wo = shuf([t[0]].concat(distract(cs.map(function (c) { return c[0]; }), t[0], 3)));
      return mk({ subj: 'chinese', ty: 'cn_write', skill: 'W', g: Math.min(t[2], grade), d: d, k: 'c',
        stem: '补上括号里的字：' + String(t[3]).slice(0, at) + '（　）' + String(t[3]).slice(at + 1) + '　（这个字读 ' + t[1] + '）',
        opts: wo, ans: wo.indexOf(t[0]), aud: t[3], al: 'zh',
        why: '“' + t[3] + '”里读 ' + t[1] + ' 的字是“' + t[0] + '”。',
        hint: '先想词语是什么，再看哪个字合适。' });
    }
    var opts = shuf([t[0]].concat(distract(cs.map(function (c) { return c[0]; }), t[0], 3)));
    return mk({ subj: 'chinese', ty: 'cn_write', skill: 'W', g: Math.min(t[2], grade), d: d, k: 'c',
      stem: '看拼音写汉字：（　）—— ' + t[1] + '　（词语：' + t[3] + '）', opts: opts, ans: opts.indexOf(t[0]),
      aud: t[1].replace(/[āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]/g, function (m) { return 'aeiou'.indexOf(m.toLowerCase()) >= 0 ? m : m; }),
      al: 'zh', why: '“' + t[3] + '”里的“' + t[0] + '”读 ' + t[1] + '。',
      hint: '先读准拼音，再想词语里哪个字合适。' });
  }

  function cnCharListen(grade, d) {
    var cs = cnChars(grade); if (cs.length < 4) return null;
    var t = pick(cs);
    /* 低年级听辨单字，中高年级可听写词语（FRD「听音辨字 / 听写词语」两个形态） */
    var asWord = grade >= 2 && Math.random() < 0.45;
    if (asWord) {
      var wo = shuf([t[3]].concat(distract(cs.map(function (c) { return c[3]; }), t[3], 3)));
      return mk({ subj: 'chinese', ty: 'cn_char', skill: 'L', g: Math.min(t[2], grade), d: d, k: 'c',
        stem: '听一听，选出你听到的词语。', opts: wo, ans: wo.indexOf(t[3]),
        aud: t[3], al: 'zh', pic: '🔊', why: '刚才读的是「' + t[3] + '」。',
        hint: '注意词语里的字，别选成同音词。' });
    }
    var opts = shuf([t[0]].concat(distract(cs.map(function (c) { return c[0]; }), t[0], 3)));
    return mk({ subj: 'chinese', ty: 'cn_char', skill: 'L', g: Math.min(t[2], grade), d: d, k: 'c',
      stem: '听一听，选出你听到的那个字。', opts: opts, ans: opts.indexOf(t[0]),
      aud: t[3], al: 'zh', pic: '🔊', why: '刚才读的是「' + t[3] + '」里的“' + t[0] + '”（' + t[1] + '）。',
      hint: '可以点“再听一遍”，先想清声母再选字。' });
  }

  function cnText(grade, d) {
    var rows = BANK_CN.LISTEN.filter(function (r) { return r[0] <= grade; }); if (!rows.length) return null;
    var t = pick(rows);
    return mk({ subj: 'chinese', ty: 'cn_text', skill: 'L', g: t[0], d: d, k: 'c',
      stem: '听短文，回答问题：' + t[2], opts: t[3], ans: t[4], aud: t[1], al: 'zh',
      why: t[5], hint: '听的时候记住“谁、做什么”。' });
  }

  function cnPoly(grade, d) {
    var rows = BANK_CN.POLY.filter(function (r) { return r[5] <= grade; }); if (rows.length < 2) return null;
    var t = pick(rows);
    var useB = Math.random() < 0.5;
    var word = useB ? t[4] : t[2], right = useB ? t[3] : t[1], other = useB ? t[1] : t[3];
    var pool = [right, other];
    BANK_CN.POLY.forEach(function (r) { pool.push(r[1]); pool.push(r[3]); });
    var opts = shuf([right].concat(distract(pool, right, 3)));
    return mk({ subj: 'chinese', ty: 'cn_poly', skill: 'R', g: t[5], d: d, k: 'c',
      stem: '多音字：「' + word + '」中“' + t[0] + '」的读音是？', opts: opts, ans: opts.indexOf(right),
      aud: word, al: 'zh', why: word + ' 读 ' + right + '；另一个读音 ' + other + ' 用在「' + (useB ? t[2] : t[4]) + '」里。',
      hint: '先说一遍词语，再判断读音。' });
  }

  function cnShape(grade, d) {
    var rows = BANK_CN.SHAPE.filter(function (r) { return r[0] <= grade; }); if (!rows.length) return null;
    var t = pick(rows);
    var chars = t[1].split('/');
    var opts = [t[3]];
    /* 组内其它字优先做干扰项，不够再从同年级其它形近字组补，保证 4 个互不相同 */
    chars.forEach(function (c) { if (c !== t[3] && opts.indexOf(c) < 0) opts.push(c); });
    var pool = [];
    rows.forEach(function (r) { r[1].split('/').forEach(function (c) { if (opts.indexOf(c) < 0) pool.push(c); }); });
    pool = shuf(pool);
    for (var i = 0; i < pool.length && opts.length < 4; i++) if (opts.indexOf(pool[i]) < 0) opts.push(pool[i]);
    if (opts.length < 4) return null;
    opts = shuf(opts.slice(0, 4));
    return mk({ subj: 'chinese', ty: 'cn_shape', skill: 'R', g: t[0], d: d, k: 'c',
      stem: '选字填空：' + t[2], opts: opts, ans: opts.indexOf(t[3]), aud: t[3], al: 'zh', why: t[4],
      hint: '把每个字带进句子里读一遍，看哪个通顺。' });
  }

  function cnSyn(grade, d) {
    var rows = BANK_CN.SYN.filter(function (r) { return r[3] <= grade; }); if (rows.length < 4) return null;
    var t = pick(rows);
    var anti = (d >= 2 || Math.random() < 0.5) && t[2];
    var right = anti ? t[2] : t[1]; if (!right) right = t[1];
    var pool = [];
    rows.forEach(function (r) { pool.push(r[1]); pool.push(r[2]); });
    var opts = shuf([right].concat(distract(pool, right, 3)));
    return mk({ subj: 'chinese', ty: 'cn_syn', skill: 'W', g: t[3], d: d, k: 'c',
      stem: '选出「' + t[0] + '」的' + (anti ? '反义词' : '近义词') + '。', opts: opts, ans: opts.indexOf(right),
      aud: t[0], al: 'zh', why: '“' + t[0] + '」的' + (anti ? '反义词' : '近义词') + '是“' + right + '”。',
      hint: anti ? '反义词就是意思相反的词。' : '近义词就是意思差不多的词。' });
  }

  function cnPoem(grade, d) {
    var rows = BANK_CN.POEM.filter(function (r) { return r[6] <= grade; }); if (rows.length < 2) return null;
    var t = pick(rows);
    /* 变体：以下句对上句（同一首诗的另一种回忆方向） */
    if (d >= 2 && rows.length >= 4 && Math.random() < 0.35) {
      var up = rows.map(function (r) { return r[1]; });
      var o2 = shuf([t[1]].concat(distract(up, t[1], 3)));
      return mk({ subj: 'chinese', ty: 'cn_poem', skill: 'W', g: t[6], d: d, k: 'c',
        stem: '「' + t[2] + '」的上一句是什么？', opts: o2, ans: o2.indexOf(t[1]),
        aud: t[1] + '，' + t[2], al: 'zh', why: t[7] + '：' + t[1] + '，' + t[2] + '。',
        hint: '背一背这句诗，想一想前面是哪一句。' });
    }
    var opts = shuf([t[2], t[3], t[4], t[5]]);
    return mk({ subj: 'chinese', ty: 'cn_poem', skill: 'W', g: t[6], d: d, k: 'c',
      stem: t[0], opts: opts, ans: opts.indexOf(t[2]), aud: t[1] + '，' + t[2], al: 'zh',
      why: t[7] + '：' + t[1] + '，' + t[2] + '。', hint: '背一背上句，想想下一句接什么。' });
  }

  function cnIdiom(grade, d) {
    var rows = BANK_CN.IDIOM.filter(function (r) { return r[6] <= grade; }); if (rows.length < 2) return null;
    var full = function (r) { return r[0].replace('（　）', r[1]); };
    var t = pick(rows);
    /* 变体：给释义选成语（中高年级，理解型） */
    if (d >= 2 && rows.length >= 4 && Math.random() < 0.4) {
      var pool = rows.map(full);
      var o2 = shuf([full(t)].concat(distract(pool, full(t), 3)));
      return mk({ subj: 'chinese', ty: 'cn_idiom', skill: 'W', g: t[6], d: d, k: 'c',
        stem: '“' + t[5] + '”说的是哪个成语？', opts: o2, ans: o2.indexOf(full(t)),
        aud: full(t), al: 'zh', why: full(t) + '：' + t[5] + '。', hint: '想一想哪个成语讲的就是这件事。' });
    }
    var opts = shuf([t[1], t[2], t[3], t[4]]);
    return mk({ subj: 'chinese', ty: 'cn_idiom', skill: 'W', g: t[6], d: d, k: 'c',
      stem: '把成语补充完整：' + t[0], opts: opts, ans: opts.indexOf(t[1]), aud: full(t), al: 'zh',
      why: t[5], hint: '先想一想这个成语讲的是什么。' });
  }

  function cnFill(grade, d) {
    var rows = BANK_CN.FILL.filter(function (r) { return r[5] <= grade; }); if (rows.length < 2) return null;
    var t = pick(rows);
    var opts = shuf([t[1], t[2], t[3], t[4]]);
    return mk({ subj: 'chinese', ty: 'cn_fill', skill: 'W', g: t[5], d: d, k: 'c',
      stem: t[0], opts: opts, ans: opts.indexOf(t[1]), aud: t[0].replace('（　）', t[1]), al: 'zh',
      why: '应填“' + t[1] + '”，' + t[6] + '知识点。', hint: '把每个词放回句子里读一读。' });
  }

  function cnWrong(grade, d) {
    var pool = BANK_CN.CHOICE.filter(function (r) { return r[3] <= grade && (r[5] === '病句' || r[5] === '标点' || r[5] === '修辞'); });
    var rows = pool.length >= 2 ? pool : BANK_CN.CHOICE.filter(function (r) { return r[3] <= grade; });
    if (rows.length < 1) return null;
    var t = pick(rows);
    return mk({ subj: 'chinese', ty: 'cn_wrong', skill: 'W', g: t[3], d: d, k: 'c',
      stem: t[0], opts: t[1], ans: t[2], aud: t[0], al: 'zh', why: t[4], kp: t[5],
      hint: '把每个句子读一遍，找出读着别扭的那句。' });
  }

  function cnRead(grade, d) {
    var rows = BANK_CN.READ.filter(function (r) { return r[0] <= grade; }); if (!rows.length) return null;
    var t = pick(rows);
    return mk({ subj: 'chinese', ty: 'cn_read', skill: 'R', g: t[0], d: d, k: 'read',
      stem: '大声读出来（读对就算攻击成功）：', say: t[1], al: t[2],
      aud: t[1], pic: '📖', why: t[3], hint: '先听示范，再自己读一遍。' });
  }

  function cnSpeak(grade, d, picture) {
    var rows = (picture ? BANK_CN.PICTURE : BANK_CN.TALK).filter(function (r) { return r[0] <= grade; });
    if (!rows.length) return null;
    var t = pick(rows);
    if (picture) {
      return mk({ subj: 'chinese', ty: 'cn_picture', skill: 'S', g: t[0], d: d, k: 'say',
        stem: t[2], pic: t[1], kws: t[3], say: t[3].join('、'), why: '说得完整：把「' + t[3].join('、') + '」都说出来就更棒了。',
        hint: '说清楚图上有什么、在做什么。' });
    }
    return mk({ subj: 'chinese', ty: 'cn_talk', skill: 'S', g: t[0], d: d, k: 'say',
      stem: t[1], kws: t[2], say: t[2].join('、'), why: t[3], hint: '说得有礼貌、说清理由就算成功。' });
  }

  /* ================= 英语 ================= */

  function enWords(grade) { return BANK_EN.WORDS.filter(function (w) { return w[3] <= grade; }); }

  function enListenWord(grade, d) {
    var ws = enWords(grade); if (ws.length < 4) return null;
    var t = pick(ws);
    var usePic = !!t[2] && Math.random() < 0.5;
    var cand = [t].concat(distract(ws, t, 5));
    var opts = [], seen = {}, right = '';
    cand.forEach(function (w) {
      var disp = usePic ? (w[2] || w[1]) : w[0];
      if (!disp || seen[disp]) return;
      seen[disp] = 1; opts.push(disp);
      if (w === t) right = disp;
    });
    if (usePic && opts.length < 4) {                      /* 图片撞车 → 退回文字选项 */
      usePic = false; opts = []; seen = {};
      cand = [t].concat(distract(ws, t, 5));
      cand.forEach(function (w) { if (!seen[w[0]]) { seen[w[0]] = 1; opts.push(w[0]); if (w === t) right = w[0]; } });
    }
    opts = shuf(opts.slice(0, 4));
    if (opts.length < 4) return null;
    return mk({ subj: 'english', ty: 'en_listen_word', skill: 'L', g: Math.min(t[3], grade), d: d, k: 'c',
      stem: '听一听，选出你听到的' + (usePic ? '图片' : '单词') + '。', opts: opts, ans: opts.indexOf(right),
      aud: t[0], al: 'en', why: '刚才是 ' + t[0] + ' —— ' + t[1] + (t[2] ? ' ' + t[2] : '') + '。',
      hint: '听第一遍先猜意思，再听一遍确认。' });
  }

  function enListenSent(grade, d) {
    var ss = BANK_EN.SENT.filter(function (r) { return r[2] <= grade; }); if (ss.length < 4) return null;
    var t = pick(ss);
    var opts = shuf([t[1]].concat(distract(ss.map(function (r) { return r[1]; }), t[1], 3)));
    return mk({ subj: 'english', ty: 'en_listen_sent', skill: 'L', g: t[2], d: d, k: 'c',
      stem: '听句子，选出它的意思。', opts: opts, ans: opts.indexOf(t[1]), aud: t[0], al: 'en',
      why: t[0] + ' = ' + t[1], hint: '抓关键词，比如颜色、数字、地点。' });
  }

  function enSay(grade, d, sentence) {
    if (sentence) {
      var ss = BANK_EN.SENT.filter(function (r) { return r[2] <= grade; }); if (!ss.length) return null;
      var t = pick(ss);
      return mk({ subj: 'english', ty: 'en_say_sent', skill: 'S', g: t[2], d: d, k: 'read',
        stem: '跟读句子：', say: t[0], al: 'en', aud: t[0], why: t[1], hint: '先听示范，再照着读一遍。' });
    }
    var ws = enWords(grade); if (!ws.length) return null;
    var w = pick(ws);
    return mk({ subj: 'english', ty: 'en_say_word', skill: 'S', g: Math.min(w[3], grade), d: d, k: 'read',
      stem: '跟读单词：', say: w[0], al: 'en', aud: w[0], pic: w[2] || '🔤', why: w[0] + ' = ' + w[1],
      hint: '听一遍示范，再自己读。' });
  }

  function enReadPic(grade, d) {
    var ws = enWords(grade).filter(function (w) { return !!w[2]; }); if (ws.length < 4) return null;
    var t = pick(ws);
    var opts = shuf([t[0]].concat(distract(ws.map(function (w) { return w[0]; }), t[0], 3)));
    return mk({ subj: 'english', ty: 'en_read_pic', skill: 'R', g: Math.min(t[3], grade), d: d, k: 'c',
      stem: '看图选单词。', opts: opts, ans: opts.indexOf(t[0]), pic: t[2], aud: t[0], al: 'en',
      why: t[2] + ' 是 ' + t[0] + '（' + t[1] + '）。', hint: '先说出中文，再找对应英文。' });
  }

  function enIpa(grade, d) {
    var ps = BANK_EN.PHON.filter(function (r) { return r[3] <= grade; }); if (ps.length < 2) return null;
    var t = pick(ps);
    var opts = shuf([t[2]].concat(distract(BANK_EN.PHON.map(function (r) { return r[2]; }), t[2], 3)));
    return mk({ subj: 'english', ty: 'en_read_ipa', skill: 'R', g: t[3], d: d, k: 'c',
      stem: '这个读音 / 字母组合 ' + t[0] + ' 读 ' + t[1] + '，下面哪个单词用到它？',
      opts: opts, ans: opts.indexOf(t[2]), aud: t[2], al: 'en', why: t[0] + ' 在 ' + t[2] + ' 里读 ' + t[1] + '。',
      hint: '把每个单词读一遍，听有没有这个音。' });
  }

  function enPhon(grade, d) {
    var ps = BANK_EN.PHON.filter(function (r) { return r[3] <= grade; }); if (ps.length < 2) return null;
    var t = pick(ps);
    var opts = shuf([t[1]].concat(distract(BANK_EN.PHON.map(function (r) { return r[1]; }), t[1], 3)));
    return mk({ subj: 'english', ty: 'en_read_phon', skill: 'R', g: t[3], d: d, k: 'c',
      stem: '「' + t[2] + '」里 “' + t[0] + '” 的读音是哪个？', opts: opts, ans: opts.indexOf(t[1]),
      aud: t[2], al: 'en', why: t[2] + ' 中的 ' + t[0] + ' 读 ' + t[1] + '。', hint: '先读一遍单词，再看字母组合。' });
  }

  function enGram(grade, d) {
    var rows = BANK_EN.GRAM.filter(function (r) { return r[3] <= grade; }); if (!rows.length) return null;
    var t = pick(rows);
    return mk({ subj: 'english', ty: 'en_read_gram', skill: 'R', g: t[3], d: d, k: 'j',
      stem: '判一判：这个句子对吗？  ' + t[0], ans: t[1], aud: t[0], al: 'en', why: t[2],
      hint: '看看动词、冠词和名词单复数搭配合适吗。' });
  }

  function enSpell(grade, d) {
    var ws = enWords(grade).filter(function (w) { return w[0].replace(/[^a-zA-Z]/g, '').length >= 4; });
    if (ws.length < 4) return null;
    var t = pick(ws), w = t[0];
    var letters = w.split(''), miss = [];
    var idxs = shuf(letters.map(function (_, i) { return i; })).slice(0, d === 1 ? 1 : 2);
    var shown = letters.map(function (c, i) { return idxs.indexOf(i) >= 0 ? '＿' : c; }).join('');
    var opts = shuf([w].concat(distract(ws.map(function (x) { return x[0]; }), w, 3)));
    return mk({ subj: 'english', ty: 'en_write_spell', skill: 'W', g: Math.min(t[3], grade), d: d, k: 'c',
      stem: '补全单词（' + t[1] + '）：' + shown, opts: opts, ans: opts.indexOf(w), aud: w, al: 'en',
      why: w + ' = ' + t[1] + '。', hint: '一边读一边拼，检查字母顺序。' });
  }

  function enTrans(grade, d) {
    var ws = enWords(grade); if (ws.length < 4) return null;
    var t = pick(ws), toEn = Math.random() < 0.5;
    var opts = shuf([toEn ? t[0] : t[1]].concat(distract(ws.map(function (w) { return toEn ? w[0] : w[1]; }), toEn ? t[0] : t[1], 3)));
    var right = toEn ? t[0] : t[1];
    return mk({ subj: 'english', ty: 'en_write_trans', skill: 'W', g: Math.min(t[3], grade), d: d, k: 'c',
      stem: toEn ? ('选出“' + t[1] + '”的英文单词。') : ('「' + t[0] + '」是什么意思？'),
      /* 仅「中译英」配图提示；「英译中」配 9️⃣ 这类数字图会直接泄题且渲染成灰色方块 */
      opts: opts, ans: opts.indexOf(right), aud: t[0], al: 'en', pic: toEn ? (t[2] || '') : '',
      why: t[0] + ' = ' + t[1], hint: '先想中文意思，再找对应的英文。' });
  }

  function enOrder(grade, d) {
    var ss = BANK_EN.SENT.filter(function (r) { return r[2] <= grade && r[0].split(' ').length >= 3 && r[0].split(' ').length <= (d === 1 ? 5 : 7); });
    if (!ss.length) return null;
    var t = pick(ss);
    var words = t[0].replace(/[?!.]/g, '').split(/\s+/);
    return mk({ subj: 'english', ty: 'en_write_order', skill: 'W', g: t[2], d: d, k: 'o',
      stem: '把词块按顺序点成句子（中文：' + t[1] + '）', ans: words, ansText: words.join(' '),
      a: words, w: shuf(words), aud: t[0], al: 'en', why: t[0] + ' = ' + t[1],
      hint: '先找开头的单词（谁 / What / Where）。' });
  }

  /* ---- 拼音基础（一年级语文从最简单的声母/韵母/整体认读开始） ---- */
  var PY_SM = 'b p m f d t n l g k h j q x zh ch sh r z c s y w'.split(' ');
  var PY_DM = 'a o e i u ü'.split(' ');
  var PY_FM = 'ai ei ui ao ou iu ie üe er an en in un ün ang eng ing ong'.split(' ');
  var PY_ZT = 'zhi chi shi ri zi ci si yi wu yu ye yue yuan yin yun ying'.split(' ');
  var PY_META = {
    sm: ['声母', 'b p m f … 一共 23 个，站在音节的开头。', '声母像“开头的辅音朋友”，韵母才是音节的尾巴。'],
    ym: ['韵母', 'a o e i u ü 是单韵母，ai ei ui 等是复韵母。', '韵母读起来声音又长又响，一般跟在声母后面。'],
    zt: ['整体认读音节', 'zhi chi shi … ying 共 16 个，要整个一起认，不用拼。', '整体认读音节不用拼，一眼认出直接读。'],
    fm: ['复韵母', 'ai ei ui ao ou iu ie üe er 由两个字母合起来读一个音。', '复韵母是两个字母“手拉手”读成一个音。'],
    hb: ['后鼻韵母', 'ang eng ing ong 结尾带 g，鼻音更长。', '前鼻韵母尾巴是 n，后鼻韵母尾巴是 ng。']
  };
  function pyMake(kind, d) {
    var right, pool;
    if (kind === 'sm')      { right = pick(PY_SM); pool = PY_DM.concat(PY_FM, PY_ZT); }
    else if (kind === 'ym') { right = pick(PY_DM.concat(PY_FM)); pool = PY_SM.concat(PY_ZT); }
    else if (kind === 'zt') { right = pick(PY_ZT); pool = PY_SM.concat(PY_DM, PY_FM); }
    else if (kind === 'fm') { right = pick(PY_FM); pool = PY_SM.concat(PY_DM, PY_ZT); }
    else                    { right = pick(PY_FM.slice(16)); pool = PY_SM.concat(PY_DM, PY_FM.slice(0, 16), PY_ZT); }
    var m = PY_META[kind];
    var opts = shuf([right].concat(distract(pool, right, 3)));
    return mk({ id: 'cn_py_base-' + kind + '-' + right,
      subj: 'chinese', ty: 'cn_py_base', skill: 'R', g: 1, d: d, k: 'c',
      stem: '下面哪个是' + m[0] + '？', opts: opts, ans: opts.indexOf(right),
      aud: right, al: 'zh', why: right + ' 是' + m[0] + '。' + m[1], hint: m[2] });
  }
  function cnPyBase(grade, d) {
    var kinds = d === 1 ? ['sm', 'ym', 'zt'] : ['sm', 'ym', 'zt', 'fm', 'hb'];
    return pyMake(pick(kinds), d);
  }

  /* ---- 字母基础（一年级英语从认字母、大小写配对开始） ---- */
  var AB_LO = 'abcdefghijklmnopqrstuvwxyz'.split('');
  var AB_UP = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
  var VOWELS = 'aeiou'.split('');
  function enLetter(grade, d) {
    var kinds = d === 1 ? ['up', 'pair'] : (d === 2 ? ['pair', 'next', 'vowel'] : ['pair', 'next', 'prev', 'vowel']);
    var kind = pick(kinds), i = R(0, 25);
    if (kind === 'next') i = Math.min(i, 24);          /* z 的下一个越界，回退 */
    if (kind === 'prev') i = Math.max(i, 1);           /* a 的前一个越界，回退 */
    var right, pool, stem, why;
    if (kind === 'up') {
      right = AB_UP[i]; pool = AB_UP;
      stem = '下面哪个是大写字母？先找到「' + AB_LO[i] + '」的大写。';
      why = AB_LO[i] + ' 的大写是 ' + right + '。';
    } else if (kind === 'pair') {
      right = AB_LO[i]; pool = AB_LO;
      stem = '大写 ' + AB_UP[i] + ' 的小写搭档是哪个？';
      why = AB_UP[i] + ' 的小写搭档是 ' + right + '。';
    } else if (kind === 'next') {
      right = AB_LO[i + 1]; pool = AB_LO;
      stem = '字母表里 ' + AB_LO[i] + ' 的下一个是哪个？';
      why = '按 a b c … z 的顺序，' + AB_LO[i] + ' 后面是 ' + right + '。';
    } else if (kind === 'prev') {
      right = AB_LO[i - 1]; pool = AB_LO;
      stem = '字母表里 ' + AB_LO[i] + ' 的前一个是哪个？';
      why = '按 a b c … z 的顺序，' + AB_LO[i] + ' 前面是 ' + right + '。';
    } else {
      right = pick(VOWELS); pool = AB_LO.filter(function (c) { return VOWELS.indexOf(c) < 0; });
      stem = '下面哪个是元音字母？';
      why = 'a e i o u 是 5 个元音字母，' + right + ' 是其中之一。';
    }
    var opts = shuf([right].concat(distract(pool, right, 3)));
    return mk({ id: 'en_letter-' + kind + '-' + AB_LO[i],
      subj: 'english', ty: 'en_letter', skill: 'R', g: 1, d: d, k: 'c',
      stem: stem, opts: opts, ans: opts.indexOf(right),
      aud: kind === 'pair' ? AB_UP[i] : right, al: 'en',
      why: why, hint: '大声念一念字母表：a b c d e …' });
  }

  /* ================= 综合 ================= */

  var GNKEY = { gn_life: 'life', gn_sci: 'sci', gn_history: 'history', gn_safe: 'safe', gn_cult: 'cult' };
  /* 综合行格式：[题干, 选项×4, 答案下标, 年级, 解析] —— 只取年级 ≤ 当前年级的行，绝不向上取 */
  function gnMake(grade, d, ty) {
    var key = GNKEY[ty];
    var rows = (BANK_GN[key] || []).filter(function (r) { return r[3] <= grade; });
    if (!rows.length) return null;
    var t = pick(rows);
    return mk({ subj: 'general', ty: ty, skill: 'R', g: Math.min(t[3], grade), d: d, k: 'c',
      stem: t[0], opts: t[1], ans: t[2], aud: t[0], al: 'zh', why: t[4] || '', kp: TYPES[ty].n,
      hint: '想一想平时见到过的现象。' });
  }

  /* ================= 汉字启蒙字卡派生（综合之门识字系列） =================
     字卡行：[字, 拼音, 部首, 结构, 笔画, 词1, 词2, 词3, 词4, 例句, 年级, 图标]
     id 由「题型-模式-汉字」构成，保证同一字卡不同知识点互不撞车。 */
  function hzCards(grade) {
    var all = (global.BANK_HANZI && global.BANK_HANZI.cards) || [];
    return all.filter(function (c) { return c[10] <= grade; });
  }
  function hzUniq(arr) {
    var out = [], seen = {};
    for (var i = 0; i < arr.length; i++) {
      var v = arr[i];
      if (v && !seen[v]) { seen[v] = 1; out.push(v); }
    }
    return out;
  }
  function hzOpts(right, pool) {
    var d = distract(hzUniq(pool), right, 3);
    if (d.length < 3) return null;
    return shuf([right].concat(d));
  }
  function hzStrokeOpts(n) {
    var near = [], i;
    for (i = Math.max(1, n - 3); i <= Math.min(16, n + 3); i++) if (i !== n) near.push(i);
    var far = [1, 2, 4, 6, 8, 10, 12, 14, 16].filter(function (x) { return x !== n && near.indexOf(x) < 0; });
    var d = distract(shuf(near).concat(shuf(far)), n, 3);
    if (d.length < 3) return null;
    return shuf([String(n)].concat(d));
  }
  function hzPool(cs, idx, t, d, sameIdx) {
    if (d >= 2) {
      var similar = cs.filter(function (c) { return c[0] !== t[0] && c[sameIdx] === t[sameIdx]; })
                      .map(function (c) { return c[idx]; });
      if (distract(hzUniq(similar), t[idx], 3).length >= 3) return similar;
    }
    return cs.map(function (c) { return c[idx]; });
  }
  function hzMake(ty, mode, t, stem, opts, right, why, hint, aud, d, idKey) {
    if (!opts || opts.length !== 4 || new Set(opts.map(String)).size !== 4) return null;
    if (opts.map(String).indexOf(String(right)) < 0) return null;
    return mk({ id: ty + '-' + mode + '-' + (idKey || t[0]), subj: 'general', ty: ty, skill: 'R',
      g: t[10], d: d || 1, k: 'c', stem: stem, opts: opts.map(String), ans: opts.map(String).indexOf(String(right)),
      aud: aud || '', al: aud ? 'zh' : '', why: why, hint: hint, kp: TYPES[ty].n });
  }

  /* 汉语字典 · 看字拼拼音 / 看拼音选字 / 看图识字 / 数笔画
     注意：同音字用组词挖空限定语境，看图题只用图标唯一的字，保证每题唯一正解。 */
  function gnHanzi(grade, d) {
    var cs = hzCards(grade); if (cs.length < 4) return null;
    var t = pick(cs);
    var pics = cs.filter(function (c) {
      return !!c[11] && cs.filter(function (x) { return x[11] === c[11]; }).length === 1;
    });
    var modes = ['py', 'char', 'stroke'];
    if (pics.length >= 4) modes.push('pic');
    var mode = pick(modes);
    if (mode === 'py') {
      var o1 = hzOpts(t[1], cs.map(function (c) { return c[1]; }));
      return hzMake('gn_hanzi', mode, t, '查字典：「' + t[0] + '」字读什么？', o1, t[1],
        '「' + t[0] + '」读 ' + t[1] + '，可以组词「' + t[5] + '」。', '看清声母和声调再选。', t[0], d);
    }
    if (mode === 'char') {
      var ws = t.slice(5, 9).filter(function (w) {
        return w.indexOf(t[0]) >= 0 && w.indexOf(t[0]) === w.lastIndexOf(t[0]);
      });
      if (!ws.length) return null;
      var w = pick(ws);
      var blank = w.replace(t[0], '（　）');
      var pool = cs.filter(function (c) { return c[1] !== t[1]; }).map(function (c) { return c[0]; });
      var o2 = hzOpts(t[0], pool);
      return hzMake('gn_hanzi', mode, t, '看拼音写汉字：' + t[1] + '，『' + blank + '』里是哪个字？', o2, t[0],
        t[1] + ' 对应「' + t[0] + '」，组词「' + w + '」。', '先拼读，再看括号前后的字。', t[1], d);
    }
    if (mode === 'stroke') {
      var o3 = hzStrokeOpts(t[4]);
      return hzMake('gn_hanzi', mode, t, '「' + t[0] + '」字一共有几画？', o3, t[4],
        '「' + t[0] + '」共 ' + t[4] + ' 画，部首是「' + t[2] + '」。', '按笔顺一笔一画数一数。', null, d);
    }
    t = pick(pics);
    var o4 = hzOpts(t[0], pics.map(function (c) { return c[0]; }));
    return hzMake('gn_hanzi', mode, t, t[11] + ' 这张图对应哪个汉字？', o4, t[0],
      t[11] + ' 对应「' + t[0] + '」（' + t[1] + '），组词「' + t[5] + '」。', '看图想一想它像什么。', null, d);
  }

  /* 偏旁部首 · 选部首 / 汉字结构 / 同偏旁 / 同结构 */
  function gnRadical(grade, d) {
    var cs = hzCards(grade); if (cs.length < 4) return null;
    var t = pick(cs);
    var STRUCTS = ['单一', '左右', '上下', '半包围', '全包围'];
    var mode = pick(['radical', 'struct', 'same_rad', 'same_struct']);
    if (mode === 'radical') {
      var o1 = hzOpts(t[2], hzPool(cs, 2, t, d, 2));
      return hzMake('gn_radical', mode, t, '「' + t[0] + '」字的部首是什么？', o1, t[2],
        '「' + t[0] + '」读 ' + t[1] + '，部首是「' + t[2] + '」，结构为' + t[3] + '。', '想想这个字在字典里归哪一旁。', null, d);
    }
    if (mode === 'struct') {
      var o2 = hzOpts(t[3], STRUCTS);
      return hzMake('gn_radical', mode, t, '「' + t[0] + '」字属于什么结构？', o2, t[3],
        '「' + t[0] + '」是' + t[3] + '结构，部首是「' + t[2] + '」。', '看部件是并排、上下还是包起来。', null, d);
    }
    if (mode === 'same_rad') {
      var mates = cs.filter(function (c) { return c[0] !== t[0] && c[2] === t[2] && c[2] !== '一'; });
      if (mates.length < 1) return hzMake('gn_radical', 'radical', t, '「' + t[0] + '」字的部首是什么？',
        hzOpts(t[2], cs.map(function (c) { return c[2]; })), t[2],
        '「' + t[0] + '」的部首是「' + t[2] + '」。', '想想这个字在字典里归哪一旁。', null, d);
      var m1 = pick(mates);
      var o3 = hzOpts(m1[0], cs.filter(function (c) { return c[2] !== t[2]; }).map(function (c) { return c[0]; }));
      return hzMake('gn_radical', mode, m1, '下面哪个字和「' + t[0] + '」的部首相同？', o3, m1[0],
        '「' + t[0] + '」和「' + m1[0] + '」的部首都是「' + t[2] + '」。', '先找共同偏旁，再比一比。', null, d, t[0]);
    }
    var smates = cs.filter(function (c) { return c[0] !== t[0] && c[3] === t[3]; });
    if (smates.length < 1) return hzMake('gn_radical', 'struct', t, '「' + t[0] + '」字属于什么结构？',
      hzOpts(t[3], STRUCTS), t[3], '「' + t[0] + '」是' + t[3] + '结构。', '看部件是怎么摆的。', null, d);
    var m2 = pick(smates);
    var o4 = hzOpts(m2[0], cs.filter(function (c) { return c[3] !== t[3]; }).map(function (c) { return c[0]; }));
    return hzMake('gn_radical', mode, m2, '下面哪个字和「' + t[0] + '」的结构相同？', o4, m2[0],
      '「' + t[0] + '」和「' + m2[0] + '」都是' + t[3] + '结构。', '看看两个字部件是怎么摆的。', null, d, t[0]);
  }

  /* 组词识字 · 选组词 / 例句选词填空 / 拆字组字 */
  var HZ_BUILD = [
    ['明', '日', '月', 'míng'], ['男', '田', '力', 'nán'], ['好', '女', '子', 'hǎo'], ['尖', '小', '大', 'jiān'],
    ['从', '人', '人', 'cóng'], ['林', '木', '木', 'lín'], ['森', '木', '木', 'sēn'], ['晶', '日', '日', 'jīng']
  ];
  function gnWord(grade, d) {
    var cs = hzCards(grade); if (cs.length < 4) return null;
    var t = pick(cs);
    var allWords = hzUniq([].concat.apply([], cs.map(function (c) { return c.slice(5, 9); })));
    var mode = pick(['word', 'sent', 'word', 'build']);
    if (mode === 'build') {
      var chars = {};
      cs.forEach(function (c) { chars[c[0]] = 1; });
      var avail = HZ_BUILD.filter(function (b) { return chars[b[0]] && chars[b[1]] && chars[b[2]]; });
      if (!avail.length) mode = 'word';
      else {
        var b = pick(avail);
        var o0 = hzOpts(b[0], cs.map(function (c) { return c[0]; }));
        if (o0) return hzMake('gn_word', 'build', { 0: b[0], 10: grade },
          '「' + b[1] + '」和「' + b[2] + '」合起来是哪个字？', o0, b[0],
          b[1] + ' + ' + b[2] + ' = 「' + b[0] + '」，读 ' + b[3] + '。',
          '把两个部件拼在一起读一读。', null, d);
      }
    }
    if (mode === 'sent') {
      var w = pick(t.slice(5, 9));
      if (t[9].indexOf(w) >= 0) {
        var blank = t[9].replace(w, '（　）');
        var others = allWords.filter(function (x) { return x.indexOf(t[0]) < 0; });
        var o2 = hzOpts(w, others);
        if (o2) return hzMake('gn_word', 'sent', t, '选词填空（用「' + t[0] + '」组词）：' + blank, o2, w,
          '完整句子是：' + t[9], '用「' + t[0] + '」组成的词填进句子读一读。', null, d, t[0] + w);
      }
    }
    var right = pick(t.slice(5, 9));
    var pool = d >= 2 ? allWords.filter(function (x) { return x.indexOf(t[0]) < 0 && x.length === right.length; }) : allWords;
    var o1 = hzOpts(right, pool.filter(function (x) { return x.indexOf(t[0]) < 0; }));
    return hzMake('gn_word', 'word', t, '下面哪个词语用到了「' + t[0] + '」字？', o1, right,
      '「' + t[0] + '」（' + t[1] + '）可以组成「' + right + '」，例句：' + t[9], '看看每个词里有没有这个字。', null, d);
  }

  /* ================= 统一入口 ================= */

  var BUILD = {
    cn_py_base: cnPyBase,
    cn_pinyin: cnPinyin, cn_write: cnWrite, cn_char: cnCharListen, cn_text: cnText, cn_poly: cnPoly,
    cn_shape: cnShape, cn_syn: cnSyn, cn_poem: cnPoem, cn_idiom: cnIdiom, cn_fill: cnFill,
    cn_wrong: cnWrong, cn_read: cnRead, cn_picture: function (g, d) { return cnSpeak(g, d, true); },
    cn_talk: function (g, d) { return cnSpeak(g, d, false); },
    en_letter: enLetter,
    en_listen_word: enListenWord, en_listen_sent: enListenSent, en_say_word: function (g, d) { return enSay(g, d, false); },
    en_say_sent: function (g, d) { return enSay(g, d, true); }, en_read_pic: enReadPic, en_read_ipa: enIpa,
    en_read_phon: enPhon, en_read_gram: enGram, en_write_spell: enSpell, en_write_trans: enTrans,
    en_write_order: enOrder,
    gn_life: function (g, d) { return gnMake(g, d, 'gn_life'); },
    gn_sci: function (g, d) { return gnMake(g, d, 'gn_sci'); },
    gn_history: function (g, d) { return gnMake(g, d, 'gn_history'); },
    gn_safe: function (g, d) { return gnMake(g, d, 'gn_safe'); },
    gn_cult: function (g, d) { return gnMake(g, d, 'gn_cult'); },
    gn_hanzi: gnHanzi, gn_radical: gnRadical, gn_word: gnWord
  };

  /* 某题型在该年级是否有足够素材（用于关卡编排与专项练习列表） */
  function rowCount(ty, grade) {
    if (!TYPES[ty]) return 0;
    if (ty === 'gn_hanzi' || ty === 'gn_radical' || ty === 'gn_word') return hzCards(grade).length * 3;
    if (ty.indexOf('gn_') === 0) return (BANK_GN[GNKEY[ty]] || []).filter(function (r) { return r[3] <= grade; }).length;
    if (ty === 'cn_py_base') return PY_SM.length;     /* 固定素材池，任何年级都可用 */
    if (ty === 'cn_pinyin' || ty === 'cn_write' || ty === 'cn_char') return cnChars(grade).length;
    if (ty === 'cn_text') return BANK_CN.LISTEN.filter(function (r) { return r[0] <= grade; }).length;
    if (ty === 'cn_poly') return BANK_CN.POLY.filter(function (r) { return r[5] <= grade; }).length;
    if (ty === 'cn_shape') return BANK_CN.SHAPE.filter(function (r) { return r[0] <= grade; }).length;
    if (ty === 'cn_syn') return BANK_CN.SYN.filter(function (r) { return r[3] <= grade; }).length;
    if (ty === 'cn_poem') return BANK_CN.POEM.filter(function (r) { return r[6] <= grade; }).length;
    if (ty === 'cn_idiom') return BANK_CN.IDIOM.filter(function (r) { return r[6] <= grade; }).length;
    if (ty === 'cn_fill') return BANK_CN.FILL.filter(function (r) { return r[5] <= grade; }).length;
    if (ty === 'cn_wrong') return BANK_CN.CHOICE.filter(function (r) { return r[3] <= grade; }).length;
    if (ty === 'cn_read') return BANK_CN.READ.filter(function (r) { return r[0] <= grade; }).length;
    if (ty === 'cn_picture') return BANK_CN.PICTURE.filter(function (r) { return r[0] <= grade; }).length;
    if (ty === 'cn_talk') return BANK_CN.TALK.filter(function (r) { return r[0] <= grade; }).length;
    if (ty.indexOf('en_') === 0) {
      if (ty === 'en_letter') return AB_LO.length;
      if (ty === 'en_listen_sent' || ty === 'en_say_sent' || ty === 'en_write_order') return BANK_EN.SENT.filter(function (r) { return r[2] <= grade; }).length;
      if (ty === 'en_read_ipa' || ty === 'en_read_phon') return BANK_EN.PHON.filter(function (r) { return r[3] <= grade; }).length;
      if (ty === 'en_read_gram') return BANK_EN.GRAM.filter(function (r) { return r[3] <= grade; }).length;
      if (ty === 'en_read_pic') return enWords(grade).filter(function (w) { return !!w[2]; }).length;
      return enWords(grade).length;
    }
    return 0;
  }

  var QGen = {
    types: TYPES,
    rowCount: rowCount,
    /** 该题型在此年级能否出题（选择题需要 ≥4 个候选才能凑出 4 个不同选项） */
    supports: function (ty, grade) {
      if (!TYPES[ty]) return false;
      if (ty.indexOf('gn_') === 0) return rowCount(ty, grade) >= 1;
      if (ty === 'cn_read' || ty === 'cn_picture' || ty === 'cn_talk' || ty === 'en_read_gram') return rowCount(ty, grade) >= 1;
      if (ty === 'cn_poem' || ty === 'cn_idiom' || ty === 'cn_fill' || ty === 'cn_wrong' || ty === 'cn_text') return rowCount(ty, grade) >= 1;
      if (ty === 'cn_shape' || ty === 'cn_poly' || ty === 'cn_syn') return rowCount(ty, grade) >= 2;
      return rowCount(ty, grade) >= 4;
    },
    /** 某学科 + 年级 + 可选技能/题型过滤下，可用的题型码列表 */
    available: function (subj, grade, skill, onlyTy) {
      var out = [];
      Object.keys(TYPES).forEach(function (ty) {
        var t = TYPES[ty];
        if (t.subj !== subj) return;
        if (skill && t.skill !== skill) return;
        if (onlyTy && onlyTy.indexOf(ty) < 0) return;
        out.push(ty);
      });
      return out;
    },
    typesOf: function (subj) {
      var out = [];
      Object.keys(TYPES).forEach(function (ty) { if (TYPES[ty].subj === subj) out.push({ ty: ty, n: TYPES[ty].n, skill: TYPES[ty].skill }); });
      return out;
    },
    /** 出 1 题；used 里出现过的题面会尽量避开（会话内不重复）
        readonly=true 时只把 used 当排除表，不改写入（供上层统一维护跨关去重集合） */
    one: function (ty, grade, d, used, readonly) {
      var f = BUILD[ty];
      if (!f) return null;
      for (var k = 0; k < 14; k++) {
        var q = null;
        try { q = f(grade, d); } catch (e) { q = null; }
        if (!q) continue;
        if (q.g > grade) continue;                          // 双保险：绝不超纲
        if (used && used[q.id]) continue;
        if (q.k === 'c' && (!q.opts || q.opts.length < 2 || q.ans < 0)) continue;
        if (used && !readonly) used[q.id] = 1;
        return q;
      }
      try { return f(grade, d); } catch (e) { return null; }
    }
  };

  global.QGEN = QGen;
})(window);
