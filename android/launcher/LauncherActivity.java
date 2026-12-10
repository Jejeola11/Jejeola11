package com.fuseatelier.app;

import android.app.Activity;
import android.content.ComponentName;
import android.content.Intent;
import android.content.ServiceConnection;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.RemoteException;
import android.support.customtabs.ICustomTabsCallback;
import android.support.customtabs.ICustomTabsService;
import android.util.Log;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.util.LinkedHashSet;
import java.util.Set;

public final class LauncherActivity extends Activity {
    private static final String TAG = "FuseLaunch";
    private static final String SITE_HOST = "fuseatelier.com";
    private static final Uri HOME = Uri.parse("https://fuseatelier.com/atelier-v2/home.html");
    // Resolve against a generic URL so the app's own verified link cannot select itself.
    private static final Uri BROWSER_QUERY = Uri.parse("https://example.com/");
    private static final String TAB_SERVICE = "android.support.customtabs.action.CustomTabsService";
    private static final String SESSION = "android.support.customtabs.extra.SESSION";
    private static final String TRUSTED = "android.support.customtabs.extra.LAUNCH_AS_TRUSTED_WEB_ACTIVITY";
    private static final long FALLBACK_DELAY_MS = 1800;
    private static final int BACKGROUND = 0xff031215;

    private final Handler main = new Handler(Looper.getMainLooper());
    private Uri destination;
    private BrowserConnection connection;
    private boolean launched;
    private TextView status;
    private Button retry;

    @Override
    public void onCreate(Bundle state) {
        super.onCreate(state);
        destination = getDestination(getIntent().getData());
        showLaunchScreen();
        beginLaunch();
    }

    static Uri getDestination(Uri link) {
        if (link != null && "https".equalsIgnoreCase(link.getScheme())
                && SITE_HOST.equalsIgnoreCase(link.getHost())
                && link.getUserInfo() == null && (link.getPort() == -1 || link.getPort() == 443)) {
            return link;
        }
        return HOME;
    }

    private void showLaunchScreen() {
        getWindow().setStatusBarColor(BACKGROUND);
        getWindow().setNavigationBarColor(BACKGROUND);
        LinearLayout panel = new LinearLayout(this);
        panel.setOrientation(LinearLayout.VERTICAL);
        panel.setGravity(Gravity.CENTER);
        panel.setBackgroundColor(BACKGROUND);
        panel.setPadding(dp(24), dp(24), dp(24), dp(24));

        ImageView logo = new ImageView(this);
        logo.setImageResource(R.drawable.fuse_logo);
        panel.addView(logo, new LinearLayout.LayoutParams(dp(88), dp(88)));

        status = new TextView(this);
        status.setTextColor(Color.WHITE);
        status.setTextSize(17);
        status.setGravity(Gravity.CENTER);
        status.setPadding(0, dp(18), 0, dp(8));
        panel.addView(status);

        retry = new Button(this);
        retry.setText(R.string.retry);
        retry.setVisibility(View.GONE);
        retry.setOnClickListener(view -> beginLaunch());
        panel.addView(retry);
        setContentView(panel);
    }

    private int dp(int distance) {
        return Math.round(distance * getResources().getDisplayMetrics().density);
    }

    private void beginLaunch() {
        if (launched || isFinishing() || connection != null) return;
        status.setText(R.string.opening);
        retry.setVisibility(View.GONE);
        Set<String> browsers = findBrowsers();
        for (String browser : browsers) {
            Intent service = new Intent(TAB_SERVICE).setPackage(browser);
            if (getPackageManager().resolveService(service, 0) == null) continue;
            BrowserConnection attempt = new BrowserConnection(browser);
            connection = attempt;
            try {
                attempt.bound = bindService(service, attempt, BIND_AUTO_CREATE);
            } catch (SecurityException problem) {
                Log.w(TAG, "Browser service unavailable", problem);
            }
            if (attempt.bound) {
                main.postDelayed(attempt.timeout, FALLBACK_DELAY_MS);
                return;
            }
            connection = null;
        }
        openBrowser();
    }

    private Set<String> findBrowsers() {
        PackageManager packages = getPackageManager();
        Intent query = browserIntent(BROWSER_QUERY);
        Set<String> browsers = new LinkedHashSet<>();
        ResolveInfo preferred = packages.resolveActivity(query, PackageManager.MATCH_DEFAULT_ONLY);
        if (preferred != null && preferred.activityInfo != null) {
            addBrowser(browsers, preferred.activityInfo.packageName);
        }
        for (ResolveInfo browser : packages.queryIntentActivities(query, PackageManager.MATCH_DEFAULT_ONLY)) {
            if (browser.activityInfo != null) addBrowser(browsers, browser.activityInfo.packageName);
        }
        return browsers;
    }

    private void addBrowser(Set<String> browsers, String name) {
        if (!getPackageName().equals(name) && !"android".equals(name)) browsers.add(name);
    }

    private Intent browserIntent(Uri uri) {
        return new Intent(Intent.ACTION_VIEW, uri).addCategory(Intent.CATEGORY_BROWSABLE);
    }

    private void openBrowser() {
        closeConnection();
        for (String browser : findBrowsers()) {
            if (launch(browserIntent(destination).setPackage(browser))) return;
        }
        status.setText(R.string.browser_unavailable);
        retry.setVisibility(View.VISIBLE);
    }

    private boolean launch(Intent intent) {
        if (launched || isFinishing() || isDestroyed()) return true;
        try {
            startActivity(intent);
            launched = true;
            finish();
            return true;
        } catch (RuntimeException problem) {
            Log.w(TAG, "Browser launch was rejected", problem);
            return false;
        }
    }

    private void closeConnection() {
        if (connection == null) return;
        BrowserConnection existing = connection;
        connection = null;
        main.removeCallbacks(existing.timeout);
        if (existing.bound) unbindService(existing);
    }

    @Override
    protected void onDestroy() {
        closeConnection();
        super.onDestroy();
    }

    private final class BrowserConnection implements ServiceConnection {
        private final String browser;
        private final TabsCallback callback = new TabsCallback();
        private final Runnable timeout = this::fallback;
        private boolean bound;

        BrowserConnection(String browser) {
            this.browser = browser;
        }

        @Override
        public void onServiceConnected(ComponentName name, IBinder binder) {
            Thread browserSession = new Thread(() -> {
                boolean registered = false;
                try {
                    registered = ICustomTabsService.Stub.asInterface(binder).newSession(callback);
                } catch (RemoteException | RuntimeException problem) {
                    Log.w(TAG, "Could not start a browser session", problem);
                }
                boolean sessionReady = registered;
                main.post(() -> openTab(sessionReady));
            }, "Fuse browser session");
            browserSession.setDaemon(true);
            browserSession.start();
        }

        private void openTab(boolean sessionReady) {
            if (connection != this || launched || isFinishing() || isDestroyed()) return;
            if (!sessionReady) {
                fallback();
                return;
            }
            Bundle options = new Bundle();
            options.putBinder(SESSION, callback.asBinder());
            options.putBoolean(TRUSTED, true);
            Intent trusted = browserIntent(destination).setPackage(browser).putExtras(options);
            if (!launch(trusted)) fallback();
        }

        private void fallback() {
            if (connection == this && !launched && !isFinishing() && !isDestroyed()) openBrowser();
        }

        @Override public void onServiceDisconnected(ComponentName name) { fallback(); }
        @Override public void onBindingDied(ComponentName name) { fallback(); }
        @Override public void onNullBinding(ComponentName name) { fallback(); }
    }

    private static final class TabsCallback extends ICustomTabsCallback.Stub {
        @Override public void onNavigationEvent(int event, Bundle extras) {}
        @Override public void extraCallback(String name, Bundle extras) {}
        @Override public Bundle extraCallbackWithResult(String name, Bundle extras) { return null; }
        @Override public void onMessageChannelReady(Bundle extras) {}
        @Override public void onPostMessage(String message, Bundle extras) {}
        @Override public void onRelationshipValidationResult(int relation, Uri origin, boolean result, Bundle extras) {}
        @Override public void onActivityResized(int height, int width, Bundle extras) {}
        @Override public void onWarmupCompleted(Bundle extras) {}
        @Override public void onActivityLayout(int left, int top, int right, int bottom, int state, Bundle extras) {}
        @Override public void onMinimized(Bundle extras) {}
        @Override public void onUnminimized(Bundle extras) {}
    }
}
