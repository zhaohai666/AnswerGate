/* bank_english.js —— 英语之门 · 单词星球（启蒙~小学中段，含拼写题） */
(function (global) {
  'use strict';
  var C = function (q, o, a, e, v) { return { t: 'c', q: q, o: o, a: a, e: e, v: v || '' }; };
  var J = function (q, a, e) { return { t: 'j', q: q, a: a, e: e }; };
  var O = function (q, words, e, x) { return { t: 'o', q: q, a: words, e: e, x: x || null }; };

  var B = {
    /* 1 字母启蒙 */
    1: [
      C('「Apple」的第一个字母是？', ['A', 'B', 'C', 'D'], 0, 'Apple 苹果，开头字母 A。'),
      C('下面哪个是元音字母？', ['e', 'b', 'f', 'k'], 0, '元音字母有 5 个：a、e、i、o、u。'),
      C('大写字母「G」的小写形式是？', ['g', 'j', 'i', 'q'], 0, 'G 的小写是 g，别和 j 弄混啦。'),
      J('英文字母一共有 26 个。', true, 'A 到 Z 共 26 个字母。'),
      C('哪一组字母是按字母表顺序排的？', ['L M N', 'M L N', 'N M L', 'M N L'], 0, '字母表顺序：… K L M N O …'),
      O('把这些字母拼成单词「猫」：', ['c', 'a', 't'], 'cat 猫。', ['d'])
    ],
    /* 2 数字颜色 */
    2: [
      C('数字 7 的英文是？', ['seven', 'six', 'nine', 'eight'], 0, 'seven 是 7。'),
      C('「red」是什么颜色？', ['红色', '蓝色', '绿色', '黄色'], 0, 'red 红色；blue 蓝色；green 绿色；yellow 黄色。'),
      C('two + three = ？', ['five', 'four', 'six', 'seven'], 0, '2 + 3 = 5，five。'),
      J('「blue」是蓝色。', true, 'blue 就是天空的蓝色。'),
      C('下面哪个数字单词拼写正确？', ['twelve', 'twelf', 'twellve', 'twolfe'], 0, '12 写作 twelve。'),
      O('拼出数字单词「5」：', ['f', 'i', 'v', 'e'], 'five 五。', ['s'])
    ],
    /* 3 动物朋友 */
    3: [
      C('「dog」指的是哪种动物？', ['狗', '猫', '鸟', '鱼'], 0, 'dog 狗；cat 猫；bird 鸟；fish 鱼。'),
      C('下面哪个单词是「猴子」？', ['monkey', 'donkey', 'turkey', 'pockey'], 0, 'monkey 猴子；donkey 驴。'),
      C('「elephant」指的是？', ['大象', '长颈鹿', '老虎', '熊猫'], 0, 'elephant 大象，鼻子长长的。'),
      J('「pig」是小猪。', true, 'pig 猪，oink oink。'),
      C('哪种动物会发出「moo（哞）」的叫声？', ['cow', 'duck', 'cat', 'sheep'], 0, 'cow 奶牛的叫声是 moo。'),
      O('拼出动物单词「鱼」：', ['f', 'i', 's', 'h'], 'fish 鱼。', ['e'])
    ],
    /* 5 家人称呼 */
    5: [
      C('「mother」指的是谁？', ['妈妈', '爸爸', '姐姐', '奶奶'], 0, 'mother 妈妈，也可以说 mom。'),
      C('妈妈的妈妈我们叫？', ['grandma', 'aunt', 'sister', 'cousin'], 0, 'grandma 奶奶／外婆。'),
      C('「brother」的意思是？', ['兄弟', '姐妹', '叔叔', '爷爷'], 0, 'brother 哥哥或弟弟。'),
      J('「father」指的是爸爸。', true, 'father 爸爸，也可以说 dad。'),
      C('爸爸的兄弟是？', ['uncle', 'cousin', 'nephew', 'grandpa'], 0, 'uncle 叔叔／伯伯。'),
      O('拼出单词「宝宝」：', ['b', 'a', 'b', 'y'], 'baby 宝宝。')
    ],
    /* 6 水果食物 */
    6: [
      C('「apple」是什么水果？', ['苹果', '香蕉', '葡萄', '橙子'], 0, 'apple 苹果。'),
      C('下面哪个单词是「牛奶」？', ['milk', 'juice', 'water', 'tea'], 0, 'milk 牛奶；juice 果汁。'),
      C('成熟的「banana」通常是什么颜色？', ['yellow', 'blue', 'red', 'black'], 0, '香蕉成熟后是黄色的。'),
      J('「rice」是米饭。', true, 'rice 米饭，是我们常吃的主食。'),
      C('早餐吃的「鸡蛋」英文是？', ['egg', 'leg', 'bag', 'dog'], 0, 'egg 鸡蛋。'),
      O('拼出食物单词「蛋糕」：', ['c', 'a', 'k', 'e'], 'cake 蛋糕。', ['o'])
    ],
    /* 7 文具书包 */
    7: [
      C('「pencil」是什么文具？', ['铅笔', '橡皮', '尺子', '书包'], 0, 'pencil 铅笔；pen 钢笔。'),
      C('写错字时用来擦铅笔痕迹的是？', ['eraser', 'ruler', 'crayon', 'glue'], 0, 'eraser 橡皮。'),
      C('「schoolbag」的意思是？', ['书包', '学校', '鞋子', '课桌'], 0, 'school 学校 + bag 包 = 书包。'),
      J('「book」是书。', true, 'book 书本。'),
      C('用来画直线的文具是？', ['ruler', 'brush', 'glue', 'doll'], 0, 'ruler 尺子。'),
      O('拼出单词「书桌」：', ['d', 'e', 's', 'k'], 'desk 书桌。', ['a'])
    ],
    /* 9 日常问候 */
    9: [
      C('早上见到老师，应该说？', ['Good morning!', 'Good night!', 'See you!', 'Goodbye!'], 0, 'Good morning! 早上好！'),
      C('别人问「How are you?」，合适的回答是？', ['I\'m fine, thank you.', 'I\'m eight.', 'Yes, I do.', 'You\'re welcome.'], 0, 'How are you? → I\'m fine, thank you.'),
      C('别人帮了你，你说 Thank you，对方通常回答？', ['You\'re welcome.', 'Good morning.', 'I\'m sorry.', 'Yes, please.'], 0, 'You\'re welcome. 不客气。'),
      J('「Goodbye」是用来告别的。', true, 'Goodbye / Bye-bye 都是「再见」。'),
      C('「What\'s your name?」是在问什么？', ['名字', '年龄', '颜色', '地址'], 0, '问名字：What\'s your name?'),
      C('「Please」的意思是？', ['请', '谢谢', '对不起', '你好'], 0, 'Please 请——有礼貌的用语。')
    ],
    /* 10 方位介词 */
    10: [
      C('书放在桌子「上面」，用哪个词？', ['on', 'in', 'under', 'behind'], 0, 'on 表示在物体表面上。', '📚 ▢ 🪑'),
      C('「under」表示什么位置？', ['在……下面', '在……里面', '在……旁边', '在……上面'], 0, 'under the table 在桌子下面。'),
      C('小猫藏在盒子「里面」，用哪个词？', ['in', 'on', 'at', 'of'], 0, 'in 表示在容器内部。', '📦 🐱'),
      J('「behind」表示「在……后面」。', true, 'behind the door 在门后面。'),
      C('「between」的意思是？', ['在……之间', '在……前面', '在……附近', '在……之后'], 0, 'between A and B 在 A 和 B 之间。'),
      C('球在椅子下面，哪句英语说对了？', ['The ball is under the chair.', 'The ball is on the chair.', 'The ball is in the chair.', 'The ball is behind the chair.'], 0, 'under = 在……下面。', '🏀 ← 🪑')
    ],
    /* 11 时间星期 */
    11: [
      C('「Monday」是星期几？', ['星期一', '星期日', '星期五', '星期三'], 0, 'Monday 星期一，一周的工作日开头。'),
      C('一周（week）有几天？', ['seven', 'five', 'six', 'ten'], 0, '一周 7 天。'),
      C('「Sunday」是？', ['星期日', '星期六', '星期二', '星期一'], 0, 'Sunday 星期日，是周末。'),
      J('今天是 Friday，明天是 Saturday。', true, 'Friday 星期五 → Saturday 星期六。'),
      C('「hour」指的是？', ['小时', '分钟', '秒钟', '天'], 0, 'hour 小时；minute 分钟；second 秒。'),
      O('拼出单词「星期／周」：', ['w', 'e', 'e', 'k'], 'week 一周。', ['r'])
    ]
  };

  global.BANK = global.BANK || {};
  global.BANK.english = B;
})(window);
