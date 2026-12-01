/* ==========================================================================
   YUJIN's Desk v5 — Rust WebAssembly (`yujin-wasm`) Bridge
   Loads the compiled pure-Rust `yujin_wasm.wasm` binary directly from the
   embedded base64 payload (zero network fetch, 100% offline) and executes
   all core logic + 60fps 224x68 pixel-art Desk Scene rendering in Rust!
   ========================================================================== */

import { WASM_BASE64 } from './wasm-data.js';
import { todayISO } from './store.js';

const enc = new TextEncoder();
const dec = new TextDecoder();

let wasm = null;
let engineMode = 'uninitialized';

function decodeBase64ToBytes(b64) {
  if (typeof Buffer !== 'undefined') {
    const b = Buffer.from(b64, 'base64');
    return new Uint8Array(b.buffer, b.byteOffset, b.byteLength);
  }
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export async function initRustEngine() {
  if (wasm) return engineMode;
  try {
    const bytes = decodeBase64ToBytes(WASM_BASE64);
    const { instance } = await WebAssembly.instantiate(bytes, {});
    wasm = instance.exports;
    engineMode = 'rust-wasm';
    if (typeof window !== 'undefined') {
      window.__yujinEngine = 'rust-wasm';
      window.__yujinWasmBytes = bytes.length;
    }
    return engineMode;
  } catch (err) {
    console.warn('[YUJIN Desk] Rust WASM init warning:', err);
    engineMode = 'wasm-blocked';
    if (typeof window !== 'undefined') window.__yujinEngine = 'wasm-blocked';
    throw err;
  }
}

export function getEngineMode() {
  return engineMode;
}

function writeUtf8(str) {
  const bytes = enc.encode(str);
  const ptr = wasm.alloc(bytes.length || 1);
  if (bytes.length > 0) {
    new Uint8Array(wasm.memory.buffer, ptr, bytes.length).set(bytes);
  }
  return { ptr, len: bytes.length };
}

function freeUtf8({ ptr, len }) {
  wasm.dealloc(ptr, len || 1);
}

function readOut(len) {
  if (!len) return '';
  const ptr = wasm.out_ptr();
  return dec.decode(new Uint8Array(wasm.memory.buffer, ptr, len));
}

function callStrToJson(fnName, inputStr) {
  const arg = writeUtf8(inputStr);
  try {
    const outLen = wasm[fnName](arg.ptr, arg.len);
    const text = readOut(outLen);
    return text ? JSON.parse(text) : null;
  } finally {
    freeUtf8(arg);
  }
}

export function currentClockInfo() {
  const d = new Date();
  const jsDay = d.getDay(); // 0=Sun..6=Sat
  const wdIdx = jsDay === 0 ? 6 : jsDay - 1; // 0=Mon..6=Sun
  return {
    todayIso: todayISO(0),
    wdIdx,
    nowMins: d.getHours() * 60 + d.getMinutes(),
    hour: d.getHours(),
    minute: d.getMinutes(),
  };
}

export function computeSnapshot(state, clockOverride = null) {
  const clk = clockOverride || currentClockInfo();
  const stArg = writeUtf8(JSON.stringify(state));
  const dtArg = writeUtf8(clk.todayIso);
  try {
    const outLen = wasm.compute_snapshot(
      stArg.ptr,
      stArg.len,
      dtArg.ptr,
      dtArg.len,
      clk.wdIdx,
      clk.nowMins,
    );
    return JSON.parse(readOut(outLen));
  } finally {
    freeUtf8(stArg);
    freeUtf8(dtArg);
  }
}

export function parseQuickDeadline(text, knownCodes = []) {
  const clk = currentClockInfo();
  return callStrToJson(
    'parse_quick_deadline',
    JSON.stringify({
      text,
      todayIso: clk.todayIso,
      weekdayIdx: clk.wdIdx,
      codes: knownCodes,
    }),
  );
}

export function parsePupsisGrades(rawText) {
  return callStrToJson('parse_pupsis_grades', String(rawText || '')) || [];
}

export function parsePupsisSchedule(rawText) {
  return callStrToJson('parse_pupsis_schedule', String(rawText || '')) || [];
}

export function exportIcs(state, leadMins = 15) {
  const clk = currentClockInfo();
  const stArg = writeUtf8(JSON.stringify(state));
  const dtArg = writeUtf8(clk.todayIso);
  try {
    const outLen = wasm.export_ics(stArg.ptr, stArg.len, dtArg.ptr, dtArg.len, leadMins);
    return readOut(outLen);
  } finally {
    freeUtf8(stArg);
    freeUtf8(dtArg);
  }
}

export function resolveTheme(themeCfg) {
  return callStrToJson('resolve_theme', JSON.stringify(themeCfg || { id: 'midnight' }));
}

export function listThemePresets() {
  const outLen = wasm.list_presets();
  return JSON.parse(readOut(outLen));
}

export function encodeThemeCode(themeCfg) {
  const arg = writeUtf8(JSON.stringify(themeCfg || {}));
  try {
    const outLen = wasm.encode_theme_code(arg.ptr, arg.len);
    return readOut(outLen);
  } finally {
    freeUtf8(arg);
  }
}

export function decodeThemeCode(code) {
  return callStrToJson('decode_theme_code', String(code || ''));
}

function hexToPackedRgb(hex) {
  const clean = String(hex || '#ecb44a').replace('#', '').trim();
  const val = parseInt(clean.length === 6 ? clean : 'ecb44a', 16);
  return Number.isFinite(val) ? (val >>> 0) : 0xecb44a;
}

/**
 * Renders one crisp 224x68 pixel-art Desk Scene frame in Rust WebAssembly and blits
 * the zero-copy RGBA framebuffer directly onto the target <canvas>.
 */
export function renderDeskSceneToCanvas(canvas, opts) {
  if (!wasm || !canvas) return false;
  const w = wasm.scene_width();
  const h = wasm.scene_height();
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) return false;

  const byteLen = wasm.render_desk_scene(
    opts.sceneId ?? 0,
    opts.timeSec ?? 0,
    opts.hour ?? 12,
    opts.minute ?? 0,
    opts.isLight ? 1 : 0,
    opts.timePhase ?? 3,
    opts.lampOn ? 1 : 0,
    hexToPackedRgb(opts.accent),
    hexToPackedRgb(opts.ground),
    hexToPackedRgb(opts.surface),
    Math.max(0, Math.min(100, Math.round(opts.metricPct ?? 55))),
    Math.max(0, Math.round(opts.itemCount ?? 0)),
    Math.max(0, Math.round(opts.accentCount ?? 0)),
    (opts.trendPacked ?? 0x3C4B5A64) >>> 0,
    opts.pulseX ?? -1,
    opts.pulseY ?? -1,
    opts.pulseAge ?? 99,
  );
  const ptr = wasm.scene_ptr();
  const view = new Uint8ClampedArray(wasm.memory.buffer, ptr, byteLen);
  const imgData = new ImageData(new Uint8ClampedArray(view), w, h);
  ctx.putImageData(imgData, 0, 0);
  return true;
}
