// Thin host abstraction layer supporting:
// 1. Google TV / Android TV native APK (WebView host)
// 2. Xbox Microsoft Edge / UWP WebView2
// 3. Desktop & Mobile Browsers

export const XboxBridge = {
  isAndroidTvHost() {
    return Boolean(window.HitDeckAndroidTV);
  },

  isUwpHost() {
    return Boolean(window.chrome && window.chrome.webview);
  },

  isXboxBrowser() {
    return /Xbox/i.test(navigator.userAgent || "");
  },

  getPlatformLabel() {
    if (this.isAndroidTvHost()) return "Google TV App";
    if (this.isUwpHost()) return "Xbox UWP App";
    if (this.isXboxBrowser()) return "Xbox Edge TV";
    return "TV & Web Party";
  },

  notifyHost(type, payload = {}) {
    if (this.isUwpHost()) {
      try {
        window.chrome.webview.postMessage({ type, payload });
      } catch {
        // Ignore if host listener is not attached
      }
    }
  }
};
