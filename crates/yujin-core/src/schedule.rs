//! Schedule intelligence engine: live "Up Next" / "In Session" countdowns,
//! free-gap bands between classes, 7x4 four-week pixel deadline heatmap,
//! PUPSIS COR/schedule parser, and `.ics` calendar export with VALARM reminders.

use crate::json::JsonValue;

pub const WEEKDAYS: [&str; 7] = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

#[derive(Debug, Clone)]
pub struct ClassSlot {
    pub id: String,
    pub code: String,
    pub title: String,
    pub day: String,
    pub start: String,
    pub end: String,
    pub mode: String, // F2F | Online | Async | Vacant | TBA
    pub room: String,
    pub prof: String,
    pub color: String,
    pub note: String,
    pub moved_from: String,
    pub cancelled: bool,
}

pub fn parse_hhmm(s: &str) -> Option<i32> {
    let parts: Vec<&str> = s.trim().split(':').collect();
    if parts.len() != 2 {
        return None;
    }
    let h: i32 = parts[0].parse().ok()?;
    let m: i32 = parts[1].parse().ok()?;
    if !(0..=23).contains(&h) || !(0..=59).contains(&m) {
        return None;
    }
    Some(h * 60 + m)
}

pub fn format_time_12h(mins: i32) -> (String, String) {
    let clamped = mins.rem_euclid(1440);
    let h24 = clamped / 60;
    let m = clamped % 60;
    let suffix = if h24 >= 12 { "PM" } else { "AM" };
    let h12 = match h24 % 12 {
        0 => 12,
        x => x,
    };
    let time = if m == 0 {
        format!("{h12}")
    } else {
        format!("{h12}:{m:02}")
    };
    (time, suffix.to_string())
}

pub fn format_duration(mins: i32) -> String {
    let m = mins.max(0);
    let h = m / 60;
    let r = m % 60;
    if h > 0 && r > 0 {
        format!("{h}h {r}m")
    } else if h > 0 {
        format!("{h}h")
    } else {
        format!("{r}m")
    }
}

pub fn weekday_index(day: &str) -> Option<usize> {
    WEEKDAYS
        .iter()
        .position(|d| d.eq_ignore_ascii_case(day.trim()))
}

pub fn extract_schedule(root: &JsonValue) -> Vec<ClassSlot> {
    let acad = root.get("academics").unwrap_or(root);
    let mut out = Vec::new();
    if let Some(arr) = acad.get("schedule").and_then(|v| v.as_array()) {
        for item in arr {
            let cancelled = item.bool_or("cancelledToday", false)
                || item.str_or("mode", "").eq_ignore_ascii_case("vacant");
            out.push(ClassSlot {
                id: item.str_or("id", ""),
                code: item.str_or("code", ""),
                title: item.str_or("title", ""),
                day: item.str_or("day", "TBA"),
                start: item.str_or("start", ""),
                end: item.str_or("end", ""),
                mode: if cancelled {
                    "Vacant".to_string()
                } else {
                    item.str_or("mode", "F2F")
                },
                room: item.str_or("room", ""),
                prof: item.str_or("prof", ""),
                color: item.str_or("color", ""),
                note: item.str_or("note", ""),
                moved_from: item.str_or("movedFrom", ""),
                cancelled,
            });
        }
    }
    out
}

/// Computes live "Up Next" / "In Session" hero, today's timeline with free-gap bands,
/// tomorrow's first class, and a 7x4 pixel deadline heatmap!
pub fn compute_schedule_report(
    root: &JsonValue,
    today_iso: &str,
    today_wd_idx: usize, // 0 = Mon .. 6 = Sun
    now_mins: i32,
) -> JsonValue {
    let classes = extract_schedule(root);
    let today_name = WEEKDAYS[today_wd_idx % 7];

    let mut today_slots: Vec<(i32, i32, &ClassSlot)> = classes
        .iter()
        .filter(|c| c.day.eq_ignore_ascii_case(today_name))
        .filter_map(|c| {
            let st = parse_hhmm(&c.start)?;
            let en = parse_hhmm(&c.end).unwrap_or(st + 90);
            Some((st, en, c))
        })
        .collect();
    today_slots.sort_by_key(|(st, _, _)| *st);

    // Determine Up Next / In Session
    let mut hero_status = "none";
    let mut hero_slot: Option<(i32, i32, &ClassSlot, String)> = None;
    let mut progress_pct = 0.0_f64;
    let mut countdown_mins = 0_i32;

    for &(st, en, slot) in &today_slots {
        if slot.cancelled {
            continue;
        }
        if now_mins >= st && now_mins < en {
            hero_status = "in_session";
            countdown_mins = en - now_mins;
            let dur = (en - st).max(1) as f64;
            progress_pct = (((now_mins - st) as f64 / dur) * 100.0).clamp(0.0, 100.0);
            hero_slot = Some((st, en, slot, today_name.to_uppercase()));
            break;
        } else if st > now_mins {
            hero_status = "up_next";
            countdown_mins = st - now_mins;
            hero_slot = Some((st, en, slot, today_name.to_uppercase()));
            break;
        }
    }

    // If nothing left today, search the next 7 days for the next upcoming class
    let mut tomorrow_first: Option<JsonValue> = None;
    for offset in 1..=7 {
        let d_name = WEEKDAYS[(today_wd_idx + offset) % 7];
        let mut day_slots: Vec<(i32, i32, &ClassSlot)> = classes
            .iter()
            .filter(|c| !c.cancelled && c.day.eq_ignore_ascii_case(d_name))
            .filter_map(|c| {
                let st = parse_hhmm(&c.start)?;
                let en = parse_hhmm(&c.end).unwrap_or(st + 90);
                Some((st, en, c))
            })
            .collect();
        day_slots.sort_by_key(|(st, _, _)| *st);
        if let Some(&(st, en, slot)) = day_slots.first() {
            if offset == 1 {
                let (t_str, suf) = format_time_12h(st);
                tomorrow_first = Some(JsonValue::obj(vec![
                    ("code", JsonValue::s(&slot.code)),
                    ("title", JsonValue::s(&slot.title)),
                    ("timeLabel", JsonValue::s(format!("{t_str}{suf}"))),
                    ("room", JsonValue::s(&slot.room)),
                ]));
            }
            if hero_slot.is_none() {
                hero_status = "upcoming_day";
                countdown_mins = (offset as i32 * 1440) + st - now_mins;
                hero_slot = Some((st, en, slot, d_name.to_uppercase()));
            }
            if tomorrow_first.is_some() && hero_slot.is_some() {
                break;
            }
        }
    }

    // Build timeline with free-gap bands (30m+ between consecutive active classes)
    let mut timeline = Vec::new();
    let mut prev_end: Option<i32> = None;
    for &(st, en, slot) in &today_slots {
        if let Some(pe) = prev_end {
            let gap = st - pe;
            if gap >= 30 {
                let in_gap = now_mins >= pe && now_mins < st;
                let label = if in_gap {
                    format!("Now · free for {}", format_duration(st - now_mins))
                } else {
                    format!("{} free", format_duration(gap))
                };
                timeline.push(JsonValue::obj(vec![
                    ("kind", JsonValue::s("gap")),
                    ("mins", JsonValue::i(gap as i64)),
                    ("inNow", JsonValue::b(in_gap)),
                    ("label", JsonValue::s(label)),
                ]));
            }
        }
        let state = if slot.cancelled {
            "vacant"
        } else if now_mins >= st && now_mins < en {
            "now"
        } else if now_mins >= en {
            "done"
        } else {
            "upcoming"
        };
        let (st_t, st_s) = format_time_12h(st);
        let (en_t, en_s) = format_time_12h(en);
        timeline.push(JsonValue::obj(vec![
            ("kind", JsonValue::s("class")),
            ("id", JsonValue::s(&slot.id)),
            ("code", JsonValue::s(&slot.code)),
            ("title", JsonValue::s(&slot.title)),
            ("start", JsonValue::s(&slot.start)),
            ("end", JsonValue::s(&slot.end)),
            ("startMins", JsonValue::i(st as i64)),
            ("endMins", JsonValue::i(en as i64)),
            ("startLabel", JsonValue::s(format!("{st_t}{st_s}"))),
            ("endLabel", JsonValue::s(format!("{en_t}{en_s}"))),
            ("mode", JsonValue::s(&slot.mode)),
            ("room", JsonValue::s(&slot.room)),
            ("prof", JsonValue::s(&slot.prof)),
            ("color", JsonValue::s(&slot.color)),
            ("note", JsonValue::s(&slot.note)),
            ("state", JsonValue::s(state)),
            ("leftLabel", JsonValue::s(if state == "now" { format!("{} left", format_duration(en - now_mins)) } else { String::new() })),
        ]));
        if !slot.cancelled {
            prev_end = Some(en.max(prev_end.unwrap_or(en)));
        }
    }

    // Build 7x4 (28-day) pixel heatmap of deadlines starting from Monday of current week
    let heatmap = build_four_week_heatmap(root, today_iso, today_wd_idx);

    let hero_json = match hero_slot {
        Some((st, en, slot, day_tag)) => {
            let (st_t, st_s) = format_time_12h(st);
            let (en_t, en_s) = format_time_12h(en);
            JsonValue::obj(vec![
                ("status", JsonValue::s(hero_status)),
                ("id", JsonValue::s(&slot.id)),
                ("code", JsonValue::s(&slot.code)),
                ("title", JsonValue::s(&slot.title)),
                ("timeRange", JsonValue::s(format!("{st_t}{st_s}–{en_t}{en_s}"))),
                ("heroNum", JsonValue::s(format!("{st_t}{st_s}"))),
                ("dayTag", JsonValue::s(day_tag)),
                ("room", JsonValue::s(&slot.room)),
                ("prof", JsonValue::s(&slot.prof)),
                ("mode", JsonValue::s(&slot.mode)),
                ("countdownMins", JsonValue::i(countdown_mins as i64)),
                ("countdownLabel", JsonValue::s(format_duration(countdown_mins))),
                ("progressPct", JsonValue::n(progress_pct.round())),
            ])
        }
        None => JsonValue::obj(vec![
            ("status", JsonValue::s("none")),
            ("heroNum", JsonValue::s("--")),
            ("countdownLabel", JsonValue::s("Free desk")),
        ]),
    };

    JsonValue::obj(vec![
        ("todayName", JsonValue::s(today_name)),
        ("nowMins", JsonValue::i(now_mins as i64)),
        ("hero", hero_json),
        ("tomorrowFirst", tomorrow_first.unwrap_or(JsonValue::Null)),
        ("timeline", JsonValue::Array(timeline)),
        ("heatmap", heatmap),
        ("totalWeeklyClasses", JsonValue::i(classes.iter().filter(|c| !c.cancelled && c.day != "TBA").count() as i64)),
        ("tbaCount", JsonValue::i(classes.iter().filter(|c| c.day == "TBA").count() as i64)),
    ])
}

/// Simple civil date helpers (Howard Hinnant algorithm — zero deps!)
pub fn parse_iso_date(iso: &str) -> Option<i64> {
    let parts: Vec<&str> = iso.trim().split('-').collect();
    if parts.len() != 3 {
        return None;
    }
    let y: i64 = parts[0].parse().ok()?;
    let m: i64 = parts[1].parse().ok()?;
    let d: i64 = parts[2].parse().ok()?;
    if !(1..=12).contains(&m) || !(1..=31).contains(&d) {
        return None;
    }
    Some(days_from_civil(y, m, d))
}

pub fn format_iso_date(days: i64) -> String {
    let (y, m, d) = civil_from_days(days);
    format!("{y:04}-{m:02}-{d:02}")
}

pub fn days_from_civil(y: i64, m: i64, d: i64) -> i64 {
    let y = y - if m <= 2 { 1 } else { 0 };
    let era = if y >= 0 { y } else { y - 399 } / 400;
    let yoe = y - era * 400;
    let doy = (153 * (m + if m > 2 { -3 } else { 9 }) + 2) / 5 + d - 1;
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    era * 146097 + doe - 719468
}

pub fn civil_from_days(z: i64) -> (i64, i64, i64) {
    let z = z + 719468;
    let era = if z >= 0 { z } else { z - 146096 } / 146097;
    let doe = z - era * 146097;
    let yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365;
    let y = yoe + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = mp + if mp < 10 { 3 } else { -9 };
    (y + if m <= 2 { 1 } else { 0 }, m, d)
}

pub fn build_four_week_heatmap(root: &JsonValue, today_iso: &str, today_wd_idx: usize) -> JsonValue {
    let today_days = parse_iso_date(today_iso).unwrap_or(20400);
    let monday_days = today_days - (today_wd_idx % 7) as i64;

    let mut counts: Vec<(i64, i32, bool)> = Vec::new(); // (day, count, has_overdue)
    let mut collect_date = |iso: &str, done: bool| {
        if done || iso.is_empty() {
            return;
        }
        if let Some(d) = parse_iso_date(iso) {
            let overdue = d < today_days;
            if let Some(entry) = counts.iter_mut().find(|(day, _, _)| *day == d) {
                entry.1 += 1;
                entry.2 |= overdue;
            } else {
                counts.push((d, 1, overdue));
            }
        }
    };

    if let Some(acad) = root.get("academics") {
        if let Some(tasks) = acad.get("tasks").and_then(|v| v.as_array()) {
            for t in tasks {
                collect_date(&t.str_or("dueDate", ""), t.bool_or("done", false));
            }
        }
        if let Some(apps) = acad.get("applications").and_then(|v| v.as_array()) {
            for a in apps {
                let st = a.str_or("status", "");
                let done = matches!(st.as_str(), "Accepted" | "Rejected" | "Applied");
                collect_date(&a.str_or("deadline", ""), done);
            }
        }
    }

    let mut cells = Vec::with_capacity(28);
    for i in 0..28_i64 {
        let day = monday_days + i;
        let iso = format_iso_date(day);
        let (cnt, overdue) = counts
            .iter()
            .find(|(d, _, _)| *d == day)
            .map(|(_, c, o)| (*c, *o))
            .unwrap_or((0, false));
        cells.push(JsonValue::obj(vec![
            ("iso", JsonValue::s(iso)),
            ("isToday", JsonValue::b(day == today_days)),
            ("isThisWeek", JsonValue::b(i < 7)),
            ("count", JsonValue::i(cnt as i64)),
            ("overdue", JsonValue::b(overdue)),
        ]));
    }
    JsonValue::Array(cells)
}

/// Parses pasted PUPSIS Class Schedule / COR text into structured ClassSlot JSON items.
pub fn parse_pupsis_schedule(raw: &str) -> JsonValue {
    let mut out = Vec::new();
    for line in raw.lines().map(|l| l.trim()).filter(|l| !l.is_empty()) {
        let low = line.to_lowercase();
        if low.starts_with("subject code") || low.starts_with("section") || low.starts_with("schedule") {
            continue;
        }
        let cols: Vec<&str> = if line.contains('\t') {
            line.split('\t').map(|c| c.trim()).filter(|c| !c.is_empty()).collect()
        } else if line.contains('|') {
            line.split('|').map(|c| c.trim()).filter(|c| !c.is_empty()).collect()
        } else {
            vec![line]
        };

        let code = cols.first().copied().unwrap_or("CLASS").to_uppercase();
        let title = cols.get(1).copied().unwrap_or(&code).to_string();
        let full = line.to_uppercase();

        let days = extract_days_from_line(&full);
        let (start, end) = extract_time_range(&full);
        let mode = if full.contains("ONLINE") || full.contains("TEAMS") || full.contains("ZOOM") {
            "Online"
        } else if full.contains("ASYNC") || full.contains("LMS") {
            "Async"
        } else if start.is_empty() {
            "TBA"
        } else {
            "F2F"
        };

        let room = cols
            .iter()
            .rev()
            .find(|c| {
                let u = c.to_uppercase();
                u.contains("ROOM") || u.contains("LAB") || u.starts_with('S') || u.starts_with('E') || u.contains("TEAMS")
            })
            .copied()
            .unwrap_or("TBA");

        let target_days = if days.is_empty() {
            vec!["TBA".to_string()]
        } else {
            days
        };

        for d in target_days {
            out.push(JsonValue::obj(vec![
                ("code", JsonValue::s(code.chars().take(16).collect::<String>())),
                ("title", JsonValue::s(&title)),
                ("day", JsonValue::s(d)),
                ("start", JsonValue::s(&start)),
                ("end", JsonValue::s(&end)),
                ("mode", JsonValue::s(mode)),
                ("room", JsonValue::s(room)),
                ("prof", JsonValue::s("")),
                ("note", JsonValue::s("")),
            ]));
        }
    }
    JsonValue::Array(out)
}

fn extract_days_from_line(up: &str) -> Vec<String> {
    let mut out = Vec::new();
    for tok in up.split(|c: char| c.is_whitespace() || c == ',' || c == '/') {
        let t = tok.trim();
        match t {
            "MWF" => out.extend(["Mon", "Wed", "Fri"].into_iter().map(String::from)),
            "TTH" => out.extend(["Tue", "Thu"].into_iter().map(String::from)),
            "MTH" => out.extend(["Mon", "Thu"].into_iter().map(String::from)),
            "TF" => out.extend(["Tue", "Fri"].into_iter().map(String::from)),
            "MON" | "MONDAY" | "M" => out.push("Mon".into()),
            "TUE" | "TUES" | "TUESDAY" => out.push("Tue".into()),
            "WED" | "WEDNESDAY" | "W" => out.push("Wed".into()),
            "THU" | "THUR" | "THURSDAY" | "TH" => out.push("Thu".into()),
            "FRI" | "FRIDAY" | "F" => out.push("Fri".into()),
            "SAT" | "SATURDAY" => out.push("Sat".into()),
            "SUN" | "SUNDAY" => out.push("Sun".into()),
            _ => {}
        }
    }
    let mut dedup = Vec::new();
    for d in out {
        if !dedup.contains(&d) {
            dedup.push(d);
        }
    }
    dedup
}

fn extract_time_range(up: &str) -> (String, String) {
    // Look for pattern like "7:30AM-9:00AM" or "07:30 - 09:00"
    let cleaned = up.replace(" - ", "-").replace(" TO ", "-");
    for tok in cleaned.split_whitespace() {
        if tok.contains(':') && tok.contains('-') {
            let parts: Vec<&str> = tok.split('-').collect();
            if parts.len() == 2 {
                if let (Some(a), Some(b)) = (parse_flexible_time(parts[0]), parse_flexible_time(parts[1])) {
                    return (a, b);
                }
            }
        }
    }
    (String::new(), String::new())
}

fn parse_flexible_time(raw: &str) -> Option<String> {
    let t = raw.trim().to_uppercase();
    let is_pm = t.ends_with("PM");
    let is_am = t.ends_with("AM");
    let core = t.trim_end_matches("AM").trim_end_matches("PM").trim();
    let parts: Vec<&str> = core.split(':').collect();
    if parts.len() != 2 {
        return None;
    }
    let mut h: i32 = parts[0].parse().ok()?;
    let m: i32 = parts[1].parse().ok()?;
    if !(0..=23).contains(&h) || !(0..=59).contains(&m) {
        return None;
    }
    if is_pm && h < 12 {
        h += 12;
    } else if is_am && h == 12 {
        h = 0;
    }
    Some(format!("{h:02}:{m:02}"))
}

/// Generates a valid RFC-5545 `.ics` calendar file with weekly recurring classes,
/// deadline events, and built-in VALARM reminders!
pub fn export_ics(root: &JsonValue, today_iso: &str, lead_mins: i32) -> String {
    let classes = extract_schedule(root);
    let mut lines = vec![
        "BEGIN:VCALENDAR".to_string(),
        "VERSION:2.0".to_string(),
        "PRODID:-//YUJINs Desk//Rust Core 5.0//EN".to_string(),
        "CALSCALE:GREGORIAN".to_string(),
        "X-WR-CALNAME:YUJIN's Desk Schedule".to_string(),
    ];

    let today_days = parse_iso_date(today_iso).unwrap_or(20400);
    let (ty, tm, td) = civil_from_days(today_days);
    let stamp = format!("{ty:04}{tm:02}{td:02}T000000Z");

    for (idx, c) in classes.iter().enumerate() {
        if c.cancelled || c.day == "TBA" || c.start.is_empty() {
            continue;
        }
        let byday = match c.day.as_str() {
            "Mon" => "MO",
            "Tue" => "TU",
            "Wed" => "WE",
            "Thu" => "TH",
            "Fri" => "FR",
            "Sat" => "SA",
            "Sun" => "SU",
            _ => continue,
        };
        let st = c.start.replace(':', "");
        let en = if c.end.is_empty() { st.clone() } else { c.end.replace(':', "") };
        lines.push("BEGIN:VEVENT".into());
        lines.push(format!("UID:yd-cls-{idx}-{}@yujinsdesk", c.id));
        lines.push(format!("DTSTAMP:{stamp}"));
        lines.push(format!("DTSTART:{ty:04}{tm:02}{td:02}T{st}00"));
        lines.push(format!("DTEND:{ty:04}{tm:02}{td:02}T{en}00"));
        lines.push(format!("RRULE:FREQ=WEEKLY;BYDAY={byday};COUNT=18"));
        lines.push(format!("SUMMARY:{} — {}", c.code, c.title));
        lines.push(format!("LOCATION:{} ({})", c.room, c.mode));
        if !c.prof.is_empty() || !c.note.is_empty() {
            lines.push(format!("DESCRIPTION:{} {}", c.prof, c.note));
        }
        if lead_mins > 0 {
            lines.push("BEGIN:VALARM".into());
            lines.push(format!("TRIGGER:-PT{lead_mins}M"));
            lines.push("ACTION:DISPLAY".into());
            lines.push(format!("DESCRIPTION:{} starts in {lead_mins} min", c.code));
            lines.push("END:VALARM".into());
        }
        lines.push("END:VEVENT".into());
    }

    // Also include active deadlines as all-day calendar events
    if let Some(tasks) = root
        .get("academics")
        .and_then(|a| a.get("tasks"))
        .and_then(|v| v.as_array())
    {
        for (idx, t) in tasks.iter().enumerate() {
            if t.bool_or("done", false) {
                continue;
            }
            let due = t.str_or("dueDate", "");
            if due.len() == 10 {
                let d_clean = due.replace('-', "");
                lines.push("BEGIN:VEVENT".into());
                lines.push(format!("UID:yd-due-{idx}@yujinsdesk"));
                lines.push(format!("DTSTAMP:{stamp}"));
                lines.push(format!("DTSTART;VALUE=DATE:{d_clean}"));
                lines.push(format!("SUMMARY:[Due] {}", t.str_or("title", "Deadline")));
                lines.push("END:VEVENT".into());
            }
        }
    }

    lines.push("END:VCALENDAR".into());
    lines.join("\r\n")
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::json::parse;

    #[test]
    fn computes_in_session_and_free_gap_bands() {
        let state = parse(r#"{
            "academics": {
                "schedule": [
                    {"id":"c1","code":"MATH 014","title":"Calc","day":"Mon","start":"07:30","end":"09:00","mode":"F2F","room":"S404"},
                    {"id":"c2","code":"COMP 006","title":"DSA","day":"Mon","start":"10:30","end":"12:00","mode":"F2F","room":"Lab 302"}
                ],
                "tasks": []
            }
        }"#).unwrap();

        let report = compute_schedule_report(&state, "2026-11-30", 0, 8 * 60); // Mon 8:00 AM
        assert_eq!(report.get("hero").unwrap().str_or("status", ""), "in_session");
        assert_eq!(report.get("hero").unwrap().str_or("code", ""), "MATH 014");
        let timeline = report.get("timeline").unwrap().as_array().unwrap();
        assert_eq!(timeline.len(), 3); // class, 1h 30m gap, class
        assert_eq!(timeline[1].str_or("kind", ""), "gap");
        assert_eq!(timeline[1].str_or("label", ""), "1h 30m free");
    }

    #[test]
    fn generates_ics_with_valarm() {
        let state = parse(r#"{
            "academics": {
                "schedule": [{"id":"c1","code":"MATH 014","title":"Calc","day":"Mon","start":"07:30","end":"09:00","mode":"F2F","room":"S404"}],
                "tasks": [{"title":"Midterm","dueDate":"2026-12-05","done":false}]
            }
        }"#).unwrap();
        let ics = export_ics(&state, "2026-11-30", 15);
        assert!(ics.contains("BEGIN:VALARM"));
        assert!(ics.contains("TRIGGER:-PT15M"));
        assert!(ics.contains("SUMMARY:[Due] Midterm"));
    }
}
