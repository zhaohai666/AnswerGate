package com.answergate.quest;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.util.Log;
import android.view.KeyEvent;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.view.View;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import androidx.webkit.WebViewAssetLoader;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Locale;

/**
 * 答案之门 · 闯关小学霸 —— 原生外壳（v5）
 *
 * 设计要点：
 * 1. 玩法/题库全在前端 assets/，完全离线（清单里不申请 INTERNET 权限）；
 * 2. WebViewAssetLoader 以 https 域提供本地资源，保证 localStorage 存档稳定；
 * 3. JS 桥：震动 / 吐司 / 常亮 / 复制 / 退出 / 朗读(TTS) / 离线语音识别(SpeechRecognizer)；
 * 4. 语音仅在本机即时评测，不上传、不留存；识别不可用时前端自动降级为
 *    「示范跟读 + 自评 / 家长确认」，不把设备限制算作孩子答错；
 * 5. 返回键交给 H5 判断，主菜单连按两次才退出。
 */
public class MainActivity extends Activity {

    private static final String TAG = "AnswerGateQuest";
    private static final String START_URL = "https://appassets.androidplatform.net/assets/index.html";
    private static final int REQ_MIC = 4101;
    /** 一次聆听的最长等待：超过即按「系统没听清」处理，不判孩子答错 */
    private static final long LISTEN_CAP_MS = 9000L;

    private WebView web;
    private final Handler ui = new Handler(Looper.getMainLooper());
    private long lastBackAt = 0L;

    private TextToSpeech tts;
    private volatile boolean ttsReady = false;
    private volatile String ttsErr = "未初始化";
    private volatile Locale ttsZhOk = null, ttsEnOk = null;

    private SpeechRecognizer rec;
    private volatile boolean recListening = false;
    private Runnable recCap;

    /** 横屏沉浸：隐藏状态栏与导航栏（下拉/上滑短暂出现，自动回隐） */
    private void hideSystemUi() {
        try {
            if (Build.VERSION.SDK_INT >= 30) {
                android.view.WindowInsetsController c = getWindow().getInsetsController();
                if (c != null) {
                    c.hide(android.view.WindowInsets.Type.systemBars());
                    c.setSystemBarsBehavior(
                            android.view.WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                }
            } else if (Build.VERSION.SDK_INT >= 19) {
                getWindow().getDecorView().setSystemUiVisibility(
                        View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                        | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                        | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                        | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                        | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                        | View.SYSTEM_UI_FLAG_FULLSCREEN);
            }
        } catch (Throwable ignored) {}
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) hideSystemUi();
    }

    /** 平板模式：手机锁横屏（v6 横屏游戏化），平板（smallestScreenWidth ≥ 600dp）允许横竖屏自由旋转 */
    private void applyOrientation() {
        try {
            boolean tablet = getResources().getConfiguration().smallestScreenWidthDp >= 600;
            setRequestedOrientation(tablet
                    ? android.content.pm.ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED
                    : android.content.pm.ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE);
        } catch (Throwable ignored) {}
    }

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        applyOrientation();

        if (Build.VERSION.SDK_INT >= 21) {
            getWindow().setStatusBarColor(Color.TRANSPARENT);
            getWindow().setNavigationBarColor(Color.TRANSPARENT);
        }
        // 游戏向：横屏 + 沉浸全屏（藏状态栏/导航栏），刘海屏允许铺满短边
        getWindow().addFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if (Build.VERSION.SDK_INT >= 28) {
            try {
                getWindow().getAttributes().layoutInDisplayCutoutMode =
                        android.view.WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            } catch (Throwable ignored) {}
        }
        hideSystemUi();

        WebViewAssetLoader loader = new WebViewAssetLoader.Builder()
                .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this))
                .build();

        web = new WebView(this);
        if ((getApplicationInfo().flags & android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE) != 0) {
            WebView.setWebContentsDebuggingEnabled(true);
        }
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setTextZoom(100);
        s.setUseWideViewPort(true);
        s.setLoadWithOverviewMode(true);
        s.setCacheMode(WebSettings.LOAD_NO_CACHE);
        if (Build.VERSION.SDK_INT >= 21) {
            s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        }

        web.setBackgroundColor(Color.parseColor("#14102E"));
        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
                return loader.shouldInterceptRequest(req.getUrl());
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                String host = req.getUrl().getHost();
                if (host != null && host.endsWith("appassets.androidplatform.net")) return false;
                Log.i(TAG, "blocked external url: " + req.getUrl());
                return true;
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                web.evaluateJavascript("document.body&&(document.body.style.opacity=1);", null);
            }
        });

        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onConsoleMessage(android.webkit.ConsoleMessage m) {
                Log.d(TAG, "[js] " + m.message() + " @" + m.sourceId() + ":" + m.lineNumber());
                return true;
            }
        });

        web.addJavascriptInterface(new Bridge(), "GateBridge");
        setContentView(web);
        web.loadUrl(START_URL);

        initTts();
    }

    /* ==================== 离线朗读（TTS） ==================== */

    private void initTts() {
        ui.post(() -> {
            try {
                tts = new TextToSpeech(MainActivity.this, status -> {
                    /* onInit 可能在 TextToSpeech 构造函数返回前同步回调（冷启动 / 引擎绑定极快时实测触发），
                       此时 tts 字段仍为 null，直接访问会 NPE 导致启动闪退；
                       统一再 post 到主线程队列尾部，等构造返回、字段赋值完成后再处理 */
                    ui.post(() -> handleTtsInit(status));
                });
            } catch (Exception e) {
                ttsErr = "朗读初始化失败";
                Log.w(TAG, "TTS init exception: " + e.getMessage());
                jsVoice("ready", "fail", "{\"err\":\"" + esc(ttsErr) + "\"}");
            }
        });
    }

    /** onInit 结果处理（已保证在 tts 字段赋值之后执行） */
    private void handleTtsInit(int status) {
        if (tts == null) {
            ttsReady = false;
            ttsErr = "设备未提供离线朗读引擎";
            jsVoice("ready", "fail", "{\"err\":\"" + esc(ttsErr) + "\"}");
            return;
        }
        try {
            if (status == TextToSpeech.SUCCESS) {
                ttsZhOk = tryVoice(Locale.SIMPLIFIED_CHINESE, Locale.CHINESE, Locale.forLanguageTag("zh-CN"));
                ttsEnOk = tryVoice(Locale.US, Locale.ENGLISH, Locale.UK);
                tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                    @Override
                    public void onStart(String id) { jsVoice("onSpeak", "start", speakPayload(id, "")); }

                    @Override
                    public void onDone(String id) { jsVoice("onSpeak", "done", speakPayload(id, "")); }

                    @Override
                    @Deprecated
                    public void onError(String id) { jsVoice("onSpeak", "err", speakPayload(id, "no_voice")); }

                    @Override
                    public void onError(String id, int code) { jsVoice("onSpeak", "err", speakPayload(id, ttsErrName(code))); }
                });
                ttsReady = true;
                ttsErr = "";
                Log.i(TAG, "TTS ready, zh=" + (ttsZhOk != null) + ", en=" + (ttsEnOk != null));
            } else {
                ttsErr = "设备未提供离线朗读引擎";
                Log.w(TAG, "TTS init failed: " + status);
            }
        } catch (Exception e) {
            ttsReady = false;
            ttsErr = "朗读初始化失败";
            Log.w(TAG, "TTS init handler exception: " + e.getMessage());
        }
        /* 关键：异步初始化完成后主动通知前端重探能力，避免启动期 probe 过早导致朗读永久静音 */
        jsVoice("ready", ttsReady ? "ok" : "fail", "{\"err\":\"" + esc(ttsErr) + "\"}");
    }

    private static String ttsErrName(int code) {
        if (code == TextToSpeech.ERROR_INVALID_REQUEST) return "bad_cfg";
        if (code == TextToSpeech.ERROR_NOT_INSTALLED_YET) return "no_voice";
        if (code == TextToSpeech.ERROR_SERVICE || code == TextToSpeech.ERROR_SYNTHESIS) return "no_engine";
        return "no_voice";
    }

    private static String speakPayload(String id, String err) {
        try {
            JSONObject o = new JSONObject();
            o.put("id", id == null ? "" : id);
            if (err != null && !err.isEmpty()) o.put("code", err);
            return o.toString();
        } catch (Exception e) {
            return "{}";
        }
    }

    /** 按优先级尝试多个语种变体，返回第一个可用 Locale（缺离线语音包时即为 null） */
    private Locale tryVoice(Locale... candidates) {
        if (tts == null) return null;
        for (Locale lo : candidates) {
            if (lo == null) continue;
            try {
                int r = tts.isLanguageAvailable(lo);
                if (r != TextToSpeech.LANG_MISSING_DATA && r != TextToSpeech.LANG_NOT_SUPPORTED) return lo;
            } catch (Exception ignored) { }
        }
        return null;
    }

    /* ==================== 离线语音识别 ==================== */

    private boolean micGranted() {
        if (Build.VERSION.SDK_INT < 23) return true;
        return checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED;
    }

    /** 识别引擎是否可用（不含权限判断）；离线优先由 EXTRA_PREFER_OFFLINE 决定 */
    private boolean recAvailable() {
        try {
            return SpeechRecognizer.isRecognitionAvailable(this);
        } catch (Exception e) {
            return false;
        }
    }

    private void destroyRec() {
        if (recCap != null) { ui.removeCallbacks(recCap); recCap = null; }
        if (rec != null) {
            try { rec.cancel(); } catch (Exception ignored) { }
            try { rec.destroy(); } catch (Exception ignored) { }
            rec = null;
        }
        recListening = false;
    }

    private void startRecInternal(final String lang) {
        if (recListening) return;
        if (!micGranted()) { jsVoice("onListenState", "fail", "{\"code\":\"no_perm\"}"); return; }
        if (!recAvailable()) { jsVoice("onListenState", "fail", "{\"code\":\"no_engine\"}"); return; }
        try {
            destroyRec();
            rec = SpeechRecognizer.createSpeechRecognizer(this);
            final StringBuilder heard = new StringBuilder();
            rec.setRecognitionListener(new RecognitionListener() {
                @Override public void onReadyForSpeech(Bundle params) { jsVoice("onListenState", "start", "{}"); }
                @Override public void onBeginningOfSpeech() { }
                @Override public void onRmsChanged(float rmsdB) { }
                @Override public void onBufferReceived(byte[] buffer) { }
                @Override public void onEndOfSpeech() { jsVoice("onListenState", "ending", "{}"); }

                @Override
                public void onError(int code) {
                    recListening = false;
                    if (recCap != null) { ui.removeCallbacks(recCap); recCap = null; }
                    jsVoice("onListenState", "fail", "{\"code\":\"" + recErrName(code) + "\",\"raw\":" + code + "}");
                }

                @Override
                public void onResults(Bundle results) {
                    recListening = false;
                    if (recCap != null) { ui.removeCallbacks(recCap); recCap = null; }
                    ArrayList<String> list = results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                    float[] scores = results.getFloatArray(SpeechRecognizer.CONFIDENCE_SCORES);
                    String text = (list != null && !list.isEmpty()) ? list.get(0) : "";
                    double conf = (scores != null && scores.length > 0) ? scores[0] : -1;
                    JSONObject j = new JSONObject();
                    try {
                        j.put("text", text);
                        j.put("conf", conf < 0 ? -1 : Math.round(conf * 1000) / 1000.0);
                        if (list != null && list.size() > 1) {
                            JSONArray alts = new JSONArray();
                            for (int i = 1; i < Math.min(4, list.size()); i++) alts.put(list.get(i));
                            j.put("alts", alts);
                        }
                    } catch (Exception ignored) { }
                    jsVoice("onListenState", "ok", j.toString());
                }

                @Override
                public void onPartialResults(Bundle partialResults) {
                    ArrayList<String> list = partialResults.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                    if (list != null && !list.isEmpty() && !list.get(0).equals(heard.toString())) {
                        heard.setLength(0);
                        heard.append(list.get(0));
                        /* 经 JSONObject 序列化，识别文本含引号/反斜杠时不会破坏 JSON 解析 */
                        JSONObject j = new JSONObject();
                        try { j.put("text", list.get(0)); } catch (Exception ignored) { }
                        jsVoice("onListenState", "partial", j.toString());
                    }
                }

                @Override
                public void onEvent(int eventType, Bundle params) { }
            });

            Intent it = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
            it.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
            it.putExtra(RecognizerIntent.EXTRA_LANGUAGE, "en-US".equals(lang) ? Locale.US : Locale.SIMPLIFIED_CHINESE);
            it.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 3);
            it.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
            if (Build.VERSION.SDK_INT >= 23) {
                // 关键：优先离线识别，无网络也能评测（飞行模式可用）
                it.putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true);
            }
            it.putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, getPackageName());
            rec.startListening(it);
            recListening = true;

            recCap = () -> {
                if (recListening) {
                    destroyRec();
                    jsVoice("onListenState", "fail", "{\"code\":\"timeout\"}");
                }
            };
            ui.postDelayed(recCap, LISTEN_CAP_MS);
        } catch (Exception e) {
            recListening = false;
            Log.w(TAG, "listen failed: " + e.getMessage());
            jsVoice("onListenState", "fail", "{\"code\":\"busy\"}");
        }
    }

    /** 把系统错误码翻译成「是不是设备的锅」，前端据此决定要不要算答错 */
    private static String recErrName(int code) {
        switch (code) {
            case SpeechRecognizer.ERROR_AUDIO: return "no_mic";
            case SpeechRecognizer.ERROR_CLIENT: return "busy";
            case SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS: return "no_perm";
            case SpeechRecognizer.ERROR_NETWORK: return "no_engine";
            case SpeechRecognizer.ERROR_NETWORK_TIMEOUT: return "no_engine";
            case SpeechRecognizer.ERROR_NO_MATCH: return "not_understood";
            case SpeechRecognizer.ERROR_RECOGNIZER_BUSY: return "busy";
            case SpeechRecognizer.ERROR_SERVER: return "no_engine";
            case SpeechRecognizer.ERROR_SPEECH_TIMEOUT: return "no_speech";
            case SpeechRecognizer.ERROR_LANGUAGE_NOT_SUPPORTED: return "no_engine";
            default: return "error";
        }
    }

    private void jsVoice(String fn, String state, String payload) {
        final String js = "(function(){try{if(window.AGateVoice&&window.AGateVoice." + fn + ")window.AGateVoice."
                + fn + "('" + esc(state) + "'," + (payload == null ? "{}" : "'" + esc(payload) + "'") + ");}catch(e){}})();";
        ui.post(() -> { if (web != null) web.evaluateJavascript(js, null); });
    }

    private static String esc(String s) {
        if (s == null) return "";
        return s.replace("\\", "\\\\").replace("'", "\\'").replace("\"", "\\\"")
                .replace("\n", "\\n").replace("\r", "");
    }

    /* ---------------- JS 桥 ---------------- */
    private class Bridge {

        @JavascriptInterface
        public void vibrate(String patternJson) {
            try {
                JSONArray arr = new JSONArray(patternJson);
                long[] pattern = new long[arr.length()];
                for (int i = 0; i < arr.length(); i++) pattern[i] = arr.getLong(i);
                ui.post(() -> doVibrate(pattern));
            } catch (Exception e) {
                ui.post(() -> doVibrate(new long[]{30}));
            }
        }

        @JavascriptInterface
        public void toast(String msg) {
            if (msg == null || msg.isEmpty()) return;
            ui.post(() -> Toast.makeText(MainActivity.this, msg, Toast.LENGTH_SHORT).show());
        }

        @JavascriptInterface
        public void setKeepScreenOn(boolean on) {
            ui.post(() -> {
                if (on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            });
        }

        @JavascriptInterface
        public void copyText(String text) {
            ui.post(() -> {
                ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
                if (cm != null) {
                    cm.setPrimaryClip(ClipData.newPlainText("answergate", text));
                    Toast.makeText(MainActivity.this, "已复制", Toast.LENGTH_SHORT).show();
                }
            });
        }

        /** 朗读一句（离线 TTS）。cfg: {"text":..,"lang":"zh"|"en","rate":0.8,"id":"q12"} */
        @JavascriptInterface
        public void speak(String cfgJson) {
            try {
                JSONObject o = new JSONObject(cfgJson);
                final String text = o.optString("text", "");
                final String lang = o.optString("lang", "zh");
                final float rate = (float) Math.max(0.4, Math.min(1.4, o.optDouble("rate", 0.9)));
                final String id = o.optString("id", "v" + System.currentTimeMillis());
                if (text.isEmpty()) { jsVoice("onSpeak", "err", "{\"code\":\"empty\"}"); return; }
                ui.post(() -> {
                    if (!ttsReady || tts == null) { jsVoice("onSpeak", "err", "{\"code\":\"no_engine\"}"); return; }
                    Locale lo = "en".equals(lang) ? (ttsEnOk != null ? ttsEnOk : Locale.US)
                            : (ttsZhOk != null ? ttsZhOk : Locale.SIMPLIFIED_CHINESE);
                    int st = tts.setLanguage(lo);
                    if (st == TextToSpeech.LANG_MISSING_DATA || st == TextToSpeech.LANG_NOT_SUPPORTED) {
                        jsVoice("onSpeak", "err", "{\"code\":\"no_voice\"}");
                        return;
                    }
                    tts.setSpeechRate(rate);
                    if (Build.VERSION.SDK_INT >= 21) tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, id);
                    else tts.speak(text, TextToSpeech.QUEUE_FLUSH, null);
                });
            } catch (Exception e) {
                jsVoice("onSpeak", "err", "{\"code\":\"bad_cfg\"}");
            }
        }

        /** 停止朗读 */
        @JavascriptInterface
        public void stopSpeak() {
            ui.post(() -> { if (tts != null) { try { tts.stop(); } catch (Exception ignored) { } } });
        }

        /** 语音能力自检（JSON）：TTS / 识别引擎 / 麦克风权限 */
        @JavascriptInterface
        public String voiceStatus() {
            boolean hasMic = false;
            try {
                hasMic = getPackageManager().hasSystemFeature(android.content.pm.PackageManager.FEATURE_MICROPHONE);
            } catch (Exception ignored) { }
            String perm = micGranted() ? "granted" : (Build.VERSION.SDK_INT >= 23 ? "undecided" : "granted");
            return "{\"tts\":" + (ttsReady ? "true" : "false")
                    + ",\"ttsZh\":" + (ttsZhOk != null ? "true" : "false")
                    + ",\"ttsEn\":" + (ttsEnOk != null ? "true" : "false")
                    + ",\"ttsErr\":\"" + esc(ttsErr) + "\""
                    + ",\"recognizer\":" + (recAvailable() ? "true" : "false")
                    + ",\"hasMic\":" + (hasMic ? "true" : "false")
                    + ",\"perm\":\"" + perm + "\""
                    + ",\"api\":" + Build.VERSION.SDK_INT + "}";
        }

        /** 申请麦克风权限，结果走 onMicPerm */
        @JavascriptInterface
        public void askMic() {
            if (Build.VERSION.SDK_INT < 23) { jsVoice("onMicPerm", "granted", "{}"); return; }
            if (micGranted()) { jsVoice("onMicPerm", "granted", "{}"); return; }
            ui.post(() -> requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, REQ_MIC));
        }

        /** 开始聆听（离线优先）。cfg: {"lang":"zh"|"en"} */
        @JavascriptInterface
        public void listen(String cfgJson) {
            String lang = "zh";
            try { lang = new JSONObject(cfgJson).optString("lang", "zh"); } catch (Exception ignored) { }
            final String L = lang;
            ui.post(() -> startRecInternal("en".equals(L) ? "en-US" : "zh-CN"));
        }

        @JavascriptInterface
        public void stopListen() {
            ui.post(MainActivity.this::destroyRec);
        }

        /** 运行时信息（JSON），供前端与自动化脚本换算坐标 */
        @JavascriptInterface
        public String appInfo() {
            int[] loc = new int[2];
            web.getLocationOnScreen(loc);
            android.util.DisplayMetrics dm = getResources().getDisplayMetrics();
            return "{\"version\":\"6.4.1\",\"android\":\"" + Build.VERSION.RELEASE + "\""
                    + ",\"offsetX\":" + loc[0] + ",\"offsetY\":" + loc[1]
                    + ",\"density\":" + dm.density + ",\"wpx\":" + dm.widthPixels + ",\"hpx\":" + dm.heightPixels + "}";
        }


        /** ---- 存档备份：localStorage 之外的第二份落盘副本（私有目录，卸载才清） ---- */
        @JavascriptInterface
        public String saveBackup(String json) {
            if (json == null || json.length() < 8) return "{\"ok\":false,\"err\":\"empty\"}";
            if (json.length() > 8 * 1024 * 1024) return "{\"ok\":false,\"err\":\"too_big\"}";
            String err = "";
            boolean ok = false;
            java.io.File[] dirs = { getExternalFilesDir(null), getFilesDir() };
            for (int i = 0; i < dirs.length; i++) {
                java.io.File d = dirs[i];
                if (d == null) continue;
                try {
                    if (!d.exists()) d.mkdirs();
                    java.io.File f = new java.io.File(d, i == 0 ? "answergate_save.json" : "save_internal.json");
                    java.io.File tmp = new java.io.File(d, f.getName() + ".tmp");
                    try (java.io.FileOutputStream fo = new java.io.FileOutputStream(tmp)) {
                        fo.write(json.getBytes("UTF-8"));
                        fo.flush();
                    }
                    /* 先直接原子替换，只有失败才删旧档重试，避免删掉旧档后新档写失败导致存档丢失 */
                    if (tmp.renameTo(f)) ok = true;
                    else { if (f.exists()) f.delete(); ok = tmp.renameTo(f) || ok; }
                } catch (Throwable t) { err = t.getClass().getSimpleName(); }
            }
            return "{\"ok\":" + ok + ",\"bytes\":" + json.length() + ",\"err\":\"" + esc(err) + "\"}";
        }

        /** 读回最近一次备份（优先外部私有目录，其次内部） */
        @JavascriptInterface
        public String loadBackup() {
            java.io.File[] fs = { new java.io.File(getExternalFilesDir(null), "answergate_save.json"),
                                  new java.io.File(getFilesDir(), "save_internal.json") };
            for (java.io.File f : fs) {
                if (f == null || !f.exists()) continue;
                try (java.io.FileInputStream in = new java.io.FileInputStream(f);
                     java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream()) {
                    byte[] buf = new byte[8192];
                    int n;
                    while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
                    byte[] all = out.toByteArray();
                    if (all.length > 0) return new String(all, "UTF-8");
                } catch (Throwable ignored) {}
            }
            return "";
        }

        /** 备份文件状态（家长区展示：路径 + 时间 + 大小） */
        @JavascriptInterface
        public String backupInfo() {
            java.io.File[] fs = { new java.io.File(getExternalFilesDir(null), "answergate_save.json"),
                                  new java.io.File(getFilesDir(), "save_internal.json") };
            StringBuilder sb = new StringBuilder("[");
            for (int i = 0; i < fs.length; i++) {
                java.io.File f = fs[i];
                if (i > 0) sb.append(",");
                boolean ex = f != null && f.exists();
                sb.append("{\"where\":\"").append(i == 0 ? "external" : "internal").append("\"")
                  .append(",\"exists\":").append(ex)
                  .append(",\"bytes\":").append(ex ? f.length() : 0)
                  .append(",\"mtime\":").append(ex ? f.lastModified() : 0)
                  .append(",\"path\":\"").append(f == null ? "" : esc(f.getAbsolutePath())).append("\"}");
            }
            sb.append("]");
            return sb.toString();
        }
        @JavascriptInterface
        public void exit() {
            ui.post(MainActivity.this::finish);
        }
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] perms, int[] grants) {
        super.onRequestPermissionsResult(requestCode, perms, grants);
        if (requestCode == REQ_MIC) {
            boolean ok = grants.length > 0 && grants[0] == PackageManager.PERMISSION_GRANTED;
            jsVoice("onMicPerm", ok ? "granted" : "denied", "{}");
        }
    }

    private void doVibrate(long[] pattern) {
        Vibrator v = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
        if (v == null || !v.hasVibrator()) return;
        try {
            if (Build.VERSION.SDK_INT >= 26) {
                v.vibrate(VibrationEffect.createWaveform(pattern, -1));
            } else {
                v.vibrate(pattern, -1);
            }
        } catch (Exception e) {
            Log.w(TAG, "vibrate failed: " + e.getMessage());
        }
    }

    /* ---------------- 返回键：先问 H5 ---------------- */
    @Override
    public boolean onKeyDown(int keyCode, KeyEvent event) {
        if (keyCode == KeyEvent.KEYCODE_BACK && web != null) {
            web.evaluateJavascript(
                    "(function(){try{return (window.AGate&&window.AGate.onBack)?window.AGate.onBack():'exit'}catch(e){return 'exit'}})();",
                    value -> {
                        if (value != null && value.contains("handled")) return;
                        doubleBackExit();
                    });
            return true;
        }
        return super.onKeyDown(keyCode, event);
    }

    private void doubleBackExit() {
        long now = System.currentTimeMillis();
        if (now - lastBackAt < 2000) {
            finish();
            return;
        }
        lastBackAt = now;
        ui.post(() -> Toast.makeText(this, "再按一次返回键退出游戏", Toast.LENGTH_SHORT).show());
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (web != null) web.resumeTimers();
    }

    @Override
    protected void onPause() {
        super.onPause();
        if (web != null) {
            web.pauseTimers();
            destroyRec();
            ui.post(() -> { if (tts != null) { try { tts.stop(); } catch (Exception ignored) { } } });
        }
    }

    @Override
    protected void onDestroy() {
        destroyRec();
        if (tts != null) {
            try { tts.stop(); tts.shutdown(); } catch (Exception ignored) { }
            tts = null;
        }
        if (web != null) {
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }
}
