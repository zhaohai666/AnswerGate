package com.answergate.quest;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.util.Log;
import android.view.KeyEvent;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import androidx.webkit.WebViewAssetLoader;

import org.json.JSONArray;

/**
 * 答案之门 · 智慧大闯关 —— 原生外壳
 *
 * 设计要点：
 * 1. 全部玩法/题库在前端（assets/ 下的 game/www），离线运行，不联网；
 * 2. 用 WebViewAssetLoader 以 https 域提供本地资源，保证 localStorage 存档稳定可用；
 * 3. 仅暴露极小 JS 桥（震动 / 吐司 / 常亮 / 复制 / 退出），无危险权限；
 * 4. 返回键交给 H5 判断：还能返回上一屏就返回，主菜单再按两次才退出。
 */
public class MainActivity extends Activity {

    private static final String TAG = "AnswerGateQuest";
    private static final String START_URL = "https://appassets.androidplatform.net/assets/index.html";

    private WebView web;
    private final Handler ui = new Handler(Looper.getMainLooper());
    private long lastBackAt = 0L;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);

        if (Build.VERSION.SDK_INT >= 21) {
            getWindow().setStatusBarColor(Color.parseColor("#1B1440"));
            getWindow().setNavigationBarColor(Color.parseColor("#14102E"));
        }

        WebViewAssetLoader loader = new WebViewAssetLoader.Builder()
                .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this))
                .build();

        web = new WebView(this);
        // 仅 debug 包开启 DevTools，便于 Chrome inspect / adb forward 真机排查
        if ((getApplicationInfo().flags & android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE) != 0) {
            WebView.setWebContentsDebuggingEnabled(true);
        }
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);              // 存档：星级 / 金币 / 家长设置
        s.setAllowFileAccess(false);               // 关闭 file 域访问，仅走 asset loader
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
                // 纯离线：只允许 asset 域，其它一律拦下（防误触外链）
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

        /** 运行时信息（JSON）：版本号 + 屏幕密度 + WebView 在屏幕上的偏移，供前端与自动化脚本换算坐标 */
        @JavascriptInterface
        public String appInfo() {
            int[] loc = new int[2];
            web.getLocationOnScreen(loc);
            android.util.DisplayMetrics dm = getResources().getDisplayMetrics();
            return "{\"version\":\"4.0.0\",\"android\":\"" + Build.VERSION.RELEASE + "\""
                    + ",\"offsetX\":" + loc[0] + ",\"offsetY\":" + loc[1]
                    + ",\"density\":" + dm.density + ",\"wpx\":" + dm.widthPixels + ",\"hpx\":" + dm.heightPixels + "}";
        }

        @JavascriptInterface
        public void exit() {
            ui.post(MainActivity.this::finish);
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

    /** 主菜单：连按两次才退出，避免孩子误触退出 */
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
        if (web != null) web.pauseTimers();
    }

    @Override
    protected void onDestroy() {
        if (web != null) {
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }
}
