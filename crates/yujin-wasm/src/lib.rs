//! WebAssembly (`wasm32-unknown-unknown`) C-ABI bridge for YUJIN's Desk.
//! Zero-dependency, ultra-fast WASM exports for:
//!   - Live dashboard snapshot computation (Grades, Schedule, Deadlines, Finance, Reminders)
//!   - Live natural-language deadline parser
//!   - PUPSIS Grades & Schedule parsers + ICS exporter
//!   - Theme WCAG contrast clamping & YJD1 share codes
//!   - Zero-allocation 60fps Pixel-Art Desk Scene renderer (224x68 RGBA buffer)

use std::cell::RefCell;
use yujin_core::desk_scene::{render_scene_rgba, SceneParams, SCENE_BYTES, SCENE_H, SCENE_W};
use yujin_core::json::{self, JsonValue};
use yujin_core::theme::Rgb;

thread_local! {
    static OUT_BUF: RefCell<Vec<u8>> = RefCell::new(Vec::with_capacity(16384));
    static SCENE_BUF: RefCell<Vec<u8>> = RefCell::new(vec![0_u8; SCENE_BYTES]);
}

#[no_mangle]
pub extern "C" fn alloc(len: usize) -> *mut u8 {
    let mut buf = Vec::with_capacity(len);
    let ptr = buf.as_mut_ptr();
    std::mem::forget(buf);
    ptr
}

#[no_mangle]
pub extern "C" fn dealloc(ptr: *mut u8, len: usize) {
    if !ptr.is_null() && len > 0 {
        unsafe {
            let _ = Vec::from_raw_parts(ptr, 0, len);
        }
    }
}

#[no_mangle]
pub extern "C" fn out_ptr() -> *const u8 {
    OUT_BUF.with(|b| b.borrow().as_ptr())
}

#[no_mangle]
pub extern "C" fn scene_ptr() -> *const u8 {
    SCENE_BUF.with(|b| b.borrow().as_ptr())
}

#[no_mangle]
pub extern "C" fn scene_width() -> u32 {
    SCENE_W as u32
}

#[no_mangle]
pub extern "C" fn scene_height() -> u32 {
    SCENE_H as u32
}

fn write_out(s: String) -> usize {
    let bytes = s.into_bytes();
    let len = bytes.len();
    OUT_BUF.with(|b| {
        let mut v = b.borrow_mut();
        v.clear();
        v.extend_from_slice(&bytes);
    });
    len
}

fn read_str(ptr: *const u8, len: usize) -> String {
    if ptr.is_null() || len == 0 {
        return String::new();
    }
    let slice = unsafe { std::slice::from_raw_parts(ptr, len) };
    String::from_utf8_lossy(slice).into_owned()
}

/// Computes the complete live dashboard snapshot JSON from the app state JSON.
#[no_mangle]
pub extern "C" fn compute_snapshot(
    state_ptr: *const u8,
    state_len: usize,
    date_ptr: *const u8,
    date_len: usize,
    today_wd_idx: u32,
    now_mins: i32,
) -> usize {
    let state_str = read_str(state_ptr, state_len);
    let date_str = read_str(date_ptr, date_len);
    let out = yujin_core::compute_full_snapshot(
        &state_str,
        &date_str,
        today_wd_idx as usize,
        now_mins,
    );
    write_out(out)
}

/// Parses free-text quick deadline input ("quiz MATH fri", "exam COMP bukas") live.
#[no_mangle]
pub extern "C" fn parse_quick_deadline(
    req_ptr: *const u8,
    req_len: usize,
) -> usize {
    let req_str = read_str(req_ptr, req_len);
    let out = match json::parse(&req_str) {
        Ok(v) => {
            let text = v.str_or("text", "");
            let today_iso = v.str_or("todayIso", "2026-11-30");
            let wd = v.i64_or("weekdayIdx", 0).max(0) as usize;
            let codes: Vec<String> = v
                .get("codes")
                .and_then(|c| c.as_array())
                .map(|arr| {
                    arr.iter()
                        .filter_map(|x| x.as_str().map(String::from))
                        .collect()
                })
                .unwrap_or_default();
            yujin_core::deadlines::parse_quick_deadline(&text, &today_iso, wd, &codes).stringify()
        }
        Err(e) => JsonValue::obj(vec![("error", JsonValue::s(e))]).stringify(),
    };
    write_out(out)
}

/// Parses pasted PUPSIS grades text into structured subjects JSON array.
#[no_mangle]
pub extern "C" fn parse_pupsis_grades(ptr: *const u8, len: usize) -> usize {
    let raw = read_str(ptr, len);
    write_out(yujin_core::grades::parse_pupsis_grades(&raw).stringify())
}

/// Parses pasted PUPSIS COR / class schedule text into structured class slots JSON array.
#[no_mangle]
pub extern "C" fn parse_pupsis_schedule(ptr: *const u8, len: usize) -> usize {
    let raw = read_str(ptr, len);
    write_out(yujin_core::schedule::parse_pupsis_schedule(&raw).stringify())
}

/// Exports schedule + active deadlines to an RFC-5545 `.ics` string with VALARM reminders.
#[no_mangle]
pub extern "C" fn export_ics(
    state_ptr: *const u8,
    state_len: usize,
    date_ptr: *const u8,
    date_len: usize,
    lead_mins: i32,
) -> usize {
    let state_str = read_str(state_ptr, state_len);
    let date_str = read_str(date_ptr, date_len);
    let ics = match json::parse(&state_str) {
        Ok(v) => yujin_core::schedule::export_ics(&v, &date_str, lead_mins),
        Err(_) => String::new(),
    };
    write_out(ics)
}

/// Resolves a Desk Room preset or Custom Theme with guaranteed WCAG contrast clamping.
#[no_mangle]
pub extern "C" fn resolve_theme(ptr: *const u8, len: usize) -> usize {
    let raw = read_str(ptr, len);
    let out = match json::parse(&raw) {
        Ok(v) => yujin_core::theme::resolve_theme(&v).stringify(),
        Err(_) => yujin_core::theme::resolve_theme(&JsonValue::obj(vec![])).stringify(),
    };
    write_out(out)
}

/// Returns all 8 curated Desk Room presets resolved through the contrast clamp.
#[no_mangle]
pub extern "C" fn list_presets() -> usize {
    let arr: Vec<JsonValue> = yujin_core::theme::preset_themes()
        .into_iter()
        .map(|p| {
            yujin_core::theme::resolve_theme(&JsonValue::obj(vec![("id", JsonValue::s(p.id))]))
        })
        .collect();
    write_out(JsonValue::Array(arr).stringify())
}

/// Encodes a custom theme JSON object into a checksummed `YJD1.` share code.
#[no_mangle]
pub extern "C" fn encode_theme_code(ptr: *const u8, len: usize) -> usize {
    let raw = read_str(ptr, len);
    let code = match json::parse(&raw) {
        Ok(v) => yujin_core::theme::encode_theme_code(&v),
        Err(_) => String::new(),
    };
    write_out(code)
}

/// Decodes and validates a `YJD1.` share code into theme JSON (or `{"error": "..."}`).
#[no_mangle]
pub extern "C" fn decode_theme_code(ptr: *const u8, len: usize) -> usize {
    let raw = read_str(ptr, len);
    let out = match yujin_core::theme::decode_theme_code(&raw) {
        Ok(v) => v.stringify(),
        Err(e) => JsonValue::obj(vec![("error", JsonValue::s(e))]).stringify(),
    };
    write_out(out)
}

/// Renders one frame of the active section's 224x68 Pixel-Art Desk Scene directly into SCENE_BUF!
#[no_mangle]
pub extern "C" fn render_desk_scene(
    scene_id: u32,
    time_sec: f32,
    hour: u32,
    minute: u32,
    is_light: u32,
    time_phase: u32,
    lamp_on: u32,
    accent_rgb: u32,
    ground_rgb: u32,
    surface_rgb: u32,
    metric_pct: u32,
    item_count: u32,
    accent_count: u32,
    trend_packed: u32,
    pulse_x: i32,
    pulse_y: i32,
    pulse_age: f32,
) -> usize {
    let unpack = |packed: u32| -> Rgb {
        Rgb(
            ((packed >> 16) & 0xFF) as u8,
            ((packed >> 8) & 0xFF) as u8,
            (packed & 0xFF) as u8,
        )
    };
    let params = SceneParams {
        scene_id,
        time_sec,
        hour,
        minute,
        is_light: is_light != 0,
        time_phase,
        lamp_on: lamp_on != 0,
        accent: unpack(accent_rgb),
        ground: unpack(ground_rgb),
        surface: unpack(surface_rgb),
        metric_pct,
        item_count,
        accent_count,
        trend_packed,
        pulse_x,
        pulse_y,
        pulse_age,
    };
    SCENE_BUF.with(|b| {
        let mut buf = b.borrow_mut();
        render_scene_rgba(params, &mut buf);
    });
    SCENE_BYTES
}
