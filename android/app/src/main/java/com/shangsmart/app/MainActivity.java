package com.shangsmart.app;

import android.app.Activity;
import android.content.ClipData;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.lang.reflect.Method;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;

public class MainActivity extends Activity {
    private static final int REQ_FILE_CHOOSER = 1001;

    private WebView webView;
    private ValueCallback<Uri[]> filePathCallback;
    private SharedPreferences prefs;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        requestWindowFeature(Window.FEATURE_NO_TITLE);
        getWindow().setFlags(
                WindowManager.LayoutParams.FLAG_FULLSCREEN,
                WindowManager.LayoutParams.FLAG_FULLSCREEN
        );

        // 高刷新率：请求最高刷新率模式（90/120Hz 屏不锁 60）
        try {
            android.view.WindowManager.LayoutParams lp = getWindow().getAttributes();
            float best = 60f; int bestId = 0;
            for (android.view.Display.Mode m : getWindowManager().getDefaultDisplay().getSupportedModes()) {
                if (m.getRefreshRate() > best) { best = m.getRefreshRate(); bestId = m.getModeId(); }
            }
            if (bestId != 0) { lp.preferredDisplayModeId = bestId; getWindow().setAttributes(lp); }
        } catch (Exception ignored) {}
        webView = new WebView(this);
        webView.setLayerType(android.view.View.LAYER_TYPE_HARDWARE, null);
        webView.setBackgroundColor(0xFF000000);
        setContentView(webView);

        View decor = getWindow().getDecorView();
        decor.setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                        | View.SYSTEM_UI_FLAG_FULLSCREEN
                        | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                        | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                        | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                        | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
        );

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setAllowFileAccess(true);
        settings.setAllowContentAccess(true);
        settings.setLoadWithOverviewMode(true);
        settings.setUseWideViewPort(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
            settings.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
        }

        webView.setWebViewClient(new WebViewClient());

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(
                    WebView view,
                    ValueCallback<Uri[]> callback,
                    WebChromeClient.FileChooserParams params
            ) {
                if (MainActivity.this.filePathCallback != null) {
                    MainActivity.this.filePathCallback.onReceiveValue(null);
                }
                MainActivity.this.filePathCallback = callback;

                Intent intent = new Intent(Intent.ACTION_GET_CONTENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                intent.setType("*/*");
                if (params != null
                        && params.getMode() == WebChromeClient.FileChooserParams.MODE_OPEN_MULTIPLE) {
                    intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
                }

                try {
                    startActivityForResult(
                            Intent.createChooser(intent, "选择文件"),
                            REQ_FILE_CHOOSER
                    );
                    return true;
                } catch (Exception e) {
                    MainActivity.this.filePathCallback = null;
                    callback.onReceiveValue(null);
                    return false;
                }
            }
        });

        webView.addJavascriptInterface(new AndroidBridge(), "AndroidBridge");
        webView.loadUrl("file:///android_asset/index.html");
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        if (requestCode == REQ_FILE_CHOOSER) {
            if (filePathCallback == null) {
                return;
            }

            Uri[] results = null;
            if (resultCode == Activity.RESULT_OK && data != null) {
                ClipData clipData = data.getClipData();
                if (clipData != null) {
                    results = new Uri[clipData.getItemCount()];
                    for (int i = 0; i < clipData.getItemCount(); i++) {
                        results[i] = clipData.getItemAt(i).getUri();
                    }
                } else if (data.getData() != null) {
                    results = new Uri[]{data.getData()};
                }
            }

            filePathCallback.onReceiveValue(results);
            filePathCallback = null;
            return;
        }

        super.onActivityResult(requestCode, resultCode, data);
    }

    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
        } else {
            super.onBackPressed();
        }
    }

    @Override
    protected void onDestroy() {
        if (webView != null) {
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }

    @SuppressWarnings({"unchecked", "rawtypes", "deprecation"})
    private SharedPreferences getPrefs() {
        if (prefs != null) {
            return prefs;
        }

        try {
            Class<?> masterKeyClass = Class.forName("androidx.security.crypto.MasterKey");
            Class<?> builderClass = Class.forName("androidx.security.crypto.MasterKey$Builder");
            Object builder = builderClass.getConstructor(Context.class).newInstance(this);
            Object masterKey = builderClass.getMethod("build").invoke(builder);

            Class<?> espClass = Class.forName("androidx.security.crypto.EncryptedSharedPreferences");
            Class<?> keySchemeClass = Class.forName(
                    "androidx.security.crypto.EncryptedSharedPreferences$PrefKeyEncryptionScheme"
            );
            Class<?> valueSchemeClass = Class.forName(
                    "androidx.security.crypto.EncryptedSharedPreferences$PrefValueEncryptionScheme"
            );

            Object keyScheme = Enum.valueOf((Class) keySchemeClass, "AES256_SIV");
            Object valueScheme = Enum.valueOf((Class) valueSchemeClass, "AES256_GCM");

            try {
                Method create = espClass.getMethod(
                        "create",
                        String.class,
                        masterKeyClass,
                        Context.class,
                        keySchemeClass,
                        valueSchemeClass
                );
                prefs = (SharedPreferences) create.invoke(
                        null,
                        "shang_smart_secure",
                        masterKey,
                        this,
                        keyScheme,
                        valueScheme
                );
            } catch (NoSuchMethodException e) {
                Method create = espClass.getMethod(
                        "create",
                        Context.class,
                        String.class,
                        masterKeyClass,
                        keySchemeClass,
                        valueSchemeClass
                );
                prefs = (SharedPreferences) create.invoke(
                        null,
                        this,
                        "shang_smart_secure",
                        masterKey,
                        keyScheme,
                        valueScheme
                );
            }

            if (prefs != null) {
                return prefs;
            }
        } catch (Throwable ignored) {
        }

        prefs = getSharedPreferences("shang_smart_secure", MODE_PRIVATE);
        return prefs;
    }

    private class AndroidBridge {
        @JavascriptInterface
        public void postStream(
                final String url,
                final String apiKey,
                final String bodyJson,
                final String callbackId
        ) {
            Thread thread = new Thread(new Runnable() {
                @Override
                public void run() {
                    doPostStream(url, apiKey, bodyJson, callbackId);
                }
            }, "bridge-post");
            thread.start();
        }

        @JavascriptInterface
        public void saveKey(String name, String value) {
            getPrefs().edit().putString(name, value).apply();
        }

        @JavascriptInterface
        public String getKey(String name) {
            return getPrefs().getString(name, "");
        }
    }

    private void doPostStream(
            String url,
            String apiKey,
            String bodyJson,
            String callbackId
    ) {
        HttpURLConnection conn = null;

        try {
            URL u = new URL(url);
            conn = (HttpURLConnection) u.openConnection();
            conn.setRequestMethod("POST");
            conn.setDoInput(true);
            conn.setDoOutput(true);
            conn.setConnectTimeout(30000);
            conn.setReadTimeout(0);
            conn.setRequestProperty("Content-Type", "application/json");
            conn.setRequestProperty("Accept", "text/event-stream");
            conn.setRequestProperty(
                    "User-Agent",
                    "Mozilla/5.0 (Linux; Android 10; Mobile) AppleWebKit/537.36 "
                            + "(KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36"
            );

            if (apiKey != null && !apiKey.isEmpty()) {
                conn.setRequestProperty("Authorization", "Bearer " + apiKey);
            }

            byte[] body = (bodyJson == null ? "" : bodyJson)
                    .getBytes(StandardCharsets.UTF_8);

            conn.setFixedLengthStreamingMode(body.length);
            OutputStream os = conn.getOutputStream();
            try {
                os.write(body);
                os.flush();
            } finally {
                os.close();
            }

            int code = conn.getResponseCode();
            if (code < 200 || code >= 300) {
                String errBody = readAll(conn.getErrorStream());
                emitDone(
                        callbackId,
                        "HTTP " + code + (errBody.isEmpty() ? "" : ": " + errBody)
                );
                return;
            }

            InputStream is = conn.getInputStream();
            BufferedReader reader = new BufferedReader(
                    new InputStreamReader(is, StandardCharsets.UTF_8)
            );
            try {
                String line;
                while ((line = reader.readLine()) != null) {
                    emitChunk(callbackId, line);
                }
            } finally {
                reader.close();
            }

            emitDone(callbackId, null);
        } catch (Throwable t) {
            String message = t.getMessage();
            emitDone(
                    callbackId,
                    (message == null || message.isEmpty()) ? t.toString() : message
            );
        } finally {
            if (conn != null) {
                conn.disconnect();
            }
        }
    }

    private String readAll(InputStream is) {
        if (is == null) {
            return "";
        }

        try {
            BufferedReader br = new BufferedReader(
                    new InputStreamReader(is, StandardCharsets.UTF_8)
            );
            try {
                StringBuilder sb = new StringBuilder();
                String line;
                while ((line = br.readLine()) != null) {
                    if (sb.length() > 0) {
                        sb.append('\n');
                    }
                    sb.append(line);
                }
                return sb.toString();
            } finally {
                br.close();
            }
        } catch (Throwable ignored) {
            return "";
        }
    }

    private void emitChunk(final String callbackId, final String line) {
        final String js = "window.__bridgeChunk("
                + jsString(callbackId)
                + ","
                + jsString(line)
                + ")";
        postJs(js);
    }

    private void emitDone(final String callbackId, final String errorOrNull) {
        final String js = "window.__bridgeDone("
                + jsString(callbackId)
                + ","
                + (errorOrNull == null ? "null" : jsString(errorOrNull))
                + ")";
        postJs(js);
    }

    private void postJs(final String js) {
        if (webView == null) {
            return;
        }

        webView.post(new Runnable() {
            @Override
            public void run() {
                if (webView != null) {
                    webView.evaluateJavascript(js, null);
                }
            }
        });
    }

    private static String jsString(String s) {
        if (s == null) {
            return "null";
        }

        StringBuilder sb = new StringBuilder(s.length() + 2);
        sb.append('"');

        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            switch (c) {
                case '\\':
                    sb.append("\\\\");
                    break;
                case '"':
                    sb.append("\\\"");
                    break;
                case '\b':
                    sb.append("\\b");
                    break;
                case '\f':
                    sb.append("\\f");
                    break;
                case '\n':
                    sb.append("\\n");
                    break;
                case '\r':
                    sb.append("\\r");
                    break;
                case '\t':
                    sb.append("\\t");
                    break;
                default:
                    if (c < 0x20 || c == 0x2028 || c == 0x2029) {
                        sb.append(String.format("\\u%04x", (int) c));
                    } else {
                        sb.append(c);
                    }
            }
        }

        sb.append('"');
        return sb.toString();
    }
}
