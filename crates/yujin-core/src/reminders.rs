//! Outside-the-app Reminder & Notification Compiler.
//! Builds concrete upcoming alerts for classes (with configurable lead minutes),
//! deadlines (evening-before & morning-of), custom user reminders, and the
//! ongoing live status-bar notification string.

use crate::json::JsonValue;
use crate::schedule::{
    extract_schedule, format_duration, format_iso_date, format_time_12h, parse_hhmm,
    parse_iso_date, WEEKDAYS,
};

pub fn compute_reminders_schedule(
    root: &JsonValue,
    today_iso: &str,
    today_wd_idx: usize,
    now_mins: i32,
) -> JsonValue {
    let rem_cfg = root.get("reminders");
    let enabled = rem_cfg.map(|r| r.bool_or("enabled", true)).unwrap_or(true);
    let class_lead = rem_cfg.map(|r| r.i64_or("classLeadMins", 15)).unwrap_or(15) as i32;
    let class_enabled = rem_cfg.map(|r| r.bool_or("classAlerts", true)).unwrap_or(true);
    let due_enabled = rem_cfg.map(|r| r.bool_or("deadlineAlerts", true)).unwrap_or(true);
    let due_evening_hhmm = rem_cfg
        .map(|r| r.str_or("deadlineTime", "20:00"))
        .unwrap_or_else(|| "20:00".to_string());
    let due_evening_mins = parse_hhmm(&due_evening_hhmm).unwrap_or(20 * 60);
    let quiet_start = rem_cfg
        .map(|r| parse_hhmm(&r.str_or("quietStart", "23:00")).unwrap_or(23 * 60))
        .unwrap_or(23 * 60);
    let quiet_end = rem_cfg
        .map(|r| parse_hhmm(&r.str_or("quietEnd", "06:30")).unwrap_or(6 * 60 + 30))
        .unwrap_or(6 * 60 + 30);

    let today_days = parse_iso_date(today_iso).unwrap_or(20400);
    let mut alerts: Vec<(i64, JsonValue)> = Vec::new(); // (offset_minutes_from_now, alert_json)

    // 1. Upcoming class reminders (next 48 hours)
    if enabled && class_enabled && class_lead >= 0 {
        let classes = extract_schedule(root);
        for day_offset in 0..=2_i64 {
            let wd_name = WEEKDAYS[(today_wd_idx + day_offset as usize) % 7];
            let day_iso = format_iso_date(today_days + day_offset);
            for c in &classes {
                if c.cancelled || !c.day.eq_ignore_ascii_case(wd_name) {
                    continue;
                }
                let Some(st_mins) = parse_hhmm(&c.start) else {
                    continue;
                };
                let trig_mins = (st_mins - class_lead).max(0);
                let delta_from_now = day_offset * 1440 + (trig_mins - now_mins) as i64;
                if delta_from_now < 0 || delta_from_now > 2880 {
                    continue;
                }
                if is_quiet(trig_mins, quiet_start, quiet_end) {
                    continue;
                }
                let (t_str, t_suf) = format_time_12h(st_mins);
                let (tr_str, tr_suf) = format_time_12h(trig_mins);
                alerts.push((
                    delta_from_now,
                    JsonValue::obj(vec![
                        ("id", JsonValue::s(format!("cls:{}:{day_iso}", c.id))),
                        ("kind", JsonValue::s("class")),
                        ("title", JsonValue::s(format!("{} in {class_lead} min", c.code))),
                        (
                            "body",
                            JsonValue::s(format!(
                                "{} · {}{} · {}",
                                c.title,
                                t_str,
                                t_suf,
                                if c.room.is_empty() { &c.mode } else { &c.room }
                            )),
                        ),
                        ("triggerDate", JsonValue::s(&day_iso)),
                        ("triggerTime", JsonValue::s(format!("{tr_str}{tr_suf}"))),
                        ("offsetMins", JsonValue::i(delta_from_now)),
                        ("inLabel", JsonValue::s(format!("in {}", format_duration(delta_from_now as i32)))),
                    ]),
                ));
            }
        }
    }

    // 2. Deadline reminders (evening before + 8:00 AM morning-of)
    if enabled && due_enabled {
        if let Some(tasks) = root
            .get("academics")
            .and_then(|a| a.get("tasks"))
            .and_then(|v| v.as_array())
        {
            for t in tasks {
                if t.bool_or("done", false) {
                    continue;
                }
                let due_iso = t.str_or("dueDate", "");
                let Some(due_day) = parse_iso_date(&due_iso) else {
                    continue;
                };
                let title = t.str_or("title", "Deadline");
                let ctx = t.str_or("context", "");

                // Evening before
                let eve_day = due_day - 1;
                let eve_delta = (eve_day - today_days) * 1440 + (due_evening_mins - now_mins) as i64;
                if (0..=4320).contains(&eve_delta) && !is_quiet(due_evening_mins, quiet_start, quiet_end) {
                    let (tr_s, tr_suf) = format_time_12h(due_evening_mins);
                    alerts.push((
                        eve_delta,
                        JsonValue::obj(vec![
                            ("id", JsonValue::s(format!("due-eve:{}", t.str_or("id", "")))),
                            ("kind", JsonValue::s("deadline")),
                            ("title", JsonValue::s(format!("Due tomorrow: {title}"))),
                            ("body", JsonValue::s(if ctx.is_empty() { "Check your Desk Tasks".to_string() } else { ctx.clone() })),
                            ("triggerDate", JsonValue::s(format_iso_date(eve_day))),
                            ("triggerTime", JsonValue::s(format!("{tr_s}{tr_suf}"))),
                            ("offsetMins", JsonValue::i(eve_delta)),
                            ("inLabel", JsonValue::s(format!("in {}", format_duration(eve_delta as i32)))),
                        ]),
                    ));
                }

                // Morning of due date (8:00 AM)
                let morn_mins = 8 * 60;
                let morn_delta = (due_day - today_days) * 1440 + (morn_mins - now_mins) as i64;
                if (0..=4320).contains(&morn_delta) {
                    alerts.push((
                        morn_delta,
                        JsonValue::obj(vec![
                            ("id", JsonValue::s(format!("due-day:{}", t.str_or("id", "")))),
                            ("kind", JsonValue::s("deadline")),
                            ("title", JsonValue::s(format!("Due today: {title}"))),
                            ("body", JsonValue::s(if ctx.is_empty() { "Due by 11:59 PM".to_string() } else { format!("{ctx} · Due today") })),
                            ("triggerDate", JsonValue::s(due_iso.clone())),
                            ("triggerTime", JsonValue::s("8AM")),
                            ("offsetMins", JsonValue::i(morn_delta)),
                            ("inLabel", JsonValue::s(format!("in {}", format_duration(morn_delta as i32)))),
                        ]),
                    ));
                }
            }
        }
    }

    // 3. Custom user reminders
    if enabled {
        if let Some(custom) = rem_cfg
            .and_then(|r| r.get("custom"))
            .and_then(|v| v.as_array())
        {
            for item in custom {
                if item.bool_or("done", false) {
                    continue;
                }
                let date_iso = item.str_or("date", today_iso);
                let time_str = item.str_or("time", "09:00");
                let Some(d) = parse_iso_date(&date_iso) else {
                    continue;
                };
                let Some(m) = parse_hhmm(&time_str) else {
                    continue;
                };
                let delta = (d - today_days) * 1440 + (m - now_mins) as i64;
                if (0..=10080).contains(&delta) {
                    let (tr_s, tr_suf) = format_time_12h(m);
                    alerts.push((
                        delta,
                        JsonValue::obj(vec![
                            ("id", JsonValue::s(format!("cust:{}", item.str_or("id", "")))),
                            ("kind", JsonValue::s("custom")),
                            ("title", JsonValue::s(item.str_or("title", "Desk Reminder"))),
                            ("body", JsonValue::s(item.str_or("note", "Scheduled from YUJIN's Desk"))),
                            ("triggerDate", JsonValue::s(date_iso)),
                            ("triggerTime", JsonValue::s(format!("{tr_s}{tr_suf}"))),
                            ("offsetMins", JsonValue::i(delta)),
                            ("inLabel", JsonValue::s(format!("in {}", format_duration(delta as i32)))),
                        ]),
                    ));
                }
            }
        }
    }

    alerts.sort_by_key(|(delta, _)| *delta);
    let next_summary = alerts
        .first()
        .map(|(_, a)| format!("{} · {}", a.str_or("title", ""), a.str_or("inLabel", "")))
        .unwrap_or_else(|| "No reminders queued for the next 48h".to_string());

    JsonValue::obj(vec![
        ("enabled", JsonValue::b(enabled)),
        ("count", JsonValue::i(alerts.len() as i64)),
        ("nextSummary", JsonValue::s(next_summary)),
        (
            "upcoming",
            JsonValue::Array(alerts.into_iter().take(16).map(|(_, v)| v).collect()),
        ),
    ])
}

fn is_quiet(mins: i32, q_start: i32, q_end: i32) -> bool {
    if q_start > q_end {
        mins >= q_start || mins < q_end
    } else {
        mins >= q_start && mins < q_end
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::json::parse;

    #[test]
    fn schedules_class_and_custom_reminders_in_order() {
        let state = parse(r#"{
            "reminders": {
                "enabled": true,
                "classAlerts": true,
                "classLeadMins": 15,
                "deadlineAlerts": true,
                "deadlineTime": "20:00",
                "custom": [{"id":"r1","title":"Submit COR","date":"2026-11-30","time":"09:30","done":false}]
            },
            "academics": {
                "schedule": [
                    {"id":"c1","code":"MATH 014","title":"Calc","day":"Mon","start":"08:00","end":"09:30","mode":"F2F","room":"S404"}
                ],
                "tasks": []
            }
        }"#).unwrap();

        let out = compute_reminders_schedule(&state, "2026-11-30", 0, 7 * 60 + 30); // 7:30 AM
        let list = out.get("upcoming").unwrap().as_array().unwrap();
        assert_eq!(list.len(), 2);
        assert_eq!(list[0].str_or("kind", ""), "class"); // 7:45 AM (15m before 8:00)
        assert_eq!(list[0].i64_or("offsetMins", -1), 15);
        assert_eq!(list[1].str_or("kind", ""), "custom"); // 9:30 AM
    }
}
