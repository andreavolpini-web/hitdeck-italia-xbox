package it.hitdeck.googletv;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.res.AssetManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.KeyEvent;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.io.BufferedReader;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Map;

import org.json.JSONObject;

public class MainActivity extends Activity {
    private static final String VIRTUAL_HOST = "hitdeck.local";
    private static final String ENTRY_URL = "https://" + VIRTUAL_HOST + "/index.html";

    private WebView webView;
    private LocalWifiServer wifiServer;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        // Keep TV screen awake during music sessions
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

        // Start local Wi-Fi server for QR smartphone remotes
        wifiServer = new LocalWifiServer(getAssets());
        wifiServer.start();

        webView = new WebView(this);
        webView.setBackgroundColor(Color.parseColor("#100f0e"));
        webView.setFocusable(true);
        webView.setFocusableInTouchMode(true);
        webView.setVerticalScrollBarEnabled(false);
        webView.setHorizontalScrollBarEnabled(false);

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setCacheMode(WebSettings.LOAD_DEFAULT);
        settings.setUseWideViewPort(true);
        settings.setLoadWithOverviewMode(true);
        settings.setTextZoom(100);

        webView.addJavascriptInterface(new TvHostBridge(), "HitDeckAndroidTV");
        webView.setWebChromeClient(new WebChromeClient());
        webView.setWebViewClient(new LocalAssetWebViewClient(getAssets()));

        setContentView(webView);
        applyFullscreenImmersive();

        webView.loadUrl(ENTRY_URL);
        webView.requestFocus();
    }

    @Override
    protected void onResume() {
        super.onResume();
        applyFullscreenImmersive();
        if (webView != null) {
            webView.onResume();
        }
    }

    @Override
    protected void onPause() {
        if (webView != null) {
            webView.evaluateJavascript("window.__hitdeckPauseAll && window.__hitdeckPauseAll();", null);
            webView.onPause();
        }
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        if (wifiServer != null) {
            wifiServer.stop();
            wifiServer = null;
        }
        if (webView != null) {
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }

    private void applyFullscreenImmersive() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            WindowInsetsController controller = getWindow().getInsetsController();
            if (controller != null) {
                controller.hide(WindowInsets.Type.statusBars() | WindowInsets.Type.navigationBars());
                controller.setSystemBarsBehavior(
                    WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
                );
            }
        } else {
            @SuppressWarnings("deprecation")
            int flags = View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                | View.SYSTEM_UI_FLAG_FULLSCREEN
                | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN;
            getWindow().getDecorView().setSystemUiVisibility(flags);
        }
    }

    @Override
    public boolean dispatchKeyEvent(KeyEvent event) {
        int keyCode = event.getKeyCode();

        // Always pass TV volume & system keys directly to Google TV OS
        if (keyCode == KeyEvent.KEYCODE_VOLUME_UP
            || keyCode == KeyEvent.KEYCODE_VOLUME_DOWN
            || keyCode == KeyEvent.KEYCODE_VOLUME_MUTE
            || keyCode == KeyEvent.KEYCODE_HOME) {
            return super.dispatchKeyEvent(event);
        }

        String action = mapKeyCodeToAction(keyCode);
        if (action != null) {
            if (event.getAction() == KeyEvent.ACTION_DOWN) {
                // Allow key repeat for LEFT/RIGHT timeline sliding, block accidental repeat on buttons
                boolean isDirectional = "LEFT".equals(action) || "RIGHT".equals(action)
                    || "UP".equals(action) || "DOWN".equals(action);
                if (event.getRepeatCount() == 0 || isDirectional) {
                    dispatchToJs(action);
                }
            }
            return true;
        }

        return super.dispatchKeyEvent(event);
    }

    private String mapKeyCodeToAction(int keyCode) {
        switch (keyCode) {
            case KeyEvent.KEYCODE_DPAD_LEFT:
                return "LEFT";
            case KeyEvent.KEYCODE_DPAD_RIGHT:
                return "RIGHT";
            case KeyEvent.KEYCODE_DPAD_UP:
                return "UP";
            case KeyEvent.KEYCODE_DPAD_DOWN:
                return "DOWN";
            case KeyEvent.KEYCODE_DPAD_CENTER:
            case KeyEvent.KEYCODE_ENTER:
            case KeyEvent.KEYCODE_NUMPAD_ENTER:
            case KeyEvent.KEYCODE_BUTTON_A:
                return "CONFIRM";
            case KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE:
            case KeyEvent.KEYCODE_MEDIA_PLAY:
            case KeyEvent.KEYCODE_MEDIA_PAUSE:
            case KeyEvent.KEYCODE_SPACE:
            case KeyEvent.KEYCODE_BUTTON_X:
                return "PLAY_PAUSE";
            case KeyEvent.KEYCODE_MENU:
            case KeyEvent.KEYCODE_INFO:
            case KeyEvent.KEYCODE_BUTTON_Y:
                return "TOKEN_ACTION";
            case KeyEvent.KEYCODE_BACK:
            case KeyEvent.KEYCODE_ESCAPE:
            case KeyEvent.KEYCODE_BUTTON_B:
                return "BACK";
            default:
                return null;
        }
    }

    private void dispatchToJs(final String action) {
        if (webView == null) return;
        webView.post(new Runnable() {
            @Override
            public void run() {
                if (webView != null) {
                    webView.evaluateJavascript(
                        "window.__hitdeckDispatchAction && window.__hitdeckDispatchAction('" + action + "');",
                        null
                    );
                }
            }
        });
    }

    private final class TvHostBridge {
        @JavascriptInterface
        public void exitApp() {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    finish();
                }
            });
        }

        @JavascriptInterface
        public String getServerInfo() {
            try {
                String ip = wifiServer != null ? wifiServer.getLocalIpAddress() : "127.0.0.1";
                int port = wifiServer != null ? wifiServer.getPort() : 8765;
                JSONObject obj = new JSONObject();
                obj.put("ip", ip);
                obj.put("port", port);
                obj.put("url", "http://" + ip + ":" + port);
                return obj.toString();
            } catch (Exception e) {
                return "{\"url\":\"http://127.0.0.1:8765\"}";
            }
        }

        @JavascriptInterface
        public void publishState(String json) {
            if (wifiServer != null) {
                wifiServer.publishState(json);
            }
        }

        @JavascriptInterface
        public String pollEvents() {
            return wifiServer != null ? wifiServer.drainEventsJson() : "[]";
        }

        // Native HTTPS MusicBrainz query with compliant User-Agent header (avoids browser 403/CORS limits)
        @JavascriptInterface
        public String fetchMusicBrainzJson(String title, String artist) {
            HttpURLConnection conn = null;
            try {
                String cleanT = title == null ? "" : title.replace("\"", "").trim();
                String cleanA = artist == null ? "" : artist.replace("\"", "").trim();
                String lucene = "recording:\"" + cleanT + "\" AND artist:\"" + cleanA + "\"";
                String encoded = URLEncoder.encode(lucene, "UTF-8");
                URL url = new URL("https://musicbrainz.org/ws/2/recording/?query=" + encoded + "&fmt=json&limit=8");

                conn = (HttpURLConnection) url.openConnection();
                conn.setRequestMethod("GET");
                conn.setConnectTimeout(4500);
                conn.setReadTimeout(4500);
                conn.setRequestProperty(
                    "User-Agent",
                    "HitDeckItalia/1.1.0 (https://github.com/andreavolpini-web/hitdeck-italia-xbox)"
                );
                conn.setRequestProperty("Accept", "application/json");

                if (conn.getResponseCode() != 200) {
                    return "";
                }

                StringBuilder sb = new StringBuilder();
                try (BufferedReader reader = new BufferedReader(
                    new InputStreamReader(conn.getInputStream(), StandardCharsets.UTF_8)
                )) {
                    String line;
                    while ((line = reader.readLine()) != null) {
                        sb.append(line);
                    }
                }
                return sb.toString();
            } catch (Exception e) {
                return "";
            } finally {
                if (conn != null) conn.disconnect();
            }
        }
    }

    // Serves bundled web assets from https://hitdeck.local/ so ES modules & localStorage work natively
    private static final class LocalAssetWebViewClient extends WebViewClient {
        private final AssetManager assets;

        LocalAssetWebViewClient(AssetManager assets) {
            this.assets = assets;
        }

        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri uri = request.getUrl();
            if (uri == null || !VIRTUAL_HOST.equals(uri.getHost())) {
                return null; // Let external HTTPS (iTunes audio/search, MusicBrainz) load normally
            }

            String path = uri.getPath();
            if (path == null || path.isEmpty() || "/".equals(path)) {
                path = "/index.html";
            }
            if (path.startsWith("/")) {
                path = path.substring(1);
            }

            try {
                InputStream stream = assets.open("www/" + path);
                String mime = guessMimeType(path);
                Map<String, String> headers = new HashMap<>();
                headers.put("Access-Control-Allow-Origin", "*");
                return new WebResourceResponse(mime, "UTF-8", 200, "OK", headers, stream);
            } catch (IOException e) {
                return new WebResourceResponse(
                    "text/plain",
                    "UTF-8",
                    404,
                    "Not Found",
                    null,
                    new ByteArrayInputStream("Not Found".getBytes())
                );
            }
        }

        private String guessMimeType(String path) {
            if (path.endsWith(".html")) return "text/html";
            if (path.endsWith(".css")) return "text/css";
            if (path.endsWith(".js") || path.endsWith(".mjs")) return "application/javascript";
            if (path.endsWith(".json")) return "application/json";
            if (path.endsWith(".svg")) return "image/svg+xml";
            if (path.endsWith(".png")) return "image/png";
            return "application/octet-stream";
        }
    }
}
