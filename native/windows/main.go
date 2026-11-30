package main

import (
	"bytes"
	"context"
	_ "embed"
	"fmt"
	"io"
	"net"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
	"sync/atomic"
	"time"
)

//go:embed assets/index.html
var embeddedHTML []byte

//go:embed assets/icon.svg
var embeddedIconSVG []byte

//go:embed yujins-desk.ico
var embeddedFaviconICO []byte

const (
	preferredPort = 41739
	appVersion    = "4.1.0"
)

var (
	lastHeartbeatNano atomic.Int64
	heartbeatCount    atomic.Int64
)

func buildServedHTML() []byte {
	heartbeatScript := []byte(`<script>(function(){function hb(){fetch('/api/heartbeat',{cache:'no-store'}).catch(function(){});}hb();setInterval(hb,3500);})();</script></body>`)
	if idx := bytes.LastIndex(embeddedHTML, []byte("</body>")); idx >= 0 {
		out := make([]byte, 0, len(embeddedHTML)+len(heartbeatScript))
		out = append(out, embeddedHTML[:idx]...)
		out = append(out, heartbeatScript...)
		out = append(out, embeddedHTML[idx+len("</body>"):]...)
		return out
	}
	return embeddedHTML
}

func isAlreadyRunning(port int) bool {
	client := &http.Client{Timeout: 450 * time.Millisecond}
	resp, err := client.Get(fmt.Sprintf("http://127.0.0.1:%d/api/ping", port))
	if err != nil {
		return false
	}
	defer resp.Body.Close()
	body, err := io.ReadAll(io.LimitReader(resp.Body, 256))
	return err == nil && strings.Contains(string(body), "yujins-desk")
}

func findAppBrowser() string {
	candidates := []string{}
	if runtime.GOOS == "windows" {
		pf := os.Getenv("ProgramFiles")
		pf86 := os.Getenv("ProgramFiles(x86)")
		local := os.Getenv("LOCALAPPDATA")
		candidates = append(candidates,
			filepath.Join(pf86, "Microsoft", "Edge", "Application", "msedge.exe"),
			filepath.Join(pf, "Microsoft", "Edge", "Application", "msedge.exe"),
			filepath.Join(local, "Microsoft", "Edge", "Application", "msedge.exe"),
			filepath.Join(pf, "Google", "Chrome", "Application", "chrome.exe"),
			filepath.Join(pf86, "Google", "Chrome", "Application", "chrome.exe"),
			filepath.Join(local, "Google", "Chrome", "Application", "chrome.exe"),
			filepath.Join(pf, "BraveSoftware", "Brave-Browser", "Application", "brave.exe"),
			filepath.Join(local, "BraveSoftware", "Brave-Browser", "Application", "brave.exe"),
		)
		for _, p := range candidates {
			if p != "" {
				if st, err := os.Stat(p); err == nil && !st.IsDir() {
					return p
				}
			}
		}
		for _, bin := range []string{"msedge.exe", "chrome.exe", "brave.exe"} {
			if found, err := exec.LookPath(bin); err == nil {
				return found
			}
		}
	} else {
		for _, bin := range []string{"google-chrome", "chromium", "chromium-browser", "microsoft-edge", "brave-browser"} {
			if found, err := exec.LookPath(bin); err == nil {
				return found
			}
		}
	}
	return ""
}

func appProfileDir() string {
	base := os.Getenv("LOCALAPPDATA")
	if base == "" {
		if cfg, err := os.UserConfigDir(); err == nil {
			base = cfg
		} else {
			base = os.TempDir()
		}
	}
	dir := filepath.Join(base, "YUJINsDesk", "WebProfile")
	_ = os.MkdirAll(dir, 0o755)
	return dir
}

func launchAppWindow(baseURL string) (*exec.Cmd, bool) {
	browser := findAppBrowser()
	if browser != "" {
		args := []string{
			"--app=" + baseURL,
			"--user-data-dir=" + appProfileDir(),
			"--window-size=1280,840",
			"--no-first-run",
			"--no-default-browser-check",
			"--disable-features=msEdgeSidebarV2,EdgeSidebar",
		}
		cmd := exec.Command(browser, args...)
		hideConsole(cmd)
		if err := cmd.Start(); err == nil {
			return cmd, true
		}
	}
	_ = openDefaultBrowser(baseURL)
	return nil, false
}

func waitUntilWindowClosed() {
	start := time.Now()
	for {
		time.Sleep(1500 * time.Millisecond)
		hb := heartbeatCount.Load()
		if hb == 0 {
			if time.Since(start) > 45*time.Second {
				return
			}
			continue
		}
		last := time.Unix(0, lastHeartbeatNano.Load())
		if time.Since(last) > 12*time.Second {
			return
		}
	}
}

func main() {
	// Single-instance check: if YUJIN's Desk is already running, focus/open a window and exit.
	if isAlreadyRunning(preferredPort) {
		_, _ = launchAppWindow(fmt.Sprintf("http://127.0.0.1:%d/", preferredPort))
		return
	}

	ln, err := net.Listen("tcp", fmt.Sprintf("127.0.0.1:%d", preferredPort))
	if err != nil {
		ln, err = net.Listen("tcp", "127.0.0.1:0")
		if err != nil {
			os.Exit(1)
		}
	}
	port := ln.Addr().(*net.TCPAddr).Port
	baseURL := fmt.Sprintf("http://127.0.0.1:%d/", port)

	servedHTML := buildServedHTML()

	mux := http.NewServeMux()
	mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/" && r.URL.Path != "/index.html" {
			http.NotFound(w, r)
			return
		}
		w.Header().Set("Content-Type", "text/html; charset=utf-8")
		w.Header().Set("Cache-Control", "no-store")
		_, _ = w.Write(servedHTML)
	})
	mux.HandleFunc("/icon.svg", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "image/svg+xml")
		_, _ = w.Write(embeddedIconSVG)
	})
	mux.HandleFunc("/favicon.ico", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "image/x-icon")
		_, _ = w.Write(embeddedFaviconICO)
	})
	mux.HandleFunc("/api/ping", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json; charset=utf-8")
		_, _ = fmt.Fprintf(w, `{"app":"yujins-desk","version":"%s"}`, appVersion)
	})
	mux.HandleFunc("/api/heartbeat", func(w http.ResponseWriter, r *http.Request) {
		lastHeartbeatNano.Store(time.Now().UnixNano())
		heartbeatCount.Add(1)
		w.WriteHeader(http.StatusNoContent)
	})

	srv := &http.Server{Handler: mux}
	go func() {
		_ = srv.Serve(ln)
	}()

	started := time.Now()
	cmd, attached := launchAppWindow(baseURL)
	if attached && cmd != nil {
		_ = cmd.Wait()
		// If Edge handed off to an existing profile process or detached early,
		// keep serving until heartbeats stop after the user closes the window.
		if time.Since(started) < 4*time.Second || time.Since(time.Unix(0, lastHeartbeatNano.Load())) < 6*time.Second {
			waitUntilWindowClosed()
		}
	} else {
		waitUntilWindowClosed()
	}

	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	defer cancel()
	_ = srv.Shutdown(ctx)
}
