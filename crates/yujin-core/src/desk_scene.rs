//! 60fps Pixel-Art Desk & Place Scene Renderer written in pure Rust.
//! Draws crisp 224x68 pixel-art scenes directly into an RGBA framebuffer (`Vec<u8>`)
//! for every section of YUJIN's Desk — dynamically lit by the active room theme,
//! real local clock time, savings fill level, and interactive click sparkle pulses!
//! Zero external crates, zero cat imagery — 100% original student desk scenes.

use crate::theme::Rgb;

pub const SCENE_W: usize = 224;
pub const SCENE_H: usize = 68;
pub const SCENE_BYTES: usize = SCENE_W * SCENE_H * 4;

#[derive(Debug, Clone, Copy)]
pub struct SceneParams {
    pub scene_id: u32,      // 0=Today, 1=Schedule, 2=Grades, 3=Tasks, 4=Finance, 5=Notes, 6=Desk/Themes
    pub time_sec: f32,      // Continuous animation clock in seconds
    pub hour: u32,          // Real local hour 0..23
    pub minute: u32,        // Real local minute 0..59
    pub is_light: bool,     // Daylight vs night room theme
    pub accent: Rgb,        // Theme accent (lamp glow / highlights)
    pub ground: Rgb,        // Theme room backdrop
    pub surface: Rgb,       // Theme surface wood/wall tint
    pub metric_pct: u32,    // Contextual live meter 0..100 (e.g., savings rate / task progress / GWA rank)
    pub pulse_x: i32,       // Last click X in pixel-scene coords (-1 if none)
    pub pulse_y: i32,       // Last click Y in pixel-scene coords
    pub pulse_age: f32,     // Seconds since last click (0.0..1.5)
}

struct Canvas<'a> {
    buf: &'a mut [u8],
}

impl<'a> Canvas<'a> {
    fn new(buf: &'a mut [u8]) -> Self {
        Self { buf }
    }

    #[inline]
    fn set(&mut self, x: i32, y: i32, c: Rgb) {
        if x < 0 || y < 0 || x >= SCENE_W as i32 || y >= SCENE_H as i32 {
            return;
        }
        let idx = ((y as usize) * SCENE_W + (x as usize)) * 4;
        self.buf[idx] = c.0;
        self.buf[idx + 1] = c.1;
        self.buf[idx + 2] = c.2;
        self.buf[idx + 3] = 255;
    }

    #[inline]
    fn blend(&mut self, x: i32, y: i32, c: Rgb, alpha: f32) {
        if x < 0 || y < 0 || x >= SCENE_W as i32 || y >= SCENE_H as i32 || alpha <= 0.001 {
            return;
        }
        let a = alpha.clamp(0.0, 1.0);
        let idx = ((y as usize) * SCENE_W + (x as usize)) * 4;
        self.buf[idx] = ((self.buf[idx] as f32) * (1.0 - a) + (c.0 as f32) * a) as u8;
        self.buf[idx + 1] = ((self.buf[idx + 1] as f32) * (1.0 - a) + (c.1 as f32) * a) as u8;
        self.buf[idx + 2] = ((self.buf[idx + 2] as f32) * (1.0 - a) + (c.2 as f32) * a) as u8;
        self.buf[idx + 3] = 255;
    }

    fn rect(&mut self, x: i32, y: i32, w: i32, h: i32, c: Rgb) {
        for py in y..(y + h) {
            for px in x..(x + w) {
                self.set(px, py, c);
            }
        }
    }

    fn rect_blend(&mut self, x: i32, y: i32, w: i32, h: i32, c: Rgb, alpha: f32) {
        for py in y..(y + h) {
            for px in x..(x + w) {
                self.blend(px, py, c, alpha);
            }
        }
    }

    fn outline(&mut self, x: i32, y: i32, w: i32, h: i32, c: Rgb) {
        self.rect(x, y, w, 1, c);
        self.rect(x, y + h - 1, w, 1, c);
        self.rect(x, y, 1, h, c);
        self.rect(x + w - 1, y, 1, h, c);
    }

    fn glow_circle(&mut self, cx: i32, cy: i32, radius: i32, c: Rgb, max_alpha: f32) {
        let r2 = (radius * radius) as f32;
        for py in (cy - radius)..=(cy + radius) {
            for px in (cx - radius)..=(cx + radius) {
                let dx = (px - cx) as f32;
                let dy = (py - cy) as f32;
                let d2 = dx * dx + dy * dy;
                if d2 < r2 {
                    let falloff = 1.0 - (d2 / r2).sqrt();
                    self.blend(px, py, c, falloff * falloff * max_alpha);
                }
            }
        }
    }

    fn draw_digit_3x5(&mut self, x: i32, y: i32, d: u8, c: Rgb) {
        const GLYPHS: [[u8; 5]; 10] = [
            [0b111, 0b101, 0b101, 0b101, 0b111], // 0
            [0b010, 0b110, 0b010, 0b010, 0b111], // 1
            [0b111, 0b001, 0b111, 0b100, 0b111], // 2
            [0b111, 0b001, 0b111, 0b001, 0b111], // 3
            [0b101, 0b101, 0b111, 0b001, 0b001], // 4
            [0b111, 0b100, 0b111, 0b001, 0b111], // 5
            [0b111, 0b100, 0b111, 0b101, 0b111], // 6
            [0b111, 0b001, 0b001, 0b010, 0b010], // 7
            [0b111, 0b101, 0b111, 0b101, 0b111], // 8
            [0b111, 0b101, 0b111, 0b001, 0b111], // 9
        ];
        if d > 9 {
            return;
        }
        let rows = GLYPHS[d as usize];
        for (ry, bits) in rows.iter().enumerate() {
            for rx in 0..3 {
                if (bits >> (2 - rx)) & 1 == 1 {
                    self.set(x + rx, y + ry as i32, c);
                }
            }
        }
    }

    fn draw_clock_hhmm(&mut self, x: i32, y: i32, hour: u32, minute: u32, blink: bool, c: Rgb) {
        let h12 = match hour % 12 {
            0 => 12,
            v => v,
        };
        self.draw_digit_3x5(x, y, (h12 / 10) as u8, c);
        self.draw_digit_3x5(x + 4, y, (h12 % 10) as u8, c);
        if blink {
            self.set(x + 8, y + 1, c);
            self.set(x + 8, y + 3, c);
        }
        self.draw_digit_3x5(x + 10, y, (minute / 10) as u8, c);
        self.draw_digit_3x5(x + 14, y, (minute % 10) as u8, c);
    }
}

pub fn render_scene_rgba(params: SceneParams, out_buf: &mut [u8]) {
    if out_buf.len() < SCENE_BYTES {
        return;
    }
    let mut cv = Canvas::new(out_buf);

    // 1. Cozy room wall gradient
    let wall_top = if params.is_light {
        params.ground.mix(Rgb(220, 212, 198), 0.25)
    } else {
        params.ground.mix(Rgb(16, 12, 26), 0.40)
    };
    let wall_bot = if params.is_light {
        params.surface.mix(Rgb(210, 198, 180), 0.35)
    } else {
        params.surface.mix(params.accent, 0.08)
    };
    for y in 0..SCENE_H as i32 {
        let t = y as f64 / SCENE_H as f64;
        let row_c = wall_top.mix(wall_bot, t);
        cv.rect(0, y, SCENE_W as i32, 1, row_c);
    }

    // Subtle vertical wainscoting texture on lower wall
    let stripe_c = if params.is_light { Rgb(0, 0, 0) } else { Rgb(255, 255, 255) };
    for x in (0..SCENE_W as i32).step_by(12) {
        cv.rect_blend(x, 36, 1, 20, stripe_c, 0.035);
    }

    // 2. Dispatch section-specific desk/place world!
    match params.scene_id % 7 {
        0 => draw_today_study_desk(&mut cv, params),
        1 => draw_schedule_wall_planner(&mut cv, params),
        2 => draw_grades_honor_shelf(&mut cv, params),
        3 => draw_tasks_corkboard(&mut cv, params),
        4 => draw_finance_ledger_vault(&mut cv, params),
        5 => draw_notes_reading_nook(&mut cv, params),
        _ => draw_themes_room_window(&mut cv, params),
    }

    // 3. Ambient floating desk dust motes / fireflies (smooth sine drift)
    let mote_c = params.accent.mix(Rgb(255, 250, 232), 0.55);
    for i in 0..8 {
        let seed = i as f32 * 1.73;
        let mx = ((i * 29 + 14) as f32 + (params.time_sec * 0.45 + seed).sin() * 6.0) as i32;
        let my = (12.0 + ((i * 11) % 34) as f32 + (params.time_sec * 0.6 + seed * 1.4).cos() * 3.0) as i32;
        let alpha = 0.22 + 0.28 * ((params.time_sec * 1.8 + seed).sin() * 0.5 + 0.5);
        cv.blend(mx, my, mote_c, alpha);
    }

    // 4. Interactive click reaction sparkle ring!
    if params.pulse_x >= 0 && params.pulse_age >= 0.0 && params.pulse_age < 1.1 {
        let p = params.pulse_age / 1.1;
        let rad = (3.0 + p * 18.0) as i32;
        let fade = (1.0 - p).max(0.0);
        let spark_c = params.accent.mix(Rgb(255, 252, 240), 0.65);
        cv.glow_circle(params.pulse_x, params.pulse_y, (rad / 2).max(2), spark_c, fade * 0.45);
        for k in 0..8 {
            let ang = (k as f32) * std::f32::consts::FRAC_PI_4 + params.pulse_age * 2.2;
            let sx = params.pulse_x + (ang.cos() * rad as f32) as i32;
            let sy = params.pulse_y + (ang.sin() * (rad as f32 * 0.7)) as i32;
            cv.blend(sx, sy, spark_c, fade * 0.9);
        }
    }
}

fn draw_wood_desk(cv: &mut Canvas, params: SceneParams, top_y: i32) {
    let wood_hi = if params.is_light { Rgb(176, 132, 88) } else { Rgb(92, 62, 44) };
    let wood_mid = if params.is_light { Rgb(148, 106, 66) } else { Rgb(66, 44, 32) };
    let wood_dark = if params.is_light { Rgb(112, 78, 48) } else { Rgb(42, 27, 20) };

    cv.rect(0, top_y, SCENE_W as i32, 2, wood_hi);
    cv.rect(0, top_y + 2, SCENE_W as i32, 4, wood_mid);
    cv.rect(0, top_y + 6, SCENE_W as i32, SCENE_H as i32 - (top_y + 6), wood_dark);

    // Crisp wood grain highlights
    for gx in [16, 68, 124, 178] {
        cv.rect_blend(gx, top_y + 3, 22, 1, Rgb(255, 232, 198), 0.14);
    }
}

fn draw_window(cv: &mut Canvas, x: i32, y: i32, w: i32, h: i32, params: SceneParams) {
    let frame = if params.is_light { Rgb(118, 96, 76) } else { Rgb(54, 42, 66) };
    let sky_top = if params.is_light { Rgb(134, 186, 232) } else { Rgb(15, 20, 48) };
    let sky_bot = if params.is_light { Rgb(224, 238, 248) } else { params.accent.mix(Rgb(28, 32, 74), 0.72) };

    cv.rect(x - 2, y - 2, w + 4, h + 4, frame);
    for py in 0..h {
        let c = sky_top.mix(sky_bot, py as f64 / h as f64);
        cv.rect(x, y + py, w, 1, c);
    }

    if params.is_light {
        // Drifting soft daylight clouds + sun
        cv.rect(x + w - 9, y + 3, 5, 5, Rgb(255, 236, 152));
        let drift = ((params.time_sec * 3.0) as i32) % (w + 14);
        let cx = x - 8 + drift;
        for dx in 0..10 {
            if cx + dx >= x && cx + dx < x + w {
                cv.blend(cx + dx, y + 10, Rgb(255, 255, 255), 0.75);
                if dx > 1 && dx < 8 {
                    cv.blend(cx + dx, y + 9, Rgb(255, 255, 255), 0.7);
                }
            }
        }
    } else {
        // Crescent moon & twinkling night stars + distant city skyline
        cv.rect(x + w - 10, y + 4, 4, 4, Rgb(255, 244, 198));
        cv.set(x + w - 10, y + 4, sky_top);
        cv.set(x + w - 9, y + 5, sky_top);
        let stars = [(6, 5), (14, 9), (22, 4), (30, 11), (11, 15), (26, 14), (38, 7)];
        for (idx, &(sx, sy)) in stars.iter().enumerate() {
            if sx < w - 2 && sy < h - 8 {
                let tw = 0.45 + 0.55 * ((params.time_sec * 2.4 + idx as f32 * 1.9).sin() * 0.5 + 0.5);
                cv.blend(x + sx, y + sy, Rgb(255, 248, 224), tw);
            }
        }
        // Subtle pixel skyline silhouette with tiny warm windows
        let bld = Rgb(18, 16, 34);
        cv.rect(x, y + h - 7, w, 7, bld);
        cv.rect(x + 4, y + h - 12, 8, 5, bld);
        cv.rect(x + 17, y + h - 10, 10, 3, bld);
        cv.rect(x + 31, y + h - 13, 9, 6, bld);
        for &(wx, wy) in &[(6, h - 10), (9, h - 8), (20, h - 8), (34, h - 11), (36, h - 7)] {
            if wx < w - 1 {
                cv.blend(x + wx, y + wy, params.accent, 0.75);
            }
        }
    }

    // Window mullions
    cv.rect(x + w / 2, y, 2, h, frame);
    cv.rect(x, y + h / 2, w, 2, frame);
    cv.rect(x - 3, y + h + 1, w + 6, 2, frame.mix(Rgb(255, 255, 255), 0.14));
}

/// 0: TODAY — YUJIN's Main Study Desk (Lamp, Monitor, Keyboard, Live Clock, Steaming Mug, Window)
fn draw_today_study_desk(cv: &mut Canvas, p: SceneParams) {
    draw_window(cv, 14, 7, 50, 34, p);
    draw_wood_desk(cv, p, 52);

    // Warm desk lamp on the left-center casting a soft breathing light cone
    let lamp_x = 80;
    let breath = 0.85 + 0.15 * (p.time_sec * 1.6).sin();
    let boost = if p.pulse_age >= 0.0 && p.pulse_age < 0.8 { 1.25 } else { 1.0 };
    let lamp_glow = p.accent.mix(Rgb(255, 232, 162), 0.45);

    // Volumetric light cone onto desk
    for dy in 0..30 {
        let spread = 4 + (dy * 8) / 10;
        let alpha = (0.24 * (1.0 - dy as f32 / 34.0) * breath * boost).min(0.45);
        cv.rect_blend(lamp_x - spread / 2 + 6, 24 + dy, spread, 1, lamp_glow, alpha);
    }
    // Lamp base & articulated arm
    let brass = Rgb(208, 166, 86);
    let brass_dk = Rgb(134, 98, 48);
    cv.rect(lamp_x - 3, 49, 12, 3, brass_dk);
    cv.rect(lamp_x - 1, 48, 8, 1, brass);
    cv.rect(lamp_x + 1, 32, 2, 16, brass_dk);
    cv.rect(lamp_x + 1, 24, 2, 10, brass);
    cv.rect(lamp_x + 3, 22, 6, 2, brass);
    // Lamp shade
    cv.rect(lamp_x + 5, 20, 8, 4, p.accent.mix(Rgb(46, 36, 52), 0.45));
    cv.rect(lamp_x + 6, 24, 6, 1, Rgb(255, 246, 204));
    cv.glow_circle(lamp_x + 9, 26, 9, lamp_glow, 0.35 * breath);

    // Main Monitor in the center
    let mon_x = 112;
    let mon_y = 20;
    let bezel = Rgb(34, 30, 44);
    let screen = if p.is_light { Rgb(30, 36, 48) } else { Rgb(18, 14, 28) };
    cv.rect(mon_x + 15, 45, 8, 6, Rgb(62, 58, 72));
    cv.rect(mon_x + 11, 50, 16, 2, Rgb(86, 80, 96));
    cv.rect(mon_x, mon_y, 38, 25, bezel);
    cv.outline(mon_x, mon_y, 38, 25, Rgb(78, 72, 94));
    cv.rect(mon_x + 2, mon_y + 2, 34, 21, screen);
    // Animated screen UI bars & gentle scanning cursor
    cv.rect(mon_x + 4, mon_y + 4, 12, 2, p.accent);
    cv.rect(mon_x + 4, mon_y + 8, 24, 2, Rgb(118, 134, 164));
    cv.rect(mon_x + 4, mon_y + 12, 18, 2, Rgb(106, 212, 152));
    cv.rect(mon_x + 4, mon_y + 16, 28, 2, Rgb(86, 96, 122));
    let scan_x = mon_x + 4 + ((p.time_sec * 12.0) as i32 % 26);
    cv.rect(scan_x, mon_y + 19, 4, 1, p.accent);
    cv.glow_circle(mon_x + 19, mon_y + 12, 16, p.accent, 0.10);

    // Mechanical Keyboard with subtle traveling LED glint
    let kb_x = 110;
    cv.rect(kb_x, 53, 42, 5, Rgb(42, 38, 52));
    for kx in (kb_x + 2..kb_x + 40).step_by(3) {
        cv.rect(kx, 54, 2, 2, Rgb(86, 80, 102));
    }
    let led_x = kb_x + 2 + (((p.time_sec * 18.0) as i32) % 36);
    cv.rect(led_x, 54, 3, 2, p.accent);

    // Real-time Pixel Desk Clock (right of monitor)
    let clk_x = 160;
    cv.rect(clk_x, 41, 24, 11, Rgb(30, 26, 38));
    cv.outline(clk_x, 41, 24, 11, Rgb(76, 68, 90));
    let blink = ((p.time_sec * 2.0) as i32 % 2) == 0;
    cv.draw_clock_hhmm(clk_x + 3, 44, p.hour, p.minute, blink, p.accent.mix(Rgb(255, 246, 218), 0.35));

    // Steaming ceramic coffee/matcha mug on the right
    let mug_x = 194;
    cv.rect(mug_x, 44, 9, 8, Rgb(238, 228, 214));
    cv.rect(mug_x + 9, 46, 2, 4, Rgb(218, 206, 190));
    cv.rect(mug_x + 1, 45, 7, 1, Rgb(126, 84, 52));
    cv.rect(mug_x + 2, 48, 5, 2, p.accent);
    // Smooth rising pixel steam curls
    for s in 0..3 {
        let phase = (p.time_sec * 1.8 + s as f32 * 0.9) % 2.4;
        let sy = 42 - (phase * 5.0) as i32;
        let sx = mug_x + 2 + s * 2 + ((phase * 3.5).sin() * 1.4) as i32;
        let sa = (1.0 - phase / 2.4) * 0.65;
        cv.blend(sx, sy, Rgb(246, 242, 236), sa);
        cv.blend(sx, sy - 1, Rgb(246, 242, 236), sa * 0.6);
    }

    // Small potted desk succulent on the far left
    cv.rect(18, 46, 9, 6, Rgb(186, 108, 72));
    cv.rect(17, 45, 11, 2, Rgb(206, 128, 88));
    cv.rect(20, 41, 5, 4, Rgb(86, 168, 104));
    cv.rect(21, 39, 3, 2, Rgb(118, 204, 132));
}

/// 1: SCHEDULE — Wall Planner & Clock Shelf
fn draw_schedule_wall_planner(cv: &mut Canvas, p: SceneParams) {
    draw_wood_desk(cv, p, 54);

    // Floating wooden wall shelf
    cv.rect(14, 34, 62, 3, Rgb(134, 92, 58));
    cv.rect(16, 37, 58, 1, Rgb(76, 50, 32));

    // Hanging potted pothos vine gently swaying
    let sway = (p.time_sec * 1.5).sin().round() as i32;
    cv.rect(20, 26, 9, 8, Rgb(224, 214, 198));
    cv.rect(22, 22, 6, 4, Rgb(82, 166, 104));
    for dy in 0..14 {
        let vx = 21 + ((dy * sway) / 10);
        cv.rect(vx, 34 + dy, 2, 2, if dy % 2 == 0 { Rgb(82, 166, 104) } else { Rgb(114, 198, 132) });
    }

    // Stacked mini books on shelf
    cv.rect(38, 24, 5, 10, Rgb(188, 72, 82));
    cv.rect(44, 26, 5, 8, p.accent);
    cv.rect(50, 23, 6, 11, Rgb(76, 132, 186));

    // Wall Flip Calendar (center-left)
    let cal_x = 88;
    cv.rect(cal_x, 12, 34, 34, Rgb(244, 238, 226));
    cv.rect(cal_x, 12, 34, 9, p.accent);
    cv.rect(cal_x + 7, 10, 3, 5, Rgb(76, 70, 86));
    cv.rect(cal_x + 24, 10, 3, 5, Rgb(76, 70, 86));
    // Calendar pixel grid with active pulsing day
    let active_idx = ((p.time_sec * 0.6) as i32) % 12;
    for row in 0..3 {
        for col in 0..4 {
            let idx = row * 4 + col;
            let cx = cal_x + 4 + col * 7;
            let cy = 24 + row * 7;
            let c = if idx == active_idx {
                p.accent
            } else {
                Rgb(198, 188, 174)
            };
            cv.rect(cx, cy, 5, 4, c);
        }
    }

    // LED Timetable Board (right)
    let bd_x = 134;
    cv.rect(bd_x, 12, 74, 34, Rgb(28, 24, 38));
    cv.outline(bd_x, 12, 74, 34, Rgb(78, 70, 96));
    let bar_colors = [p.accent, Rgb(106, 212, 152), Rgb(114, 178, 242), Rgb(238, 126, 136)];
    for (i, &bc) in bar_colors.iter().enumerate() {
        let by = 17 + i as i32 * 7;
        let w = 22 + ((i * 13) % 34) as i32;
        cv.rect(bd_x + 6, by, 8, 4, Rgb(112, 106, 128));
        cv.rect(bd_x + 17, by, w, 4, bc);
    }
    // Animated gliding "now" bar across the LED timetable
    let now_y = 16 + ((p.time_sec * 3.0).sin() * 11.0 + 12.0) as i32;
    cv.rect_blend(bd_x + 2, now_y, 70, 1, p.accent.mix(Rgb(255, 255, 255), 0.5), 0.8);

    // Live clock pill sitting on desk below
    let blink = ((p.time_sec * 2.0) as i32 % 2) == 0;
    cv.rect(148, 47, 24, 9, Rgb(30, 26, 38));
    cv.draw_clock_hhmm(151, 49, p.hour, p.minute, blink, p.accent);
}

/// 2: GRADES — Honor Shelf & Report Monitor (Live GWA Curve + Gleaming Trophy)
fn draw_grades_honor_shelf(cv: &mut Canvas, p: SceneParams) {
    draw_wood_desk(cv, p, 52);

    // Stacked textbooks on the left
    cv.rect(16, 44, 32, 8, Rgb(62, 112, 168));
    cv.rect(19, 37, 28, 7, Rgb(168, 66, 78));
    cv.rect(22, 31, 24, 6, p.accent.mix(Rgb(120, 90, 40), 0.3));
    cv.rect(18, 47, 28, 1, Rgb(240, 232, 218));
    cv.rect(21, 40, 24, 1, Rgb(240, 232, 218));

    // Retro CRT / Desk Report Monitor with animated ascending GWA curve!
    let mx = 66;
    let my = 12;
    cv.rect(mx, my, 82, 36, Rgb(34, 30, 44));
    cv.outline(mx, my, 82, 36, Rgb(86, 78, 102));
    cv.rect(mx + 3, my + 3, 76, 30, Rgb(16, 14, 26));
    cv.rect(mx + 32, 48, 18, 4, Rgb(66, 60, 78));

    // Horizontal dotted guide lines (1.00 / 1.50 / 2.00)
    for gy in [my + 9, my + 18, my + 27] {
        for gx in (mx + 6..mx + 76).step_by(4) {
            cv.blend(gx, gy, Rgb(140, 134, 164), 0.35);
        }
    }

    // Animated ascending pixel trend points
    let pts = [(12, 25), (28, 20), (44, 15), (62, 10)];
    let draw_prog = ((p.time_sec * 0.45) % 1.6).min(1.0);
    let max_x = 12.0 + draw_prog * 52.0;
    for seg in 0..3 {
        let (x0, y0) = pts[seg];
        let (x1, y1) = pts[seg + 1];
        for step in 0..=16 {
            let t = step as f32 / 16.0;
            let px = x0 as f32 + (x1 - x0) as f32 * t;
            if px <= max_x {
                let py = y0 as f32 + (y1 - y0) as f32 * t;
                cv.set(mx + px as i32, my + py as i32, p.accent);
                cv.set(mx + px as i32, my + py as i32 + 1, p.accent);
            }
        }
    }
    for (idx, &(px, py)) in pts.iter().enumerate() {
        if px as f32 <= max_x + 1.0 {
            let c = if idx == 3 { Rgb(108, 224, 156) } else { p.accent };
            cv.rect(mx + px - 1, my + py - 1, 3, 3, c);
        }
    }
    cv.glow_circle(mx + 62, my + 10, 8, p.accent, 0.28);

    // Gleaming Brass Honor Trophy on the right!
    let tx = 172;
    let gold = Rgb(246, 198, 76);
    let gold_hi = Rgb(255, 240, 168);
    let gold_dk = Rgb(168, 120, 34);
    cv.rect(tx + 3, 47, 16, 5, Rgb(76, 52, 36)); // wood base
    cv.rect(tx + 6, 49, 10, 2, gold);           // brass plaque
    cv.rect(tx + 9, 41, 4, 6, gold_dk);         // stem
    cv.rect(tx + 5, 27, 12, 14, gold);          // cup body
    cv.rect(tx + 7, 28, 3, 10, gold_hi);        // shine stripe
    cv.rect(tx + 2, 29, 3, 7, gold_dk);         // left handle
    cv.rect(tx + 17, 29, 3, 7, gold_dk);        // right handle
    // Cycling pixel sparkles around trophy
    for s in 0..3 {
        let phase = (p.time_sec * 2.5 + s as f32 * 2.1).sin();
        if phase > 0.25 {
            let (sx, sy) = [(tx + 2, 23), (tx + 20, 25), (tx + 11, 21)][s];
            cv.set(sx, sy, gold_hi);
            cv.blend(sx - 1, sy, gold, 0.7);
            cv.blend(sx + 1, sy, gold, 0.7);
            cv.blend(sx, sy - 1, gold, 0.7);
            cv.blend(sx, sy + 1, gold, 0.7);
        }
    }
}

/// 3: TASKS — Corkboard & Priority Workbench
fn draw_tasks_corkboard(cv: &mut Canvas, p: SceneParams) {
    draw_wood_desk(cv, p, 54);

    // Framed warm corkboard
    let bx = 22;
    let by = 8;
    let bw = 122;
    let bh = 38;
    cv.rect(bx - 3, by - 3, bw + 6, bh + 6, Rgb(124, 82, 48));
    cv.rect(bx, by, bw, bh, Rgb(166, 118, 76));
    // Cork texture speckles
    for i in 0..48 {
        let cx = bx + ((i * 37) % bw);
        let cy = by + ((i * 19) % bh);
        cv.blend(cx, cy, Rgb(118, 78, 44), 0.35);
    }

    // Pinned priority note cards on corkboard
    let cards = [
        (bx + 8, by + 6, 28, 16, Rgb(250, 238, 186), Rgb(224, 72, 82)),
        (bx + 44, by + 8, 30, 18, Rgb(240, 246, 252), p.accent),
        (bx + 82, by + 6, 30, 15, Rgb(218, 244, 224), Rgb(76, 186, 116)),
        (bx + 24, by + 24, 34, 11, Rgb(250, 228, 232), Rgb(224, 72, 82)),
    ];
    for (idx, &(cx, cy, cw, ch, bg, pin)) in cards.iter().enumerate() {
        cv.rect(cx + 1, cy + 1, cw, ch, Rgb(92, 62, 38)); // drop shadow
        cv.rect(cx, cy, cw, ch, bg);
        cv.rect(cx + cw / 2 - 1, cy - 1, 3, 3, pin);     // pushpin
        cv.rect(cx + 3, cy + 5, cw - 8, 1, Rgb(120, 114, 110));
        cv.rect(cx + 3, cy + 8, (cw - 12).max(4), 1, Rgb(150, 144, 138));
        if idx == 2 {
            // Tiny green pixel check on completed card
            cv.set(cx + cw - 6, cy + ch - 4, Rgb(36, 148, 84));
            cv.set(cx + cw - 5, cy + ch - 3, Rgb(36, 148, 84));
            cv.set(cx + cw - 4, cy + ch - 5, Rgb(36, 148, 84));
        }
    }

    // Glowing Pomodoro Focus Timer Cube on the desk (right)
    let px = 160;
    cv.rect(px, 38, 26, 16, Rgb(34, 30, 46));
    cv.outline(px, 38, 26, 16, p.accent);
    let blink = ((p.time_sec * 2.0) as i32 % 2) == 0;
    cv.draw_digit_3x5(px + 3, 43, 2, p.accent);
    cv.draw_digit_3x5(px + 7, 43, 5, p.accent);
    if blink {
        cv.set(px + 11, 44, p.accent);
        cv.set(px + 11, 46, p.accent);
    }
    cv.draw_digit_3x5(px + 13, 43, 0, p.accent);
    cv.draw_digit_3x5(px + 17, 43, 0, p.accent);
    cv.glow_circle(px + 13, 46, 10, p.accent, 0.22);

    // Rubber DONE Stamp sitting beside the timer
    let sx = 194;
    let bounce = if ((p.time_sec * 1.4) as i32 % 4) == 0 { -1 } else { 0 };
    cv.rect(sx + 3, 42 + bounce, 6, 5, Rgb(164, 98, 56));
    cv.rect(sx, 47 + bounce, 12, 4, Rgb(196, 62, 72));
    cv.rect(sx, 51, 12, 3, Rgb(44, 38, 50));
}

/// 4: FINANCE — Ledger & Shimmering Glass Coin Vault Corner
fn draw_finance_ledger_vault(cv: &mut Canvas, p: SceneParams) {
    draw_wood_desk(cv, p, 52);

    // Open Budget Ledger (left)
    let lx = 18;
    cv.rect(lx, 32, 54, 20, Rgb(118, 66, 44));
    cv.rect(lx + 2, 33, 24, 17, Rgb(246, 240, 226));
    cv.rect(lx + 28, 33, 24, 17, Rgb(242, 235, 220));
    for r in 0..4 {
        let ry = 36 + r * 3;
        cv.rect(lx + 4, ry, 18, 1, Rgb(168, 162, 152));
        cv.rect(lx + 30, ry, 14, 1, Rgb(106, 186, 128));
    }

    // Mini Portfolio Monitor (center)
    let mx = 86;
    cv.rect(mx, 16, 58, 32, Rgb(30, 28, 42));
    cv.outline(mx, 16, 58, 32, Rgb(78, 74, 98));
    cv.rect(mx + 2, 18, 54, 28, Rgb(16, 16, 28));
    cv.rect(mx + 22, 48, 14, 4, Rgb(62, 58, 76));
    let heights = [9, 13, 11, 17, 21, 19];
    for (i, &h) in heights.iter().enumerate() {
        let pulse = ((p.time_sec * 2.0 + i as f32 * 0.7).sin() * 1.5) as i32;
        let bh = (h + pulse).clamp(4, 24);
        let bc = if i >= 4 { Rgb(104, 216, 148) } else { p.accent };
        cv.rect(mx + 6 + i as i32 * 8, 44 - bh, 5, bh, bc);
    }

    // Clear Glass Savings Coin Jar (right) — fills dynamically with `metric_pct`!
    let jx = 160;
    let jy = 20;
    let jw = 24;
    let jh = 32;
    cv.rect(jx + 3, jy - 3, jw - 6, 4, Rgb(158, 114, 72)); // cork lid
    cv.rect_blend(jx, jy, jw, jh, Rgb(210, 232, 246), 0.18);
    cv.outline(jx, jy, jw, jh, Rgb(178, 206, 224));

    let fill_pct = p.metric_pct.clamp(18, 95) as i32;
    let coin_h = ((jh - 4) * fill_pct) / 100;
    let gold = Rgb(242, 192, 68);
    let gold_hi = Rgb(255, 242, 172);
    let gold_dk = Rgb(184, 132, 34);
    for cy in (jy + jh - 1 - coin_h)..(jy + jh - 1) {
        let row_c = if cy % 2 == 0 { gold } else { gold_dk };
        cv.rect(jx + 2, cy, jw - 4, 1, row_c);
    }
    // Animated coin glints inside the jar
    let glint_y = jy + jh - 2 - (((p.time_sec * 10.0) as i32) % coin_h.max(2));
    cv.rect(jx + 5, glint_y, 6, 1, gold_hi);
    cv.glow_circle(jx + jw / 2, jy + jh - coin_h / 2, 12, gold, 0.22);

    // Brass Calculator on far right
    cv.rect(194, 38, 16, 14, Rgb(56, 52, 68));
    cv.rect(196, 40, 12, 4, Rgb(134, 192, 152));
    for r in 0..2 {
        for c in 0..3 {
            cv.rect(196 + c * 4, 46 + r * 3, 2, 2, Rgb(206, 198, 186));
        }
    }
}

/// 5: NOTES — Open Grid Notebook & Cozy Reading Nook
fn draw_notes_reading_nook(cv: &mut Canvas, p: SceneParams) {
    draw_wood_desk(cv, p, 52);

    // Stacked vertical binders with bookend (left)
    let books = [
        (16, 22, 8, 30, Rgb(78, 134, 176)),
        (25, 18, 9, 34, Rgb(178, 76, 86)),
        (35, 24, 8, 28, Rgb(92, 158, 114)),
        (44, 20, 7, 32, p.accent),
    ];
    for &(bx, by, bw, bh, bc) in &books {
        cv.rect(bx, by, bw, bh, bc);
        cv.rect(bx + 1, by + 4, bw - 2, 2, Rgb(244, 236, 222));
    }

    // Warm overhead reading lamp casting glow on open notebook
    let lamp_x = 114;
    let breath = 0.88 + 0.12 * (p.time_sec * 1.4).sin();
    let glow_c = p.accent.mix(Rgb(255, 236, 178), 0.5);
    cv.rect(lamp_x - 1, 0, 2, 12, Rgb(86, 78, 96));
    cv.rect(lamp_x - 9, 11, 18, 5, Rgb(52, 44, 62));
    cv.rect(lamp_x - 7, 16, 14, 1, Rgb(255, 246, 208));
    for dy in 0..34 {
        let spread = 14 + dy * 2;
        cv.rect_blend(lamp_x - spread / 2, 17 + dy, spread, 1, glow_c, (0.20 * (1.0 - dy as f32 / 38.0)) * breath);
    }

    // Open Dotted Notebook in center
    let nx = 78;
    cv.rect(nx, 36, 72, 16, Rgb(68, 48, 38));
    cv.rect(nx + 2, 37, 33, 13, Rgb(248, 242, 230));
    cv.rect(nx + 37, 37, 33, 13, Rgb(242, 235, 222));
    // Red/gold silk bookmark ribbon
    cv.rect(nx + 35, 37, 2, 16, p.accent);
    // Ruled handwritten lines + animated traveling shimmer
    for r in 0..4 {
        cv.rect(nx + 5, 40 + r * 3, 24 - (r % 2) * 5, 1, Rgb(148, 138, 128));
        cv.rect(nx + 40, 40 + r * 3, 22 - ((r + 1) % 2) * 6, 1, Rgb(148, 138, 128));
    }
    let shim = nx + 4 + ((p.time_sec * 16.0) as i32 % 60);
    cv.rect_blend(shim, 38, 4, 11, Rgb(255, 255, 255), 0.25);

    // Fountain pen & warm teacup on right
    cv.rect(162, 49, 22, 2, Rgb(44, 42, 58));
    cv.rect(184, 49, 4, 2, Rgb(232, 192, 92));
    cv.rect(196, 45, 10, 7, Rgb(218, 234, 222));
    cv.rect(206, 47, 2, 3, Rgb(192, 212, 198));
    let sp = (p.time_sec * 1.5) % 2.0;
    cv.blend(200, 43 - (sp * 4.0) as i32, Rgb(248, 248, 244), (1.0 - sp / 2.0) * 0.6);
}

/// 6: DESK / THEMES — Studio Window & Live Color Swatch Bench
fn draw_themes_room_window(cv: &mut Canvas, p: SceneParams) {
    draw_window(cv, 78, 6, 68, 36, p);
    draw_wood_desk(cv, p, 52);

    // Paint swatch cards laid out on the bench showing the active theme's ramp!
    let swatches = [
        p.ground,
        p.surface,
        p.accent,
        p.accent.mix(Rgb(106, 214, 148), 0.5),
        p.accent.mix(Rgb(242, 116, 136), 0.5),
    ];
    for (i, &sc) in swatches.iter().enumerate() {
        let sx = 18 + i as i32 * 11;
        let bob = ((p.time_sec * 2.0 + i as f32 * 0.8).sin() * 1.2) as i32;
        cv.rect(sx, 36 + bob, 9, 14, Rgb(246, 242, 234));
        cv.rect(sx + 1, 37 + bob, 7, 9, sc);
    }

    // Glowing orb dimmer lamp on the right
    let gx = 178;
    let breath = 0.85 + 0.15 * (p.time_sec * 1.8).sin();
    cv.rect(gx - 5, 48, 12, 4, Rgb(76, 66, 86));
    cv.glow_circle(gx + 1, 38, 15, p.accent, 0.35 * breath);
    cv.rect(gx - 4, 34, 10, 10, p.accent.mix(Rgb(255, 248, 228), 0.45));
    cv.rect(gx - 2, 36, 6, 6, Rgb(255, 250, 236));
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn renders_all_seven_distinct_desk_scenes() {
        let mut prev_hash = 0_u64;
        for scene_id in 0..7 {
            let mut buf = vec![0_u8; SCENE_BYTES];
            render_scene_rgba(
                SceneParams {
                    scene_id,
                    time_sec: 1.25,
                    hour: 14,
                    minute: 35,
                    is_light: false,
                    accent: Rgb(236, 180, 74),
                    ground: Rgb(13, 9, 20),
                    surface: Rgb(24, 17, 34),
                    metric_pct: 64,
                    pulse_x: 100,
                    pulse_y: 30,
                    pulse_age: 0.2,
                },
                &mut buf,
            );
            // Verify fully opaque and unique across all 7 scenes
            assert_eq!(buf[3], 255);
            let hash: u64 = buf.iter().enumerate().fold(0u64, |acc, (i, &b)| {
                acc.wrapping_add((b as u64).wrapping_mul((i as u64 + 31) & 0xFF))
            });
            assert_ne!(hash, 0);
            assert_ne!(hash, prev_hash, "scene {scene_id} matched previous scene");
            prev_hash = hash;
        }
    }
}
