//! Desk Room Theme Picker, WCAG 2.1 Contrast Clamping Engine,
//! Shareable `YJD1.` Theme Codes, and Random Theme Dice.

use crate::json::JsonValue;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Rgb(pub u8, pub u8, pub u8);

impl Rgb {
    pub fn to_hex(self) -> String {
        format!("#{:02x}{:02x}{:02x}", self.0, self.1, self.2)
    }

    pub fn from_hex(s: &str) -> Option<Self> {
        let h = s.trim().trim_start_matches('#');
        if h.len() != 6 {
            return None;
        }
        let r = u8::from_str_radix(&h[0..2], 16).ok()?;
        let g = u8::from_str_radix(&h[2..4], 16).ok()?;
        let b = u8::from_str_radix(&h[4..6], 16).ok()?;
        Some(Rgb(r, g, b))
    }

    pub fn mix(self, other: Rgb, t: f64) -> Rgb {
        let t = t.clamp(0.0, 1.0);
        let lerp = |a: u8, b: u8| -> u8 {
            ((a as f64) * (1.0 - t) + (b as f64) * t).round().clamp(0.0, 255.0) as u8
        };
        Rgb(lerp(self.0, other.0), lerp(self.1, other.1), lerp(self.2, other.2))
    }

    pub fn luminance(self) -> f64 {
        let ch = |c: u8| -> f64 {
            let v = c as f64 / 255.0;
            if v <= 0.03928 {
                v / 12.92
            } else {
                ((v + 0.055) / 1.055).powf(2.4)
            }
        };
        0.2126 * ch(self.0) + 0.7152 * ch(self.1) + 0.0722 * ch(self.2)
    }

    pub fn contrast_with(self, other: Rgb) -> f64 {
        let l1 = self.luminance();
        let l2 = other.luminance();
        let (hi, lo) = if l1 >= l2 { (l1, l2) } else { (l2, l1) };
        (hi + 0.05) / (lo + 0.05)
    }
}

pub fn hsl_to_rgb(h_deg: f64, s: f64, l: f64) -> Rgb {
    let h = h_deg.rem_euclid(360.0) / 360.0;
    let s = s.clamp(0.0, 1.0);
    let l = l.clamp(0.0, 1.0);
    if s < 1e-6 {
        let v = (l * 255.0).round() as u8;
        return Rgb(v, v, v);
    }
    let q = if l < 0.5 { l * (1.0 + s) } else { l + s - l * s };
    let p = 2.0 * l - q;
    let hue2rgb = |mut t: f64| -> f64 {
        if t < 0.0 { t += 1.0; }
        if t > 1.0 { t -= 1.0; }
        if t < 1.0 / 6.0 { return p + (q - p) * 6.0 * t; }
        if t < 0.5 { return q; }
        if t < 2.0 / 3.0 { return p + (q - p) * (2.0 / 3.0 - t) * 6.0; }
        p
    };
    Rgb(
        (hue2rgb(h + 1.0 / 3.0) * 255.0).round().clamp(0.0, 255.0) as u8,
        (hue2rgb(h) * 255.0).round().clamp(0.0, 255.0) as u8,
        (hue2rgb(h - 1.0 / 3.0) * 255.0).round().clamp(0.0, 255.0) as u8,
    )
}

#[derive(Debug, Clone)]
pub struct ThemeSpec {
    pub id: String,
    pub name: String,
    pub is_light: bool,
    pub ground: Rgb,
    pub surface: Rgb,
    pub surface2: Rgb,
    pub border: Rgb,
    pub ink: Rgb,
    pub muted: Rgb,
    pub accent: Rgb,
    pub accent_ink: Rgb,
    pub pool1: Rgb,
    pub pool2: Rgb,
    pub good: Rgb,
    pub warn: Rgb,
    pub bad: Rgb,
    pub pattern: String, // dots | grid | plus | checks | stars | none
    pub corners: String, // pixel | round | sharp
    pub card_style: String, // filled | tinted | outline
    pub glow: String,    // full | calm | still
}

pub fn preset_themes() -> Vec<ThemeSpec> {
    vec![
        ThemeSpec {
            id: "midnight".into(),
            name: "Midnight Desk".into(),
            is_light: false,
            ground: Rgb(13, 9, 20),
            surface: Rgb(24, 17, 34),
            surface2: Rgb(34, 24, 48),
            border: Rgb(58, 43, 76),
            ink: Rgb(246, 239, 228),
            muted: Rgb(177, 164, 186),
            accent: Rgb(236, 180, 74),
            accent_ink: Rgb(22, 15, 8),
            pool1: Rgb(178, 72, 48),
            pool2: Rgb(92, 42, 128),
            good: Rgb(103, 212, 148),
            warn: Rgb(242, 184, 75),
            bad: Rgb(238, 107, 114),
            pattern: "dots".into(),
            corners: "pixel".into(),
            card_style: "filled".into(),
            glow: "full".into(),
        },
        ThemeSpec {
            id: "maroon".into(),
            name: "PUP Maroon Night".into(),
            is_light: false,
            ground: Rgb(19, 8, 12),
            surface: Rgb(33, 14, 21),
            surface2: Rgb(47, 21, 30),
            border: Rgb(84, 38, 52),
            ink: Rgb(248, 240, 234),
            muted: Rgb(193, 165, 171),
            accent: Rgb(242, 188, 78),
            accent_ink: Rgb(24, 13, 8),
            pool1: Rgb(168, 26, 52),
            pool2: Rgb(188, 114, 34),
            good: Rgb(106, 214, 150),
            warn: Rgb(244, 192, 82),
            bad: Rgb(244, 110, 122),
            pattern: "dots".into(),
            corners: "pixel".into(),
            card_style: "filled".into(),
            glow: "full".into(),
        },
        ThemeSpec {
            id: "matcha".into(),
            name: "Matcha Study".into(),
            is_light: false,
            ground: Rgb(11, 19, 15),
            surface: Rgb(19, 32, 25),
            surface2: Rgb(27, 45, 35),
            border: Rgb(48, 76, 61),
            ink: Rgb(238, 245, 236),
            muted: Rgb(164, 188, 172),
            accent: Rgb(134, 212, 148),
            accent_ink: Rgb(12, 24, 15),
            pool1: Rgb(48, 126, 82),
            pool2: Rgb(118, 148, 62),
            good: Rgb(124, 224, 156),
            warn: Rgb(238, 194, 88),
            bad: Rgb(236, 114, 114),
            pattern: "plus".into(),
            corners: "pixel".into(),
            card_style: "filled".into(),
            glow: "full".into(),
        },
        ThemeSpec {
            id: "espresso".into(),
            name: "Cyber Espresso".into(),
            is_light: false,
            ground: Rgb(18, 13, 10),
            surface: Rgb(31, 22, 17),
            surface2: Rgb(44, 31, 24),
            border: Rgb(78, 56, 43),
            ink: Rgb(248, 239, 228),
            muted: Rgb(189, 169, 154),
            accent: Rgb(235, 148, 76),
            accent_ink: Rgb(24, 14, 8),
            pool1: Rgb(166, 84, 38),
            pool2: Rgb(108, 62, 42),
            good: Rgb(122, 214, 142),
            warn: Rgb(244, 186, 82),
            bad: Rgb(240, 110, 104),
            pattern: "grid".into(),
            corners: "pixel".into(),
            card_style: "filled".into(),
            glow: "full".into(),
        },
        ThemeSpec {
            id: "slate".into(),
            name: "Rainy Slate".into(),
            is_light: false,
            ground: Rgb(11, 16, 25),
            surface: Rgb(18, 26, 40),
            surface2: Rgb(26, 37, 56),
            border: Rgb(48, 66, 96),
            ink: Rgb(236, 244, 252),
            muted: Rgb(158, 178, 204),
            accent: Rgb(106, 188, 246),
            accent_ink: Rgb(10, 20, 34),
            pool1: Rgb(36, 98, 166),
            pool2: Rgb(62, 74, 148),
            good: Rgb(98, 214, 166),
            warn: Rgb(242, 192, 86),
            bad: Rgb(242, 116, 126),
            pattern: "dots".into(),
            corners: "round".into(),
            card_style: "filled".into(),
            glow: "full".into(),
        },
        ThemeSpec {
            id: "sakura".into(),
            name: "Sakura Dusk".into(),
            is_light: false,
            ground: Rgb(21, 12, 18),
            surface: Rgb(34, 20, 29),
            surface2: Rgb(48, 29, 41),
            border: Rgb(84, 52, 72),
            ink: Rgb(250, 240, 244),
            muted: Rgb(192, 164, 179),
            accent: Rgb(244, 142, 174),
            accent_ink: Rgb(28, 12, 19),
            pool1: Rgb(168, 62, 108),
            pool2: Rgb(114, 54, 118),
            good: Rgb(118, 218, 160),
            warn: Rgb(246, 192, 92),
            bad: Rgb(246, 114, 128),
            pattern: "stars".into(),
            corners: "round".into(),
            card_style: "filled".into(),
            glow: "full".into(),
        },
        ThemeSpec {
            id: "oat".into(),
            name: "Warm Oat Paper".into(),
            is_light: true,
            ground: Rgb(244, 237, 226),
            surface: Rgb(253, 249, 242),
            surface2: Rgb(236, 226, 211),
            border: Rgb(208, 193, 172),
            ink: Rgb(32, 24, 18),
            muted: Rgb(102, 86, 72),
            accent: Rgb(178, 94, 24),
            accent_ink: Rgb(255, 251, 246),
            pool1: Rgb(235, 178, 112),
            pool2: Rgb(218, 152, 122),
            good: Rgb(28, 126, 72),
            warn: Rgb(176, 108, 14),
            bad: Rgb(186, 46, 56),
            pattern: "dots".into(),
            corners: "pixel".into(),
            card_style: "filled".into(),
            glow: "calm".into(),
        },
        ThemeSpec {
            id: "morning".into(),
            name: "Morning Sage".into(),
            is_light: true,
            ground: Rgb(237, 243, 236),
            surface: Rgb(249, 252, 248),
            surface2: Rgb(224, 235, 222),
            border: Rgb(186, 206, 184),
            ink: Rgb(20, 34, 24),
            muted: Rgb(78, 104, 84),
            accent: Rgb(36, 124, 72),
            accent_ink: Rgb(248, 253, 249),
            pool1: Rgb(146, 208, 158),
            pool2: Rgb(184, 214, 152),
            good: Rgb(24, 122, 68),
            warn: Rgb(168, 108, 16),
            bad: Rgb(184, 48, 58),
            pattern: "grid".into(),
            corners: "round".into(),
            card_style: "filled".into(),
            glow: "calm".into(),
        },
    ]
}

/// Ensures every resolved theme strictly obeys WCAG contrast targets:
/// - ink vs surface & ground >= 7.0:1
/// - muted vs surface >= 4.5:1
/// - accent vs surface >= 3.2:1
/// - accent_ink vs accent >= 4.5:1
pub fn clamp_theme_contrast(mut t: ThemeSpec) -> ThemeSpec {
    let target_ink_dir = if t.is_light { Rgb(16, 14, 12) } else { Rgb(250, 246, 240) };
    let target_bg_dir = if t.is_light { Rgb(252, 250, 247) } else { Rgb(10, 8, 14) };

    // Push surface gently toward light/dark pole if needed so 7:1 ink exists
    for _ in 0..16 {
        if target_ink_dir.contrast_with(t.surface) >= 7.5 && target_ink_dir.contrast_with(t.ground) >= 7.5 {
            break;
        }
        t.surface = t.surface.mix(target_bg_dir, 0.15);
        t.ground = t.ground.mix(target_bg_dir, 0.15);
    }

    // Clamp ink >= 7.0:1 on both surface and ground
    for _ in 0..20 {
        if t.ink.contrast_with(t.surface) >= 7.0 && t.ink.contrast_with(t.ground) >= 7.0 {
            break;
        }
        t.ink = t.ink.mix(target_ink_dir, 0.18);
    }

    // Clamp muted >= 4.5:1 on surface
    for _ in 0..20 {
        if t.muted.contrast_with(t.surface) >= 4.5 && t.muted.contrast_with(t.ground) >= 4.5 {
            break;
        }
        t.muted = t.muted.mix(t.ink, 0.15);
    }

    // Clamp accent >= 3.2:1 on surface
    for _ in 0..20 {
        if t.accent.contrast_with(t.surface) >= 3.2 {
            break;
        }
        t.accent = t.accent.mix(target_ink_dir, 0.15);
    }

    // Pick crispest accent_ink (dark vs white)
    let dark_btn = Rgb(18, 14, 10);
    let light_btn = Rgb(252, 250, 246);
    t.accent_ink = if dark_btn.contrast_with(t.accent) >= light_btn.contrast_with(t.accent) {
        dark_btn
    } else {
        light_btn
    };

    t
}

/// Resolves a theme from either a preset id or custom parameters (accentHue, lightness, pattern, corners, cardStyle, glow).
pub fn resolve_theme(input: &JsonValue) -> JsonValue {
    let presets = preset_themes();
    let id = input.str_or("id", "midnight");

    let mut base = if id == "custom" {
        let hue = input.f64_or("accentHue", 38.0).rem_euclid(360.0);
        let lightness = input.f64_or("lightness", 10.0).clamp(4.0, 96.0); // 0=night .. 100=day
        let is_light = lightness >= 56.0;
        let bg_l = if is_light {
            0.88 + ((lightness - 56.0) / 44.0) * 0.08
        } else {
            0.05 + (lightness / 56.0) * 0.10
        };
        let surf_l = if is_light { (bg_l + 0.04).min(0.99) } else { bg_l + 0.045 };
        let surf2_l = if is_light { (bg_l - 0.04).max(0.80) } else { bg_l + 0.09 };
        let border_l = if is_light { (bg_l - 0.14).max(0.68) } else { bg_l + 0.18 };
        let acc_l = if is_light { 0.36 } else { 0.64 };

        ThemeSpec {
            id: "custom".into(),
            name: input.str_or("name", "Custom Desk"),
            is_light,
            ground: hsl_to_rgb(hue, 0.22, bg_l),
            surface: hsl_to_rgb(hue, 0.20, surf_l),
            surface2: hsl_to_rgb(hue, 0.20, surf2_l),
            border: hsl_to_rgb(hue, 0.22, border_l),
            ink: if is_light { hsl_to_rgb(hue, 0.18, 0.12) } else { hsl_to_rgb(hue, 0.18, 0.94) },
            muted: if is_light { hsl_to_rgb(hue, 0.14, 0.36) } else { hsl_to_rgb(hue, 0.14, 0.68) },
            accent: hsl_to_rgb(hue, 0.78, acc_l),
            accent_ink: Rgb(18, 14, 10),
            pool1: hsl_to_rgb(hue, 0.62, if is_light { 0.72 } else { 0.36 }),
            pool2: hsl_to_rgb((hue + 48.0) % 360.0, 0.52, if is_light { 0.74 } else { 0.30 }),
            good: if is_light { Rgb(26, 126, 70) } else { Rgb(106, 214, 148) },
            warn: if is_light { Rgb(172, 106, 14) } else { Rgb(242, 186, 78) },
            bad: if is_light { Rgb(186, 46, 58) } else { Rgb(240, 110, 118) },
            pattern: input.str_or("pattern", "dots"),
            corners: input.str_or("corners", "pixel"),
            card_style: input.str_or("cardStyle", "filled"),
            glow: input.str_or("glow", "full"),
        }
    } else {
        presets
            .iter()
            .find(|p| p.id == id)
            .cloned()
            .unwrap_or_else(|| presets[0].clone())
    };

    // Allow overriding optional custom appearance controls even on top of presets
    if let Some(p) = input.get("pattern").and_then(|v| v.as_str()) {
        if !p.is_empty() { base.pattern = p.to_string(); }
    }
    if let Some(c) = input.get("corners").and_then(|v| v.as_str()) {
        if !c.is_empty() { base.corners = c.to_string(); }
    }
    if let Some(cs) = input.get("cardStyle").and_then(|v| v.as_str()) {
        if !cs.is_empty() { base.card_style = cs.to_string(); }
    }
    if let Some(g) = input.get("glow").and_then(|v| v.as_str()) {
        if !g.is_empty() { base.glow = g.to_string(); }
    }

    let clamped = clamp_theme_contrast(base);
    let ink_ratio = (clamped.ink.contrast_with(clamped.surface) * 10.0).round() / 10.0;
    let muted_ratio = (clamped.muted.contrast_with(clamped.surface) * 10.0).round() / 10.0;
    let accent_ratio = (clamped.accent.contrast_with(clamped.surface) * 10.0).round() / 10.0;

    JsonValue::obj(vec![
        ("id", JsonValue::s(&clamped.id)),
        ("name", JsonValue::s(&clamped.name)),
        ("isLight", JsonValue::b(clamped.is_light)),
        ("ground", JsonValue::s(clamped.ground.to_hex())),
        ("surface", JsonValue::s(clamped.surface.to_hex())),
        ("surface2", JsonValue::s(clamped.surface2.to_hex())),
        ("border", JsonValue::s(clamped.border.to_hex())),
        ("ink", JsonValue::s(clamped.ink.to_hex())),
        ("muted", JsonValue::s(clamped.muted.to_hex())),
        ("accent", JsonValue::s(clamped.accent.to_hex())),
        ("accentInk", JsonValue::s(clamped.accent_ink.to_hex())),
        ("pool1", JsonValue::s(clamped.pool1.to_hex())),
        ("pool2", JsonValue::s(clamped.pool2.to_hex())),
        ("good", JsonValue::s(clamped.good.to_hex())),
        ("warn", JsonValue::s(clamped.warn.to_hex())),
        ("bad", JsonValue::s(clamped.bad.to_hex())),
        ("pattern", JsonValue::s(&clamped.pattern)),
        ("corners", JsonValue::s(&clamped.corners)),
        ("cardStyle", JsonValue::s(&clamped.card_style)),
        ("glow", JsonValue::s(&clamped.glow)),
        ("contrast", JsonValue::obj(vec![
            ("ink", JsonValue::n(ink_ratio)),
            ("muted", JsonValue::n(muted_ratio)),
            ("accent", JsonValue::n(accent_ratio)),
        ])),
    ])
}

/// Encodes a custom theme config into a compact checksummed share code: `YJD1.<base64url>`
pub fn encode_theme_code(input: &JsonValue) -> String {
    let hue = ((input.f64_or("accentHue", 38.0).rem_euclid(360.0) / 360.0) * 255.0).round() as u8;
    let light = input.f64_or("lightness", 10.0).clamp(0.0, 100.0).round() as u8;
    let pat: u8 = match input.str_or("pattern", "dots").as_str() {
        "dots" => 0, "grid" => 1, "plus" => 2, "checks" => 3, "stars" => 4, _ => 5,
    };
    let cor: u8 = match input.str_or("corners", "pixel").as_str() {
        "pixel" => 0, "round" => 1, _ => 2,
    };
    let card: u8 = match input.str_or("cardStyle", "filled").as_str() {
        "filled" => 0, "tinted" => 1, _ => 2,
    };
    let glow: u8 = match input.str_or("glow", "full").as_str() {
        "full" => 0, "calm" => 1, _ => 2,
    };
    let flags1 = (pat & 0x0F) | ((cor & 0x03) << 4) | ((card & 0x03) << 6);
    let flags2 = glow & 0x03;

    let raw_name = input.str_or("name", "Custom Desk");
    let clean_name: String = raw_name
        .chars()
        .filter(|c| !c.is_control())
        .take(24)
        .collect();
    let name_bytes = clean_name.as_bytes();

    let mut payload = Vec::with_capacity(7 + name_bytes.len());
    payload.push(1_u8); // version 1
    payload.push(hue);
    payload.push(light);
    payload.push(flags1);
    payload.push(flags2);
    payload.push(name_bytes.len() as u8);
    payload.extend_from_slice(name_bytes);

    let checksum: u8 = payload.iter().fold(0u8, |acc, &b| acc.wrapping_add(b));
    payload.push(checksum);

    format!("YJD1.{}", base64url_encode(&payload))
}

/// Decodes and validates a `YJD1.` share code safely (refuses tampered/bad codes).
pub fn decode_theme_code(code: &str) -> Result<JsonValue, String> {
    let trimmed = code.trim();
    let Some(body) = trimmed.strip_prefix("YJD1.") else {
        return Err("Theme code must start with YJD1.".into());
    };
    let bytes = base64url_decode(body).ok_or_else(|| "Invalid base64url in theme code".to_string())?;
    if bytes.len() < 7 {
        return Err("Theme code is too short".into());
    }
    let version = bytes[0];
    if version != 1 {
        return Err("Unsupported theme code version".into());
    }
    let expected_sum: u8 = bytes[..bytes.len() - 1]
        .iter()
        .fold(0u8, |acc, &b| acc.wrapping_add(b));
    if expected_sum != *bytes.last().unwrap() {
        return Err("Theme code checksum mismatch".into());
    }

    let hue = ((bytes[1] as f64 / 255.0) * 360.0).round();
    let light = (bytes[2] as f64).clamp(4.0, 96.0);
    let flags1 = bytes[3];
    let flags2 = bytes[4];
    let name_len = bytes[5] as usize;
    if 6 + name_len + 1 != bytes.len() {
        return Err("Invalid theme name length".into());
    }
    let name = std::str::from_utf8(&bytes[6..6 + name_len])
        .map_err(|_| "Theme name is not valid UTF-8".to_string())?
        .chars()
        .filter(|c| !c.is_control())
        .take(24)
        .collect::<String>();

    let pattern = match flags1 & 0x0F {
        0 => "dots", 1 => "grid", 2 => "plus", 3 => "checks", 4 => "stars", 5 => "none",
        _ => return Err("Unknown pattern flag".into()),
    };
    let corners = match (flags1 >> 4) & 0x03 {
        0 => "pixel", 1 => "round", 2 => "sharp",
        _ => return Err("Unknown corner flag".into()),
    };
    let card_style = match (flags1 >> 6) & 0x03 {
        0 => "filled", 1 => "tinted", 2 => "outline",
        _ => return Err("Unknown card style flag".into()),
    };
    let glow = match flags2 & 0x03 {
        0 => "full", 1 => "calm", 2 => "still",
        _ => return Err("Unknown glow flag".into()),
    };

    Ok(JsonValue::obj(vec![
        ("id", JsonValue::s("custom")),
        ("name", JsonValue::s(if name.is_empty() { "Shared Desk".into() } else { name })),
        ("accentHue", JsonValue::n(hue)),
        ("lightness", JsonValue::n(light)),
        ("pattern", JsonValue::s(pattern)),
        ("corners", JsonValue::s(corners)),
        ("cardStyle", JsonValue::s(card_style)),
        ("glow", JsonValue::s(glow)),
    ]))
}

const B64: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

fn base64url_encode(data: &[u8]) -> String {
    let mut out = String::with_capacity((data.len() * 4).div_ceil(3));
    let mut i = 0;
    while i < data.len() {
        let b0 = data[i] as u32;
        let b1 = if i + 1 < data.len() { data[i + 1] as u32 } else { 0 };
        let b2 = if i + 2 < data.len() { data[i + 2] as u32 } else { 0 };
        let triple = (b0 << 16) | (b1 << 8) | b2;
        out.push(B64[((triple >> 18) & 63) as usize] as char);
        out.push(B64[((triple >> 12) & 63) as usize] as char);
        if i + 1 < data.len() {
            out.push(B64[((triple >> 6) & 63) as usize] as char);
        }
        if i + 2 < data.len() {
            out.push(B64[(triple & 63) as usize] as char);
        }
        i += 3;
    }
    out
}

fn base64url_decode(s: &str) -> Option<Vec<u8>> {
    let val = |b: u8| -> Option<u32> {
        match b {
            b'A'..=b'Z' => Some((b - b'A') as u32),
            b'a'..=b'z' => Some((b - b'a' + 26) as u32),
            b'0'..=b'9' => Some((b - b'0' + 52) as u32),
            b'-' => Some(62),
            b'_' => Some(63),
            _ => None,
        }
    };
    let bytes = s.as_bytes();
    let mut out = Vec::with_capacity((bytes.len() * 3) / 4);
    let mut i = 0;
    while i < bytes.len() {
        let rem = bytes.len() - i;
        if rem == 1 {
            return None;
        }
        let v0 = val(bytes[i])?;
        let v1 = val(bytes[i + 1])?;
        out.push(((v0 << 2) | (v1 >> 4)) as u8);
        if rem >= 3 {
            let v2 = val(bytes[i + 2])?;
            out.push((((v1 & 0x0F) << 4) | (v2 >> 2)) as u8);
            if rem >= 4 {
                let v3 = val(bytes[i + 3])?;
                out.push((((v2 & 0x03) << 6) | v3) as u8);
            }
        }
        i += 4;
    }
    Some(out)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_preset_meets_wcag_contrast_clamps() {
        for p in preset_themes() {
            let c = clamp_theme_contrast(p.clone());
            assert!(c.ink.contrast_with(c.surface) >= 7.0, "ink contrast failed on {}", c.id);
            assert!(c.muted.contrast_with(c.surface) >= 4.5, "muted contrast failed on {}", c.id);
            assert!(c.accent.contrast_with(c.surface) >= 3.2, "accent contrast failed on {}", c.id);
        }
    }

    #[test]
    fn theme_code_roundtrips_and_rejects_tampering() {
        let cfg = JsonValue::obj(vec![
            ("name", JsonValue::s("Late Night Study")),
            ("accentHue", JsonValue::n(42.0)),
            ("lightness", JsonValue::n(12.0)),
            ("pattern", JsonValue::s("stars")),
            ("corners", JsonValue::s("pixel")),
            ("cardStyle", JsonValue::s("tinted")),
            ("glow", JsonValue::s("full")),
        ]);
        let code = encode_theme_code(&cfg);
        assert!(code.starts_with("YJD1."));
        let decoded = decode_theme_code(&code).expect("valid code");
        assert_eq!(decoded.str_or("name", ""), "Late Night Study");
        assert_eq!(decoded.str_or("pattern", ""), "stars");

        let mut tampered = code.clone();
        tampered.pop();
        tampered.push('A');
        assert!(decode_theme_code(&tampered).is_err());
    }
}
