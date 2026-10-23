package com.campusmind.ai;

import android.Manifest;
import android.content.pm.PackageManager;
import android.os.Bundle;
import android.webkit.PermissionRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.widget.Toast;
import androidx.core.app.ActivityCompat;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebChromeClient;

public class MainActivity extends BridgeActivity {
  private long lastBackPressTime = 0;
  private static final long EXIT_CONFIRM_WINDOW_MS = 2000;
  private static final int CAMERA_PERMISSION_REQUEST_CODE = 101;

  @Override
  public void onCreate(Bundle savedInstanceState) {
    super.onCreate(savedInstanceState);
    // This shell always points at the live, frequently-redeployed site — the WebView's own HTTP
    // cache persisting across app restarts would otherwise show stale pages after every update.
    WebView webView = getBridge().getWebView();
    if (webView != null) {
      webView.getSettings().setCacheMode(WebSettings.LOAD_NO_CACHE);

      // Granting the manifest's CAMERA permission alone doesn't let the WebView's
      // getUserMedia() calls (used by the library QR scanner) through — the WebView's own
      // permission callback has to explicitly grant it too, on top of the OS-level runtime
      // permission. Extending BridgeWebChromeClient (rather than replacing it outright) keeps
      // Capacitor's existing behavior — e.g. the file chooser used by photo/document uploads
      // elsewhere in the app — intact; only onPermissionRequest is overridden here.
      webView.setWebChromeClient(
        new BridgeWebChromeClient(this.bridge) {
          @Override
          public void onPermissionRequest(final PermissionRequest request) {
            runOnUiThread(
              () -> {
                for (String resource : request.getResources()) {
                  if (resource.equals(PermissionRequest.RESOURCE_VIDEO_CAPTURE)) {
                    if (
                      ActivityCompat.checkSelfPermission(MainActivity.this, Manifest.permission.CAMERA)
                        == PackageManager.PERMISSION_GRANTED
                    ) {
                      request.grant(new String[] {PermissionRequest.RESOURCE_VIDEO_CAPTURE});
                    } else {
                      ActivityCompat.requestPermissions(
                        MainActivity.this,
                        new String[] {Manifest.permission.CAMERA},
                        CAMERA_PERMISSION_REQUEST_CODE
                      );
                      request.deny();
                    }
                    return;
                  }
                }
                request.deny();
              }
            );
          }
        }
      );
    }

    if (
      ActivityCompat.checkSelfPermission(this, Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED
    ) {
      ActivityCompat.requestPermissions(this, new String[] {Manifest.permission.CAMERA}, CAMERA_PERMISSION_REQUEST_CODE);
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
