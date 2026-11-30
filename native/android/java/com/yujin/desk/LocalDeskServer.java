package com.yujin.desk;

import android.content.res.AssetManager;

import java.io.BufferedReader;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Tiny loopback-only HTTP server (127.0.0.1) serving YUJIN's Desk offline
 * from APK assets so localStorage, Web Audio, Blob exports, and fetch() all
 * run on a stable, standard http://127.0.0.1 origin.
 */
public final class LocalDeskServer {
    public static final int PREFERRED_PORT = 41739;

    private final byte[] indexHtmlBytes;
    private final byte[] iconSvgBytes;
    private ServerSocket serverSocket;
    private ExecutorService pool;
    private volatile boolean running;
    private int boundPort = PREFERRED_PORT;

    public LocalDeskServer(AssetManager assets) throws IOException {
        this.indexHtmlBytes = readAsset(assets, "www/index.html");
        byte[] svg;
        try {
            svg = readAsset(assets, "www/icon.svg");
        } catch (IOException ignored) {
            svg = new byte[0];
        }
        this.iconSvgBytes = svg;
    }

    private static byte[] readAsset(AssetManager assets, String path) throws IOException {
        try (InputStream in = assets.open(path);
             ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            byte[] buf = new byte[16384];
            int n;
            while ((n = in.read(buf)) != -1) {
                out.write(buf, 0, n);
            }
            return out.toByteArray();
        }
    }

    public synchronized void start() throws IOException {
        if (running) return;
        InetAddress loopback = InetAddress.getByName("127.0.0.1");
        try {
            serverSocket = new ServerSocket(PREFERRED_PORT, 32, loopback);
        } catch (IOException busy) {
            serverSocket = new ServerSocket(0, 32, loopback);
        }
        boundPort = serverSocket.getLocalPort();
        running = true;
        pool = Executors.newCachedThreadPool();
        Thread acceptThread = new Thread(this::acceptLoop, "YujinDeskHttpAccept");
        acceptThread.setDaemon(true);
        acceptThread.start();
    }

    public int getPort() {
        return boundPort;
    }

    public String getBaseUrl() {
        return "http://127.0.0.1:" + boundPort + "/";
    }

    public synchronized void stop() {
        running = false;
        if (serverSocket != null) {
            try {
                serverSocket.close();
            } catch (IOException ignored) {
            }
            serverSocket = null;
        }
        if (pool != null) {
            pool.shutdownNow();
            pool = null;
        }
    }

    private void acceptLoop() {
        while (running) {
            try {
                Socket client = serverSocket.accept();
                if (pool != null && !pool.isShutdown()) {
                    pool.execute(() -> handleClient(client));
                } else {
                    client.close();
                }
            } catch (IOException ignored) {
                if (!running) break;
            }
        }
    }

    private void handleClient(Socket socket) {
        try (Socket s = socket) {
            s.setSoTimeout(5000);
            BufferedReader reader = new BufferedReader(
                    new InputStreamReader(s.getInputStream(), StandardCharsets.US_ASCII));
            String reqLine = reader.readLine();
            if (reqLine == null || reqLine.isEmpty()) return;

            String path = "/";
            String[] parts = reqLine.split(" ");
            if (parts.length >= 2) {
                path = parts[1];
                int q = path.indexOf('?');
                if (q >= 0) path = path.substring(0, q);
            }

            // Drain HTTP headers
            String line;
            while ((line = reader.readLine()) != null && !line.isEmpty()) {
                // ignore
            }

            byte[] body;
            String contentType;
            int status = 200;
            String statusText = "OK";

            if ("/api/ping".equals(path)) {
                body = "{\"app\":\"yujins-desk\",\"version\":\"4.0.0\"}".getBytes(StandardCharsets.UTF_8);
                contentType = "application/json; charset=utf-8";
            } else if ("/icon.svg".equals(path) && iconSvgBytes.length > 0) {
                body = iconSvgBytes;
                contentType = "image/svg+xml";
            } else if ("/".equals(path) || "/index.html".equals(path)) {
                body = indexHtmlBytes;
                contentType = "text/html; charset=utf-8";
            } else {
                body = "Not Found".getBytes(StandardCharsets.UTF_8);
                contentType = "text/plain; charset=utf-8";
                status = 404;
                statusText = "Not Found";
            }

            String headers = "HTTP/1.1 " + status + " " + statusText + "\r\n"
                    + "Content-Type: " + contentType + "\r\n"
                    + "Content-Length: " + body.length + "\r\n"
                    + "Cache-Control: no-store\r\n"
                    + "Connection: close\r\n\r\n";

            OutputStream out = s.getOutputStream();
            out.write(headers.getBytes(StandardCharsets.US_ASCII));
            out.write(body);
            out.flush();
        } catch (IOException ignored) {
        }
    }
}
