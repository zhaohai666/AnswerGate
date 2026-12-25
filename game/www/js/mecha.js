/* v6.2 原创矢量机甲（致敬机甲风格，不使用任何版权角色名与 logo）
   纯内联 SVG：无外部图片、无网络、无第三方库；配色走 CSS 变量，可整套换色。
   viewBox 统一 0 0 120 150，脚底贴 y=150；data-p 标记可动部件（core/eye/rot/part）。 */
var Mecha = (function () {
  var V = 'xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 150"';

  /* 通用：螺栓、装甲分割线、发光核心、目镜 */
  function bolts(xs, y, c) {
    var s = '';
    for (var i = 0; i < xs.length; i++) s += '<circle cx="' + xs[i] + '" cy="' + y + '" r="2.1" fill="' + c + '"/>';
    return s;
  }
  function core(x, y, r, col) {
    return '<g class="mc-core" data-p="core">' +
      '<circle cx="' + x + '" cy="' + y + '" r="' + (r + 5) + '" fill="' + col + '" opacity=".22"/>' +
      '<circle cx="' + x + '" cy="' + y + '" r="' + (r + 2) + '" fill="' + col + '" opacity=".38"/>' +
      '<polygon points="' + pt(x, y, r, 6) + '" fill="' + col + '"/>' +
      '<polygon points="' + pt(x, y, r * 0.5, 6) + '" fill="#fff" opacity=".8"/></g>';
  }
  /* 正多边形顶点串 */
  function pt(cx, cy, r, n, rot) {
    var a = [];
    for (var i = 0; i < n; i++) {
      var t = (Math.PI * 2 * i / n) - Math.PI / 2 + (rot || 0);
      a.push((cx + r * Math.cos(t)).toFixed(1) + ',' + (cy + r * Math.sin(t)).toFixed(1));
    }
    return a.join(' ');
  }
  function legs(hc, lc) {
    return '<g class="mc-leg">' +
      '<polygon points="44,96 60,96 57,124 45,124" fill="' + hc + '"/><polygon points="60,96 76,96 75,124 63,124" fill="' + hc + '"/>' +
      '<rect x="43" y="112" width="15" height="9" rx="2.5" fill="' + lc + '"/><rect x="62" y="112" width="15" height="9" rx="2.5" fill="' + lc + '"/>' +
      '<polygon points="40,124 59,124 61,144 36,144" fill="' + hc + '"/><polygon points="61,124 80,124 84,144 59,144" fill="' + hc + '"/>' +
      '<rect x="34" y="141" width="29" height="8" rx="3" fill="' + lc + '"/><rect x="58" y="141" width="29" height="8" rx="3" fill="' + lc + '"/></g>';
  }
  /* 可飞散零件（击破态） */
  function debris(c1, c2) {
    return '<g class="mc-debris" data-p="part">' +
      '<polygon points="18,54 30,49 27,63 15,60" fill="' + c1 + '"/>' +
      '<polygon points="92,44 106,49 101,61 90,56" fill="' + c2 + '"/>' +
      '<polygon points="24,96 35,93 33,104 22,102" fill="' + c2 + '"/>' +
      '<polygon points="88,100 100,96 102,108 90,109" fill="' + c1 + '"/>' +
      '<circle cx="60" cy="24" r="5" fill="' + c1 + '"/></g>';
  }

  /* ---------- 1. 红蓝重卡首领（主角）---------- */
  function truck() {
    var A = '#1f5fd6', B = '#e32642', C = '#2b3a55', D = '#8fa6c8', E = '#ffd84d';
    return '<svg ' + V + ' class="mc mc-truck" role="img" aria-label="重卡首领机甲">' +
      /* 背挂集装箱（变形结构） */
      '<rect x="30" y="30" width="60" height="52" rx="5" fill="' + C + '" opacity=".92"/>' +
      '<g stroke="' + D + '" stroke-width="1.6" opacity=".55">' +
      '<line x1="38" y1="30" x2="38" y2="82"/><line x1="48" y1="30" x2="48" y2="82"/><line x1="58" y1="30" x2="58" y2="82"/><line x1="68" y1="30" x2="68" y2="82"/><line x1="78" y1="30" x2="78" y2="82"/></g>' +
      /* 双腿（卡车轮轴） */
      legs(A, C) +
      /* 躯干：红色胸甲 + 中网 */
      '<polygon points="34,54 86,54 92,96 28,96" fill="' + B + '"/>' +
      '<polygon points="34,54 86,54 84,66 36,66" fill="' + A + '"/>' +
      '<rect x="40" y="70" width="40" height="4" rx="2" fill="#7d1022" opacity=".8"/>' +
      '<rect x="40" y="78" width="40" height="4" rx="2" fill="#7d1022" opacity=".8"/>' +
      '<rect x="40" y="86" width="40" height="4" rx="2" fill="#7d1022" opacity=".8"/>' +
      bolts([37, 83], 58, D) +
      /* 双臂（轮胎肩 + 炮管拳） */
      '<circle cx="24" cy="58" r="14" fill="' + C + '"/><circle cx="24" cy="58" r="6" fill="' + D + '"/>' +
      '<circle cx="96" cy="58" r="14" fill="' + C + '"/><circle cx="96" cy="58" r="6" fill="' + D + '"/>' +
      '<rect x="12" y="66" width="16" height="30" rx="5" fill="' + A + '"/><rect x="92" y="66" width="16" height="30" rx="5" fill="' + A + '"/>' +
      '<rect x="9" y="94" width="22" height="15" rx="4" fill="' + B + '"/><rect x="89" y="94" width="22" height="15" rx="4" fill="' + B + '"/>' +
      /* 头：蓝色头盔 + 红色目镜 */
      '<polygon points="44,20 76,20 80,44 40,44" fill="' + A + '"/>' +
      '<polygon points="44,20 76,20 74,27 46,27" fill="#5b93f0"/>' +
      '<rect x="43" y="30" width="34" height="9" rx="3" fill="#101a2c"/>' +
      '<g data-p="eye"><rect x="46" y="32" width="11" height="5" rx="2" fill="' + B + '"/><rect x="63" y="32" width="11" height="5" rx="2" fill="' + B + '"/></g>' +
      '<polygon points="52,44 68,44 66,52 54,52" fill="' + D + '"/>' +
      /* 天线 */
      '<line x1="80" y1="22" x2="88" y2="8" stroke="' + D + '" stroke-width="2.4" stroke-linecap="round"/>' +
      '<circle cx="88" cy="7" r="3.2" fill="' + E + '"/>' +
      core(60, 79, 9, E) + debris(A, B) + '</svg>';
  }

  /* ---------- 2. 黄色甲壳虫侦察兵（主角）---------- */
  function scout() {
    var A = '#f7c617', B = '#1b2233', C = '#ffe873', D = '#7fe3ff', E = '#ff8a1f';
    return '<svg ' + V + ' class="mc mc-scout" role="img" aria-label="甲壳虫侦察机甲">' +
      '<g class="mc-wing" data-p="rot">' +
      '<polygon points="20,52 4,30 26,42" fill="' + D + '" opacity=".7"/><polygon points="100,52 116,30 94,42" fill="' + D + '" opacity=".7"/></g>' +
      legs(B, A) +
      /* 甲壳（前翅） */
      '<path d="M28,56 Q60,26 92,56 L92,92 Q60,108 28,92Z" fill="' + A + '"/>' +
      '<path d="M60,30 L60,104" stroke="' + B + '" stroke-width="3"/>' +
      '<path d="M30,64 Q60,52 90,64" stroke="' + B + '" stroke-width="2" fill="none" opacity=".7"/>' +
      '<polygon points="28,56 40,44 44,60" fill="' + C + '"/><polygon points="92,56 80,44 76,60" fill="' + C + '"/>' +
      bolts([36, 84], 86, B) +
      /* 头：黑色面罩 + 大复眼 */
      '<polygon points="42,18 78,18 82,44 38,44" fill="' + B + '"/>' +
      '<g data-p="eye"><ellipse cx="50" cy="31" rx="8" ry="9" fill="' + D + '"/><ellipse cx="70" cy="31" rx="8" ry="9" fill="' + D + '"/>' +
      '<ellipse cx="48" cy="28" rx="3" ry="4" fill="#fff" opacity=".85"/><ellipse cx="68" cy="28" rx="3" ry="4" fill="#fff" opacity=".85"/></g>' +
      '<polygon points="56,44 64,44 62,52 58,52" fill="' + A + '"/>' +
      '<line x1="46" y1="18" x2="40" y2="6" stroke="' + B + '" stroke-width="2.4" stroke-linecap="round"/>' +
      '<line x1="74" y1="18" x2="80" y2="6" stroke="' + B + '" stroke-width="2.4" stroke-linecap="round"/>' +
      '<circle cx="39" cy="5" r="3" fill="' + E + '"/><circle cx="81" cy="5" r="3" fill="' + E + '"/>' +
      core(60, 78, 8, E) + debris(A, B) + '</svg>';
  }

  /* ---------- 3. 紫灰反派首领（BOSS）---------- */
  function tyrant() {
    var A = '#6a3ea8', B = '#3b4256', C = '#b9c4dc', D = '#ff3b6b', E = '#9d7bff';
    return '<svg ' + V + ' class="mc mc-tyrant" role="img" aria-label="紫灰反派首领机甲">' +
      '<g class="mc-cloak"><polygon points="16,50 60,36 104,50 96,132 24,132" fill="' + B + '" opacity=".9"/></g>' +
      legs(B, A) +
      /* 躯干：紫灰重甲 + 交叉肋甲 */
      '<polygon points="30,52 90,52 98,98 22,98" fill="' + A + '"/>' +
      '<polygon points="30,52 90,52 88,64 32,64" fill="' + C + '" opacity=".55"/>' +
      '<path d="M34,70 L60,84 L86,70 M34,84 L60,98 L86,84" stroke="' + B + '" stroke-width="3" fill="none"/>' +
      bolts([34, 86], 56, C) +
      /* 蟹爪臂 */
      '<rect x="6" y="58" width="22" height="26" rx="6" fill="' + B + '"/><rect x="92" y="58" width="22" height="26" rx="6" fill="' + B + '"/>' +
      '<g class="mc-claw"><polygon points="2,86 24,86 20,106 12,112 8,100 2,98" fill="' + A + '"/></g>' +
      '<g class="mc-claw"><polygon points="118,86 96,86 100,106 108,112 112,100 118,98" fill="' + A + '"/></g>' +
      /* 头：尖角盔 + 十字目镜 */
      '<polygon points="46,22 74,22 78,46 42,46" fill="' + B + '"/>' +
      '<polygon points="46,22 30,4 48,18" fill="' + A + '"/><polygon points="74,22 90,4 72,18" fill="' + A + '"/>' +
      '<rect x="44" y="30" width="32" height="8" rx="3" fill="#0d0b1a"/>' +
      '<g data-p="eye"><rect x="47" y="31" width="10" height="6" rx="2" fill="' + D + '"/><rect x="63" y="31" width="10" height="6" rx="2" fill="' + D + '"/></g>' +
      '<polygon points="56,46 64,46 60,56" fill="' + C + '"/>' +
      core(60, 80, 10, E) + debris(A, C) + '</svg>';
  }

  /* ---------- 4. 红灰喷气战机反派 ---------- */
  function jet() {
    var A = '#d93a3a', B = '#5a6577', C = '#9fb0c6', D = '#ffe45e', E = '#7fdcff';
    return '<svg ' + V + ' class="mc mc-jet" role="img" aria-label="喷气战机反派机甲">' +
      /* 后掠主翼 */
      '<polygon points="8,64 46,52 46,80 6,86" fill="' + B + '"/><polygon points="112,64 74,52 74,80 114,86" fill="' + B + '"/>' +
      '<polygon points="8,64 46,52 46,60 12,70" fill="' + A + '"/><polygon points="112,64 74,52 74,60 110,70" fill="' + A + '"/>' +
      /* 机身 */
      '<polygon points="52,30 68,30 74,104 46,104" fill="' + C + '"/>' +
      '<polygon points="52,30 68,30 66,44 54,44" fill="' + A + '"/>' +
      '<rect x="50" y="96" width="20" height="10" rx="3" fill="' + B + '"/>' +
      /* 鸭翼与尾喷 */
      '<polygon points="46,104 30,126 50,116" fill="' + B + '"/><polygon points="74,104 90,126 70,116" fill="' + B + '"/>' +
      '<g class="mc-thrust" data-p="rot"><ellipse cx="55" cy="132" rx="5" ry="12" fill="' + E + '" opacity=".8"/><ellipse cx="65" cy="132" rx="5" ry="12" fill="' + E + '" opacity=".8"/></g>' +
      /* 座舱罩 = 面部目镜 */
      '<polygon points="53,46 67,46 70,64 50,64" fill="#101a2c"/>' +
      '<g data-p="eye"><polygon points="55,50 61,50 62,60 54,60" fill="' + D + '"/><polygon points="65,50 59,50 58,60 66,60" fill="' + D + '"/></g>' +
      /* 机首进气 + 空速管 */
      '<rect x="44" y="66" width="8" height="16" rx="3" fill="' + B + '"/><rect x="68" y="66" width="8" height="16" rx="3" fill="' + B + '"/>' +
      '<line x1="60" y1="22" x2="60" y2="30" stroke="' + C + '" stroke-width="3" stroke-linecap="round"/>' +
      bolts([48, 72], 92, A) +
      core(60, 80, 8, D) + debris(A, B) + '</svg>';
  }

  /* ---------- 5. 齿轮无人机（反派小兵）---------- */
  function drone() {
    var A = '#3c4a5e', B = '#e0662a', C = '#9fb0c6', D = '#7ff0c8';
    return '<svg ' + V + ' class="mc mc-drone" role="img" aria-label="齿轮无人机">' +
      '<g class="mc-rotor" data-p="rot"><rect x="10" y="44" width="42" height="5" rx="2.5" fill="' + C + '"/>' +
      '<rect x="68" y="44" width="42" height="5" rx="2.5" fill="' + C + '"/></g>' +
      '<rect x="56" y="40" width="8" height="24" rx="4" fill="' + A + '"/>' +
      '<circle cx="60" cy="86" r="30" fill="' + A + '"/><circle cx="60" cy="86" r="30" fill="none" stroke="' + C + '" stroke-width="3" stroke-dasharray="5 6"/>' +
      '<polygon points="40,112 34,138 46,126" fill="' + A + '"/><polygon points="80,112 86,138 74,126" fill="' + A + '"/>' +
      '<rect x="44" y="74" width="32" height="12" rx="5" fill="#101a2c"/>' +
      '<g data-p="eye"><circle cx="52" cy="80" r="4.4" fill="' + B + '"/><circle cx="68" cy="80" r="4.4" fill="' + B + '"/></g>' +
      bolts([60], 104, C) +
      core(60, 98, 6, D) + debris(A, B) + '</svg>';
  }

  /* ---------- 钢铁城市天际线（robot 主题场景层）---------- */
  function skyline() {
    var s = '<svg ' + V.replace('viewBox="0 0 120 150"', 'viewBox="0 0 400 120" preserveAspectRatio="none"') + ' class="mc-city" aria-hidden="true">';
    var x = 0, h, w;
    for (var i = 0; i < 16; i++) {
      w = 16 + (i % 4) * 9; h = 40 + ((i * 37) % 62);
      s += '<rect x="' + x + '" y="' + (120 - h) + '" width="' + w + '" height="' + h + '" fill="currentColor" opacity="' + (0.5 + (i % 3) * 0.16).toFixed(2) + '"/>';
      for (var y = 120 - h + 8; y < 112; y += 12) {
        for (var k = x + 4; k < x + w - 5; k += 9) if ((y + k) % 3 === 0) s += '<rect x="' + k + '" y="' + y + '" width="3.4" height="4.4" fill="#ffd76b" opacity=".55"/>';
      }
      if (i % 5 === 2) s += '<line x1="' + (x + w / 2) + '" y1="' + (120 - h) + '" x2="' + (x + w / 2) + '" y2="' + (120 - h - 16) + '" stroke="currentColor" stroke-width="2"/>' +
        '<circle cx="' + (x + w / 2) + '" cy="' + (120 - h - 18) + '" r="2.6" fill="#ff5b7f"/>';
      x += w + 3 + (i % 3) * 5;
      if (x > 392) break;
    }
    return s + '</svg>';
  }

  var MAP = { truck: truck, scout: scout, tyrant: tyrant, jet: jet, drone: drone };
  return {
    svg: function (k) { return (MAP[k] || truck)(); },
    skyline: skyline,
    has: function (k) { return !!MAP[k]; }
  };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = { Mecha: Mecha };
