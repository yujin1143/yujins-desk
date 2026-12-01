//! Unified deadline list, automated urgency priority markers, live natural-language
//! Quick-Add parser ("quiz MATH fri", "exam COMP bukas"), and 7-day completion stats.

use crate::json::JsonValue;
use crate::schedule::{days_from_civil, format_iso_date, parse_iso_date, WEEKDAYS};

pub fn compute_deadlines_report(root: &JsonValue, today_iso: &str) -> JsonValue {
    let today = parse_iso_date(today_iso).unwrap_or(20400);
    let acad = root.get("academics").unwrap_or(root);

    let mut items: Vec<(i32, i64, JsonValue)> = Vec::new();
    let mut done_count = 0_i64;
    let mut active_count = 0_i64;
    let mut overdue_count = 0_i64;
    let mut due_soon_count = 0_i64;
    let mut acad_open = 0_i64;
    let mut org_open = 0_i64;

    if let Some(tasks) = acad.get("tasks").and_then(|v| v.as_array()) {
        for t in tasks {
            let done = t.bool_or("done", false);
            let bucket = t.str_or("bucket", "academic");
            if done {
                done_count += 1;
                continue;
            }
            active_count += 1;
            if bucket == "org" {
                org_open += 1;
            } else {
                acad_open += 1;
            }

            let due_iso = t.str_or("dueDate", "");
            let due_days = parse_iso_date(&due_iso);
            let diff = due_days.map(|d| d - today).unwrap_or(99);
            let kind = t.str_or("kind", "Task");
            let fixed = t.bool_or("fixed", false);
            let pinned = t.bool_or("pinned", false);
            let effort = t.i64_or("effortMins", 30);

            if diff < 0 {
                overdue_count += 1;
            } else if diff <= 3 {
                due_soon_count += 1;
            }

            let (score, marker, tone) = score_item(diff, &kind, fixed, pinned, effort);
            let due_word = format_due_word(diff, &due_iso);

            items.push((
                score,
                diff,
                JsonValue::obj(vec![
                    ("id", JsonValue::s(t.str_or("id", ""))),
                    ("source", JsonValue::s("task")),
                    ("bucket", JsonValue::s(bucket)),
                    ("title", JsonValue::s(t.str_or("title", "Untitled"))),
                    ("context", JsonValue::s(t.str_or("context", ""))),
                    ("kind", JsonValue::s(kind)),
                    ("dueDate", JsonValue::s(due_iso)),
                    ("dueWord", JsonValue::s(due_word)),
                    ("daysLeft", JsonValue::i(diff)),
                    ("overdue", JsonValue::b(diff < 0)),
                    ("fixed", JsonValue::b(fixed)),
                    ("effortMins", JsonValue::i(effort)),
                    ("batchTag", JsonValue::s(t.str_or("batchTag", ""))),
                    ("score", JsonValue::i(score as i64)),
                    ("marker", JsonValue::s(marker)),
                    ("tone", JsonValue::s(tone)),
                ]),
            ));
        }
    }

    // Include open Applications with upcoming deadlines in the unified Due view
    let mut apps_ready = 0_i64;
    let mut apps_total = 0_i64;
    if let Some(apps) = acad.get("applications").and_then(|v| v.as_array()) {
        for a in apps {
            apps_total += 1;
            let status = a.str_or("status", "Saved");
            if matches!(status.as_str(), "Applied" | "Accepted") {
                apps_ready += 1;
            }
            if matches!(status.as_str(), "Accepted" | "Rejected") {
                continue;
            }
            let due_iso = a.str_or("deadline", "");
            let Some(d) = parse_iso_date(&due_iso) else {
                continue;
            };
            let diff = d - today;
            if diff <= 14 {
                let (score, marker, tone) = score_item(diff, "Application", true, false, 30);
                items.push((
                    score,
                    diff,
                    JsonValue::obj(vec![
                        ("id", JsonValue::s(a.str_or("id", ""))),
                        ("source", JsonValue::s("app")),
                        ("bucket", JsonValue::s("app")),
                        ("title", JsonValue::s(a.str_or("title", "Application"))),
                        ("context", JsonValue::s(a.str_or("org", ""))),
                        ("kind", JsonValue::s(a.str_or("category", "Application"))),
                        ("dueDate", JsonValue::s(due_iso.clone())),
                        ("dueWord", JsonValue::s(format_due_word(diff, &due_iso))),
                        ("daysLeft", JsonValue::i(diff)),
                        ("overdue", JsonValue::b(diff < 0)),
                        ("fixed", JsonValue::b(true)),
                        ("score", JsonValue::i(score as i64)),
                        ("marker", JsonValue::s(marker)),
                        ("tone", JsonValue::s(tone)),
                    ]),
                ));
            }
        }
    }

    items.sort_by(|a, b| b.0.cmp(&a.0).then(a.1.cmp(&b.1)));
    let ranked: Vec<JsonValue> = items.into_iter().map(|(_, _, v)| v).collect();

    // Build 7-day completion momentum strip from doneHistory timestamps
    let mut daily_done = vec![0_i64; 7];
    if let Some(hist) = root.get("doneHistory").and_then(|v| v.as_array()) {
        for entry in hist {
            let iso = entry.str_or("doneDate", "");
            if let Some(d) = parse_iso_date(&iso) {
                let ago = today - d;
                if (0..7).contains(&ago) {
                    daily_done[(6 - ago) as usize] += 1;
                }
            }
        }
    }

    let total_tasks = active_count + done_count;
    let completion_pct = if total_tasks > 0 {
        ((done_count as f64 / total_tasks as f64) * 100.0).round() as i64
    } else {
        100
    };

    let momentum_bars: Vec<JsonValue> = daily_done
        .iter()
        .enumerate()
        .map(|(i, cnt)| {
            let day = today - (6 - i as i64);
            let wd = ((day + 3).rem_euclid(7)) as usize; // 1970-01-01 was Thursday (index 3)
            JsonValue::obj(vec![
                ("iso", JsonValue::s(format_iso_date(day))),
                ("day", JsonValue::s(WEEKDAYS[wd])),
                ("count", JsonValue::i(*cnt)),
            ])
        })
        .collect();

    JsonValue::obj(vec![
        ("ranked", JsonValue::Array(ranked)),
        ("activeCount", JsonValue::i(active_count)),
        ("doneCount", JsonValue::i(done_count)),
        ("overdueCount", JsonValue::i(overdue_count)),
        ("dueSoonCount", JsonValue::i(due_soon_count)),
        ("acadOpen", JsonValue::i(acad_open)),
        ("orgOpen", JsonValue::i(org_open)),
        ("appsReady", JsonValue::i(apps_ready)),
        ("appsTotal", JsonValue::i(apps_total)),
        ("completionPct", JsonValue::i(completion_pct)),
        ("momentum7d", JsonValue::Array(momentum_bars)),
    ])
}

fn score_item(diff: i64, kind: &str, fixed: bool, pinned: bool, effort: i64) -> (i32, &'static str, &'static str) {
    let mut score = 20_i32;
    let is_exam = kind.eq_ignore_ascii_case("exam") || kind.eq_ignore_ascii_case("quiz");

    if diff < 0 {
        score += 100;
    } else if diff == 0 {
        score += 85;
    } else if diff == 1 {
        score += 70;
    } else if diff <= 3 {
        score += 50;
    } else if diff <= 7 {
        score += 30;
    } else if is_exam && diff <= 14 {
        score += 45;
    }

    if fixed {
        score += 18;
    }
    if pinned {
        score += 25;
    }
    if is_exam {
        score += 12;
    }
    if effort <= 15 && diff <= 3 {
        score += 8;
    }

    let (marker, tone) = if diff < 0 {
        ("OVERDUE", "bad")
    } else if diff == 0 {
        ("DUE TODAY", "bad")
    } else if diff == 1 {
        ("TOMORROW", "warn")
    } else if is_exam && diff <= 14 {
        ("EXAM PREP", "accent")
    } else if fixed && diff <= 4 {
        ("FIXED", "warn")
    } else if effort <= 15 {
        ("QUICK WIN", "good")
    } else {
        ("UPCOMING", "muted")
    };

    (score, marker, tone)
}

pub fn format_due_word(diff: i64, due_iso: &str) -> String {
    if due_iso.is_empty() {
        return "No date".to_string();
    }
    if diff < -1 {
        format!("Overdue {}d", -diff)
    } else if diff == -1 {
        "Overdue 1d".to_string()
    } else if diff == 0 {
        "Today".to_string()
    } else if diff == 1 {
        "Tomorrow".to_string()
    } else if diff <= 6 {
        if let Some(d) = parse_iso_date(due_iso) {
            let wd = ((d + 3).rem_euclid(7)) as usize;
            WEEKDAYS[wd].to_string()
        } else {
            format!("In {diff}d")
        }
    } else {
        due_iso.to_string()
    }
}

/// Parses free-text quick deadlines live as the user types!
/// Examples:
///   "quiz MATH 014 fri" -> Quiz, MATH 014, next Friday
///   "exam COMP bukas"   -> Exam, COMP, tomorrow
///   "org pubmat sa lunes" -> Org, next Monday
pub fn parse_quick_deadline(
    raw: &str,
    today_iso: &str,
    today_wd_idx: usize,
    known_codes: &[String],
) -> JsonValue {
    let today = parse_iso_date(today_iso).unwrap_or(20400);
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return JsonValue::obj(vec![
            ("title", JsonValue::s("")),
            ("dueDate", JsonValue::s("")),
            ("dueWord", JsonValue::s("DAY ?")),
            ("subject", JsonValue::s("")),
            ("kind", JsonValue::s("Assignment")),
            ("bucket", JsonValue::s("academic")),
            ("valid", JsonValue::b(false)),
        ]);
    }

    let low = trimmed.to_lowercase();
    let mut bucket = "academic".to_string();
    let mut kind = "Assignment".to_string();
    if low.contains("exam") || low.contains("midterm") || low.contains("finals") {
        kind = "Exam".into();
    } else if low.contains("quiz") || low.contains("pagsusulit") || low.contains("long test") {
        kind = "Quiz".into();
    } else if low.contains("lab") {
        kind = "Lab".into();
    } else if low.contains("project") || low.contains("peta") || low.contains("report") {
        kind = "Project".into();
    } else if low.contains("org") || low.contains("pubmat") || low.contains("work") || low.contains("meeting") {
        kind = "Org Deliverable".into();
        bucket = "org".into();
    }

    // Match known subject code
    let mut matched_subject = String::new();
    let up = trimmed.to_uppercase();
    for code in known_codes {
        let cu = code.to_uppercase();
        let first_word = cu.split_whitespace().next().unwrap_or("");
        if up.contains(&cu) || (!first_word.is_empty() && first_word.len() >= 3 && up.contains(first_word)) {
            matched_subject = code.clone();
            break;
        }
    }

    // Resolve date word (English + Taglish + MM/DD)
    let mut due_days: Option<i64> = None;
    let mut date_token_to_strip: Option<&str> = None;

    let tokens: Vec<&str> = trimmed.split_whitespace().collect();
    for &tok in &tokens {
        let tl = tok.to_lowercase();
        let clean = tl.trim_matches(|c: char| !c.is_ascii_alphanumeric() && c != '/' && c != '-');
        if matches!(clean, "today" | "ngayon") {
            due_days = Some(today);
            date_token_to_strip = Some(tok);
            break;
        } else if matches!(clean, "tomorrow" | "tmrw" | "tom" | "bukas") {
            due_days = Some(today + 1);
            date_token_to_strip = Some(tok);
            break;
        } else if let Some(target_wd) = match_weekday_word(clean) {
            let mut delta = (target_wd as i64) - (today_wd_idx as i64);
            if delta <= 0 {
                delta += 7;
            }
            due_days = Some(today + delta);
            date_token_to_strip = Some(tok);
            break;
        } else if clean.contains('/') {
            let parts: Vec<&str> = clean.split('/').collect();
            if parts.len() == 2 {
                if let (Ok(m), Ok(d)) = (parts[0].parse::<i64>(), parts[1].parse::<i64>()) {
                    if (1..=12).contains(&m) && (1..=31).contains(&d) {
                        let (ty, _, _) = crate::schedule::civil_from_days(today);
                        let cand = days_from_civil(ty, m, d);
                        due_days = Some(if cand < today - 30 {
                            days_from_civil(ty + 1, m, d)
                        } else {
                            cand
                        });
                        date_token_to_strip = Some(tok);
                        break;
                    }
                }
            }
        }
    }

    let due_iso = due_days.map(format_iso_date).unwrap_or_default();
    let due_word = match due_days {
        Some(d) => format_due_word(d - today, &due_iso),
        None => "DAY ?".to_string(),
    };

    // Strip matched date token ("sa" + day) to produce clean title
    let mut title_tokens = Vec::new();
    for (i, &tok) in tokens.iter().enumerate() {
        if Some(tok) == date_token_to_strip {
            continue;
        }
        if tok.eq_ignore_ascii_case("sa") && tokens.get(i + 1).copied() == date_token_to_strip {
            continue;
        }
        title_tokens.push(tok);
    }
    let clean_title = if title_tokens.is_empty() {
        trimmed.to_string()
    } else {
        title_tokens.join(" ")
    };

    JsonValue::obj(vec![
        ("title", JsonValue::s(&clean_title)),
        ("dueDate", JsonValue::s(due_iso)),
        ("dueWord", JsonValue::s(due_word)),
        ("subject", JsonValue::s(matched_subject)),
        ("kind", JsonValue::s(kind)),
        ("bucket", JsonValue::s(bucket)),
        ("valid", JsonValue::b(!clean_title.trim().is_empty())),
    ])
}

fn match_weekday_word(w: &str) -> Option<usize> {
    match w {
        "mon" | "monday" | "lun" | "lunes" => Some(0),
        "tue" | "tues" | "tuesday" | "mar" | "martes" => Some(1),
        "wed" | "weds" | "wednesday" | "miy" | "miyerkules" => Some(2),
        "thu" | "thur" | "thurs" | "thursday" | "huw" | "huwebes" => Some(3),
        "fri" | "friday" | "biy" | "biyernes" => Some(4),
        "sat" | "saturday" | "sab" | "sabado" => Some(5),
        "sun" | "sunday" | "lin" | "linggo" => Some(6),
        _ => None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_english_and_taglish_quick_deadlines() {
        let codes = vec!["MATH 014".to_string(), "COMP 006".to_string()];
        let q = parse_quick_deadline("quiz MATH fri", "2026-11-30", 0, &codes); // Mon Nov 30
        assert_eq!(q.str_or("kind", ""), "Quiz");
        assert_eq!(q.str_or("subject", ""), "MATH 014");
        assert_eq!(q.str_or("dueDate", ""), "2026-12-04");

        let t = parse_quick_deadline("exam COMP bukas", "2026-11-30", 0, &codes);
        assert_eq!(t.str_or("kind", ""), "Exam");
        assert_eq!(t.str_or("subject", ""), "COMP 006");
        assert_eq!(t.str_or("dueDate", ""), "2026-12-01");
    }
}
