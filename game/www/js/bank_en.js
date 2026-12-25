/* bank_en.js —— 英语数据表（FRD §3.4，听说读写四维）
   WORDS 每行派生：听音选词 / 看图识词 / 英译汉 / 汉译英 / 字母拼写 / 跟读
   SENTENCES 每行派生：听句选义 / 句子跟读 / 连词成句 / 句型判断
   PHON 用于音标认读与自然拼读；全部离线，插图用 emoji（禁止网络图）。
   字段：[单词, 中文, emoji(可空), 年级, 主题]
*/
(function (global) {
  'use strict';

  var WORDS = [
    /* 颜色 · 数字（1 年级） */
    ['red', '红色', '🔴', 1, 'color'], ['blue', '蓝色', '🔵', 1, 'color'], ['yellow', '黄色', '🟡', 1, 'color'],
    ['green', '绿色', '🟢', 1, 'color'], ['white', '白色', '⚪', 1, 'color'], ['black', '黑色', '⚫', 1, 'color'],
    ['pink', '粉色', '🌸', 1, 'color'], ['orange', '橙色；橙子', '🟠', 1, 'color'], ['brown', '棕色', '🟤', 1, 'color'],
    ['grey', '灰色', '🐭', 1, 'color'], ['one', '一', '1️⃣', 1, 'number'], ['two', '二', '2️⃣', 1, 'number'],
    ['three', '三', '3️⃣', 1, 'number'], ['four', '四', '4️⃣', 1, 'number'], ['five', '五', '5️⃣', 1, 'number'],
    ['six', '六', '6️⃣', 1, 'number'], ['seven', '七', '7️⃣', 1, 'number'], ['eight', '八', '8️⃣', 1, 'number'],
    ['nine', '九', '9️⃣', 1, 'number'], ['ten', '十', '🔟', 1, 'number'],
    /* 动物（1–2 年级） */
    ['cat', '猫', '🐱', 1, 'animal'], ['dog', '狗', '🐶', 1, 'animal'], ['duck', '鸭子', '🦆', 1, 'animal'],
    ['pig', '猪', '🐷', 1, 'animal'], ['hen', '母鸡', '🐔', 1, 'animal'], ['bird', '鸟', '🐦', 1, 'animal'],
    ['fish', '鱼', '🐟', 1, 'animal'], ['bear', '熊', '🐻', 1, 'animal'], ['lion', '狮子', '🦁', 2, 'animal'],
    ['tiger', '老虎', '🐯', 2, 'animal'], ['monkey', '猴子', '🐵', 2, 'animal'], ['elephant', '大象', '🐘', 2, 'animal'],
    ['panda', '熊猫', '🐼', 2, 'animal'], ['rabbit', '兔子', '🐰', 2, 'animal'], ['horse', '马', '🐴', 2, 'animal'],
    ['sheep', '绵羊', '🐑', 2, 'animal'], ['cow', '奶牛', '🐄', 2, 'animal'], ['fox', '狐狸', '🦊', 3, 'animal'],
    ['wolf', '狼', '🐺', 3, 'animal'], ['snake', '蛇', '🐍', 3, 'animal'], ['bee', '蜜蜂', '🐝', 3, 'animal'],
    ['ant', '蚂蚁', '🐜', 3, 'animal'], ['butterfly', '蝴蝶', '🦋', 3, 'animal'], ['frog', '青蛙', '🐸', 3, 'animal'],
    ['whale', '鲸', '🐳', 4, 'animal'], ['shark', '鲨鱼', '🦈', 4, 'animal'], ['eagle', '鹰', '🦅', 4, 'animal'],
    ['turtle', '乌龟', '🐢', 4, 'animal'], ['chick', '小鸡', '🐤', 1, 'animal'], ['goat', '山羊', '🐐', 3, 'animal'],
    /* 水果 · 食物（1–3 年级） */
    ['apple', '苹果', '🍎', 1, 'fruit'], ['pear', '梨', '🍐', 2, 'fruit'], ['peach', '桃子', '🍑', 3, 'fruit'],
    ['banana', '香蕉', '🍌', 2, 'fruit'], ['grape', '葡萄', '🍇', 2, 'fruit'], ['melon', '甜瓜', '🍈', 3, 'fruit'],
    ['lemon', '柠檬', '🍋', 3, 'fruit'], ['cherry', '樱桃', '🍒', 3, 'fruit'], ['strawberry', '草莓', '🍓', 3, 'fruit'],
    ['watermelon', '西瓜', '🍉', 2, 'fruit'], ['mango', '芒果', '🥭', 4, 'fruit'], ['bread', '面包', '🍞', 2, 'food'],
    ['rice', '米饭', '🍚', 2, 'food'], ['egg', '鸡蛋', '🥚', 1, 'food'], ['milk', '牛奶', '🥛', 1, 'food'],
    ['cake', '蛋糕', '🎂', 2, 'food'], ['candy', '糖果', '🍬', 2, 'food'], ['noodles', '面条', '🍜', 3, 'food'],
    ['meat', '肉', '🍖', 3, 'food'], ['soup', '汤', '🍲', 3, 'food'], ['juice', '果汁', '🧃', 3, 'food'],
    ['tea', '茶', '🍵', 3, 'food'], ['water', '水', '💧', 1, 'food'], ['fish food', '鱼食', '', 4, 'food'],
    ['hamburger', '汉堡包', '🍔', 3, 'food'], ['hot dog', '热狗', '🌭', 3, 'food'], ['ice cream', '冰激凌', '🍦', 2, 'food'],
    ['chicken', '鸡肉；小鸡', '🍗', 2, 'food'], ['potato', '土豆', '🥔', 3, 'food'], ['tomato', '西红柿', '🍅', 3, 'food'],
    ['carrot', '胡萝卜', '🥕', 3, 'food'], ['corn', '玉米', '🌽', 3, 'food'], ['onion', '洋葱', '🧅', 4, 'food'],
    ['cookie', '饼干', '🍪', 3, 'food'], ['fruit', '水果', '🍎', 2, 'food'], ['vegetable', '蔬菜', '🥬', 4, 'food'],
    /* 文具 · 学校（2–4 年级） */
    ['book', '书', '📕', 1, 'school'], ['pen', '钢笔', '🖊️', 2, 'school'], ['pencil', '铅笔', '✏️', 2, 'school'],
    ['ruler', '尺子', '📏', 2, 'school'], ['eraser', '橡皮', '', 3, 'school'], ['bag', '书包', '🎒', 2, 'school'],
    ['school', '学校', '🏫', 2, 'school'], ['desk', '书桌', '', 3, 'school'], ['chair', '椅子', '🪑', 3, 'school'],
    ['door', '门', '🚪', 2, 'school'], ['window', '窗户', '🪟', 3, 'school'], ['blackboard', '黑板', '', 4, 'school'],
    ['crayon', '蜡笔', '', 3, 'school'], ['paper', '纸', '📄', 3, 'school'], ['class', '班级；课', '', 3, 'school'],
    ['teacher', '老师', '👩‍🏫', 2, 'school'], ['student', '学生', '🧑‍🎓', 3, 'school'], ['friend', '朋友', '🧑‍🤝‍🧑', 3, 'school'],
    /* 家庭 · 人物（2–4 年级） */
    ['father', '爸爸', '👨', 2, 'family'], ['dad', '爸爸', '👨', 1, 'family'], ['mother', '妈妈', '👩', 2, 'family'],
    ['mum', '妈妈', '👩', 1, 'family'], ['brother', '兄弟', '👦', 3, 'family'], ['sister', '姐妹', '👧', 3, 'family'],
    ['grandpa', '爷爷；外公', '👴', 2, 'family'], ['grandma', '奶奶；外婆', '👵', 2, 'family'],
    ['family', '家庭', '👨‍👩‍👧', 3, 'family'], ['boy', '男孩', '👦', 2, 'people'], ['girl', '女孩', '👧', 2, 'people'],
    ['man', '男人', '👨', 2, 'people'], ['woman', '女人', '👩', 2, 'people'], ['people', '人们', '👥', 4, 'people'],
    ['baby', '婴儿', '👶', 3, 'people'], ['doctor', '医生', '🧑‍⚕️', 3, 'job'], ['nurse', '护士', '', 4, 'job'],
    ['driver', '司机', '🚗', 4, 'job'], ['farmer', '农民', '👨‍🌾', 4, 'job'], ['cook', '厨师', '🧑‍🍳', 4, 'job'],
    ['worker', '工人', '👷', 4, 'job'], ['police', '警察', '👮', 4, 'job'], ['writer', '作家', '🖋️', 5, 'job'],
    ['scientist', '科学家', '🔬', 5, 'job'], ['pupil', '小学生', '', 3, 'people'],
    /* 身体 · 服饰（3–5 年级） */
    ['head', '头', '🗣️', 3, 'body'], ['face', '脸', '', 3, 'body'], ['eye', '眼睛', '👁️', 2, 'body'],
    ['ear', '耳朵', '👂', 2, 'body'], ['nose', '鼻子', '👃', 2, 'body'], ['mouth', '嘴', '👄', 2, 'body'],
    ['hand', '手', '✋', 2, 'body'], ['arm', '手臂', '', 3, 'body'], ['leg', '腿', '', 3, 'body'],
    ['foot', '脚', '🦶', 3, 'body'], ['hair', '头发', '', 3, 'body'], ['shirt', '衬衫', '👕', 4, 'clothes'],
    ['skirt', '短裙', '👗', 4, 'clothes'], ['dress', '连衣裙', '👗', 4, 'clothes'], ['pants', '裤子', '👖', 4, 'clothes'],
    ['shoes', '鞋子', '👟', 3, 'clothes'], ['socks', '袜子', '🧦', 4, 'clothes'], ['hat', '帽子', '👒', 3, 'clothes'],
    ['coat', '外套', '🧥', 4, 'clothes'], ['jacket', '夹克', '🧥', 4, 'clothes'], ['gloves', '手套', '🧤', 4, 'clothes'],
    ['scarf', '围巾', '🧣', 4, 'clothes'],
    /* 自然 · 天气 · 地点（3–5 年级） */
    ['sun', '太阳', '☀️', 2, 'nature'], ['moon', '月亮', '🌙', 2, 'nature'], ['star', '星星', '⭐', 2, 'nature'],
    ['sky', '天空', '🌌', 3, 'nature'], ['cloud', '云', '☁️', 3, 'nature'], ['rain', '雨', '🌧️', 3, 'nature'],
    ['snow', '雪', '❄️', 3, 'nature'], ['wind', '风', '🌬️', 3, 'nature'], ['storm', '暴风雨', '⛈️', 5, 'nature'],
    ['rainbow', '彩虹', '🌈', 4, 'nature'], ['tree', '树', '🌳', 2, 'nature'], ['flower', '花', '🌸', 2, 'nature'],
    ['grass', '草', '', 3, 'nature'], ['leaf', '叶子', '🍃', 4, 'nature'], ['mountain', '山', '⛰️', 4, 'place'],
    ['river', '河流', '', 4, 'place'], ['lake', '湖', '', 4, 'place'], ['sea', '大海', '🌊', 3, 'place'],
    ['beach', '海滩', '🏖️', 4, 'place'], ['farm', '农场', '🚜', 3, 'place'], ['zoo', '动物园', '🦓', 2, 'place'],
    ['park', '公园', '🌳', 2, 'place'], ['home', '家', '🏠', 2, 'place'], ['house', '房子', '🏡', 3, 'place'],
    ['shop', '商店', '🏪', 3, 'place'], ['hospital', '医院', '🏥', 4, 'place'], ['library', '图书馆', '📚', 4, 'place'],
    ['museum', '博物馆', '🏛️', 5, 'place'], ['cinema', '电影院', '🎦', 5, 'place'], ['airport', '机场', '✈️', 5, 'place'],
    ['station', '车站', '🚉', 5, 'place'], ['city', '城市', '🏙️', 5, 'place'], ['world', '世界', '🌍', 5, 'place'],
    ['spring', '春天', '🌱', 3, 'season'], ['summer', '夏天', '🏊', 3, 'season'], ['autumn', '秋天', '🍂', 4, 'season'],
    ['winter', '冬天', '⛄', 3, 'season'], ['sunny', '晴朗的', '☀️', 3, 'weather'], ['cloudy', '多云的', '☁️', 3, 'weather'],
    ['rainy', '下雨的', '🌧️', 3, 'weather'], ['snowy', '下雪的', '❄️', 3, 'weather'], ['windy', '有风的', '🌬️', 4, 'weather'],
    ['hot', '热的', '🥵', 2, 'weather'], ['cold', '冷的', '🥶', 2, 'weather'], ['warm', '温暖的', '', 3, 'weather'],
    ['cool', '凉爽的', '', 3, 'weather'],
    /* 玩具 · 运动 · 活动（3–5 年级） */
    ['ball', '球', '⚽', 1, 'toy'], ['doll', '娃娃', '🪆', 3, 'toy'], ['kite', '风筝', '🪁', 3, 'toy'],
    ['toy', '玩具', '🧸', 2, 'toy'], ['bike', '自行车', '🚲', 3, 'sport'], ['swim', '游泳', '🏊', 3, 'sport'],
    ['run', '跑', '🏃', 2, 'sport'], ['jump', '跳', '', 3, 'sport'], ['climb', '爬', '🧗', 4, 'sport'],
    ['dance', '跳舞', '💃', 3, 'sport'], ['sing', '唱歌', '🎤', 2, 'sport'], ['draw', '画画', '🎨', 3, 'sport'],
    ['read', '读', '📖', 2, 'school'], ['write', '写', '✍️', 2, 'school'], ['play', '玩', '🎮', 2, 'sport'],
    ['sleep', '睡觉', '😴', 3, 'action'], ['eat', '吃', '🍽️', 2, 'action'], ['drink', '喝', '🥤', 3, 'action'],
    ['open', '打开', '', 3, 'action'], ['close', '关闭', '', 3, 'action'], ['look', '看', '👀', 2, 'action'],
    ['listen', '听', '👂', 3, 'action'], ['speak', '说', '🗣️', 3, 'action'], ['sleep', '睡觉', '🛏️', 3, 'action'],
    ['fly', '飞', '🪁', 3, 'action'], ['walk', '走', '🚶', 3, 'action'], ['cook', '做饭', '🍳', 4, 'action'],
    ['wash', '洗', '🧼', 4, 'action'], ['clean', '打扫', '🧹', 4, 'action'], ['study', '学习', '📚', 4, 'action'],
    /* 交通（3–5 年级） */
    ['car', '小汽车', '🚗', 2, 'transport'], ['bus', '公共汽车', '🚌', 2, 'transport'],
    ['taxi', '出租车', '🚕', 3, 'transport'], ['train', '火车', '🚆', 3, 'transport'],
    ['plane', '飞机', '✈️', 3, 'transport'], ['ship', '轮船', '🚢', 4, 'transport'],
    ['boat', '小船', '🚤', 4, 'transport'], ['subway', '地铁', '🚇', 5, 'transport'], ['truck', '卡车', '🚚', 4, 'transport'],
    /* 时间 · 学习用品（4–6 年级） */
    ['morning', '早上', '🌅', 3, 'time'], ['afternoon', '下午', '', 3, 'time'], ['evening', '晚上', '🌃', 3, 'time'],
    ['night', '夜晚', '🌙', 3, 'time'], ['today', '今天', '', 4, 'time'], ['tomorrow', '明天', '', 4, 'time'],
    ['yesterday', '昨天', '', 4, 'time'], ['week', '星期；周', '', 4, 'time'], ['month', '月', '', 4, 'time'],
    ['year', '年', '', 4, 'time'], ['hour', '小时', '', 5, 'time'], ['Monday', '星期一', '', 4, 'week'],
    ['Friday', '星期五', '', 4, 'week'], ['Sunday', '星期日', '', 4, 'week'], ['January', '一月', '', 5, 'month'],
    ['June', '六月', '', 5, 'month'], ['December', '十二月', '', 5, 'month'],
    ['maths', '数学', '🧮', 3, 'subject'], ['English', '英语', '🔤', 3, 'subject'], ['Chinese', '语文', '📜', 3, 'subject'],
    ['music', '音乐', '🎵', 3, 'subject'], ['art', '美术', '🎨', 3, 'subject'], ['PE', '体育', '🏅', 4, 'subject'],
    ['science', '科学', '🔬', 5, 'subject'], ['history', '历史', '🏺', 6, 'subject'],
    /* 形容词 · 其他（4–6 年级） */
    ['big', '大的', '', 2, 'adj'], ['small', '小的', '', 2, 'adj'], ['long', '长的', '', 3, 'adj'],
    ['short', '短的；矮的', '', 3, 'adj'], ['tall', '高的', '', 3, 'adj'], ['old', '老的；旧的', '', 3, 'adj'],
    ['young', '年轻的', '', 4, 'adj'], ['new', '新的', '', 2, 'adj'], ['good', '好的', '', 2, 'adj'],
    ['bad', '坏的', '', 3, 'adj'], ['nice', '好看的', '', 3, 'adj'], ['fine', '好的', '', 3, 'adj'],
    ['happy', '高兴的', '😊', 2, 'adj'], ['sad', '难过的', '😢', 3, 'adj'], ['angry', '生气的', '😠', 4, 'adj'],
    ['tired', '疲劳的', '', 4, 'adj'], ['hungry', '饥饿的', '', 4, 'adj'], ['thirsty', '口渴的', '', 4, 'adj'],
    ['busy', '忙的', '', 4, 'adj'], ['free', '空闲的', '', 5, 'adj'], ['easy', '容易的', '', 5, 'adj'],
    ['difficult', '困难的', '', 5, 'adj'], ['beautiful', '美丽的', '', 4, 'adj'], ['important', '重要的', '', 6, 'adj'],
    ['different', '不同的', '', 6, 'adj'], ['same', '相同的', '', 5, 'adj'], ['clever', '聪明的', '', 5, 'adj'],
    ['friendly', '友好的', '', 5, 'adj'], ['quiet', '安静的', '', 5, 'adj'], ['strong', '强壮的', '', 5, 'adj'],
    ['sweet', '甜的', '', 5, 'adj'], ['delicious', '美味的', '', 5, 'adj']
  ];

  /* [句子, 中文, 年级, 主题] */
  var SENT = [
    ['Hello, I am Li Ming.', '你好，我是李明。', 1, 'greet'],
    ['Good morning, Miss Wang.', '王老师，早上好。', 1, 'greet'],
    ['Thank you very much.', '非常感谢。', 1, 'polite'],
    ['Sorry, I am late.', '对不起，我迟到了。', 2, 'polite'],
    ['What is this? It is a pen.', '这是什么？它是一支钢笔。', 2, 'ask'],
    ['How are you? I am fine.', '你好吗？我很好。', 2, 'greet'],
    ['I like apples.', '我喜欢苹果。', 2, 'like'],
    ['This is my mother.', '这是我的妈妈。', 2, 'family'],
    ['My name is Amy.', '我的名字是艾米。', 1, 'greet'],
    ['How old are you? I am eight.', '你几岁了？我八岁。', 2, 'ask'],
    ['What colour is it? It is red.', '它是什么颜色？它是红色的。', 2, 'colour'],
    ['I have a bag.', '我有一个书包。', 2, 'have'],
    ['Can you swim? Yes, I can.', '你会游泳吗？是的，我会。', 3, 'can'],
    ['There is a cat on the chair.', '椅子上有一只猫。', 3, 'there'],
    ['There are ten books in the bag.', '书包里有十本书。', 3, 'there'],
    ['The bird is in the tree.', '鸟在树上。', 3, 'place'],
    ['I go to school by bus.', '我坐公交车去上学。', 4, 'transport'],
    ['What do you do at the weekend?', '你周末做什么？', 4, 'ask'],
    ['He is my brother.', '他是我的兄弟。', 3, 'family'],
    ['She has long hair.', '她有长头发。', 4, 'describe'],
    ['Do you like music? Yes, I do.', '你喜欢音乐吗？是的，我喜欢。', 3, 'like'],
    ['What is the time? It is seven.', '几点了？七点。', 4, 'time'],
    ['I am watching TV now.', '我现在正在看电视。', 5, 'progressive'],
    ['She is reading a book.', '她正在读书。', 5, 'progressive'],
    ['We had a picnic yesterday.', '我们昨天去野餐了。', 5, 'past'],
    ['I went to the park last Sunday.', '上星期天我去了公园。', 5, 'past'],
    ['He is taller than me.', '他比我高。', 5, 'compare'],
    ['This book is more interesting.', '这本书更有趣。', 6, 'compare'],
    ['I will go to Beijing next year.', '明年我要去北京。', 6, 'future'],
    ['Can I help you? Yes, please.', '需要帮忙吗？好的。', 5, 'polite'],
    ['How do you go to school? By bike.', '你怎么去上学？骑自行车。', 4, 'transport'],
    ['What is your favourite food?', '你最喜欢的食物是什么？', 5, 'like'],
    ['Let us go to school together.', '我们一起去上学吧。', 4, 'let'],
    ['Where is the library? It is near the park.', '图书馆在哪？在公园附近。', 5, 'place'],
    ['How much is this shirt? Ten yuan.', '这件衬衫多少钱？十元。', 5, 'shop'],
    ['What would you like? Some rice.', '你想要什么？一些米饭。', 5, 'food'],
    ['Why do you like pandas? Because they are cute.', '你为什么喜欢熊猫？因为它们可爱。', 5, 'why'],
    ['You should drink more water.', '你应该多喝水。', 6, 'should'],
    ['I am good at maths.', '我擅长数学。', 6, 'school'],
    ['Excuse me, where is the bus stop?', '请问，公交车站在哪儿？', 6, 'place']
  ];

  /* [字母/字母组合, 音标, 例词, 年级] —— 音标认读 / 自然拼读 */
  var PHON = [
    ['a', '/æ/', 'apple', 3], ['e', '/e/', 'egg', 3], ['i', '/ɪ/', 'pig', 3], ['o', '/ɒ/', 'dog', 3], ['u', '/ʌ/', 'cup', 3],
    ['th', '/θ/', 'three', 4], ['sh', '/ʃ/', 'she', 4], ['ch', '/tʃ/', 'chair', 4], ['ph', '/f/', 'phone', 5],
    ['oo', '/uː/', 'food', 4], ['ee', '/iː/', 'tree', 3], ['ai', '/eɪ/', 'rain', 4], ['ay', '/eɪ/', 'day', 4],
    ['oa', '/əʊ/', 'boat', 4], ['ow', '/aʊ/', 'cow', 4], ['ou', '/aʊ/', 'house', 5], ['igh', '/aɪ/', 'light', 5],
    ['ar', '/ɑː/', 'car', 4], ['or', '/ɔː/', 'short', 5], ['er', '/ə/', 'teacher', 5], ['ir', '/ɜː/', 'bird', 5],
    ['ur', '/ɜː/', 'nurse', 6], ['ea', '/iː/', 'sea', 4], ['ie', '/aɪ/', 'pie', 5], ['kn', '/n/', 'knee', 6],
    ['wh', '/w/', 'white', 4], ['ck', '/k/', 'duck', 3], ['ng', '/ŋ/', 'sing', 5], ['tr', '/tr/', 'tree', 4],
    ['dr', '/dr/', 'dress', 4], ['bl', '/bl/', 'blue', 4], ['cl', '/kl/', 'class', 4], ['fl', '/fl/', 'flower', 4],
    ['pl', '/pl/', 'plane', 4], ['st', '/st/', 'star', 4], ['sp', '/sp/', 'spoon', 5], ['sk', '/sk/', 'sky', 4]
  ];

  /* [句子, 是否正确, 说明, 年级] —— 基础句型判断 */
  var GRAM = [
    ['He are a student.', false, '主语是第三人称单数，应该用 is。', 3],
    ['She likes music.', true, '第三人称单数动词加 s，正确。', 4],
    ['I have a apple.', false, 'apple 以元音音素开头，应用 an apple。', 3],
    ['There are two cats.', true, '复数名词用 are，正确。', 3],
    ['He don’t like fish.', false, '第三人称单数否定用 doesn’t。', 5],
    ['We are playing football.', true, '现在进行时结构正确。', 5],
    ['She go to school every day.', false, '应为 She goes to school。', 4],
    ['This is my book.', true, '指示代词与名词单数搭配正确。', 3],
    ['They was at home.', false, '主语是 they，应该用 were。', 5],
    ['I can swim.', true, '情态动词 can 后接动词原形，正确。', 3],
    ['He is taller than I.', true, '比较级 + than 结构正确。', 6],
    ['What a beautiful day!', true, '感叹句 What + a + 形容词 + 名词，正确。', 6],
    ['How a beautiful day!', false, '感叹句应用 What a beautiful day。', 6],
    ['I went to Beijing last year.', true, '一般过去时与 last year 搭配正确。', 5],
    ['She is more taller.', false, '比较级不能同时用 more 和 -er。', 6],
    ['There is some water in the cup.', true, '不可数名词 water 用 is、some，正确。', 5],
    ['He plays the piano.', true, 'play the + 乐器，结构正确。', 5],
    ['I like a dog very much.', false, '表示喜欢一类事物应为 like dogs。', 5]
  ];

  global.BANK_EN = { WORDS: WORDS, SENT: SENT, PHON: PHON, GRAM: GRAM };
})(window);
