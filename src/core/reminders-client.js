/* ==========================================================================
   YUJIN's Desk v5 — Outside-the-App Reminders & Native Notification Bridge
   Automatically routes notifications to the best native OS channel:
     1. Android APK (`window.YujinAndroid` AlarmManager + Ongoing Status Bar)
     2. Windows Rust Desktop .exe (`POST /api/notify` & `/api/reminders/sync`)
     3. Browser / PWA (`Notification` API + Service Worker + live ticker)
   ========================================================================== */

let desktopBridgeChecked = false;
let desktopBridgeAvailable = false;
const firedIds = new Set();
let webCheckInterval = null;
let lastScheduledReminders = [];

export function detectNotificationPlatform() {
  if (typeof window === 'undefined') return 'none';
  if (window.YujinAndroid && typeof window.YujinAndroid.showNotification === 'function') {
    return 'android-native';
  }
  if (desktopBridgeAvailable) return 'windows-rust-native';
  if ('Notification' in window) return 'web-notification';
  return 'in-app-only';
}

export async function probeDesktopBridge() {
  if (desktopBridgeChecked) return desktopBridgeAvailable;
  desktopBridgeChecked = true;
  if (typeof window === 'undefined' || typeof fetch === 'undefined') return false;
  const host = window.location?.hostname || '';
  if (host !== '127.0.0.1' && host !== 'localhost') return false;
  try {
    const res = await fetch('/api/health', { cache: 'no-store' });
    if (res.ok) {
      const data = await res.json();
      desktopBridgeAvailable = Boolean(data?.nativeNotifications);
    }
  } catch (_) {
    desktopBridgeAvailable = false;
  }
  return desktopBridgeAvailable;
}

export function getPermissionState() {
  const plat = detectNotificationPlatform();
  if (plat === 'android-native') {
    try {
      return window.YujinAndroid.hasNotificationPermission?.() ? 'granted' : 'prompt';
    } catch (_) {
      return 'granted';
    }
  }
  if (plat === 'windows-rust-native') return 'granted';
  if (typeof window !== 'undefined' && 'Notification' in window) {
    return window.Notification.permission;
  }
  return 'unsupported';
}

export async function requestOutsidePermission() {
  await probeDesktopBridge();
  const plat = detectNotificationPlatform();
  if (plat === 'android-native') {
    try {
      window.YujinAndroid.requestNotificationPermission?.();
      return 'granted';
    } catch (_) {
      return 'granted';
    }
  }
  if (plat === 'windows-rust-native') return 'granted';
  if (typeof window !== 'undefined' && 'Notification' in window) {
    try {
      return await window.Notification.requestPermission();
    } catch (_) {
      return 'denied';
    }
  }
  return 'unsupported';
}

export async function sendOutsideNotification(title, body, { onInAppBanner } = {}) {
  await probeDesktopBridge();
  const plat = detectNotificationPlatform();

  if (plat === 'android-native') {
    try {
      window.YujinAndroid.showNotification(Math.floor(Math.random() * 90000) + 1000, title, body);
      return { delivered: true, channel: 'Android Notification' };
    } catch (_) {}
  }

  if (plat === 'windows-rust-native') {
    try {
      const res = await fetch('/api/notify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title, body }),
      });
      if (res.ok) return { delivered: true, channel: 'Windows Toast Notification' };
    } catch (_) {}
  }

  if (typeof window !== 'undefined' && 'Notification' in window && window.Notification.permission === 'granted') {
    try {
      new window.Notification(title, { body, tag: `yd-${Date.now()}` });
      return { delivered: true, channel: 'Browser OS Notification' };
    } catch (_) {}
  }

  if (typeof onInAppBanner === 'function') {
    onInAppBanner(title, body);
  }
  return { delivered: false, channel: 'In-App Reminder Banner' };
}

/**
 * Syncs Rust-computed reminders with the OS background alarm scheduler (Android AlarmManager,
 * Windows Rust Desktop thread, or Browser foreground timer) and updates the live next-class bar.
 */
export async function syncScheduledReminders(remindersReport, scheduleHero, prefs, { onInAppBanner } = {}) {
  await probeDesktopBridge();
  const nowMs = Date.now();
  const upcoming = Array.isArray(remindersReport?.upcoming) ? remindersReport.upcoming : [];

  const payload = upcoming.map((r) => ({
    id: r.id,
    title: r.title,
    body: r.body,
    triggerAtMs: nowMs + Math.max(0, Number(r.offsetMins || 0)) * 60 * 1000,
  }));
  lastScheduledReminders = payload;

  const plat = detectNotificationPlatform();

  if (plat === 'android-native') {
    try {
      window.YujinAndroid.cancelAllReminders?.();
      if (prefs?.enabled) {
        for (const item of payload.slice(0, 12)) {
          window.YujinAndroid.scheduleReminder?.(item.id, item.triggerAtMs, item.title, item.body);
        }
        if (prefs.liveClassBar && scheduleHero && scheduleHero.status !== 'none') {
          const prefix = scheduleHero.status === 'in_session' ? 'In session' : 'Up next';
          window.YujinAndroid.updateOngoingClass?.(
            `${prefix}: ${scheduleHero.code} (${scheduleHero.countdownLabel})`,
            `${scheduleHero.title} · ${scheduleHero.room || scheduleHero.mode}`,
          );
        } else {
          window.YujinAndroid.clearOngoingClass?.();
        }
      } else {
        window.YujinAndroid.clearOngoingClass?.();
      }
    } catch (_) {}
  } else if (plat === 'windows-rust-native') {
    try {
      await fetch('/api/reminders/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(prefs?.enabled ? payload : []),
      });
    } catch (_) {}
  }

  // Start lightweight web ticker for browser tabs
  if (typeof window !== 'undefined' && !webCheckInterval) {
    webCheckInterval = window.setInterval(() => {
      const now = Date.now();
      for (const item of lastScheduledReminders) {
        if (!firedIds.has(item.id) && item.triggerAtMs <= now && now - item.triggerAtMs < 90_000) {
          firedIds.add(item.id);
          sendOutsideNotification(item.title, item.body, { onInAppBanner });
        }
      }
    }, 15_000);
  }
}
