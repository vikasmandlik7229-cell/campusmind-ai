package com.campusmind.ai;

import android.os.Bundle;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.widget.Toast;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
  private long lastBackPressTime = 0;
  private static final long EXIT_CONFIRM_WINDOW_MS = 2000;

  @Override
  public void onCreate(Bundle savedInstanceState) {
    super.onCreate(savedInstanceState);
    // This shell always points at the live, frequently-redeployed site — the WebView's own HTTP
    // cache persisting across app restarts would otherwise show stale pages after every update.
    WebView webView = getBridge().getWebView();
    if (webView != null) {
      webView.getSettings().setCacheMode(WebSettings.LOAD_NO_CACHE);
    }
  }

  @Override
  public void onBackPressed() {
    WebView webView = getBridge().getWebView();
    if (webView != null && webView.canGoBack()) {
      webView.goBack();
      return;
    }

    long now = System.currentTimeMillis();
    if (now - lastBackPressTime < EXIT_CONFIRM_WINDOW_MS) {
      super.onBackPressed();
    } else {
      lastBackPressTime = now;
      Toast.makeText(this, "Press back again to exit", Toast.LENGTH_SHORT).show();
    }
  }
}
