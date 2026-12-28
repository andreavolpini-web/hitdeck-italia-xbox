// Thin host abstraction layer so the same codebase runs in:
// 1. Desktop browser / Xbox Microsoft Edge (testing & instant play)
// 2. Native Xbox UWP app hosting WebView2 (Developer Mode / Microsoft Store)

export const XboxBridge = {
  isUwpHost() {
    return Boolean(window.chrome && window.chrome.webview);
  },

  isXboxBrowser() {
    return /Xbox/i.test(navigator.userAgent || "");
  },

  getPlatformLabel() {
    if (this.isUwpHost()) return "Xbox UWP App";
    if (this.isXboxBrowser()) return "Xbox Edge TV";
    return "PC / Web Prototype";
  },

  // Future hook: when wrapped in UWP C# WebView2, native host messages can handle
  // Windows.Gaming.Input, Xbox Live presence, or native OAuth broker flows.
  notifyHost(type, payload = {}) {
    if (this.isUwpHost()) {
      try {
        window.chrome.webview.postMessage({ type, payload });
      } catch {
        // Ignore if host listener is not attached yet
      }
    }
  }
};
