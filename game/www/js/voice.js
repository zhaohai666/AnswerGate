/* voice.js —— 听说读写能力层
   · 朗读：原生离线 TTS（不可用时回退 WebAudio 提示音，仅用于「有声音」而不判错）
   · 采集：原生 SpeechRecognizer（EXTRA_PREFER_OFFLINE），拒绝授权 / 无引擎 / 没听清
     一律归为「系统失败」，不判孩子答错、不收错题、连击不归零（FRD §2.3）
   对外：Voice.tts / Voice.speak / Voice.listen / Voice.judge / Voice.canSay
*/
(function (global) {
  'use strict';

  var native = (function () { try { return global.GateBridge || null; } catch (e) { return null; } })();

  /* 系统能力缓存：status 由原生 voiceStatus() 填充；TTS 异步初始化，支持反复重探 */
  var cap = { tts: false, ttsZh: false, ttsEn: false, recognizer: false, hasMic: true, perm: 'undecided', api: 0, checked: false, ttsReady: false };

  /* 事件队列：原生回调 → 前端等待方 */
  var waiters = { speak: null, listen: [], micPerm: [] };
  var lastHeard = { text: '', conf: -1, at: 0 };
  var lastFailedSpeak = null;

  var FAIL_REASON = {
    no_perm: '还没开启麦克风权限',
    no_engine: '这台手机没有离线语音识别',
    no_voice: '这台手机没有中文/英文朗读包',
    no_mic: '设备没有麦克风',
    no_speech: '没听到你的声音',
    not_understood: '没听清',
    too_quiet: '环境有点吵',
    timeout: '等太久啦',
    busy: '语音正忙',
    empty: '没有内容可读',
    bad_cfg: '语音参数有误',
    error: '语音暂时不可用'
  };

  var Voice = {
    cap: cap,
    FAIL_REASON: FAIL_REASON,
    heard: lastHeard,

    /** 查询原生语音能力；TTS 初始化是异步的，可在 ready 回调或点击朗读时重复调用 */
    probe: function () {
      if (!native || !native.voiceStatus) { cap.checked = true; return cap; }
      try {
        var raw = native.voiceStatus();
        var o = JSON.parse(raw);
        cap.tts = !!o.tts; cap.ttsZh = !!o.ttsZh; cap.ttsEn = !!o.ttsEn;
        cap.ttsReady = !!o.tts; cap.ttsErr = o.ttsErr || '';
        cap.recognizer = !!o.recognizer; cap.hasMic = !!o.hasMic;
        cap.perm = o.perm || 'undecided'; cap.api = o.api || 0;
      } catch (e) { /* 保持默认 */ }
      cap.checked = true;
      return cap;
    },

    /** 朗读失败时的可理解提示（点击没声音不再是静默失败） */
    failHint: function (lang) {
      var which = lang === 'en' ? '英文' : '中文';
      if (!cap.tts) return '这台设备还没准备好朗读引擎，请稍后再点一次～';
      return '这台设备缺少' + which + '离线朗读包，可在系统语音设置里下载～';
    },

    /** 该学科是否具备朗读条件 */
    canRead: function (lang) {
      if (!cap.tts) return false;
      return lang === 'en' ? cap.ttsEn : cap.ttsZh;
    },
    /** 是否具备口语作答条件（麦克风 + 引擎 + 权限） */
    canSay: function () {
      if (!global.Store) return false;
      var st = Store.settings();
      if (!st.mic) return false;                 // 家长关闭了听说练习
      if (!cap.hasMic || !cap.recognizer) return false;
      return cap.perm === 'granted';
    },
    /** 听说题在当前设备上最多能做到哪一步：'full' | 'read' | 'none' */
    level: function () {
      var anyRead = cap.tts && (cap.ttsZh || cap.ttsEn);
      if (anyRead && Voice.canSay()) return 'full';
      return anyRead ? 'read' : 'none';
    },

    /* ---------------- 朗读 ---------------- */
    /** cfg: {text, lang:'zh'|'en', rate, id} → Promise({ok, reason})
        注意：TTS 初始化异步，不能只用 canRead() 硬拦；直接交原生判定并在失败后重探补播 */
    speak: function (cfg, _retry) {
      var lang = cfg.lang || 'zh';
      var rate = cfg.rate || (Voice.rate());
      if (!native || !native.speak) {
        if (global.Sound) { try { global.Sound.sfx('tap'); } catch (e) {} }
        if (!_retry && global.U && global.U.toast) global.U.toast(Voice.failHint(lang));
        return Promise.resolve({ ok: false, reason: 'no_voice' });
      }
      return new Promise(function (resolve) {
        if (waiters.speak) { try { waiters.speak({ ok: true, reason: 'replaced' }); } catch (e) {} }
        var done = false;
        var fin = function (r) {
          if (done) return;
          done = true; waiters.speak = null; clearTimeout(timer);
          if (r.ok) {
            /* 原生真的播出来了：同步纠正启动期过早 probe 造成的能力缓存 false */
            cap.tts = true; cap.checked = true;
            if (lang === 'en') cap.ttsEn = true; else cap.ttsZh = true;
            lastFailedSpeak = null;
          } else if (!_retry) {
            if (global.Sound) { try { global.Sound.sfx('tap'); } catch (e) {} }
            if (global.U && global.U.toast && (r.reason === 'no_voice' || r.reason === 'no_engine')) {
              global.U.toast(Voice.failHint(lang));
            }
            if (r.reason === 'no_engine' || r.reason === 'no_voice') {
              lastFailedSpeak = cfg;
              setTimeout(function () { Voice.probe(); }, 700);
            }
          }
          resolve(r);
        };
        var timer = setTimeout(function () { fin({ ok: true, reason: 'long' }); }, 12000);
        waiters.speak = function (state, payload) {
          if (state === 'done') fin({ ok: true, reason: 'done' });
          else if (state === 'err') fin({ ok: false, reason: (payload && payload.code) || 'no_voice' });
        };
        try { native.speak(JSON.stringify({ text: String(cfg.text || ''), lang: lang, rate: rate, id: cfg.id || ('v' + Date.now()) })); }
        catch (e) { fin({ ok: false, reason: 'error' }); }
      });
    },
    stopSpeak: function () { if (native && native.stopSpeak) { try { native.stopSpeak(); } catch (e) {} } },

    /** 朗读语速：设置项 slow → 0.75 */
    rate: function () {
      try { var st = Store.settings(); return st.rate === 'slow' ? 0.72 : 0.92; } catch (e) { return 0.9; }
    },

    /* ---------------- 麦克风授权 ---------------- */
    askMic: function () {
      if (!native || !native.askMic) return Promise.resolve({ ok: false, reason: 'no_engine' });
      if (cap.perm === 'granted') return Promise.resolve({ ok: true });
      return new Promise(function (resolve) {
        var to = setTimeout(function () {
          waiters.micPerm = [];
          resolve({ ok: cap.perm === 'granted', reason: cap.perm === 'granted' ? '' : 'no_perm' });
        }, 20000);
        waiters.micPerm.push(function (state) {
          clearTimeout(to);
          cap.perm = state === 'granted' ? 'granted' : 'denied';
          resolve({ ok: state === 'granted', reason: state === 'granted' ? '' : 'no_perm' });
        });
        try { native.askMic(); } catch (e) { clearTimeout(to); resolve({ ok: false, reason: 'error' }); }
      });
    },

    /* ---------------- 聆听 ---------------- */
    /** Promise({ok, text, conf} | {ok:false, fail:true, reason}) —— fail=true 表示系统失败，不判错 */
    listen: function (lang) {
      if (!native || !native.listen) return Promise.resolve({ ok: false, fail: true, reason: 'no_engine' });
      if (!cap.recognizer) return Promise.resolve({ ok: false, fail: true, reason: 'no_engine' });
      if (cap.perm !== 'granted') {
        return Voice.askMic().then(function (r) {
          if (!r.ok) return { ok: false, fail: true, reason: r.reason || 'no_perm' };
          return doListen(lang);
        });
      }
      return doListen(lang || 'zh');
    },
    stopListen: function () { if (native && native.stopListen) { try { native.stopListen(); } catch (e) {} } }
  };

  function doListen(lang) {
    return new Promise(function (resolve) {
      var settled = false;
      var entry = function (state, payload) {
        if (settled) return;
        if (state === 'ok') {
          settled = true; drop();
          var t = String((payload && payload.text) || '');
          lastHeard = { text: t, conf: payload && typeof payload.conf === 'number' ? payload.conf : -1, at: Date.now() };
          if (!t.trim()) { resolve({ ok: false, fail: true, reason: 'no_speech' }); return; }
          resolve({ ok: true, text: t, conf: lastHeard.conf, alts: (payload && payload.alts) || [] });
        } else if (state === 'fail') {
          settled = true; drop();
          var code = (payload && payload.code) || 'error';
          var reason = (payload && payload.reason) || FAIL_REASON[code] || code;
          resolve({ ok: false, fail: true, reason: code, text: '', msg: reason });
        }
      };
      function drop() { waiters.listen = waiters.listen.filter(function (w) { return w !== entry; }); }
      waiters.listen.push(entry);
      try { native.listen(JSON.stringify({ lang: lang || 'zh' })); }
      catch (e) { entry('fail', { code: 'error' }); }
    });
  }

  /* ---------------- 判定：区分「答错」与「没听清」 ---------------- */

  /** 归一化：去空白标点、小写，中文数字转阿拉伯（简单版） */
  function norm(s) {
    return String(s || '')
      .replace(/[\s。，、！？!?.,;：:；~…·「」『』“”"'（）()【】\-—_＋+*#]/g, '')
      .toLowerCase();
  }

  /** 英文用：保留词间空格，只去标点（否则 split 会把整句粘成一个词） */
  function normW(s) {
    return String(s || '')
      .replace(/[。，、！？：；~…·「」『』“”'（）()【】\-—_＋+*#,;.]/g, ' ')
      .replace(/\s+/g, ' ').trim().toLowerCase();
  }

  /** 识别结果是否「可靠」：置信度达标，或引擎不返回置信度但内容像话（≥2 字/词） */
  function reliable(res, lang) {
    if (!res || !res.ok) return false;
    var t = norm(res.text);
    if (!t.length) return false;
    var conf = (typeof res.conf === 'number') ? res.conf : -1;
    if (conf >= 0) return conf >= 0.6;
    return lang === 'en' ? t.length >= 2 : t.length >= 2;
  }

  /** 关键词命中（看图说话 / 口语交际）：命中数与比例 */
  Voice.hitKeywords = function (text, kws) {
    var t = norm(text), got = [];
    (kws || []).forEach(function (k) { if (t.indexOf(norm(k)) >= 0) got.push(k); });
    return { got: got, need: Math.max(1, Math.min(2, (kws || []).length ? 2 : 1)), total: (kws || []).length };
  };

  /** 字符/词命中率（跟读评测）：核心内容命中 ≥80% 视为读对；不因口音腔调扣分 */
  Voice.hitRatio = function (text, target, lang) {
    var t = norm(text), g = norm(target);
    if (!g.length) return 1;
    if (lang === 'en') {
      var tw = normW(text).split(' ').filter(Boolean), gw = normW(target).split(' ').filter(Boolean);
      if (!gw.length) return 1;
      var used = {}, hit = 0;
      gw.forEach(function (w) {
        if (used[w]) { hit++; return; }
        if (tw.indexOf(w) >= 0) { hit++; used[w] = 1; }
      });
      return hit / gw.length;
    }
    var set = {}, hitC = 0, uniq = [];
    g.split('').forEach(function (ch) { if (!set[ch]) { set[ch] = 1; uniq.push(ch); } });
    uniq.forEach(function (ch) { if (t.indexOf(ch) >= 0) hitC++; });
    return hitC / uniq.length;
  };

  /**
   * 口语题评分。返回：
   *  {verdict:'right'}                          答对
   *  {verdict:'wrong', miss:[...]}              确实答错（识别可靠）
   *  {verdict:'system', reason:'...'}           没听清 / 设备不支持 → 不判错
   */
  Voice.judge = function (res, q) {
    if (!res) return { verdict: 'system', reason: 'no_engine' };
    if (res.fail) return { verdict: 'system', reason: res.reason || 'not_understood' };
    if (!reliable(res, q.al || 'zh')) return { verdict: 'system', reason: 'not_understood' };
    var lang = q.al || 'zh';
    if (q.k === 'read' || q.k === 'r') {   // 朗读跟读：命中目标字词
      var r = Voice.hitRatio(res.text, q.say || q.target, lang);
      if (r >= 0.8) return { verdict: 'right', ratio: r };
      return { verdict: 'wrong', ratio: r, miss: q.miss || [] };
    }
    if (q.k === 'say' || q.k === 's') {    // 看图说话 / 口语交际：要点词命中
      var h = Voice.hitKeywords(res.text, q.kws);
      if (h.got.length >= Math.min(2, h.total || 2)) return { verdict: 'right', got: h.got };
      if (h.total && h.got.length >= 1 && res.text && res.text.length >= 6) return { verdict: 'right', got: h.got };
      return { verdict: 'wrong', got: h.got, need: q.kws };
    }
    return { verdict: 'right' };
  };

  /* 原生回调入口 */
  global.AGateVoice = {
    onSpeak: function (state, payload) {
      var o = {};
      try { o = payload ? JSON.parse(payload) : {}; } catch (e) {}
      if (waiters.speak) waiters.speak(state, o);
    },
    onListenState: function (state, payload) {
      var o = {};
      try { o = payload ? JSON.parse(payload) : {}; } catch (e) {}
      var list = waiters.listen.slice();
      list.forEach(function (w) { w(state, o); });
    },
    onMicPerm: function (state) {
      var list = waiters.micPerm.slice(); waiters.micPerm = [];
      list.forEach(function (w) { w(state); });
    },
    /** 原生 TTS 异步初始化完成后回调：重探能力并自动补播开机瞬间点过却没出声的那句 */
    ready: function () {
      Voice.probe();
      if (lastFailedSpeak && Voice.canRead(lastFailedSpeak.lang)) {
        var c = lastFailedSpeak; lastFailedSpeak = null;
        setTimeout(function () { Voice.speak(c, true); }, 120);
      }
    }
  };

  global.Voice = Voice;
})(window);
