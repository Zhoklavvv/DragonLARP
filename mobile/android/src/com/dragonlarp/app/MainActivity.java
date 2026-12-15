package com.dragonlarp.app;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.res.ColorStateList;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.text.InputType;
import android.util.Log;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.Menu;
import android.view.MenuItem;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.webkit.CookieManager;
import android.webkit.ConsoleMessage;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.HashMap;
import java.util.Map;

/**
 * Обёртка Dragon LARP.
 *
 * Игра целиком встроена в APK: папка webapp/ лежит в assets/www, а WebView
 * открывает её через https://appassets.androidplatform.net — настоящий
 * https-origin нужен, чтобы работали ES-модули и localStorage. Сервер для
 * игры не требуется: баланс, инвентарь и история хранятся в телефоне.
 *
 * В меню можно переключиться на онлайн-версию (адрес из .env или свой):
 * тогда приложение открывает сайт и работает с общим сервером и ботом.
 */
public class MainActivity extends Activity {

    private static final String PREFS = "dragonlarp";
    private static final String PREF_URL = "server_url";
    private static final String UA_SUFFIX = " DragonLARPApp/1.1";
    private static final String ASSET_HOST = "appassets.androidplatform.net";
    private static final String LOCAL_URL = "https://" + ASSET_HOST + "/index.html";

    private WebView web;
    private FrameLayout root;
    private ProgressBar progress;
    private LinearLayout errorView;
    private TextView errorText;
    private String serverUrl;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        Window window = getWindow();
        window.setStatusBarColor(Color.parseColor("#0b0b0e"));
        window.setNavigationBarColor(Color.parseColor("#0b0b0e"));

        SharedPreferences prefs = getSharedPreferences(PREFS, MODE_PRIVATE);
        String saved = prefs.getString(PREF_URL, "");
        serverUrl = normalize(saved.isEmpty() ? LOCAL_URL : saved);

        root = new FrameLayout(this);
        root.setBackgroundColor(Color.parseColor("#ededee"));
        root.setLayoutParams(new ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        web = new WebView(this);
        web.setLayoutParams(new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        web.setBackgroundColor(Color.parseColor("#ededee"));
        root.addView(web);

        progress = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        FrameLayout.LayoutParams progressParams = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, dp(3), Gravity.TOP);
        progress.setLayoutParams(progressParams);
        progress.setMax(100);
        progress.setProgressTintList(ColorStateList.valueOf(Color.parseColor("#ffb000")));
        progress.setBackgroundColor(Color.TRANSPARENT);
        root.addView(progress);

        errorView = buildErrorView();
        errorView.setVisibility(View.GONE);
        root.addView(errorView);

        setContentView(root);

        configureWebView();

        web.loadUrl(serverUrl);
    }

    private int dp(int value) {
        return Math.round(TypedValue.applyDimension(
                TypedValue.COMPLEX_UNIT_DIP, value, getResources().getDisplayMetrics()));
    }

    @SuppressLint("SetJavaScriptEnabled")
    private void configureWebView() {
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setLoadsImagesAutomatically(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setSupportMultipleWindows(false);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setCacheMode(WebSettings.LOAD_DEFAULT);
        settings.setUserAgentString(settings.getUserAgentString() + UA_SUFFIX);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            settings.setSafeBrowsingEnabled(true);
        }

        CookieManager cookies = CookieManager.getInstance();
        cookies.setAcceptCookie(true);
        cookies.setAcceptThirdPartyCookies(web, true);

        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onProgressChanged(WebView view, int newProgress) {
                progress.setProgress(newProgress);
                progress.setVisibility(newProgress >= 100 ? View.GONE : View.VISIBLE);
            }

            /* Ошибки JS видны в логах: adb logcat -s DragonLARP */
            @Override
            public boolean onConsoleMessage(ConsoleMessage message) {
                Log.d("DragonLARP", message.message()
                        + " (" + message.sourceId() + ":" + message.lineNumber() + ")");
                return true;
            }
        });

        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                return serveAsset(request.getUrl());
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return handleUrl(request.getUrl());
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                progress.setVisibility(View.GONE);
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (!request.isForMainFrame()) {
                    return;
                }
                showError(error.getDescription() == null
                        ? "Сервер недоступен"
                        : error.getDescription().toString());
            }
        });
    }

    /* ----------------------------------------------------- встроенная игра */

    /** Отдаёт файлы webapp/ из assets по https-origin appassets.androidplatform.net. */
    private WebResourceResponse serveAsset(Uri uri) {
        if (uri == null || uri.getHost() == null || !ASSET_HOST.equalsIgnoreCase(uri.getHost())) {
            return null;
        }
        String path = uri.getPath();
        if (path == null || path.isEmpty() || "/".equals(path)) {
            path = "/index.html";
        }
        if (path.startsWith("/api/") || path.contains("..")) {
            // Бэкенда в APK нет: страница сама перейдёт в автономный режим.
            return notFound();
        }
        try {
            InputStream stream = getAssets().open("www" + path);
            return new WebResourceResponse(mimeOf(path), "utf-8", 200, "OK", assetHeaders(), stream);
        } catch (IOException err) {
            return notFound();
        }
    }

    private WebResourceResponse notFound() {
        return new WebResourceResponse(
                "text/plain", "utf-8", 404, "Not Found", assetHeaders(),
                new ByteArrayInputStream(new byte[0]));
    }

    private Map<String, String> assetHeaders() {
        Map<String, String> headers = new HashMap<>();
        headers.put("Cache-Control", "no-store");
        return headers;
    }

    private String mimeOf(String path) {
        String value = path.toLowerCase();
        if (value.endsWith(".html")) return "text/html";
        if (value.endsWith(".js") || value.endsWith(".mjs")) return "text/javascript";
        if (value.endsWith(".css")) return "text/css";
        if (value.endsWith(".json") || value.endsWith(".webmanifest")) return "application/json";
        if (value.endsWith(".png")) return "image/png";
        if (value.endsWith(".svg")) return "image/svg+xml";
        if (value.endsWith(".woff2")) return "font/woff2";
        if (value.endsWith(".woff")) return "font/woff";
        if (value.endsWith(".ico")) return "image/x-icon";
        return "application/octet-stream";
    }

    private void switchTo(String url) {
        serverUrl = normalize(url);
        getSharedPreferences(PREFS, MODE_PRIVATE).edit()
                .putString(PREF_URL, serverUrl).apply();
        hideError();
        web.loadUrl(serverUrl);
    }

    private String localUrl() {
        return LOCAL_URL;
    }

    private String onlineUrl() {
        return normalize(getString(R.string.default_url));
    }

    /** true — ссылку обработали снаружи и WebView её не грузит. */
    private boolean handleUrl(Uri uri) {
        if (uri == null) {
            return false;
        }
        String scheme = uri.getScheme() == null ? "" : uri.getScheme().toLowerCase();
        String host = uri.getHost() == null ? "" : uri.getHost().toLowerCase();

        if (("http".equals(scheme) || "https".equals(scheme)) && isSameServer(uri)) {
            return false;
        }
        if ("http".equals(scheme) || "https".equals(scheme)) {
            // t.me открываем в Telegram, остальные внешние ссылки — в браузере.
            return openExternally(uri);
        }
        if ("tg".equals(scheme) || "mailto".equals(scheme) || "tel".equals(scheme) || "intent".equals(scheme)) {
            return openExternally(uri);
        }
        return true;
    }

    private boolean isSameServer(Uri uri) {
        Uri base = Uri.parse(serverUrl);
        String host = uri.getHost() == null ? "" : uri.getHost().toLowerCase();
        String baseHost = base.getHost() == null ? "" : base.getHost().toLowerCase();
        if (!host.equals(baseHost)) {
            return false;
        }
        int port = uri.getPort();
        int basePort = base.getPort();
        return port == basePort || (port == -1 && basePort == -1)
                || (port == 443 && basePort == -1) || (port == -1 && basePort == 443);
    }

    private boolean openExternally(Uri uri) {
        try {
            Intent intent = new Intent(Intent.ACTION_VIEW, uri);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(intent);
            return true;
        } catch (ActivityNotFoundException ignored) {
            if ("tg".equals(uri.getScheme())) {
                Toast.makeText(this, "Telegram не установлен", Toast.LENGTH_LONG).show();
                return true;
            }
            return false;
        }
    }

    private LinearLayout buildErrorView() {
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setGravity(Gravity.CENTER);
        box.setBackgroundColor(Color.parseColor("#ededee"));
        box.setPadding(dp(28), dp(28), dp(28), dp(28));
        FrameLayout.LayoutParams params = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT);
        box.setLayoutParams(params);

        TextView title = new TextView(this);
        title.setText("Нет связи с сервером");
        title.setTextSize(22);
        title.setTextColor(Color.parseColor("#0b0b0e"));
        title.setGravity(Gravity.CENTER);
        box.addView(title);

        errorText = new TextView(this);
        errorText.setTextSize(14);
        errorText.setTextColor(Color.parseColor("#5e5e69"));
        errorText.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams textParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        textParams.topMargin = dp(10);
        errorText.setLayoutParams(textParams);
        box.addView(errorText);

        Button retry = new Button(this);
        retry.setText("Повторить");
        retry.setAllCaps(false);
        LinearLayout.LayoutParams retryParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        retryParams.topMargin = dp(18);
        retry.setLayoutParams(retryParams);
        retry.setOnClickListener(v -> {
            hideError();
            web.loadUrl(serverUrl);
        });
        box.addView(retry);

        Button change = new Button(this);
        change.setText("Другой адрес сервера");
        change.setAllCaps(false);
        change.setOnClickListener(v -> showServerDialog(true));
        box.addView(change);

        return box;
    }

    private void showError(String message) {
        errorText.setText(message + "\n\nПроверь интернет и адрес сервера.");
        errorView.setVisibility(View.VISIBLE);
        progress.setVisibility(View.GONE);
    }

    private void hideError() {
        errorView.setVisibility(View.GONE);
    }

    private void showServerDialog(boolean firstRun) {
        final EditText input = new EditText(this);
        input.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        input.setSingleLine(true);
        input.setText(LOCAL_URL.equals(serverUrl) ? onlineUrl() : serverUrl);
        input.setSelection(input.getText().length());
        input.setHint("https://dragonlarp.serv00.net");
        int pad = dp(20);
        FrameLayout wrapper = new FrameLayout(this);
        wrapper.setPadding(pad, dp(8), pad, 0);
        wrapper.addView(input);

        AlertDialog.Builder builder = new AlertDialog.Builder(this)
                .setTitle("Онлайн-версия")
                .setMessage("Игра уже встроена в приложение и работает без интернета. "
                        + "Здесь можно открыть общий сервер: там вход через Telegram-бота, "
                        + "живой Crash и синхронизация между устройствами.")
                .setView(wrapper)
                .setPositiveButton("Открыть", null)
                .setNeutralButton("Встроенная игра", (d, w) -> switchTo(localUrl()))
                .setNegativeButton("Отмена", null);
        AlertDialog dialog = builder.create();
        dialog.setOnShowListener(d -> dialog.getButton(AlertDialog.BUTTON_POSITIVE)
                .setOnClickListener(v -> {
                    String value = normalize(input.getText().toString());
                    Uri parsed = Uri.parse(value);
                    if (!value.startsWith("http://") && !value.startsWith("https://")) {
                        input.setError("Нужен адрес вида https://host");
                        return;
                    }
                    if (parsed.getHost() == null || parsed.getHost().isEmpty()) {
                        input.setError("В адресе нет домена");
                        return;
                    }
                    dialog.dismiss();
                    switchTo(value);
                }));
        dialog.show();
    }

    private void showAbout() {
        boolean local = LOCAL_URL.equals(serverUrl);
        new AlertDialog.Builder(this)
                .setTitle("Dragon LARP")
                .setMessage("Версия " + versionName() + "\n\n"
                        + "Демо-казино с виртуальной валютой. Реальных ставок и выплат нет.\n\n"
                        + (local
                        ? "Сейчас открыта встроенная игра: она работает без интернета, "
                        + "баланс и инвентарь хранятся в этом телефоне.\n\n"
                        : "Сейчас открыт онлайн-сервер: " + serverUrl + "\n\n")
                        + "Меню → «Онлайн-версия» подключает общий сервер с Telegram-ботом.")
                .setPositiveButton("Понятно", null)
                .show();
    }

    private String versionName() {
        try {
            return getPackageManager().getPackageInfo(getPackageName(), 0).versionName;
        } catch (Exception ignored) {
            return "1.0";
        }
    }

    private String normalize(String raw) {
        String value = raw == null ? "" : raw.trim();
        while (value.endsWith("/")) {
            value = value.substring(0, value.length() - 1);
        }
        return value;
    }

    @Override
    public boolean onCreateOptionsMenu(Menu menu) {
        getMenuInflater().inflate(R.menu.main, menu);
        return true;
    }

    @Override
    public boolean onOptionsItemSelected(MenuItem item) {
        int id = item.getItemId();
        if (id == R.id.action_local) {
            switchTo(localUrl());
            return true;
        }
        if (id == R.id.action_online) {
            switchTo(onlineUrl());
            return true;
        }
        if (id == R.id.action_reload) {
            hideError();
            web.reload();
            return true;
        }
        if (id == R.id.action_server) {
            showServerDialog(false);
            return true;
        }
        if (id == R.id.action_about) {
            showAbout();
            return true;
        }
        return super.onOptionsItemSelected(item);
    }

    @Override
    public void onBackPressed() {
        if (errorView.getVisibility() == View.VISIBLE) {
            hideError();
            return;
        }
        if (web != null && web.canGoBack()) {
            web.goBack();
            return;
        }
        super.onBackPressed();
    }

    @Override
    protected void onPause() {
        super.onPause();
        if (web != null) {
            web.onPause();
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (web != null) {
            web.onResume();
        }
    }

    @Override
    protected void onDestroy() {
        if (web != null) {
            web.loadUrl("about:blank");
            web.removeAllViews();
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }
}
