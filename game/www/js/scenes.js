/* scenes.js —— 任务进度场景系统（SVG 场景 + 原创图片角色贴图 game/www/img/*.png）
   参考视频的「世界旅程」拆成 6 幕进度场景，随本关答题进度 0% → 100% 依次推进：
     0-17%  蘑菇草甸   (meadow)  粉/紫大蘑菇、树屋、路牌、细雨
     17-33% 池塘木桥   (pond)    池塘荷叶、木栈桥、芦苇、水波
     33-50% 悬崖瀑布   (cliff)   双崖索桥、瀑布、松树
     50-67% 冰雪洞窟   (ice)     冰晶、倒挂冰棱、雪蘑菇、雪原
     67-83% 答题赛道   (race)    沥青赛道、红白路缘、看台、终点旗（答对赛车冲刺）
     83-100% 星之门    (star)    夜空、弯月、答案之门、云海
   场景美术为原创几何 SVG（粗描边 + 糖果色）；角色（小勇士 / 果冻小怪 / 赛车）
   为原创生成的透明 PNG 贴图，由 battle.js 的 b-actors 层按场景挂载。 */
(function (global) {
  'use strict';

  var SCENES = [
    { key: 'meadow', name: '蘑菇草甸', weather: 'rain', tip: '细雨里的大蘑菇林' },
    { key: 'pond', name: '池塘木桥', weather: 'petal', tip: '荷叶漂在木栈桥边' },
    { key: 'cliff', name: '悬崖瀑布', weather: 'mist', tip: '双崖之间拉起索桥' },
    { key: 'ice', name: '冰雪洞窟', weather: 'snow', tip: '冰晶挂满了洞口' },
    { key: 'race', name: '答题赛道', weather: 'speed', tip: '答对一题，赛车往前冲一截' },
    { key: 'star', name: '星之门', weather: 'firefly', tip: '云海尽头亮起答案之门' }
  ];

  /** 进度 → 场景序号：done/total 落在哪一幕（6 幕均分，最后一题完成时仍在第 6 幕） */
  function index(done, total) {
    var t = Math.max(1, total || 1), d = Math.max(0, Math.min(t, done || 0));
    return Math.min(SCENES.length - 1, Math.floor(d / t * SCENES.length));
  }
  function get(i) { return SCENES[Math.max(0, Math.min(SCENES.length - 1, i | 0))]; }
  function names() { return SCENES.map(function (s) { return s.name; }); }

  var SVG_OPEN = '<svg class="b-sc-svg" viewBox="0 0 800 400" preserveAspectRatio="xMidYMax slice" aria-hidden="true">';

  /* ---------------- 远景层 ---------------- */
  function far(key) {
    if (key === 'meadow') {
      return SVG_OPEN +
        '<path fill="#9FE0C0" opacity=".7" d="M0 248 Q110 196 230 234 T480 212 T800 238 L800 300 L0 300Z"/>' +
        '<g fill="#7FD2B2" opacity=".75">' +
        '<path d="M84 246 q4 -34 28 -34 q24 0 28 34 z"/><rect x="106" y="244" width="12" height="40" rx="5"/>' +
        '<path d="M262 242 q5 -42 32 -42 q27 0 32 42 z"/><rect x="286" y="240" width="14" height="46" rx="5"/>' +
        '<path d="M452 246 q4 -32 26 -32 q22 0 26 32 z"/><rect x="472" y="244" width="12" height="40" rx="5"/>' +
        '<path d="M636 242 q5 -44 34 -44 q29 0 34 44 z"/><rect x="662" y="240" width="14" height="46" rx="5"/>' +
        '</g></svg>';
    }
    if (key === 'pond') {
      return SVG_OPEN +
        '<path fill="#9BE3D2" opacity=".6" d="M0 244 Q160 190 320 232 T640 206 T800 236 L800 300 L0 300Z"/>' +
        '<g fill="#6ECFB8" opacity=".65">' +
        '<path d="M120 244 q6 -52 36 -52 q30 0 36 52 z"/><rect x="148" y="240" width="16" height="46" rx="6"/>' +
        '<path d="M420 240 q6 -46 34 -46 q28 0 34 46 z"/><rect x="446" y="236" width="16" height="50" rx="6"/>' +
        '<path d="M628 246 q5 -40 30 -40 q25 0 30 40 z"/><rect x="650" y="242" width="14" height="44" rx="6"/>' +
        '</g></svg>';
    }
    if (key === 'cliff') {
      return SVG_OPEN +
        '<path fill="#8FC9E8" opacity=".55" d="M0 232 L120 150 L230 226 L340 168 L470 240 L600 160 L720 236 L800 196 L800 300 L0 300Z"/>' +
        '<path fill="#B8DCF2" opacity=".65" d="M0 252 L150 196 L290 246 L420 206 L590 252 L760 212 L800 236 L800 300 L0 300Z"/></svg>';
    }
    if (key === 'ice') {
      return SVG_OPEN +
        '<path fill="#B7D6F2" opacity=".6" d="M0 250 L90 150 L170 210 L260 122 L360 218 L470 148 L560 224 L660 138 L760 220 L800 196 L800 300 L0 300Z"/>' +
        '<path fill="#D8EAFA" opacity=".75" d="M0 262 L130 196 L250 250 L380 188 L520 256 L660 200 L800 252 L800 300 L0 300Z"/></svg>';
    }
    if (key === 'race') {
      return SVG_OPEN +
        /* 远山 */
        '<path fill="#9FE0C0" opacity=".6" d="M0 240 Q140 176 300 226 T620 204 T800 232 L800 300 L0 300Z"/>' +
        /* 看台：顶棚 + 观众色块 */
        '<g stroke="#4A3B2C" stroke-width="3" stroke-linejoin="round">' +
        '<path fill="#F58FB5" d="M44 236 L188 236 L172 214 L60 214 Z"/>' +
        '<rect fill="#F3D2AC" x="56" y="236" width="120" height="52" rx="6"/>' +
        '</g>' +
        '<g fill="#FFD166"><rect x="66" y="244" width="10" height="10" rx="2"/><rect x="86" y="244" width="10" height="10" rx="2"/><rect x="106" y="244" width="10" height="10" rx="2"/><rect x="126" y="244" width="10" height="10" rx="2"/><rect x="146" y="244" width="10" height="10" rx="2"/>' +
        '<rect x="66" y="262" width="10" height="10" rx="2" fill="#9BE6FF"/><rect x="86" y="262" width="10" height="10" rx="2" fill="#FF8FB5"/><rect x="106" y="262" width="10" height="10" rx="2" fill="#A5E88E"/><rect x="126" y="262" width="10" height="10" rx="2" fill="#FFD166"/><rect x="146" y="262" width="10" height="10" rx="2" fill="#C9B8F5"/></g>' +
        /* 广告牌 */
        '<g stroke="#4A3B2C" stroke-width="3">' +
        '<rect fill="#D9A86A" x="524" y="244" width="8" height="44" rx="3"/><rect fill="#D9A86A" x="592" y="244" width="8" height="44" rx="3"/>' +
        '<rect fill="#FFF1D6" x="500" y="212" width="124" height="36" rx="7"/>' +
        '</g>' +
        '<g fill="none" stroke="#4C7EEB" stroke-width="4" stroke-linecap="round"><path d="M514 230 h20"/><path d="M540 230 h20" stroke="#F58FB5"/><path d="M566 230 h20" stroke="#FFD166"/><path d="M592 230 h20" stroke="#6BCB77"/></g>' +
        /* 松树与气球 */
        '<g stroke="#4A3B2C" stroke-width="3" stroke-linejoin="round">' +
        '<path fill="#B9855B" d="M700 252 L708 252 L708 282 L700 282 Z"/>' +
        '<path fill="#4FA866" d="M704 198 L730 248 L678 248 Z"/><path fill="#4FA866" d="M704 214 L734 266 L674 266 Z"/>' +
        '</g>' +
        '</svg>';
    }
    return SVG_OPEN +
      '<g fill="#FFF7C8">' +
      '<circle cx="60" cy="72" r="2.6"/><circle cx="140" cy="128" r="2"/><circle cx="240" cy="64" r="3"/>' +
      '<circle cx="330" cy="120" r="2"/><circle cx="420" cy="52" r="2.6"/><circle cx="520" cy="104" r="2.2"/>' +
      '<circle cx="610" cy="60" r="3"/><circle cx="700" cy="118" r="2"/><circle cx="760" cy="58" r="2.4"/>' +
      '<circle cx="100" cy="196" r="2"/><circle cx="210" cy="180" r="1.8"/><circle cx="690" cy="188" r="2"/>' +
      '</g>' +
      '<path fill="none" stroke="#9F8CFF" stroke-width="18" stroke-linecap="round" opacity=".32" d="M-20 150 Q160 84 340 142 T700 116 T840 150"/>' +
      '<path fill="none" stroke="#7BE0FF" stroke-width="8" stroke-linecap="round" opacity=".38" d="M-20 168 Q180 106 360 156 T700 134 T840 168"/>' +
      '<path fill="#FFF2B0" d="M690 44 a34 34 0 1 0 20 62 a28 28 0 1 1 -20 -62 z"/></svg>';
  }

  /* ---------------- 中景层（重头戏，全部原创几何） ---------------- */
  var S = 'stroke="#4A3B2C" stroke-width="3" stroke-linejoin="round"';
  function mid(key) {
    if (key === 'meadow') {
      return SVG_OPEN +
        /* 灌木 */
        '<g fill="#93DA6E" stroke="#3E7D4A" stroke-width="3">' +
        '<path d="M36 290 q0 -34 34 -34 q10 -24 38 -14 q26 -20 46 6 q30 0 30 42 z"/>' +
        '<path d="M296 292 q0 -26 26 -26 q12 -20 34 -10 q22 -12 36 8 q22 2 22 28 z"/>' +
        '<path d="M616 292 q0 -30 28 -30 q12 -22 36 -12 q24 -10 38 10 q22 2 22 32 z"/>' +
        '</g>' +
        /* 粉色大蘑菇 */
        '<g ' + S + '>' +
        '<path fill="#F8CBDD" d="M118 284 Q114 214 142 214 Q170 214 166 284 Z"/>' +
        '<path fill="#F58FB5" d="M56 214 Q142 116 228 214 Q142 240 56 214 Z"/>' +
        '<circle fill="#FFF4F8" stroke="none" cx="108" cy="186" r="10"/><circle fill="#FFF4F8" stroke="none" cx="158" cy="172" r="13"/><circle fill="#FFF4F8" stroke="none" cx="192" cy="204" r="8"/>' +
        '</g>' +
        /* 紫色大蘑菇 */
        '<g ' + S + '>' +
        '<path fill="#DCCBF7" d="M548 284 Q544 208 574 208 Q604 208 600 284 Z"/>' +
        '<path fill="#9A7BE0" d="M484 210 Q574 102 664 210 Q574 240 484 210 Z"/>' +
        '<circle fill="#F1E9FF" stroke="none" cx="546" cy="178" r="11"/><circle fill="#F1E9FF" stroke="none" cx="594" cy="164" r="14"/><circle fill="#F1E9FF" stroke="none" cx="626" cy="198" r="8"/>' +
        '</g>' +
        /* 树屋 */
        '<g ' + S + '>' +
        '<path fill="#E2B27A" d="M346 292 Q340 236 352 214 L388 214 Q400 236 394 292 Z"/>' +
        '<rect fill="#FFF1D6" x="352" y="214" width="36" height="36" rx="7"/>' +
        '<path fill="#C97B4A" d="M332 220 L370 174 L408 220 Z"/>' +
        '<rect fill="#8B5A2B" x="363" y="232" width="14" height="18" rx="4"/>' +
        '<circle fill="#FFE9A8" stroke="none" cx="370" cy="206" r="5"/>' +
        '</g>' +
        /* 路牌 */
        '<g ' + S + '>' +
        '<rect fill="#D9A86A" x="700" y="236" width="8" height="52" rx="3"/>' +
        '<path fill="#F5D7A6" d="M668 230 L724 230 L740 244 L724 258 L668 258 Z"/>' +
        '</g>' +
        /* 草簇与小野花 */
        '<g fill="#5FBF72" stroke="none"><path d="M16 296 l5 -16 l5 16 z M28 296 l4 -12 l4 12 z M404 296 l5 -14 l5 14 z M742 296 l5 -16 l5 16 z"/></g>' +
        '<g fill="#FF8FB5" stroke="none"><circle cx="262" cy="282" r="4"/><circle cx="672" cy="264" r="4"/><circle cx="676" cy="282" r="3"/></g>' +
        '</svg>';
    }
    if (key === 'pond') {
      return SVG_OPEN +
        /* 垂柳 */
        '<g ' + S + '>' +
        '<path fill="#B9855B" d="M64 292 Q58 232 78 214 Q98 232 92 292 Z"/>' +
        '<path fill="#8FD46A" d="M10 202 Q78 122 148 202 Q80 222 10 202 Z"/>' +
        '</g>' +
        '<g fill="none" stroke="#5FBF72" stroke-width="3" stroke-linecap="round">' +
        '<path d="M40 204 q-10 34 2 58"/><path d="M94 206 q-12 30 0 52"/><path d="M124 198 q10 32 4 54"/></g>' +
        /* 池塘 */
        '<ellipse cx="300" cy="296" rx="184" ry="30" fill="#63CFF2" stroke="#2F8EB8" stroke-width="3"/>' +
        '<ellipse cx="300" cy="291" rx="146" ry="18" fill="#9BE6FF" opacity=".55"/>' +
        '<ellipse class="m-ripple" cx="300" cy="296" rx="104" ry="12" fill="none" stroke="#FFFFFF" stroke-width="2" opacity=".6"/>' +
        /* 木栈桥（横跨池塘左半） */
        '<g fill="#D9A05B" stroke="#7A4B22" stroke-width="3">' +
        '<rect x="132" y="272" width="30" height="9" rx="4"/><rect x="170" y="270" width="30" height="9" rx="4"/>' +
        '<rect x="208" y="268" width="30" height="9" rx="4"/><rect x="246" y="266" width="30" height="9" rx="4"/>' +
        '<rect x="284" y="266" width="30" height="9" rx="4"/><rect x="322" y="268" width="30" height="9" rx="4"/>' +
        '<rect x="360" y="270" width="30" height="9" rx="4"/><rect x="398" y="272" width="30" height="9" rx="4"/>' +
        '</g>' +
        '<rect x="132" y="276" width="296" height="5" rx="2" fill="#A66E42"/>' +
        /* 荷叶与荷花 */
        '<ellipse cx="246" cy="304" rx="26" ry="8" fill="#6BCB77" stroke="#3E9C57" stroke-width="2"/>' +
        '<ellipse cx="350" cy="310" rx="22" ry="7" fill="#6BCB77" stroke="#3E9C57" stroke-width="2"/>' +
        '<g stroke="#C2477C" stroke-width="2"><path fill="#FF9CC4" d="M224 298 q8 -18 18 -2 q8 -16 16 2 q-16 8 -34 0 z"/></g>' +
        '<g stroke="#C2477C" stroke-width="2"><path fill="#FFB3D2" d="M336 304 q6 -14 14 -2 q6 -12 12 2 q-12 6 -26 0 z"/></g>' +
        /* 芦苇 */
        '<g fill="none" stroke="#4E9E5C" stroke-width="3" stroke-linecap="round">' +
        '<path d="M470 294 q-4 -30 2 -50"/><path d="M486 294 q2 -34 -2 -56"/><path d="M502 294 q-2 -26 4 -44"/></g>' +
        '<g fill="#B9855B"><ellipse cx="472" cy="242" rx="4" ry="10"/><ellipse cx="484" cy="236" rx="4" ry="11"/><ellipse cx="506" cy="248" rx="4" ry="9"/></g>' +
        /* 右侧斑点大蘑菇 */
        '<g ' + S + '>' +
        '<path fill="#F3D2B5" d="M618 288 Q614 218 646 218 Q678 218 674 288 Z"/>' +
        '<path fill="#F2A36B" d="M574 220 Q646 132 718 220 Q646 244 574 220 Z"/>' +
        '<circle fill="#FFF4E4" stroke="none" cx="622" cy="196" r="10"/><circle fill="#FFF4E4" stroke="none" cx="664" cy="184" r="12"/><circle fill="#FFF4E4" stroke="none" cx="692" cy="212" r="7"/>' +
        '</g>' +
        /* 前景草丛 */
        '<g fill="#5FBF72" stroke="none"><path d="M20 296 l6 -18 l6 18 z M540 296 l5 -14 l5 14 z M756 296 l6 -18 l6 18 z"/></g>' +
        '</svg>';
    }
    if (key === 'cliff') {
      return SVG_OPEN +
        /* 瀑布（远景水道） */
        '<path fill="#A6E2FF" d="M372 150 L428 150 L444 292 L356 292 Z"/>' +
        '<g fill="none" stroke="#FFFFFF" stroke-width="3" opacity=".8">' +
        '<path class="m-fall" d="M386 154 L382 288"/><path class="m-fall" d="M400 152 L400 290"/><path class="m-fall" d="M414 154 L420 288"/></g>' +
        /* 水面 */
        '<ellipse cx="400" cy="304" rx="214" ry="20" fill="#7FD4F5" stroke="#2F8EB8" stroke-width="3"/>' +
        '<ellipse class="m-ripple" cx="400" cy="303" rx="120" ry="10" fill="none" stroke="#FFFFFF" stroke-width="2" opacity=".65"/>' +
        /* 左崖 */
        '<g ' + S + '>' +
        '<path fill="#F3D2AC" d="M0 302 L0 252 Q74 240 152 252 L212 264 L216 302 Z"/>' +
        '<path fill="#8ED98A" d="M0 264 Q74 246 170 258 L214 270 L208 284 Q104 270 0 282 Z"/>' +
        '</g>' +
        /* 右崖 */
        '<g ' + S + '>' +
        '<path fill="#F3D2AC" d="M800 302 L800 248 Q728 236 648 250 L588 262 L584 302 Z"/>' +
        '<path fill="#8ED98A" d="M800 260 Q728 242 646 256 L586 268 L594 282 Q700 268 800 280 Z"/>' +
        '</g>' +
        /* 索桥：两根弯绳 + 6 块木板 */
        '<g fill="none" stroke="#8B5A2B" stroke-width="3" stroke-linecap="round">' +
        '<path d="M214 260 Q400 288 586 258"/><path d="M214 272 Q400 300 586 270"/></g>' +
        '<g fill="#D9A05B" stroke="#7A4B22" stroke-width="2">' +
        '<rect x="246" y="266" width="22" height="7" rx="3"/><rect x="292" y="272" width="22" height="7" rx="3"/>' +
        '<rect x="338" y="276" width="22" height="7" rx="3"/><rect x="384" y="278" width="22" height="7" rx="3"/>' +
        '<rect x="430" y="276" width="22" height="7" rx="3"/><rect x="476" y="272" width="22" height="7" rx="3"/>' +
        '<rect x="522" y="266" width="22" height="7" rx="3"/></g>' +
        /* 崖顶松树与蘑菇 */
        '<g ' + S + '>' +
        '<path fill="#B9855B" d="M92 252 L98 252 L98 280 L92 280 Z"/>' +
        '<path fill="#4FA866" d="M95 196 L122 246 L68 246 Z"/><path fill="#4FA866" d="M95 214 L126 264 L64 264 Z"/>' +
        '</g>' +
        '<g ' + S + '>' +
        '<path fill="#F8CBDD" d="M706 252 Q702 226 720 226 Q738 226 734 252 Z"/>' +
        '<path fill="#F58FB5" d="M676 228 Q720 178 764 228 Q720 242 676 228 Z"/>' +
        '</g>' +
        '</svg>';
    }
    if (key === 'ice') {
      return SVG_OPEN +
        /* 顶部倒挂冰棱 */
        '<g fill="#D9F2FF" stroke="#7FB8E0" stroke-width="2">' +
        '<path d="M40 0 L68 0 L54 58 Z"/><path d="M120 0 L142 0 L131 40 Z"/><path d="M260 0 L292 0 L276 72 Z"/>' +
        '<path d="M520 0 L548 0 L534 52 Z"/><path d="M660 0 L690 0 L675 66 Z"/><path d="M752 0 L776 0 L764 44 Z"/>' +
        '</g>' +
        /* 冰晶簇（左） */
        '<g stroke="#5E9FD0" stroke-width="3" stroke-linejoin="round">' +
        '<path fill="#BFE9FF" d="M96 292 L112 196 L134 292 Z"/>' +
        '<path fill="#E4F6FF" d="M134 292 L160 168 L182 292 Z"/>' +
        '<path fill="#A9DFFF" d="M182 292 L198 214 L216 292 Z"/>' +
        '</g>' +
        /* 冰晶簇（右） */
        '<g stroke="#5E9FD0" stroke-width="3" stroke-linejoin="round">' +
        '<path fill="#A9DFFF" d="M604 292 L622 208 L642 292 Z"/>' +
        '<path fill="#E4F6FF" d="M642 292 L672 160 L700 292 Z"/>' +
        '<path fill="#BFE9FF" d="M700 292 L718 220 L736 292 Z"/>' +
        '</g>' +
        /* 冻湖 */
        '<ellipse cx="400" cy="300" rx="176" ry="22" fill="#9FDCF7" stroke="#5E9FD0" stroke-width="3"/>' +
        '<ellipse cx="400" cy="297" rx="128" ry="12" fill="#D4F1FF" opacity=".7"/>' +
        '<path d="M320 298 l40 -8 l50 10 l46 -8" fill="none" stroke="#FFFFFF" stroke-width="2" opacity=".8"/>' +
        /* 雪顶蘑菇 */
        '<g ' + S + '>' +
        '<path fill="#E9F4FF" d="M466 294 Q462 250 486 250 Q510 250 506 294 Z"/>' +
        '<path fill="#F7FCFF" d="M438 254 Q486 198 534 254 Q486 272 438 254 Z"/>' +
        '<path fill="#9FDCF7" stroke="none" d="M462 226 q24 -14 48 0 q-24 8 -48 0 z"/>' +
        '</g>' +
        /* 雪堆 */
        '<g fill="#FFFFFF" stroke="#A9CBE6" stroke-width="2">' +
        '<path d="M232 294 q28 -30 64 -10 q26 -18 54 10 z"/><path d="M556 294 q24 -26 54 -8 q20 -14 44 8 z"/></g>' +
        '</svg>';
    }
    if (key === 'race') {
      return SVG_OPEN +
        /* 终点拱门（右）：双柱 + 格子横幅 */
        '<g stroke="#4A3B2C" stroke-width="3" stroke-linejoin="round">' +
        '<rect fill="#E9E4FF" x="668" y="158" width="16" height="134" rx="5"/>' +
        '<rect fill="#E9E4FF" x="776" y="158" width="16" height="134" rx="5"/>' +
        '<rect fill="#FFF1D6" x="646" y="128" width="168" height="34" rx="7"/>' +
        '</g>' +
        '<g fill="#4A3B2C">' +
        '<rect x="652" y="134" width="8" height="8"/><rect x="668" y="134" width="8" height="8" opacity=".25"/>' +
        '<rect x="684" y="134" width="8" height="8"/><rect x="700" y="134" width="8" height="8" opacity=".25"/>' +
        '<rect x="716" y="134" width="8" height="8"/><rect x="732" y="134" width="8" height="8" opacity=".25"/>' +
        '<rect x="748" y="134" width="8" height="8"/><rect x="764" y="134" width="8" height="8" opacity=".25"/>' +
        '<rect x="780" y="134" width="8" height="8"/><rect x="796" y="134" width="8" height="8" opacity=".25"/>' +
        '</g>' +
        '<text x="730" y="159" text-anchor="middle" font-size="17" font-weight="800" fill="#4A3B2C" font-family="Arial, sans-serif">FINISH</text>' +
        /* 起点旗（左） */
        '<g stroke="#4A3B2C" stroke-width="3" stroke-linejoin="round">' +
        '<rect fill="#8B5A2B" x="52" y="212" width="6" height="80" rx="3"/>' +
        '<path fill="#FF8FB5" d="M58 214 L110 228 L58 242 Z"/>' +
        '</g>' +
        /* 轮胎堆与路锥 */
        '<g stroke="#4A3B2C" stroke-width="2.5">' +
        '<ellipse fill="#3C4048" cx="250" cy="284" rx="22" ry="8"/>' +
        '<ellipse fill="#545A64" cx="250" cy="276" rx="22" ry="8"/>' +
        '<ellipse fill="#3C4048" cx="250" cy="268" rx="22" ry="8"/>' +
        '</g>' +
        '<g stroke="#C97B1A" stroke-width="2.5">' +
        '<path fill="#FF8A3C" d="M330 288 L338 262 L354 262 L362 288 Z"/>' +
        '<rect fill="#FFF3B0" x="336" y="272" width="20" height="6" rx="2" stroke="none"/>' +
        '<path fill="#FF8A3C" d="M446 288 L452 268 L464 268 L470 288 Z"/>' +
        '</g>' +
        /* 维修站小屋（右后） */
        '<g stroke="#4A3B2C" stroke-width="3" stroke-linejoin="round">' +
        '<rect fill="#F3D2AC" x="520" y="240" width="90" height="52" rx="6"/>' +
        '<path fill="#4C7EEB" d="M512 244 L565 216 L618 244 Z"/>' +
        '<rect fill="#FFF1D6" x="536" y="256" width="26" height="22" rx="4"/>' +
        '</g>' +
        '</svg>';
    }
    /* star —— 答案之门 */
    return SVG_OPEN +
      /* 云海 */
      '<g fill="#DCE8FF" opacity=".85">' +
      '<path d="M0 292 q40 -40 96 -20 q40 -44 104 -16 q50 -22 100 12 q46 -14 84 24 z"/>' +
      '<path d="M420 296 q44 -46 110 -24 q42 -44 108 -14 q52 -22 108 18 q36 4 54 20 z"/>' +
      '</g>' +
      /* 台阶 */
      '<g fill="#C9C3F0" stroke="#6E5FB8" stroke-width="3">' +
      '<rect x="286" y="286" width="228" height="12" rx="4"/><rect x="308" y="272" width="184" height="14" rx="4"/>' +
      '</g>' +
      /* 答案之门（双柱 + 拱楣 + 门洞光） */
      '<g stroke="#5B4A9E" stroke-width="4" stroke-linejoin="round">' +
      '<rect fill="#E9E4FF" x="322" y="130" width="34" height="146" rx="6"/>' +
      '<rect fill="#E9E4FF" x="444" y="130" width="34" height="146" rx="6"/>' +
      '<path fill="#D7D0FA" d="M316 142 Q400 70 484 142 L484 168 Q400 104 316 168 Z"/>' +
      '</g>' +
      /* 门洞光幕 */
      '<path fill="url(#bgGate)" d="M356 276 L356 170 Q400 128 444 170 L444 276 Z"/>' +
      '<defs><linearGradient id="bgGate" x1="0" y1="1" x2="0" y2="0">' +
      '<stop offset="0" stop-color="#9BE6FF" stop-opacity=".35"/><stop offset="1" stop-color="#FFF6C2" stop-opacity=".95"/>' +
      '</linearGradient></defs>' +
      '<circle cx="400" cy="206" r="20" fill="#FFF8D0" opacity=".92"/>' +
      '<path d="M400 192 l4 10 l11 1 l-8 7 l3 11 l-10 -6 l-10 6 l3 -11 l-8 -7 l11 -1 z" fill="#FFC94D" stroke="#B8860B" stroke-width="2"/>' +
      /* 侧灯与星点 */
      '<g fill="#FFF1A8"><circle cx="300" cy="176" r="7"/><circle cx="500" cy="176" r="7"/><circle cx="286" cy="242" r="5"/><circle cx="514" cy="242" r="5"/></g>' +
      '<g fill="#FFF7C8"><circle cx="120" cy="120" r="3"/><circle cx="210" cy="86" r="2.4"/><circle cx="620" cy="96" r="3"/><circle cx="700" cy="140" r="2.4"/></g>' +
      '</svg>';
  }

  /* ---------------- 进度信物（答对一题点亮一处） ---------------- */
  function bloom(key) {
    if (key === 'meadow') {
      return '<svg viewBox="0 0 40 44" aria-hidden="true"><path d="M20 44 V24" stroke="#4E9E5C" stroke-width="3" stroke-linecap="round"/>' +
        '<path d="M20 32 q-10 0 -12 -10 q10 0 12 10 z" fill="#7BD06B"/>' +
        '<g fill="#FF8FB5" stroke="#C2477C" stroke-width="2"><circle cx="20" cy="12" r="7"/><circle cx="9" cy="17" r="6"/><circle cx="31" cy="17" r="6"/><circle cx="15" cy="6" r="6"/><circle cx="25" cy="6" r="6"/></g>' +
        '<circle cx="20" cy="13" r="4" fill="#FFD166"/></svg>';
    }
    if (key === 'pond') {
      return '<svg viewBox="0 0 44 40" aria-hidden="true"><ellipse cx="22" cy="32" rx="18" ry="6" fill="#6BCB77" stroke="#3E9C57" stroke-width="2"/>' +
        '<g fill="#FF9CC4" stroke="#C2477C" stroke-width="2"><path d="M22 8 q7 10 0 16 q-7 -6 0 -16 z"/><path d="M10 14 q9 2 12 10 q-10 0 -12 -10 z"/><path d="M34 14 q-9 2 -12 10 q10 0 12 -10 z"/></g>' +
        '<circle cx="22" cy="22" r="3" fill="#FFE082"/></svg>';
    }
    if (key === 'cliff') {
      return '<svg viewBox="0 0 40 48" aria-hidden="true"><rect x="17" y="10" width="5" height="36" rx="2" fill="#8B5A2B"/>' +
        '<path d="M22 12 L38 18 L22 24 Z" fill="#FFB347" stroke="#C97B1A" stroke-width="2"/>' +
        '<circle cx="19" cy="8" r="6" fill="#FFE58F" stroke="#E0A800" stroke-width="2"/></svg>';
    }
    if (key === 'ice') {
      return '<svg viewBox="0 0 40 46" aria-hidden="true"><g stroke="#5E9FD0" stroke-width="2" stroke-linejoin="round">' +
        '<path d="M8 44 L14 16 L22 44 Z" fill="#BFE9FF"/><path d="M16 44 L24 6 L32 44 Z" fill="#E4F6FF"/>' +
        '<path d="M26 44 L31 22 L36 44 Z" fill="#A9DFFF"/></g></svg>';
    }
    if (key === 'race') {
      return '<svg viewBox="0 0 40 44" aria-hidden="true"><rect x="18" y="10" width="4" height="34" rx="2" fill="#8B5A2B"/>' +
        '<g stroke="#4A3B2C" stroke-width="1.6" stroke-linejoin="round"><path fill="#4A3B2C" d="M22 8 L38 12 L22 16 Z"/>' +
        '<path fill="#FFFFFF" d="M22 16 L38 20 L22 24 Z"/></g></svg>';
    }
    return '<svg viewBox="0 0 44 48" aria-hidden="true"><path d="M22 4 l5.6 11.4 l12.6 1.8 l-9.1 8.9 l2.1 12.5 l-11.2 -5.9 l-11.2 5.9 l2.1 -12.5 l-9.1 -8.9 l12.6 -1.8 z" fill="#FFD166" stroke="#C98A1C" stroke-width="2.5" stroke-linejoin="round"/>' +
      '<circle cx="22" cy="23" r="4" fill="#FFF6D6"/></svg>';
  }

  /* ---------------- 结算聚光圈里的「答案之门」徽记 ---------------- */
  function gate() {
    return '<svg viewBox="0 0 120 120" aria-hidden="true">' +
      '<g stroke="#5B4A9E" stroke-width="4" stroke-linejoin="round">' +
      '<rect fill="#F4F1FF" x="28" y="40" width="18" height="62" rx="5"/>' +
      '<rect fill="#F4F1FF" x="74" y="40" width="18" height="62" rx="5"/>' +
      '<path fill="#E4DEFF" d="M24 46 Q60 12 96 46 L96 60 Q60 28 24 60 Z"/>' +
      '</g>' +
      '<path fill="#8FE0FF" opacity=".85" d="M46 100 L46 54 Q60 38 74 54 L74 100 Z"/>' +
      '<circle cx="60" cy="66" r="6" fill="#FFD166" stroke="#C98A1C" stroke-width="2"/>' +
      '<path d="M60 76 L60 94" stroke="#FFD166" stroke-width="4" stroke-linecap="round"/></svg>';
  }

  /* ---------------- 过桥/过场共用的宝箱 ---------------- */
  function chest() {
    return '<svg viewBox="0 0 90 74" aria-hidden="true">' +
      '<g stroke="#5A3A1E" stroke-width="3" stroke-linejoin="round">' +
      '<path fill="#E2A85C" d="M10 34 Q45 0 80 34 Z"/>' +
      '<rect fill="#D9974A" x="10" y="32" width="70" height="38" rx="6"/>' +
      '<rect fill="#F4D27A" x="38" y="38" width="14" height="18" rx="3"/>' +
      '<circle cx="45" cy="47" r="3" fill="#8B5A2B" stroke="none"/>' +
      '</g></svg>';
  }

  /* ---------------- 过桥演出远景（宽幅 1200×400，供 .b-bridge-far 使用） ---------------- */
  function bridgeArt() {
    return '<svg class="b-bridge-svg" viewBox="0 0 1200 400" preserveAspectRatio="xMidYMax slice" aria-hidden="true">' +
      '<path fill="#7FD2B2" opacity=".55" d="M0 250 Q160 196 340 238 T700 214 T1040 242 T1200 226 L1200 300 L0 300Z"/>' +
      '<g fill="#63C4A2" opacity=".65">' +
      '<path d="M120 252 q6 -46 32 -46 q26 0 32 46 z"/><rect x="146" y="248" width="14" height="46" rx="5"/>' +
      '<path d="M520 246 q6 -54 36 -54 q30 0 36 54 z"/><rect x="548" y="242" width="16" height="50" rx="6"/>' +
      '<path d="M930 252 q6 -44 30 -44 q24 0 30 44 z"/><rect x="952" y="248" width="14" height="46" rx="5"/>' +
      '</g>' +
      '<g fill="#8FD46A" stroke="#3E7D4A" stroke-width="3">' +
      '<path d="M280 296 q0 -30 30 -30 q10 -22 34 -12 q24 -18 42 6 q26 0 26 36 z"/>' +
      '<path d="M760 298 q0 -26 26 -26 q12 -20 34 -10 q22 -12 36 8 q22 2 22 28 z"/>' +
      '</g>' +
      '<g stroke="#5A3A32" stroke-width="3" stroke-linejoin="round">' +
      '<path fill="#F8CBDD" d="M398 292 Q394 230 420 230 Q446 230 442 292 Z"/>' +
      '<path fill="#F58FB5" d="M348 230 Q420 138 492 230 Q420 252 348 230 Z"/>' +
      '</g>' +
      '<path fill="#A9E4FF" opacity=".85" d="M0 300 Q200 286 400 300 T800 300 T1200 300 L1200 400 L0 400 Z"/>' +
      '<g fill="none" stroke="#FFFFFF" stroke-width="3" opacity=".65">' +
      '<path class="m-ripple" d="M80 330 q30 -8 60 0 t60 0"/><path class="m-ripple" d="M520 344 q30 -8 60 0 t60 0"/>' +
      '<path class="m-ripple" d="M880 326 q30 -8 60 0 t60 0"/></g>' +
      '</svg>';
  }

  /* 场景内天气粒子（纯 <i>，由 CSS 决定形态与轨迹） */
  function weatherDots(n) {
    var h = '', count = n || 14;
    for (var i = 0; i < count; i++) {
      h += '<i style="left:' + (4 + i * (92 / count)).toFixed(1) + '%;--d:' + (-(i * 0.37)).toFixed(2) +
        's;--t:' + (2.2 + (i % 4) * 0.5).toFixed(2) + 's"></i>';
    }
    return h;
  }

  global.Scenes = {
    list: function () { return SCENES.slice(); },
    get: get, index: index, names: names,
    far: far, mid: mid, bloom: bloom, gate: gate, chest: chest,
    bridgeArt: bridgeArt,
    weatherDots: weatherDots
  };
})(window);
