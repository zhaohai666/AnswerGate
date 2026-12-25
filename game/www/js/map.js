/* map.js —— 关卡地图：蛇形路径、12 关卡节点、星级与解锁状态 */
(function (global) {
  'use strict';

  var COLS = 3;
  var $ = U.$;

  var Map = {
    subj: null,

    render: function (subj) {
      Map.subj = subj;
      var sub = CONTENT.subject(subj);
      var host = $('#mapPath');
      U.clear(host);

      var total = sub.levels.length;
      var maxStars = total * 3;
      $('#mapTitle').innerHTML = sub.ico + ' ' + sub.name;
      $('#mapMeta').textContent = '⭐ ' + Store.starsOf(subj) + ' / ' + maxStars +
        '　·　通关 ' + Store.clearsOf(subj) + '/' + total;
      var got = Store.starsOf(subj);
      $('#mapBarFill').style.width = Math.round(got / maxStars * 100) + '%';
      $('#mapTip').textContent = got >= maxStars ? '全部三星，太强了！' : '答对全部题目可得 3 星';

      sub.levels.forEach(function (lv, i) {
        var row = Math.floor(i / COLS);
        var pos = i % COLS;
        var col = (row % 2 === 0) ? pos : (COLS - 1 - pos);
        var info = Store.levelInfo(subj, lv.n);
        var unlocked = Store.isUnlocked(subj, lv.n);
        var done = !!(info && info.stars >= 1);
        var isCur = unlocked && !done;

        var node = U.el('div', 'node' + (lv.boss ? ' boss' : '') + (done ? ' done' : (isCur ? ' cur' : ' lock')));
        node.style.gridColumn = (col + 1);
        node.style.gridRow = (row + 1);

        /* 连线 */
        var nextI = i + 1;
        if (nextI < total) {
          var nextRow = Math.floor(nextI / COLS);
          if (nextRow === row) {                       // 同行横向连线
            var l = U.el('span', 'link ' + ((row % 2 === 0) ? 'r' : 'l') + (unlocked ? ' on' : ''));
            node.appendChild(l);
          } else {                                     // 行末折返连线
            var d = U.el('span', 'link d' + (unlocked ? ' on' : ''));
            node.appendChild(d);
          }
        }

        var ball = U.el('div', 'ball', lv.boss ? '👹' : (done ? '✓' : (unlocked ? String(lv.n) : '🔒')));
        if (done) ball.textContent = '✓';
        node.appendChild(ball);

        var name = U.el('div', 'n-name', (lv.boss ? 'BOSS·' : '') + lv.name);
        node.appendChild(name);

        var st = U.el('div', 'n-stars');
        for (var s = 1; s <= 3; s++) st.appendChild(U.el('i', (info && info.stars >= s) ? 'on' : '', '★'));
        node.appendChild(st);

        U.on(ball, 'click', function () {
          if (!unlocked) {
            Sound.sfx('wrong');
            U.toast('先通过上一关才能解锁哦 🔒');
            return;
          }
          Sound.sfx('tap');
          App.startLevel(subj, lv.n);
        });

        host.appendChild(node);
      });
    },

    scrollToCurrent: function () {
      var cur = $('#mapPath .node.cur') || $('#mapPath .node:last-child');
      var scroller = U.$('.map-scroll');
      if (cur && scroller) {
        setTimeout(function () {
          scroller.scrollTop = Math.max(0, cur.offsetTop - scroller.clientHeight / 2.4);
        }, 60);
      }
    }
  };

  global.GameMap = Map;
})(window);
