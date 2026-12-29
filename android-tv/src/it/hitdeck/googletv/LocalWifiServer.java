package it.hitdeck.googletv;

import android.content.res.AssetManager;

import org.json.JSONObject;

import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.NetworkInterface;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.util.Enumeration;
import java.util.Locale;
import java.util.concurrent.ConcurrentLinkedQueue;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * Embedded zero-dependency local Wi-Fi HTTP server inside HitDeck Italia Google TV APK.
 * Lets friends scan the TV QR Code and use their smartphones as zero-install wireless remotes.
 */
public class LocalWifiServer {
    private final AssetManager assets;
    private final ExecutorService pool = Executors.newCachedThreadPool();
    private final ConcurrentLinkedQueue<String> eventQueue = new ConcurrentLinkedQueue<>();
    private final AtomicInteger seq = new AtomicInteger(1);

    private volatile boolean running = false;
    private volatile String latestStateJson = "{\"phase\":\"SETUP\",\"players\":[]}";
    private ServerSocket serverSocket;
    private int boundPort = 8765;

    public LocalWifiServer(AssetManager assets) {
        this.assets = assets;
    }

    public int start() {
        for (int port = 8765; port <= 8775; port++) {
            try {
                serverSocket = new ServerSocket(port);
                boundPort = port;
                running = true;
                break;
            } catch (IOException ignored) {
            }
        }
        if (!running || serverSocket == null) return -1;

        pool.execute(() -> {
            while (running) {
                try {
                    final Socket client = serverSocket.accept();
                    pool.execute(() -> handleClient(client));
                } catch (IOException e) {
                    if (!running) break;
                }
            }
        });
        return boundPort;
    }

    public void stop() {
        running = false;
        if (serverSocket != null) {
            try {
                serverSocket.close();
            } catch (IOException ignored) {
            }
        }
        pool.shutdownNow();
    }

    public int getPort() {
        return boundPort;
    }

    public String getLocalIpAddress() {
        String fallback = null;
        try {
            Enumeration<NetworkInterface> ifaces = NetworkInterface.getNetworkInterfaces();
            while (ifaces != null && ifaces.hasMoreElements()) {
                NetworkInterface iface = ifaces.nextElement();
                if (!iface.isUp() || iface.isLoopback() || iface.isVirtual()) continue;
                String name = iface.getName().toLowerCase(Locale.US);
                Enumeration<InetAddress> addrs = iface.getInetAddresses();
                while (addrs.hasMoreElements()) {
                    InetAddress addr = addrs.nextElement();
                    if (addr instanceof Inet4Address && !addr.isLoopbackAddress()) {
                        String ip = addr.getHostAddress();
                        if (addr.isSiteLocalAddress()) {
                            if (name.startsWith("wlan") || name.startsWith("eth") || name.startsWith("en")) {
                                return ip;
                            }
                            if (fallback == null) fallback = ip;
                        }
                    }
                }
            }
        } catch (Exception ignored) {
        }
        return fallback != null ? fallback : "127.0.0.1";
    }

    public void publishState(String json) {
        if (json != null && !json.isEmpty()) {
            latestStateJson = json;
        }
    }

    public String drainEventsJson() {
        StringBuilder sb = new StringBuilder("[");
        boolean first = true;
        String ev;
        while ((ev = eventQueue.poll()) != null) {
            if (!first) sb.append(',');
            sb.append(ev);
            first = false;
        }
        sb.append(']');
        return sb.toString();
    }

    private void handleClient(Socket socket) {
        try {
            socket.setSoTimeout(4000);
            BufferedInputStream in = new BufferedInputStream(socket.getInputStream());
            OutputStream out = socket.getOutputStream();

            String requestLine = readLine(in);
            if (requestLine == null || requestLine.isEmpty()) return;

            String[] parts = requestLine.split(" ");
            if (parts.length < 2) return;
            String method = parts[0].trim();
            String rawTarget = parts[1].trim();
            int qIdx = rawTarget.indexOf('?');
            String path = qIdx >= 0 ? rawTarget.substring(0, qIdx) : rawTarget;

            int contentLength = 0;
            String headerLine;
            while ((headerLine = readLine(in)) != null && !headerLine.isEmpty()) {
                int colon = headerLine.indexOf(':');
                if (colon > 0) {
                    String hName = headerLine.substring(0, colon).trim().toLowerCase(Locale.US);
                    String hVal = headerLine.substring(colon + 1).trim();
                    if ("content-length".equals(hName)) {
                        try {
                            contentLength = Integer.parseInt(hVal);
                        } catch (NumberFormatException ignored) {
                        }
                    }
                }
            }

            if ("OPTIONS".equals(method)) {
                sendResponse(out, 204, "No Content", "text/plain", new byte[0]);
                return;
            }

            String body = "";
            if (contentLength > 0 && contentLength < 128 * 1024) {
                byte[] buf = new byte[contentLength];
                int read = 0;
                while (read < contentLength) {
                    int n = in.read(buf, read, contentLength - read);
                    if (n < 0) break;
                    read += n;
                }
                body = new String(buf, 0, read, StandardCharsets.UTF_8);
            }

            if ("/api/state".equals(path) && "GET".equals(method)) {
                sendJson(out, 200, latestStateJson);
                return;
            }

            if ("/api/join".equals(path) && "POST".equals(method)) {
                JSONObject req = body.isEmpty() ? new JSONObject() : new JSONObject(body);
                String pid = req.optString("phoneId", "");
                if (pid.isEmpty()) {
                    pid = "ph_" + System.currentTimeMillis() + "_" + seq.getAndIncrement();
                }
                JSONObject ev = new JSONObject();
                ev.put("type", "join");
                ev.put("phoneId", pid);
                ev.put("name", req.optString("name", "Giocatore"));
                ev.put("mode", req.optString("mode", "player"));
                eventQueue.add(ev.toString());

                JSONObject resp = new JSONObject();
                resp.put("ok", true);
                resp.put("phoneId", pid);
                sendJson(out, 200, resp.toString());
                return;
            }

            if ("/api/action".equals(path) && "POST".equals(method)) {
                if (!body.isEmpty()) {
                    JSONObject ev = new JSONObject(body);
                    eventQueue.add(ev.toString());
                }
                sendJson(out, 200, "{\"ok\":true}");
                return;
            }

            String rel = ("/".equals(path) || "/phone".equals(path)) ? "/phone.html" : path;
            if (rel.contains("..")) {
                sendResponse(out, 403, "Forbidden", "text/plain", "Forbidden".getBytes(StandardCharsets.UTF_8));
                return;
            }
            byte[] assetBytes = readAsset("www" + rel);
            if (assetBytes != null) {
                sendResponse(out, 200, "OK", guessMime(rel), assetBytes);
            } else {
                sendResponse(out, 404, "Not Found", "text/plain", "Not Found".getBytes(StandardCharsets.UTF_8));
            }
        } catch (Exception ignored) {
        } finally {
            try {
                socket.close();
            } catch (IOException ignored) {
            }
        }
    }

    private byte[] readAsset(String assetPath) {
        try (InputStream is = assets.open(assetPath);
             ByteArrayOutputStream bos = new ByteArrayOutputStream()) {
            byte[] buf = new byte[8192];
            int n;
            while ((n = is.read(buf)) > 0) {
                bos.write(buf, 0, n);
            }
            return bos.toByteArray();
        } catch (IOException e) {
            return null;
        }
    }

    private String readLine(InputStream in) throws IOException {
        ByteArrayOutputStream bos = new ByteArrayOutputStream();
        int b;
        while ((b = in.read()) != -1) {
            if (b == '\r') continue;
            if (b == '\n') break;
            bos.write(b);
            if (bos.size() > 8192) break;
        }
        if (b == -1 && bos.size() == 0) return null;
        return bos.toString(StandardCharsets.UTF_8.name());
    }

    private void sendJson(OutputStream out, int code, String json) throws IOException {
        sendResponse(out, code, "OK", "application/json; charset=utf-8", json.getBytes(StandardCharsets.UTF_8));
    }

    private void sendResponse(OutputStream out, int code, String status, String mime, byte[] payload) throws IOException {
        String headers =
            "HTTP/1.1 " + code + " " + status + "\r\n" +
            "Content-Type: " + mime + "\r\n" +
            "Content-Length: " + payload.length + "\r\n" +
            "Access-Control-Allow-Origin: *\r\n" +
            "Access-Control-Allow-Methods: GET, POST, OPTIONS\r\n" +
            "Access-Control-Allow-Headers: Content-Type\r\n" +
            "Cache-Control: no-store\r\n" +
            "Connection: close\r\n\r\n";
        out.write(headers.getBytes(StandardCharsets.US_ASCII));
        if (payload.length > 0) {
            out.write(payload);
        }
        out.flush();
    }

    private String guessMime(String path) {
        if (path.endsWith(".html")) return "text/html; charset=utf-8";
        if (path.endsWith(".css")) return "text/css; charset=utf-8";
        if (path.endsWith(".js") || path.endsWith(".mjs")) return "application/javascript; charset=utf-8";
        if (path.endsWith(".json")) return "application/json; charset=utf-8";
        if (path.endsWith(".svg")) return "image/svg+xml";
        if (path.endsWith(".png")) return "image/png";
        return "application/octet-stream";
    }
}
