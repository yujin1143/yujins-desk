//! YUJIN's Desk Core Engine (Pure Rust, zero external crate dependencies).
//! Compiles natively for Windows/Linux (`yujin-desktop`) and to WebAssembly (`yujin-wasm`).

pub mod deadlines;
pub mod desk_scene;
pub mod finance;
pub mod grades;
pub mod json;
pub mod reminders;
pub mod schedule;
pub mod theme;

use json::JsonValue;

/// Computes the complete live dashboard bundle in a single Rust call for instant,
/// zero-lag UI rendering across Today, Schedule, Grades, Tasks, Finance, and Reminders.
pub fn compute_full_snapshot(
    state_json: &str,
    today_iso: &str,
    today_wd_idx: usize,
    now_mins: i32,
) -> String {
    let root = match json::parse(state_json) {
        Ok(v) => v,
        Err(e) => {
            return JsonValue::obj(vec![
                ("ok", JsonValue::b(false)),
                ("error", JsonValue::s(e)),
            ])
            .stringify();
        }
    };

    let month_prefix = if today_iso.len() >= 7 {
        &today_iso[0..7]
    } else {
        ""
    };

    let grades = grades::compute_grades_report(&root);
    let schedule = schedule::compute_schedule_report(&root, today_iso, today_wd_idx, now_mins);
    let deadlines = deadlines::compute_deadlines_report(&root, today_iso);
    let finance = finance::compute_finance_report(&root, month_prefix);
    let reminders = reminders::compute_reminders_schedule(&root, today_iso, today_wd_idx, now_mins);

    JsonValue::obj(vec![
        ("ok", JsonValue::b(true)),
        ("engine", JsonValue::s("rust-core-5.0")),
        ("grades", grades),
        ("schedule", schedule),
        ("deadlines", deadlines),
        ("finance", finance),
        ("reminders", reminders),
    ])
    .stringify()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn computes_full_snapshot_end_to_end() {
        let sample = r#"{
            "settings": {"gradeScale":"pup","excludeNstp":true},
            "academics": {
                "activeSemesterId": "s1",
                "targetGwa": 1.45,
                "programUnits": 150,
                "semesters": [
                    {"id":"s1","name":"AY 2026-2027 · 1st Sem","subjects":[
                        {"id":"1","code":"COMP 006","title":"DSA","units":3,"grade":1.25},
                        {"id":"2","code":"MATH 014","title":"Calc","units":3,"grade":1.50}
                    ]}
                ],
                "schedule": [
                    {"id":"c1","code":"MATH 014","title":"Calc","day":"Mon","start":"08:00","end":"09:30","mode":"F2F","room":"S404"}
                ],
                "tasks": [
                    {"id":"t1","bucket":"academic","title":"Lab 1","context":"COMP 006","kind":"Lab","dueDate":"2026-12-01","fixed":true,"done":false}
                ],
                "applications": []
            },
            "finance": {
                "transactions": [{"type":"income","amount":8000,"category":"Allowance","date":"2026-11-01"}],
                "budgets": [{"category":"Food","limit":3000}],
                "investments": []
            },
            "reminders": {"enabled":true,"classAlerts":true,"classLeadMins":15,"deadlineAlerts":true}
        }"#;

        let out = compute_full_snapshot(sample, "2026-11-30", 0, 7 * 60 + 45);
        let parsed = json::parse(&out).expect("valid snapshot json");
        assert!(parsed.bool_or("ok", false));
        assert_eq!(parsed.str_or("engine", ""), "rust-core-5.0");
        assert_eq!(
            parsed.get("grades").unwrap().get("current").unwrap().str_or("gwaText", ""),
            "1.38"
        );
        assert_eq!(
            parsed.get("schedule").unwrap().get("hero").unwrap().str_or("status", ""),
            "up_next"
        );
    }
}
