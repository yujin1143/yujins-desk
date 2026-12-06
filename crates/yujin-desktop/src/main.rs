//! YUJIN's Desk v5.0 — Native Rust Desktop Shell (Windows & Linux)
//! - Embeds the compiled standalone HTML + Rust WASM bundle cleanly (`include_bytes!`).
//! - Serves the app over a local loopback HTTP server (`127.0.0.1`) with persistent profile.
//! - Runs a real Rust background reminder scheduler thread that delivers **native Windows
//!   Toast Notifications** (outside the app!) even when the window is minimized.
//! - Launches Microsoft Edge / Chrome / Brave in chromeless `--app=` desktop mode.

#![cfg_attr(target_os = "windows", windows_subsystem = "windows")]

use std::collections::HashSet;
use std::io::{Read, Write};
use std::net::{TcpListener, TcpStream};
use std::path::PathBuf;
use std::process::Command;
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use yujin_core::json::{self, JsonValue};

const APP_HTML: &[u8] = include_bytes!("../../../dist/yujins-desk-standalone.html");
const APP_ICON: &[u8] = include_bytes!("../../../icon.svg");
const APP_VERSION: &str = "5.6.0";

#[derive(Debug, Clone)]
struct ScheduledAlert {
    id: String,
    title: String,
    body: String,
    trigger_epoch_ms: u64,
}

#[derive(Default)]
struct SharedReminders {
    alerts: Vec<ScheduledAlert>,
    fired: HashSet<String>,
}

fn bind_stable_loopback() -> TcpListener {
    for port in [47321_u16, 47322, 47323, 0] {
        if let Ok(l) = TcpListener::bind(("127.0.0.1", port)) {
            return l;
        }
    }
    TcpListener::bind("127.0.0.1:0").expect("bind loopback")
}

fn main() {
    let listener = bind_stable_loopback();
    let port = listener.local_addr().expect("local addr").port();
    let url = format!("http://127.0.0.1:{port}/");

    let reminders = Arc::new(Mutex::new(SharedReminders::default()));

    // Spawn Rust background outside-the-app reminder ticker thread (checks every 15s)
    {
        let rem_bg = Arc::clone(&reminders);
        thread::spawn(move || loop {
            thread::sleep(Duration::from_secs(15));
            let now_ms = now_epoch_ms();
            let mut to_fire = Vec::new();
            if let Ok(mut guard) = rem_bg.lock() {
                let mut newly_fired = Vec::new();
                for alert in &guard.alerts {
                    if !guard.fired.contains(&alert.id)
                        && alert.trigger_epoch_ms <= now_ms
                        && now_ms.saturating_sub(alert.trigger_epoch_ms) < 5 * 60 * 1000
                    {
                        to_fire.push(alert.clone());
                        newly_fired.push(alert.id.clone());
                    }
                }
                for id in newly_fired {
                    guard.fired.insert(id);
                }
            }
            for alert in to_fire {
                send_native_notification(&alert.title, &alert.body);
            }
        });
    }

    // Spawn HTTP loopback server thread
    {
        let rem_srv = Arc::clone(&reminders);
        thread::spawn(move || {
            for stream in listener.incoming().flatten() {
                let rem_c = Arc::clone(&rem_srv);
                thread::spawn(move || {
                    handle_client(stream, &rem_c);
                });
            }
        });
    }

    // Wait briefly so listener is ready, then open chromeless desktop window
    thread::sleep(Duration::from_millis(120));

    if let Some(mut child) = launch_app_window(&url) {
        let _ = child.wait();
        // Keep alive briefly so any pending save/sync finishes cleanly
        thread::sleep(Duration::from_millis(400));
    } else {
        open_fallback_browser(&url);
        // Stay alive in background for 12 hours when opened in system browser
        thread::sleep(Duration::from_secs(12 * 3600));
    }
}

fn now_epoch_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

const OAUTH_CALLBACK_HTML: &[u8] = br#"<!doctype html>
<html><head><meta charset="utf-8"><title>YUJIN's Desk Sign-In</title></head>
<body style="font-family:system-ui;background:#0d0914;color:#f6efe4;display:grid;place-items:center;min-height:100vh;margin:0;">
<div style="text-align:center;padding:24px;">
  <h2 style="margin:0 0 8px;">Google Sign-In Connected</h2>
  <p style="opacity:.75;margin:0;">Returning to YUJIN's Desk...</p>
</div>
<script>
(function(){
  try {
    if (window.opener) {
      window.opener.postMessage({ type: 'yujin-google-oauth', hash: window.location.hash, search: window.location.search }, window.location.origin);
    }
  } catch (e) {}
  setTimeout(function(){ window.close(); }, 350);
})();
</script>
</body></html>"#;

fn handle_client(mut stream: TcpStream, reminders: &Arc<Mutex<SharedReminders>>) {
    let _ = stream.set_read_timeout(Some(Duration::from_secs(5)));
    let mut buf = vec![0_u8; 65536];
    let n = match stream.read(&mut buf) {
        Ok(0) | Err(_) => return,
        Ok(n) => n,
    };
    let req = String::from_utf8_lossy(&buf[..n]);
    let mut lines = req.lines();
    let first = lines.next().unwrap_or("");
    let mut parts = first.split_whitespace();
    let method = parts.next().unwrap_or("GET");
    let raw_path = parts.next().unwrap_or("/");
    let path = raw_path.split('?').next().unwrap_or("/");

    // Extract HTTP body after \r\n\r\n
    let body_str = req
        .split_once("\r\n\r\n")
        .map(|(_, b)| b.trim())
        .unwrap_or("");

    match (method, path) {
        ("OPTIONS", _) => {
            write_http(&mut stream, "204 No Content", "text/plain", b"");
        }
        ("GET", "/") | ("GET", "/index.html") => {
            write_http(&mut stream, "200 OK", "text/html; charset=utf-8", APP_HTML);
        }
        ("GET", "/oauth/callback") => {
            write_http(&mut stream, "200 OK", "text/html; charset=utf-8", OAUTH_CALLBACK_HTML);
        }
        ("GET", "/icon.svg") => {
            write_http(&mut stream, "200 OK", "image/svg+xml", APP_ICON);
        }
        ("GET", "/api/health") => {
            let payload = format!(
                "{{\"ok\":true,\"host\":\"yujin-desktop-rust\",\"version\":\"{APP_VERSION}\",\"nativeNotifications\":true,\"oauthCallback\":\"/oauth/callback\"}}"
            );
            write_http(&mut stream, "200 OK", "application/json", payload.as_bytes());
        }
        ("POST", "/api/notify") => {
            let (title, body) = match json::parse(body_str) {
                Ok(v) => (
                    v.str_or("title", "YUJIN's Desk"),
                    v.str_or("body", "Reminder from your Desk"),
                ),
                Err(_) => ("YUJIN's Desk".into(), "Reminder from your Desk".into()),
            };
            thread::spawn(move || send_native_notification(&title, &body));
            write_http(&mut stream, "200 OK", "application/json", b"{\"ok\":true}");
        }
        ("POST", "/api/reminders/sync") => {
            let mut count = 0usize;
            if let Ok(JsonValue::Array(items)) = json::parse(body_str) {
                let mut next_alerts = Vec::new();
                for item in items {
                    let id = item.str_or("id", "");
                    let title = item.str_or("title", "YUJIN's Desk");
                    let body = item.str_or("body", "");
                    let trig = item.f64_or("triggerAtMs", 0.0).max(0.0) as u64;
                    if !id.is_empty() && trig > 0 {
                        next_alerts.push(ScheduledAlert {
                            id,
                            title,
                            body,
                            trigger_epoch_ms: trig,
                        });
                    }
                }
                count = next_alerts.len();
                if let Ok(mut guard) = reminders.lock() {
                    guard.alerts = next_alerts;
                }
            }
            let resp = format!("{{\"ok\":true,\"scheduled\":{count}}}");
            write_http(&mut stream, "200 OK", "application/json", resp.as_bytes());
        }
        _ => {
            write_http(&mut stream, "404 Not Found", "text/plain", b"Not Found");
        }
    }
}

fn write_http(stream: &mut TcpStream, status: &str, content_type: &str, body: &[u8]) {
    let header = format!(
        "HTTP/1.1 {status}\r\nContent-Type: {content_type}\r\nContent-Length: {}\r\nCache-Control: no-store\r\nAccess-Control-Allow-Origin: *\r\nAccess-Control-Allow-Headers: Content-Type\r\nConnection: close\r\n\r\n",
        body.len()
    );
    let _ = stream.write_all(header.as_bytes());
    let _ = stream.write_all(body);
    let _ = stream.flush();
}

fn profile_dir() -> PathBuf {
    #[cfg(target_os = "windows")]
    {
        if let Ok(local) = std::env::var("LOCALAPPDATA") {
            return PathBuf::from(local).join("YUJINsDesk").join("WebProfile");
        }
    }
    if let Ok(home) = std::env::var("HOME") {
        return PathBuf::from(home).join(".yujins-desk").join("web-profile");
    }
    PathBuf::from("yujins-desk-profile")
}

fn launch_app_window(url: &str) -> Option<std::process::Child> {
    let prof = profile_dir();
    let _ = std::fs::create_dir_all(&prof);
    let prof_arg = format!("--user-data-dir={}", prof.display());
    let app_arg = format!("--app={url}");

    let candidates: Vec<PathBuf> = {
        #[cfg(target_os = "windows")]
        {
            let mut list = Vec::new();
            for env_key in ["PROGRAMFILES(X86)", "PROGRAMFILES", "LOCALAPPDATA"] {
                if let Ok(base) = std::env::var(env_key) {
                    list.push(PathBuf::from(&base).join("Microsoft\\Edge\\Application\\msedge.exe"));
                    list.push(PathBuf::from(&base).join("Google\\Chrome\\Application\\chrome.exe"));
                    list.push(PathBuf::from(&base).join("BraveSoftware\\Brave-Browser\\Application\\brave.exe"));
                }
            }
            list
        }
        #[cfg(not(target_os = "windows"))]
        {
            vec![
                PathBuf::from("/usr/bin/google-chrome"),
                PathBuf::from("/usr/bin/chromium"),
                PathBuf::from("/usr/bin/chromium-browser"),
                PathBuf::from("/usr/bin/microsoft-edge"),
            ]
        }
    };

    for bin in candidates {
        if bin.exists() {
            let mut cmd = Command::new(&bin);
            cmd.arg(&app_arg)
                .arg(&prof_arg)
                .arg("--window-size=1180,780")
                .arg("--no-first-run")
                .arg("--no-default-browser-check");
            if let Ok(child) = cmd.spawn() {
                return Some(child);
            }
        }
    }
    None
}

fn open_fallback_browser(url: &str) {
    #[cfg(target_os = "windows")]
    {
        let _ = Command::new("cmd").args(["/C", "start", "", url]).spawn();
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = Command::new("xdg-open").arg(url).spawn();
    }
}

/// Delivers real outside-the-app OS notifications:
/// - On Windows: Native WinRT Toast Notification (shows in Action Center even when minimized!)
/// - On Linux: `notify-send` desktop notification
fn send_native_notification(title: &str, body: &str) {
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        let esc = |s: &str| {
            s.replace('&', "&amp;")
                .replace('<', "&lt;")
                .replace('>', "&gt;")
                .replace('"', "&quot;")
                .replace('\'', "''")
        };
        let t = esc(title);
        let b = esc(body);
        let ps = format!(
            "[Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime] | Out-Null; \
             [Windows.Data.Xml.Dom.XmlDocument, Windows.Data.Xml.Dom.XmlDocument, ContentType = WindowsRuntime] | Out-Null; \
             $xml = New-Object Windows.Data.Xml.Dom.XmlDocument; \
             $xml.LoadXml('<toast><visual><binding template=\"ToastGeneric\"><text>{t}</text><text>{b}</text></binding></visual></toast>'); \
             $toast = [Windows.UI.Notifications.ToastNotification]::new($xml); \
             [Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier('YUJINsDesk').Show($toast)"
        );
        let _ = Command::new("powershell")
            .args(["-NoProfile", "-WindowStyle", "Hidden", "-Command", &ps])
            .creation_flags(CREATE_NO_WINDOW)
            .spawn();
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = Command::new("notify-send")
            .args([title, body])
            .spawn();
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn embedded_html_is_non_empty() {
        assert!(!APP_HTML.is_empty());
        assert!(!APP_ICON.is_empty());
    }
}
