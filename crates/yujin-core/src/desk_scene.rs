//! 60fps Interactive Pixel-Art Desk & Place Scene Renderer in Pure Rust.
//! - Dynamically reflects REAL Time-of-Day lighting (`Morning Sunlight`, `Noon Daylight`,
//!   `Golden Sunset`, `Midnight Night`) with sunbeams, clouds, twilight glow, or stars & moon.
//! - Every single section's desk visually reflects what you actually put in that section:
//!     0 Today:    sticky notes per open due task, lamp toggle, live clock, steaming mug
//!     1 Schedule: LED timetable bars match today's real class count + active highlight
//!     2 Grades:   CRT monitor plots your actual GPA trend, books grow with subjects, trophy rank
//!     3 Tasks:    corkboard pins 1 card per open task + live focus timer + rubber stamp
//!     4 Finance:  glass coin jar fills to your real savings rate %, portfolio bars reflect holdings
//!     5 Notes:    bookshelf spines match your saved note count + notebook checkmarks
//!     6 Desk:     wide live time-of-day window + theme palette bench + orb dimmer

use crate::theme::Rgb;

pub const SCENE_W: usize = 224;
pub const SCENE_H: usize = 68;
pub const SCENE_BYTES: usize = SCENE_W * SCENE_H * 4;

#[derive(Debug, Clone, Copy)]
pub struct SceneParams {
    pub scene_id: u32,     // 0=Today, 1=Schedule, 2=Grades, 3=Tasks, 4=Finance, 5=Notes, 6=Desk
    pub time_sec: f32,     // Continuous animation clock
    pub hour: u32,         // Real local hour 0..23
    pub minute: u32,       // Real local minute 0..59
    pub is_light: bool,    // Room theme light/dark hint
    pub time_phase: u32,   // 0=Morning(5-10), 1=Noon(11-15), 2=Sunset(16-18), 3=Midnight(19-4)
    pub lamp_on: bool,     // User-toggled desk lamp state (defaults ON at sunset/midnight)
    pub accent: Rgb,       // Theme accent
    pub ground: Rgb,       // Theme ground
    pub surface: Rgb,      // Theme surface
    pub metric_pct: u32,   // Contextual meter 0..100 (savings %, completion %, progress %)
    pub item_count: u32,   // Contextual live count (tasks / classes / subjects / holdings / notes)
    pub accent_count: u32, // Secondary live metric (urgent count / honors tier / positive P&L / journal)
    pub trend_packed: u32, // 4 packed 8-bit heights (0..100) for real GPA/chart bars
    pub pulse_x: i32,      // Interactive click X in scene pixels (-1 if none)
    pub pulse_y: i32,      // Interactive click Y
    pub pulse_age: f32,    // Seconds since click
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
            [0b111, 0b101, 0b101, 0b101, 0b111],
            [0b010, 0b110, 0b010, 0b010, 0b111],
            [0b111, 0b001, 0b111, 0b100, 0b111],
            [0b111, 0b001, 0b111, 0b001, 0b111],
            [0b101, 0b101, 0b111, 0b001, 0b001],
            [0b111, 0b100, 0b111, 0b001, 0b111],
            [0b111, 0b100, 0b111, 0b101, 0b111],
            [0b111, 0b001, 0b001, 0b010, 0b010],
            [0b111, 0b101, 0b111, 0b101, 0b111],
            [0b111, 0b101, 0b111, 0b001, 0b111],
        ];
        if d > 9 {
            return;
        }
        for (ry, bits) in GLYPHS[d as usize].iter().enumerate() {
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

    // 1. Time-of-Day tinted cozy room backdrop
    let tod_tint = match params.time_phase % 4 {
        0 => Rgb(255, 206, 148), // Morning sunlight warmth
        1 => Rgb(178, 218, 252), // Noon crisp daylight
        2 => Rgb(238, 128, 76),  // Sunset copper glow
        _ => Rgb(42, 34, 82),    // Midnight cozy indigo
    };
    let tint_amt = match params.time_phase % 4 {
        0 => if params.is_light { 0.24 } else { 0.14 },
        1 => if params.is_light { 0.20 } else { 0.12 },
        2 => 0.18,
        _ => 0.16,
    };

    let wall_top = params.ground.mix(tod_tint, tint_amt);
    let wall_bot = params.surface.mix(tod_tint, tint_amt * 0.7);
    for y in 0..SCENE_H as i32 {
        let t = y as f64 / SCENE_H as f64;
        cv.rect(0, y, SCENE_W as i32, 1, wall_top.mix(wall_bot, t));
    }

    // Subtle vertical wainscoting texture
    let stripe_c = if params.is_light { Rgb(0, 0, 0) } else { Rgb(255, 255, 255) };
    for x in (0..SCENE_W as i32).step_by(12) {
        cv.rect_blend(x, 34, 1, 20, stripe_c, 0.035);
    }

    // Diagonal sunbeams streaming into room during Morning, Noon & Sunset!
    if params.time_phase < 3 {
        let beam_c = match params.time_phase {
            0 => Rgb(255, 232, 168),
            1 => Rgb(242, 250, 255),
            _ => Rgb(255, 168, 96),
        };
        let beam_a = match params.time_phase {
            0 => 0.11,
            1 => 0.09,
            _ => 0.13,
        };
        for dy in 0..48 {
            let bx = 26 + dy;
            cv.rect_blend(bx, 6 + dy, 26, 1, beam_c, beam_a);
            cv.rect_blend(bx + 36, 6 + dy, 12, 1, beam_c, beam_a * 0.65);
        }
    }

    // 2. Render active section's live, data-reflecting desk world!
    match params.scene_id % 7 {
        0 => draw_today_study_desk(&mut cv, params),
        1 => draw_schedule_wall_planner(&mut cv, params),
        2 => draw_grades_honor_shelf(&mut cv, params),
        3 => draw_tasks_corkboard(&mut cv, params),
        4 => draw_finance_ledger_vault(&mut cv, params),
        5 => draw_notes_reading_nook(&mut cv, params),
        _ => draw_themes_room_window(&mut cv, params),
    }

    // 3. Ambient floating dust motes / fireflies matching time of day
    let mote_c = match params.time_phase % 4 {
        0 => Rgb(255, 240, 190),
        1 => Rgb(255, 255, 255),
        2 => Rgb(255, 196, 124),
        _ => params.accent.mix(Rgb(255, 250, 232), 0.5),
    };
    for i in 0..9 {
        let seed = i as f32 * 1.67;
        let mx = ((i * 26 + 12) as f32 + (params.time_sec * 0.45 + seed).sin() * 6.0) as i32;
        let my = (11.0 + ((i * 13) % 34) as f32 + (params.time_sec * 0.55 + seed * 1.3).cos() * 3.0) as i32;
        let alpha = 0.20 + 0.30 * ((params.time_sec * 1.9 + seed).sin() * 0.5 + 0.5);
        cv.blend(mx, my, mote_c, alpha);
    }

    // 4. Interactive click sparkle ring!
    if params.pulse_x >= 0 && params.pulse_age >= 0.0 && params.pulse_age < 1.05 {
        let p = params.pulse_age / 1.05;
        let rad = (3.0 + p * 18.0) as i32;
        let fade = (1.0 - p).max(0.0);
        let spark_c = params.accent.mix(Rgb(255, 252, 240), 0.7);
        cv.glow_circle(params.pulse_x, params.pulse_y, (rad / 2).max(2), spark_c, fade * 0.48);
        for k in 0..8 {
            let ang = (k as f32) * std::f32::consts::FRAC_PI_4 + params.pulse_age * 2.4;
            let sx = params.pulse_x + (ang.cos() * rad as f32) as i32;
            let sy = params.pulse_y + (ang.sin() * (rad as f32 * 0.7)) as i32;
            cv.blend(sx, sy, spark_c, fade * 0.92);
        }
    }
}

fn draw_wood_desk(cv: &mut Canvas, p: SceneParams, top_y: i32) {
    let warm = p.time_phase == 0 || p.time_phase == 2 || p.is_light;
    let wood_hi = if warm { Rgb(164, 118, 76) } else { Rgb(94, 64, 46) };
    let wood_mid = if warm { Rgb(134, 92, 56) } else { Rgb(68, 45, 32) };
    let wood_dark = if warm { Rgb(96, 64, 38) } else { Rgb(42, 28, 20) };

    cv.rect(0, top_y, SCENE_W as i32, 2, wood_hi);
    cv.rect(0, top_y + 2, SCENE_W as i32, 4, wood_mid);
    cv.rect(0, top_y + 6, SCENE_W as i32, SCENE_H as i32 - (top_y + 6), wood_dark);
    for gx in [16, 68, 124, 178] {
        cv.rect_blend(gx, top_y + 3, 22, 1, Rgb(255, 232, 198), 0.15);
    }
}

/// Time-of-Day Reactive Window (0=Morning Sunlight, 1=Noon Daylight, 2=Golden Sunset, 3=Midnight)
fn draw_tod_window(cv: &mut Canvas, x: i32, y: i32, w: i32, h: i32, p: SceneParams) {
    let frame = if p.is_light { Rgb(118, 96, 76) } else { Rgb(56, 44, 70) };
    let (sky_top, sky_bot) = match p.time_phase % 4 {
        0 => (Rgb(108, 152, 218), Rgb(252, 202, 146)), // Morning sunrise
        1 => (Rgb(76, 154, 232), Rgb(186, 226, 250)),  // Bright noon sky
        2 => (Rgb(64, 38, 102), Rgb(246, 124, 76)),    // Golden sunset dusk
        _ => (Rgb(12, 16, 42), Rgb(30, 32, 74)),       // Deep midnight night
    };

    cv.rect(x - 2, y - 2, w + 4, h + 4, frame);
    for py in 0..h {
        let c = sky_top.mix(sky_bot, py as f64 / h as f64);
        cv.rect(x, y + py, w, 1, c);
    }

    match p.time_phase % 4 {
        0 => {
            // Rising warm morning sun low on right + soft drifting morning clouds
            cv.glow_circle(x + w - 12, y + h - 11, 10, Rgb(255, 224, 148), 0.45);
            cv.rect(x + w - 14, y + h - 13, 5, 5, Rgb(255, 246, 192));
            draw_clouds(cv, x, y, w, p.time_sec, Rgb(255, 238, 218));
        }
        1 => {
            // High bright noon sun + crisp white clouds
            cv.glow_circle(x + w - 11, y + 6, 9, Rgb(255, 252, 212), 0.40);
            cv.rect(x + w - 13, y + 4, 5, 5, Rgb(255, 252, 202));
            draw_clouds(cv, x, y, w, p.time_sec * 1.2, Rgb(255, 255, 255));
        }
        2 => {
            // Sinking glowing sunset sun + warm violet/peach clouds + silhouette skyline
            cv.glow_circle(x + w / 2 + 4, y + h - 9, 13, Rgb(255, 162, 82), 0.55);
            cv.rect(x + w / 2 + 1, y + h - 12, 6, 6, Rgb(255, 218, 132));
            draw_clouds(cv, x, y, w, p.time_sec * 0.8, Rgb(255, 178, 132));
            draw_skyline(cv, x, y, w, h, Rgb(38, 22, 54), Rgb(255, 202, 112));
        }
        _ => {
            // Midnight crescent moon + twinkling stars + lit city skyline
            cv.rect(x + w - 11, y + 4, 4, 4, Rgb(255, 246, 204));
            cv.set(x + w - 11, y + 4, sky_top);
            cv.set(x + w - 10, y + 5, sky_top);
            let stars = [(6, 5), (14, 9), (22, 4), (30, 11), (11, 15), (26, 14), (38, 7), (44, 12)];
            for (idx, &(sx, sy)) in stars.iter().enumerate() {
                if sx < w - 2 && sy < h - 8 {
                    let tw = 0.40 + 0.60 * ((p.time_sec * 2.4 + idx as f32 * 1.8).sin() * 0.5 + 0.5);
                    cv.blend(x + sx, y + sy, Rgb(255, 248, 224), tw);
                }
            }
            draw_skyline(cv, x, y, w, h, Rgb(16, 14, 32), p.accent);
        }
    }

    // Window mullions & sill
    cv.rect(x + w / 2, y, 2, h, frame);
    cv.rect(x, y + h / 2, w, 2, frame);
    cv.rect(x - 3, y + h + 1, w + 6, 2, frame.mix(Rgb(255, 255, 255), 0.14));
}

fn draw_clouds(cv: &mut Canvas, x: i32, y: i32, w: i32, t: f32, c: Rgb) {
    for idx in 0..2 {
        let drift = ((t * (2.2 + idx as f32 * 0.7) + idx as f32 * 24.0) as i32) % (w + 14);
        let cx = x - 10 + drift;
        let cy = y + 9 + idx * 8;
        for dx in 0..10 {
            if cx + dx >= x && cx + dx < x + w {
                cv.blend(cx + dx, cy, c, 0.76);
                if dx > 1 && dx < 8 {
                    cv.blend(cx + dx, cy - 1, c, 0.68);
                }
            }
        }
    }
}

fn draw_skyline(cv: &mut Canvas, x: i32, y: i32, w: i32, h: i32, bld: Rgb, lit: Rgb) {
    cv.rect(x, y + h - 6, w, 6, bld);
    cv.rect(x + 4, y + h - 11, 8, 5, bld);
    cv.rect(x + 17, y + h - 9, 10, 3, bld);
    if w > 38 {
        cv.rect(x + 31, y + h - 12, 9, 6, bld);
    }
    for &(wx, wy) in &[(6, h - 9), (9, h - 7), (20, h - 7), (34, h - 10), (36, h - 7)] {
        if wx < w - 1 {
            cv.blend(x + wx, y + wy, lit, 0.8);
        }
    }
}

/// 0: TODAY — Study Desk (Window + Interactive Lamp + Monitor reflecting Due/Done + Clock + Mug)
fn draw_today_study_desk(cv: &mut Canvas, p: SceneParams) {
    draw_tod_window(cv, 12, 7, 50, 34, p);
    draw_wood_desk(cv, p, 52);

    // Interactive Brass Desk Lamp (click lamp x=70..96 to toggle warm cone!)
    let lamp_x = 78;
    let breath = 0.86 + 0.14 * (p.time_sec * 1.6).sin();
    let lamp_glow = p.accent.mix(Rgb(255, 232, 162), 0.45);
    if p.lamp_on {
        for dy in 0..30 {
            let spread = 5 + (dy * 9) / 10;
            let alpha = (0.26 * (1.0 - dy as f32 / 34.0) * breath).min(0.45);
            cv.rect_blend(lamp_x - spread / 2 + 6, 24 + dy, spread, 1, lamp_glow, alpha);
        }
    }
    let brass = Rgb(208, 166, 86);
    let brass_dk = Rgb(134, 98, 48);
    cv.rect(lamp_x - 3, 49, 12, 3, brass_dk);
    cv.rect(lamp_x - 1, 48, 8, 1, brass);
    cv.rect(lamp_x + 1, 32, 2, 16, brass_dk);
    cv.rect(lamp_x + 1, 24, 2, 10, brass);
    cv.rect(lamp_x + 3, 22, 6, 2, brass);
    cv.rect(lamp_x + 5, 20, 8, 4, p.accent.mix(Rgb(46, 36, 52), 0.40));
    cv.rect(
        lamp_x + 6,
        24,
        6,
        1,
        if p.lamp_on { Rgb(255, 248, 208) } else { Rgb(110, 104, 118) },
    );
    if p.lamp_on {
        cv.glow_circle(lamp_x + 9, 26, 9, lamp_glow, 0.38 * breath);
    }

    // Main Monitor reflecting your actual live due count & completion progress!
    let mon_x = 110;
    let mon_y = 19;
    cv.rect(mon_x + 16, 45, 8, 6, Rgb(62, 58, 72));
    cv.rect(mon_x + 12, 50, 16, 2, Rgb(86, 80, 96));
    cv.rect(mon_x, mon_y, 40, 26, Rgb(34, 30, 44));
    cv.outline(mon_x, mon_y, 40, 26, Rgb(78, 72, 94));
    cv.rect(mon_x + 2, mon_y + 2, 36, 22, Rgb(16, 14, 26));

    // Monitor progress header bar matching live completion %
    let fill_w = ((p.metric_pct.min(100) as i32) * 30) / 100;
    cv.rect(mon_x + 4, mon_y + 4, 30, 2, Rgb(54, 48, 68));
    cv.rect(mon_x + 4, mon_y + 4, fill_w.max(2), 2, Rgb(106, 214, 152));

    // 1 glowing task bar per open item on screen (up to 4)
    let visible_bars = p.item_count.clamp(1, 4) as i32;
    for b in 0..visible_bars {
        let by = mon_y + 9 + b * 4;
        let is_urgent = (b as u32) < p.accent_count;
        let bc = if is_urgent { Rgb(238, 107, 114) } else { p.accent };
        let bw = 16 + ((b * 7) % 14);
        cv.rect(mon_x + 4, by, 2, 2, bc);
        cv.rect(mon_x + 8, by, bw, 2, if is_urgent { Rgb(238, 144, 148) } else { Rgb(134, 146, 174) });
    }
    let scan_x = mon_x + 4 + ((p.time_sec * 12.0) as i32 % 28);
    cv.rect(scan_x, mon_y + 22, 4, 1, p.accent);

    // Sticky note badges stuck right to the monitor bezel for open due items!
    let stickies = p.item_count.min(3) as i32;
    for s in 0..stickies {
        let sc = if (s as u32) < p.accent_count { Rgb(242, 134, 140) } else { Rgb(250, 226, 136) };
        cv.rect(mon_x + 39, mon_y + 3 + s * 6, 4, 4, sc);
    }

    // Mechanical Keyboard with animated LED
    let kb_x = 109;
    cv.rect(kb_x, 53, 42, 5, Rgb(42, 38, 52));
    for kx in (kb_x + 2..kb_x + 40).step_by(3) {
        cv.rect(kx, 54, 2, 2, Rgb(86, 80, 102));
    }
    let led_x = kb_x + 2 + (((p.time_sec * 18.0) as i32) % 36);
    cv.rect(led_x, 54, 3, 2, p.accent);

    // Real-time Pixel Desk Clock
    let clk_x = 160;
    cv.rect(clk_x, 41, 24, 11, Rgb(30, 26, 38));
    cv.outline(clk_x, 41, 24, 11, Rgb(76, 68, 90));
    let blink = ((p.time_sec * 2.0) as i32 % 2) == 0;
    cv.draw_clock_hhmm(clk_x + 3, 44, p.hour, p.minute, blink, p.accent.mix(Rgb(255, 246, 218), 0.35));

    // Steaming ceramic mug (steams faster when you click it!)
    let mug_x = 194;
    cv.rect(mug_x, 44, 9, 8, Rgb(238, 228, 214));
    cv.rect(mug_x + 9, 46, 2, 4, Rgb(218, 206, 190));
    cv.rect(mug_x + 1, 45, 7, 1, Rgb(126, 84, 52));
    cv.rect(mug_x + 2, 48, 5, 2, p.accent);
    let steam_spd = if p.pulse_age >= 0.0 && p.pulse_age < 1.0 { 2.8 } else { 1.8 };
    for s in 0..3 {
        let phase = (p.time_sec * steam_spd + s as f32 * 0.85) % 2.4;
        let sy = 42 - (phase * 5.2) as i32;
        let sx = mug_x + 2 + s * 2 + ((phase * 3.5).sin() * 1.4) as i32;
        let sa = (1.0 - phase / 2.4) * 0.68;
        cv.blend(sx, sy, Rgb(246, 242, 236), sa);
        cv.blend(sx, sy - 1, Rgb(246, 242, 236), sa * 0.6);
    }

    // Potted desk succulent
    cv.rect(18, 46, 9, 6, Rgb(186, 108, 72));
    cv.rect(17, 45, 11, 2, Rgb(206, 128, 88));
    cv.rect(20, 41, 5, 4, Rgb(86, 168, 104));
    cv.rect(21, 39, 3, 2, Rgb(118, 204, 132));
}

/// 1: SCHEDULE — Wall Planner & Clock Shelf (LED bars reflect your real class count!)
fn draw_schedule_wall_planner(cv: &mut Canvas, p: SceneParams) {
    draw_wood_desk(cv, p, 54);

    // Floating wooden wall shelf + swaying pothos
    cv.rect(14, 34, 62, 3, Rgb(134, 92, 58));
    cv.rect(16, 37, 58, 1, Rgb(76, 50, 32));
    let sway = (p.time_sec * 1.5).sin().round() as i32;
    cv.rect(20, 26, 9, 8, Rgb(224, 214, 198));
    cv.rect(22, 22, 6, 4, Rgb(82, 166, 104));
    for dy in 0..14 {
        let vx = 21 + ((dy * sway) / 10);
        cv.rect(vx, 34 + dy, 2, 2, if dy % 2 == 0 { Rgb(82, 166, 104) } else { Rgb(114, 198, 132) });
    }
    cv.rect(38, 24, 5, 10, Rgb(188, 72, 82));
    cv.rect(44, 26, 5, 8, p.accent);
    cv.rect(50, 23, 6, 11, Rgb(76, 132, 186));

    // Wall Flip Calendar lighting up cells matching total weekly classes (`item_count`)!
    let cal_x = 86;
    cv.rect(cal_x, 11, 36, 35, Rgb(244, 238, 226));
    cv.rect(cal_x, 11, 36, 9, p.accent);
    cv.rect(cal_x + 7, 9, 3, 5, Rgb(76, 70, 86));
    cv.rect(cal_x + 26, 9, 3, 5, Rgb(76, 70, 86));
    let lit_days = p.item_count.clamp(1, 12) as i32;
    for row in 0..3 {
        for col in 0..4 {
            let idx = row * 4 + col;
            let cx = cal_x + 4 + col * 8;
            let cy = 23 + row * 7;
            let c = if idx < lit_days { p.accent } else { Rgb(202, 192, 178) };
            cv.rect(cx, cy, 5, 4, c);
        }
    }

    // LED Timetable Board drawing exact bars for today's classes (`accent_count`, min 1 max 5)!
    let bd_x = 132;
    cv.rect(bd_x, 11, 78, 35, Rgb(28, 24, 38));
    cv.outline(bd_x, 11, 78, 35, Rgb(78, 70, 96));
    let bar_colors = [p.accent, Rgb(106, 212, 152), Rgb(114, 178, 242), Rgb(238, 126, 136), Rgb(186, 148, 242)];
    let today_cls = p.accent_count.clamp(0, 5) as i32;
    if today_cls == 0 {
        cv.rect(bd_x + 18, 26, 42, 4, Rgb(106, 212, 152));
    } else {
        for i in 0..today_cls {
            let by = 15 + i * 6;
            let w = 26 + ((i * 11) % 30);
            cv.rect(bd_x + 6, by, 8, 4, Rgb(112, 106, 128));
            cv.rect(bd_x + 17, by, w, 4, bar_colors[i as usize % bar_colors.len()]);
        }
    }
    let now_y = 14 + ((p.time_sec * 2.5).sin() * 11.0 + 13.0) as i32;
    cv.rect_blend(bd_x + 2, now_y, 74, 1, p.accent.mix(Rgb(255, 255, 255), 0.5), 0.78);

    // Live clock pill sitting on desk below
    let blink = ((p.time_sec * 2.0) as i32 % 2) == 0;
    cv.rect(148, 47, 24, 9, Rgb(30, 26, 38));
    cv.draw_clock_hhmm(151, 49, p.hour, p.minute, blink, p.accent);
}

/// 2: GRADES — Honor Shelf & Report Monitor (Plots YOUR real GPA trend + subject books + trophy tier!)
fn draw_grades_honor_shelf(cv: &mut Canvas, p: SceneParams) {
    draw_wood_desk(cv, p, 52);

    // Stacked textbooks on the left: height grows with your active subject count (`item_count`, 1..6)!
    let book_cnt = p.item_count.clamp(1, 6) as i32;
    let book_colors = [
        Rgb(62, 112, 168),
        Rgb(168, 66, 78),
        p.accent.mix(Rgb(120, 90, 40), 0.2),
        Rgb(78, 154, 104),
        Rgb(138, 96, 178),
        Rgb(192, 116, 62),
    ];
    for i in 0..book_cnt {
        let bw = (34 - i * 2).max(18);
        let bx = 14 + i;
        let by = 46 - i * 5;
        cv.rect(bx, by, bw, 5, book_colors[i as usize % book_colors.len()]);
        cv.rect(bx + 2, by + 2, bw - 4, 1, Rgb(244, 236, 222));
    }

    // Retro Monitor plotting YOUR ACTUAL 4 packed GPA points (`trend_packed`)!
    let mx = 64;
    let my = 11;
    cv.rect(mx, my, 86, 37, Rgb(34, 30, 44));
    cv.outline(mx, my, 86, 37, Rgb(86, 78, 102));
    cv.rect(mx + 3, my + 3, 80, 31, Rgb(16, 14, 26));
    cv.rect(mx + 34, 48, 18, 4, Rgb(66, 60, 78));

    for gy in [my + 9, my + 18, my + 27] {
        for gx in (mx + 6..mx + 80).step_by(4) {
            cv.blend(gx, gy, Rgb(140, 134, 164), 0.34);
        }
    }

    // Unpack 4 bytes (0..100, higher = better GPA closer to 1.00)
    let raw_pts = [
        ((p.trend_packed >> 24) & 0xFF).clamp(10, 95) as i32,
        ((p.trend_packed >> 16) & 0xFF).clamp(10, 95) as i32,
        ((p.trend_packed >> 8) & 0xFF).clamp(10, 95) as i32,
        (p.trend_packed & 0xFF).clamp(10, 95) as i32,
    ];
    let xs = [12, 31, 50, 69];
    let ys: [i32; 4] = [
        30 - (raw_pts[0] * 22) / 100,
        30 - (raw_pts[1] * 22) / 100,
        30 - (raw_pts[2] * 22) / 100,
        30 - (raw_pts[3] * 22) / 100,
    ];
    let draw_prog = ((p.time_sec * 0.5) % 1.8).min(1.0);
    let max_x = 12.0 + draw_prog * 58.0;
    for seg in 0..3 {
        let (x0, y0) = (xs[seg], ys[seg]);
        let (x1, y1) = (xs[seg + 1], ys[seg + 1]);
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
    for i in 0..4 {
        if xs[i] as f32 <= max_x + 1.0 {
            let c = if i == 3 { Rgb(108, 224, 156) } else { p.accent };
            cv.rect(mx + xs[i] - 1, my + ys[i] - 1, 3, 3, c);
        }
    }
    cv.glow_circle(mx + xs[3], my + ys[3], 8, p.accent, 0.28);

    // Honor Trophy tier colored by your live standing (`accent_count`: 3=Gold Pres, 2=Silver/Gold Dean, 1=Bronze)
    let tx = 172;
    let (cup, cup_hi, cup_dk) = match p.accent_count {
        3 => (Rgb(248, 202, 74), Rgb(255, 244, 176), Rgb(172, 122, 32)),
        2 => (Rgb(234, 186, 86), Rgb(255, 236, 174), Rgb(154, 114, 44)),
        _ => (Rgb(186, 198, 214), Rgb(232, 240, 248), Rgb(118, 128, 144)),
    };
    cv.rect(tx + 3, 47, 16, 5, Rgb(76, 52, 36));
    cv.rect(tx + 6, 49, 10, 2, cup);
    cv.rect(tx + 9, 41, 4, 6, cup_dk);
    cv.rect(tx + 5, 27, 12, 14, cup);
    cv.rect(tx + 7, 28, 3, 10, cup_hi);
    cv.rect(tx + 2, 29, 3, 7, cup_dk);
    cv.rect(tx + 17, 29, 3, 7, cup_dk);
    for s in 0..3 {
        let phase = (p.time_sec * 2.5 + s as f32 * 2.1).sin();
        if phase > 0.2 {
            let (sx, sy) = [(tx + 2, 23), (tx + 20, 25), (tx + 11, 20)][s];
            cv.set(sx, sy, cup_hi);
            cv.blend(sx - 1, sy, cup, 0.7);
            cv.blend(sx + 1, sy, cup, 0.7);
            cv.blend(sx, sy - 1, cup, 0.7);
            cv.blend(sx, sy + 1, cup, 0.7);
        }
    }
}

/// 3: TASKS — Corkboard Workbench (Pins 1 card per real open task + live timer!)
fn draw_tasks_corkboard(cv: &mut Canvas, p: SceneParams) {
    draw_wood_desk(cv, p, 54);

    let bx = 18;
    let by = 8;
    let bw = 128;
    let bh = 38;
    cv.rect(bx - 3, by - 3, bw + 6, bh + 6, Rgb(124, 82, 48));
    cv.rect(bx, by, bw, bh, Rgb(166, 118, 76));
    for i in 0..48 {
        cv.blend(bx + ((i * 37) % bw), by + ((i * 19) % bh), Rgb(118, 78, 44), 0.35);
    }

    // Pin 1 real sticky card per open task (`item_count`, up to 8)!
    let card_slots = [
        (bx + 6,  by + 5,  26, 13),
        (bx + 37, by + 5,  26, 13),
        (bx + 68, by + 5,  26, 13),
        (bx + 98, by + 5,  24, 13),
        (bx + 10, by + 22, 26, 13),
        (bx + 41, by + 22, 26, 13),
        (bx + 72, by + 22, 26, 13),
        (bx + 101,by + 22, 22, 13),
    ];
    let n_cards = p.item_count.min(8) as usize;
    if n_cards == 0 {
        // All-clear green badge pinned in center
        cv.rect(bx + 44, by + 13, 40, 14, Rgb(218, 246, 226));
        cv.rect(bx + 62, by + 11, 4, 3, Rgb(62, 186, 110));
        cv.rect(bx + 54, by + 19, 20, 2, Rgb(42, 152, 88));
    } else {
        for i in 0..n_cards {
            let (cx, cy, cw, ch) = card_slots[i];
            let is_urgent = (i as u32) < p.accent_count;
            let bg = if is_urgent {
                Rgb(252, 226, 228)
            } else if i % 2 == 0 {
                Rgb(252, 240, 192)
            } else {
                Rgb(234, 244, 252)
            };
            let pin = if is_urgent { Rgb(232, 74, 86) } else { p.accent };
            cv.rect(cx + 1, cy + 1, cw, ch, Rgb(92, 62, 38));
            cv.rect(cx, cy, cw, ch, bg);
            cv.rect(cx + cw / 2 - 1, cy - 1, 3, 3, pin);
            cv.rect(cx + 3, cy + 5, cw - 7, 1, Rgb(120, 114, 110));
            cv.rect(cx + 3, cy + 8, (cw - 10).max(4), 1, Rgb(150, 144, 138));
        }
    }

    // Pomodoro Focus Timer Cube (shows live focus minutes from `metric_pct`, e.g., 25 or live remaining)
    let px = 158;
    let disp_mins = p.metric_pct.min(99);
    cv.rect(px, 37, 26, 17, Rgb(34, 30, 46));
    cv.outline(px, 37, 26, 17, p.accent);
    let blink = ((p.time_sec * 2.0) as i32 % 2) == 0;
    cv.draw_digit_3x5(px + 3, 43, (disp_mins / 10) as u8, p.accent);
    cv.draw_digit_3x5(px + 7, 43, (disp_mins % 10) as u8, p.accent);
    if blink {
        cv.set(px + 11, 44, p.accent);
        cv.set(px + 11, 46, p.accent);
    }
    cv.draw_digit_3x5(px + 13, 43, 0, p.accent);
    cv.draw_digit_3x5(px + 17, 43, 0, p.accent);
    cv.glow_circle(px + 13, 46, 10, p.accent, 0.22);

    // Rubber DONE Stamp
    let sx = 194;
    let bounce = if (p.pulse_age >= 0.0 && p.pulse_age < 0.35) || ((p.time_sec * 1.4) as i32 % 5) == 0 { -1 } else { 0 };
    cv.rect(sx + 3, 42 + bounce, 6, 5, Rgb(164, 98, 56));
    cv.rect(sx, 47 + bounce, 12, 4, Rgb(196, 62, 72));
    cv.rect(sx, 51, 12, 3, Rgb(44, 38, 50));
}

/// 4: FINANCE — Ledger & Shimmering Glass Coin Vault (Jar fills to real Savings Rate %, Monitor reflects holdings!)
fn draw_finance_ledger_vault(cv: &mut Canvas, p: SceneParams) {
    draw_wood_desk(cv, p, 52);

    // Open Budget Ledger with ruled ink lines reflecting recent transactions
    let lx = 16;
    cv.rect(lx, 32, 54, 20, Rgb(118, 66, 44));
    cv.rect(lx + 2, 33, 24, 17, Rgb(246, 240, 226));
    cv.rect(lx + 28, 33, 24, 17, Rgb(242, 235, 220));
    let ledger_rows = p.item_count.clamp(1, 5) as i32;
    for r in 0..ledger_rows {
        let ry = 35 + r * 3;
        cv.rect(lx + 4, ry, 18, 1, Rgb(168, 162, 152));
        cv.rect(lx + 30, ry, 14, 1, Rgb(92, 178, 122));
    }

    // Mini Portfolio Monitor reflecting live holdings & P/L polarity (`accent_count` = 1 if positive P/L)
    let mx = 84;
    cv.rect(mx, 15, 60, 33, Rgb(30, 28, 42));
    cv.outline(mx, 15, 60, 33, Rgb(78, 74, 98));
    cv.rect(mx + 2, 17, 56, 29, Rgb(16, 16, 28));
    cv.rect(mx + 23, 48, 14, 4, Rgb(62, 58, 76));

    let raw_bars = [
        ((p.trend_packed >> 24) & 0xFF).clamp(15, 95) as i32,
        ((p.trend_packed >> 16) & 0xFF).clamp(15, 95) as i32,
        ((p.trend_packed >> 8) & 0xFF).clamp(15, 95) as i32,
        (p.trend_packed & 0xFF).clamp(15, 95) as i32,
    ];
    let pos_pnl = p.accent_count > 0;
    for i in 0..4 {
        let pulse = ((p.time_sec * 2.0 + i as f32 * 0.8).sin() * 1.2) as i32;
        let bh = ((raw_bars[i] * 22) / 100 + pulse).clamp(4, 24);
        let bc = if i == 3 {
            if pos_pnl { Rgb(104, 216, 148) } else { Rgb(238, 107, 114) }
        } else {
            p.accent
        };
        cv.rect(mx + 8 + i as i32 * 12, 44 - bh, 8, bh, bc);
    }

    // Clear Glass Savings Coin Jar — fills dynamically to YOUR real Savings Rate %!
    let jx = 158;
    let jy = 19;
    let jw = 24;
    let jh = 33;
    cv.rect(jx + 3, jy - 3, jw - 6, 4, Rgb(158, 114, 72));
    cv.rect_blend(jx, jy, jw, jh, Rgb(210, 232, 246), 0.18);
    cv.outline(jx, jy, jw, jh, Rgb(178, 206, 224));

    let fill_pct = p.metric_pct.clamp(8, 96) as i32;
    let coin_h = ((jh - 4) * fill_pct) / 100;
    let gold = Rgb(242, 192, 68);
    let gold_hi = Rgb(255, 242, 172);
    let gold_dk = Rgb(184, 132, 34);
    for cy in (jy + jh - 1 - coin_h)..(jy + jh - 1) {
        cv.rect(jx + 2, cy, jw - 4, 1, if cy % 2 == 0 { gold } else { gold_dk });
    }
    // Animated coin dropping into jar when clicked!
    if p.pulse_age >= 0.0 && p.pulse_age < 0.6 {
        let drop_y = jy - 4 + ((p.pulse_age / 0.6) * ((jh - coin_h) as f32)) as i32;
        cv.rect(jx + 10, drop_y, 4, 4, gold_hi);
    }
    let glint_y = jy + jh - 2 - (((p.time_sec * 10.0) as i32) % coin_h.max(2));
    cv.rect(jx + 5, glint_y, 6, 1, gold_hi);
    cv.glow_circle(jx + jw / 2, jy + jh - coin_h / 2, 12, gold, 0.22);

    // Brass Calculator
    cv.rect(194, 38, 16, 14, Rgb(56, 52, 68));
    cv.rect(196, 40, 12, 4, Rgb(134, 192, 152));
    for r in 0..2 {
        for c in 0..3 {
            cv.rect(196 + c * 4, 46 + r * 3, 2, 2, Rgb(206, 198, 186));
        }
    }
}

/// 5: NOTES — Open Notebook & Reading Nook (1 book spine per real saved Note!)
fn draw_notes_reading_nook(cv: &mut Canvas, p: SceneParams) {
    draw_wood_desk(cv, p, 52);

    let spine_palette = [
        Rgb(78, 134, 176),
        Rgb(178, 76, 86),
        Rgb(92, 158, 114),
        p.accent,
        Rgb(146, 102, 184),
        Rgb(210, 122, 66),
    ];
    let n_books = p.item_count.clamp(1, 6) as i32;
    for i in 0..n_books {
        let bx = 12 + i * 9;
        let bh = 26 + ((i * 5) % 9);
        let by = 52 - bh;
        cv.rect(bx, by, 8, bh, spine_palette[i as usize % spine_palette.len()]);
        cv.rect(bx + 1, by + 4, 6, 2, Rgb(244, 236, 222));
    }

    // Overhead reading lamp
    let lamp_x = 116;
    let breath = 0.88 + 0.12 * (p.time_sec * 1.4).sin();
    let glow_c = p.accent.mix(Rgb(255, 236, 178), 0.5);
    cv.rect(lamp_x - 1, 0, 2, 12, Rgb(86, 78, 96));
    cv.rect(lamp_x - 9, 11, 18, 5, Rgb(52, 44, 62));
    cv.rect(lamp_x - 7, 16, 14, 1, if p.lamp_on { Rgb(255, 246, 208) } else { Rgb(112, 106, 122) });
    if p.lamp_on {
        for dy in 0..34 {
            let spread = 14 + dy * 2;
            cv.rect_blend(lamp_x - spread / 2, 17 + dy, spread, 1, glow_c, (0.20 * (1.0 - dy as f32 / 38.0)) * breath);
        }
    }

    // Open Notebook
    let nx = 80;
    cv.rect(nx, 36, 72, 16, Rgb(68, 48, 38));
    cv.rect(nx + 2, 37, 33, 13, Rgb(248, 242, 230));
    cv.rect(nx + 37, 37, 33, 13, Rgb(242, 235, 222));
    cv.rect(nx + 35, 37, 2, 16, p.accent);
    for r in 0..4 {
        cv.rect(nx + 5, 40 + r * 3, 24 - (r % 2) * 5, 1, Rgb(148, 138, 128));
        cv.rect(nx + 40, 40 + r * 3, 22 - ((r + 1) % 2) * 6, 1, Rgb(148, 138, 128));
    }
    let shim = nx + 4 + ((p.time_sec * 16.0) as i32 % 60);
    cv.rect_blend(shim, 38, 4, 11, Rgb(255, 255, 255), 0.25);

    // Fountain pen & warm teacup
    cv.rect(164, 49, 20, 2, Rgb(44, 42, 58));
    cv.rect(184, 49, 4, 2, Rgb(232, 192, 92));
    cv.rect(196, 45, 10, 7, Rgb(218, 234, 222));
    cv.rect(206, 47, 2, 3, Rgb(192, 212, 198));
    let sp = (p.time_sec * 1.5) % 2.0;
    cv.blend(200, 43 - (sp * 4.0) as i32, Rgb(248, 248, 244), (1.0 - sp / 2.0) * 0.65);
}

/// 6: DESK STUDIO — Wide Time-of-Day Window & Swatch Bench
fn draw_themes_room_window(cv: &mut Canvas, p: SceneParams) {
    draw_tod_window(cv, 76, 6, 72, 36, p);
    draw_wood_desk(cv, p, 52);

    let swatches = [
        p.ground,
        p.surface,
        p.accent,
        p.accent.mix(Rgb(106, 214, 148), 0.5),
        p.accent.mix(Rgb(242, 116, 136), 0.5),
    ];
    for (i, &sc) in swatches.iter().enumerate() {
        let sx = 16 + i as i32 * 11;
        let bob = ((p.time_sec * 2.0 + i as f32 * 0.8).sin() * 1.2) as i32;
        cv.rect(sx, 36 + bob, 9, 14, Rgb(246, 242, 234));
        cv.rect(sx + 1, 37 + bob, 7, 9, sc);
    }

    // Glowing orb dimmer lamp
    let gx = 178;
    let breath = 0.85 + 0.15 * (p.time_sec * 1.8).sin();
    cv.rect(gx - 5, 48, 12, 4, Rgb(76, 66, 86));
    if p.lamp_on {
        cv.glow_circle(gx + 1, 38, 16, p.accent, 0.38 * breath);
        cv.rect(gx - 4, 34, 10, 10, p.accent.mix(Rgb(255, 248, 228), 0.45));
        cv.rect(gx - 2, 36, 6, 6, Rgb(255, 250, 236));
    } else {
        cv.rect(gx - 4, 34, 10, 10, Rgb(86, 80, 98));
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn renders_all_seven_distinct_desk_scenes_and_time_phases() {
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
                    time_phase: scene_id % 4,
                    lamp_on: true,
                    accent: Rgb(236, 180, 74),
                    ground: Rgb(13, 9, 20),
                    surface: Rgb(24, 17, 34),
                    metric_pct: 64,
                    item_count: 4,
                    accent_count: 2,
                    trend_packed: 0x3C4B5A64,
                    pulse_x: 100,
                    pulse_y: 30,
                    pulse_age: 0.2,
                },
                &mut buf,
            );
            assert_eq!(buf[3], 255);
            let hash: u64 = buf.iter().enumerate().fold(0u64, |acc, (i, &b)| {
                acc.wrapping_add((b as u64).wrapping_mul((i as u64 + 31) & 0xFF))
            });
            assert_ne!(hash, 0);
            assert_ne!(hash, prev_hash);
            prev_hash = hash;
        }
    }
}
