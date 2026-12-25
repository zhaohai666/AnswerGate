/* audio.js —— WebAudio 合成音效与背景音乐（无音频文件，APK 体积友好） */
(function (global) {
  'use strict';

  var A = {};
  var ctx = null, master = null, sfxBus = null, bgmBus = null;
  var ready = false;
  var bgmTimer = null, bgmStep = 0, bgmKey = null;

  function ensure() {
    if (ctx) return true;
    var AC = global.AudioContext || global.webkitAudioContext;
    if (!AC) return false;
    try { ctx = new AC(); } catch (e) { return false; }
    master = ctx.createGain(); master.gain.value = 0.85; master.connect(ctx.destination);
    sfxBus = ctx.createGain(); sfxBus.gain.value = 1; sfxBus.connect(master);
    bgmBus = ctx.createGain(); bgmBus.gain.value = 0.0001; bgmBus.connect(master);
    ready = true;
    return true;
  }

  /** 首次触摸后解锁（浏览器/WebView 自动播放策略） */
  A.unlock = function () {
    if (!ensure()) return;
    if (ctx.state === 'suspended' && ctx.resume) ctx.resume();
  };

  /** 音效与背景音乐各自独立开关：BGM 走 bgmBus，不应被「音效」开关连带静音 */
  function busOn(o) {
    var st = Store.settings();
    return o && o.bus === bgmBus ? !!st.bgm : !!st.sfx;
  }

  function tone(o) {
    if (!ready || !busOn(o)) return;
    var t0 = ctx.currentTime + (o.at || 0);
    var osc = ctx.createOscillator();
    var g = ctx.createGain();
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(o.f, t0);
    if (o.f2) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.f2), t0 + (o.d || 0.18));
    var v = (o.v == null ? 0.28 : o.v);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(v, t0 + (o.a || 0.012));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + (o.d || 0.18));
    osc.connect(g); g.connect(o.bus || sfxBus);
    osc.start(t0); osc.stop(t0 + (o.d || 0.18) + 0.03);
  }

  function noise(dur, vol) { // 打击感（答错/BOSS 鼓点）
    if (!ready || !Store.settings().sfx) return;
    var len = Math.floor(ctx.sampleRate * dur);
    var buf = ctx.createBuffer(1, len, ctx.sampleRate);
    var ch = buf.getChannelData(0);
    for (var i = 0; i < len; i++) ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.2);
    var src = ctx.createBufferSource(); src.buffer = buf;
    var f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1200;
    var g = ctx.createGain(); g.gain.value = vol == null ? 0.25 : vol;
    src.connect(f); f.connect(g); g.connect(sfxBus); src.start();
  }

  var SCALES = {
    home:    [523.25, 587.33, 659.25, 783.99, 880.00],      // 大调，明亮
    chinese: [523.25, 587.33, 659.25, 783.99, 880.00],
    english: [440.00, 523.25, 587.33, 659.25, 783.99],
    math:    [392.00, 440.00, 523.25, 587.33, 659.25],
    science: [349.23, 392.00, 440.00, 523.25, 587.33],
    general: [440.00, 493.88, 587.33, 659.25, 739.99],      // 混合利底亚，常识/综合屏
    battle:  [329.63, 392.00, 440.00, 587.33, 659.25]       // 小调，战斗屏更紧凑
  };
  var BASS = { home: 130.81, chinese: 130.81, english: 110.00, math: 98.00, science: 87.31, general: 110.00, battle: 82.41 };

  A.sfx = function (name, arg) {
    if (!ready) return;
    switch (name) {
      case 'tap':    tone({ f: 660, f2: 900, d: 0.07, v: 0.16, type: 'triangle' }); break;
      case 'tick':   tone({ f: 1250, d: 0.05, v: 0.10, type: 'square' }); break;
      case 'ok':
        tone({ f: 659.25, d: 0.11, v: 0.24, type: 'triangle' });
        tone({ f: 987.77, at: 0.09, d: 0.16, v: 0.22, type: 'triangle' });
        break;
      case 'combo':
        var n = Math.min(6, Math.max(0, (arg || 1) - 1));
        tone({ f: 659.25 * Math.pow(2, n / 12), d: 0.1, v: 0.2, type: 'triangle' });
        tone({ f: 987.77 * Math.pow(2, n / 12), at: 0.07, d: 0.14, v: 0.18, type: 'sine' });
        break;
      case 'wrong':
        tone({ f: 233, f2: 116, d: 0.32, v: 0.24, type: 'sawtooth' });
        noise(0.22, 0.16);
        break;
      case 'heart':  tone({ f: 420, f2: 180, d: 0.26, v: 0.2, type: 'square' }); break;
      case 'coin':
        tone({ f: 1046, d: 0.07, v: 0.18, type: 'square' });
        tone({ f: 1568, at: 0.06, d: 0.12, v: 0.16, type: 'square' });
        break;
      case 'star':
        tone({ f: 783.99 * Math.pow(2, (arg || 0) / 12 * 2), d: 0.2, v: 0.22, type: 'triangle' });
        tone({ f: 1174.66 * Math.pow(2, (arg || 0) / 12 * 2), at: 0.08, d: 0.26, v: 0.14, type: 'sine' });
        break;
      case 'win':
        [523.25, 659.25, 783.99, 1046.5].forEach(function (f, i) {
          tone({ f: f, at: i * 0.11, d: 0.3, v: 0.24, type: 'triangle' });
        });
        break;
      case 'lose':
        [523.25, 440, 349.23, 261.63].forEach(function (f, i) {
          tone({ f: f, at: i * 0.13, d: 0.32, v: 0.2, type: 'sawtooth' });
        });
        break;
      case 'unlock':
        tone({ f: 392, f2: 784, d: 0.4, v: 0.22, type: 'sine' });
        tone({ f: 587, f2: 1174, at: 0.12, d: 0.5, v: 0.16, type: 'triangle' });
        break;
      case 'boss':   noise(0.35, 0.3); tone({ f: 110, f2: 60, d: 0.5, v: 0.24, type: 'sawtooth' }); break;
      case 'prop':   tone({ f: 880, f2: 1400, d: 0.18, v: 0.2, type: 'sine' }); break;
      case 'right':  [523.25, 659.25, 783.99, 1046.5].forEach(function (f, i) { tone({ f: f, at: i * 0.06, d: 0.16, v: 0.2, type: 'triangle' }); }); break;
      case 'hit':    noise(0.12, 0.26); tone({ f: 180, f2: 90, d: 0.16, v: 0.2, type: 'square' }); break;
      case 'clear':  [392, 523.25, 659.25, 783.99, 1046.5].forEach(function (f, i) { tone({ f: f, at: i * 0.09, d: 0.3, v: 0.18, type: 'sine' }); }); break;
      case 'miss':   tone({ f: 330, f2: 262, d: 0.22, v: 0.16, type: 'sine' }); break;
      case 'swing':  tone({ f: 240, f2: 1200, d: 0.14, v: 0.16, type: 'sine' }); noise(0.08, 0.12); break;
      case 'boom':   noise(0.24, 0.34); tone({ f: 140, f2: 52, d: 0.28, v: 0.24, type: 'sawtooth' }); break;
      case 'spawn':  tone({ f: 520, f2: 240, d: 0.2, v: 0.16, type: 'triangle' }); break;
      case 'taunt':  tone({ f: 300, f2: 420, d: 0.16, v: 0.14, type: 'sine' }); break;
      case 'mic':    tone({ f: 700, f2: 1100, d: 0.12, v: 0.16, type: 'sine' }); break;
    }
  };

  /** 简单五声音阶循环 BGM（16 分音符粒度，lookahead 调度） */
  A.bgm = function (key) {
    if (!ensure()) return;
    if (bgmKey === key && bgmTimer) return;
    A.stopBgm();
    bgmKey = key;
    if (!Store.settings().bgm) return;
    var scale = SCALES[key] || SCALES.home;
    var root = BASS[key] || 130.81;
    var pattern = [0, 2, 4, 3, 1, 4, 2, 0, 3, 1, 4, 2, 0, 4, 3, 1];
    bgmBus.gain.cancelScheduledValues(ctx.currentTime);
    bgmBus.gain.setValueAtTime(0.0001, ctx.currentTime);
    bgmBus.gain.exponentialRampToValueAtTime(0.22, ctx.currentTime + 1.0);
    var stepDur = 0.3;
    bgmStep = 0;
    bgmTimer = setInterval(function () {
      if (!Store.settings().bgm) return;
      if (ctx.state === 'suspended') return;
      var i = bgmStep % pattern.length;
      var f = scale[pattern[i]];
      if (i % 4 === 0) {
        tone({ f: root, d: 0.42, v: 0.16, type: 'sine', bus: bgmBus, at: 0 });
      }
      if (i % 2 === 0) {
        tone({ f: f, d: 0.26, v: 0.13, type: 'triangle', bus: bgmBus, at: 0 });
      }
      bgmStep++;
    }, stepDur * 1000);
  };

  A.stopBgm = function () {
    if (bgmTimer) { clearInterval(bgmTimer); bgmTimer = null; }
    if (ready && bgmBus) {
      bgmBus.gain.cancelScheduledValues(ctx.currentTime);
      bgmBus.gain.setValueAtTime(Math.max(0.0001, bgmBus.gain.value), ctx.currentTime);
      bgmBus.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.35);
    }
    bgmKey = null;
  };

  global.Sound = A;
})(window);
