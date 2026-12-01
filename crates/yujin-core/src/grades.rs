//! Academic GWA/GPA engine, semester trend, target GPA ("What do I need?") solver,
//! grade distribution statistics, and PUPSIS smart paste parser.

use crate::json::JsonValue;

#[derive(Debug, Clone)]
pub struct Subject {
    pub id: String,
    pub code: String,
    pub title: String,
    pub units: f64,
    pub grade_raw: String,
    pub excluded: bool,
}

#[derive(Debug, Clone)]
pub struct Semester {
    pub id: String,
    pub name: String,
    pub term_type: String, // "regular" | "summer"
    pub subjects: Vec<Subject>,
}

pub fn is_summer_term(name: &str, term_type: &str) -> bool {
    if term_type.eq_ignore_ascii_case("summer") || term_type.eq_ignore_ascii_case("midyear") {
        return true;
    }
    let low = name.to_lowercase();
    low.contains("summer") || low.contains("midyear") || low.contains("mid-year")
}

#[derive(Debug, Clone)]
pub struct GwaSummary {
    pub gwa: Option<f64>,
    pub posted_count: usize,
    pub total_count: usize,
    pub graded_units: f64,
    pub pending_units: f64,
    pub all_units: f64,
    pub worst_grade: Option<f64>,
    pub has_fail_or_inc: bool,
    pub all_passed: bool,
    pub standing: String,
    pub tone: String,
    pub latin: String,
}

pub fn is_nstp(code: &str, title: &str) -> bool {
    let hay = format!("{} {}", code.to_uppercase(), title.to_uppercase());
    ["CWTS", "ROTC", "LTS", "NSTP"]
        .iter()
        .any(|tok| contains_word(&hay, tok))
}

pub fn is_pe(code: &str, title: &str) -> bool {
    let hay = format!("{} {}", code.to_uppercase(), title.to_uppercase());
    ["PATHFIT", "PHED", "PED", "PE 1", "PE 2", "PE 3", "PE 4", "PE1", "PE2", "PE3", "PE4"]
        .iter()
        .any(|tok| hay.contains(tok))
}

fn contains_word(hay: &str, word: &str) -> bool {
    for (idx, _) in hay.match_indices(word) {
        let before_ok = idx == 0 || !hay.as_bytes()[idx - 1].is_ascii_alphanumeric();
        let after_idx = idx + word.len();
        let after_ok = after_idx >= hay.len() || !hay.as_bytes()[after_idx].is_ascii_alphanumeric();
        if before_ok && after_ok {
            return true;
        }
    }
    false
}

pub fn compute_gwa(
    subjects: &[Subject],
    exclude_nstp: bool,
    exclude_pe: bool,
    scale: &str,
) -> GwaSummary {
    let mut weighted_sum = 0.0_f64;
    let mut graded_units = 0.0_f64;
    let mut pending_units = 0.0_f64;
    let mut all_units = 0.0_f64;
    let mut posted_count = 0_usize;
    let mut countable_count = 0_usize;
    let mut worst_grade: Option<f64> = None;
    let mut has_fail_or_inc = false;

    for s in subjects {
        let units = s.units.max(0.0);
        all_units += units;

        let auto_excluded = s.excluded
            || (exclude_nstp && is_nstp(&s.code, &s.title))
            || (exclude_pe && is_pe(&s.code, &s.title));

        let g_raw = s.grade_raw.trim().to_uppercase();
        if matches!(g_raw.as_str(), "INC" | "W" | "D" | "DRP" | "F") {
            if !auto_excluded {
                has_fail_or_inc = true;
            }
            continue;
        }

        if g_raw.is_empty() || g_raw == "PENDING" || g_raw == "-" {
            if !auto_excluded && units > 0.0 {
                pending_units += units;
                countable_count += 1;
            }
            continue;
        }

        let Ok(grade) = g_raw.parse::<f64>() else {
            continue;
        };
        if !grade.is_finite() || grade <= 0.0 {
            continue;
        }

        if scale == "pup" && grade >= 4.0 {
            has_fail_or_inc = true;
        }

        if auto_excluded || units <= 0.0 {
            continue;
        }

        posted_count += 1;
        countable_count += 1;
        weighted_sum += grade * units;
        graded_units += units;
        worst_grade = Some(match worst_grade {
            None => grade,
            Some(prev) => {
                if scale == "pup" {
                    prev.max(grade)
                } else {
                    prev.min(grade)
                }
            }
        });
    }

    let gwa = if graded_units > 0.0 {
        Some((weighted_sum / graded_units * 10000.0).round() / 10000.0)
    } else {
        None
    };

    let all_passed = posted_count > 0 && posted_count == countable_count && !has_fail_or_inc;

    let (standing, tone, latin) = match gwa {
        None => (
            "No grades posted yet".to_string(),
            "muted".to_string(),
            String::new(),
        ),
        Some(val) if scale == "pup" => {
            let floor_ok = worst_grade.map(|w| w <= 2.50).unwrap_or(false) && !has_fail_or_inc;
            let load_ok = graded_units >= 15.0;
            let (st, tn) = if val <= 1.50 && floor_ok && load_ok {
                ("President's List".to_string(), "good".to_string())
            } else if val <= 1.75 && floor_ok && load_ok {
                ("Dean's List".to_string(), "accent".to_string())
            } else if val <= 1.75 && !floor_ok {
                ("GWA ≤ 1.75 (check floor ≤ 2.50)".to_string(), "warn".to_string())
            } else if val <= 1.75 && !load_ok {
                (
                    format!("GWA ≤ 1.75 ({:.0}/15u for honors)", graded_units),
                    "accent".to_string(),
                )
            } else if val <= 3.00 && !has_fail_or_inc {
                ("Good Standing".to_string(), "good".to_string())
            } else {
                ("Needs Attention".to_string(), "bad".to_string())
            };

            let lat = if !has_fail_or_inc {
                if val <= 1.20 {
                    "Summa Cum Laude pace".to_string()
                } else if val <= 1.45 {
                    "Magna Cum Laude pace".to_string()
                } else if val <= 1.75 {
                    "Cum Laude pace".to_string()
                } else {
                    String::new()
                }
            } else {
                String::new()
            };
            (st, tn, lat)
        }
        Some(val) => {
            let (st, tn) = if val >= 3.70 {
                ("High Honors".to_string(), "good".to_string())
            } else if val >= 3.30 {
                ("Dean's List".to_string(), "accent".to_string())
            } else {
                ("Good Standing".to_string(), "good".to_string())
            };
            (st, tn, String::new())
        }
    };

    GwaSummary {
        gwa,
        posted_count,
        total_count: subjects.len(),
        graded_units,
        pending_units,
        all_units,
        worst_grade,
        has_fail_or_inc,
        all_passed,
        standing,
        tone,
        latin,
    }
}

/// Computes what average grade is needed across remaining units to hit `target_gwa`.
pub fn solve_target_gwa(
    current_gwa: Option<f64>,
    completed_units: f64,
    remaining_units: f64,
    target_gwa: f64,
    scale: &str,
) -> JsonValue {
    if remaining_units <= 0.0 || current_gwa.is_none() {
        return JsonValue::obj(vec![
            ("reachable", JsonValue::b(false)),
            ("needed", JsonValue::Null),
            ("remainingUnits", JsonValue::n(remaining_units.max(0.0))),
            (
                "message",
                JsonValue::s(if current_gwa.is_none() {
                    "Add graded subjects to compute what you need."
                } else {
                    "All planned units are already completed."
                }),
            ),
        ]);
    }

    let cur = current_gwa.unwrap();
    let total_units = completed_units + remaining_units;
    let needed = (target_gwa * total_units - cur * completed_units) / remaining_units;
    let rounded = (needed * 100.0).round() / 100.0;

    let (reachable, already_ahead, msg) = if scale == "pup" {
        if rounded < 1.00 {
            (
                false,
                false,
                format!(
                    "Need {:.2} across {:.0}u remaining — below PUP's 1.00 ceiling, try a higher target.",
                    rounded, remaining_units
                ),
            )
        } else if rounded > 3.00 {
            (
                true,
                true,
                format!(
                    "Already well ahead! Even {:.2} across your remaining {:.0}u keeps you at {:.2}.",
                    rounded.min(3.00),
                    remaining_units,
                    target_gwa
                ),
            )
        } else {
            (
                true,
                false,
                format!(
                    "Average {:.2} or better across your remaining {:.0} units to reach {:.2}.",
                    rounded, remaining_units, target_gwa
                ),
            )
        }
    } else if rounded > 4.00 {
        (
            false,
            false,
            format!("Need {:.2} across {:.0}u — above 4.00 max.", rounded, remaining_units),
        )
    } else {
        (
            true,
            rounded <= 2.00,
            format!("Average {:.2} across your remaining {:.0}u to hit {:.2}.", rounded.max(0.0), remaining_units, target_gwa),
        )
    };

    JsonValue::obj(vec![
        ("reachable", JsonValue::b(reachable)),
        ("alreadyAhead", JsonValue::b(already_ahead)),
        ("needed", JsonValue::n(rounded)),
        ("remainingUnits", JsonValue::n(remaining_units)),
        ("message", JsonValue::s(msg)),
    ])
}

pub fn parse_semesters_from_json(root: &JsonValue) -> (Vec<Semester>, String, bool, bool, String, f64, f64) {
    let acad = root.get("academics").unwrap_or(root);
    let settings = root.get("settings");
    let exclude_nstp = settings.map(|s| s.bool_or("excludeNstp", true)).unwrap_or(true);
    let exclude_pe = settings.map(|s| s.bool_or("excludePe", false)).unwrap_or(false);
    let scale = settings
        .map(|s| s.str_or("gradeScale", "pup"))
        .unwrap_or_else(|| "pup".to_string());
    let target_gwa = acad.f64_or("targetGwa", 1.50);
    let program_units = acad.f64_or("programUnits", 150.0);
    let active_id = acad.str_or("activeSemesterId", "");

    let mut semesters = Vec::new();
    if let Some(arr) = acad.get("semesters").and_then(|v| v.as_array()) {
        for sem_v in arr {
            let mut subjects = Vec::new();
            if let Some(sub_arr) = sem_v.get("subjects").and_then(|v| v.as_array()) {
                for sub_v in sub_arr {
                    let grade_raw = match sub_v.get("grade") {
                        Some(JsonValue::Str(s)) => s.clone(),
                        Some(JsonValue::Number(n)) => format!("{n:.2}"),
                        _ => String::new(),
                    };
                    subjects.push(Subject {
                        id: sub_v.str_or("id", ""),
                        code: sub_v.str_or("code", ""),
                        title: sub_v.str_or("title", ""),
                        units: sub_v.f64_or("units", 3.0),
                        grade_raw,
                        excluded: sub_v.bool_or("excluded", false),
                    });
                }
            }
            let name = sem_v.str_or("name", "Semester");
            let raw_tt = sem_v.str_or("termType", "");
            let term_type = if is_summer_term(&name, &raw_tt) {
                "summer".to_string()
            } else {
                "regular".to_string()
            };
            semesters.push(Semester {
                id: sem_v.str_or("id", ""),
                name,
                term_type,
                subjects,
            });
        }
    }

    (
        semesters,
        active_id,
        exclude_nstp,
        exclude_pe,
        scale,
        target_gwa,
        program_units,
    )
}

/// Full IntPortal-style Grades & Academic Statistics analytics payload in JSON.
pub fn compute_grades_report(root: &JsonValue) -> JsonValue {
    let (semesters, active_id, exclude_nstp, exclude_pe, scale, target_gwa, program_units) =
        parse_semesters_from_json(root);

    let active_sem = semesters
        .iter()
        .find(|s| s.id == active_id)
        .or_else(|| semesters.first());

    let mut term_summaries: Vec<(String, String, bool, GwaSummary)> = Vec::new();
    for sem in &semesters {
        let is_sum = is_summer_term(&sem.name, &sem.term_type);
        let mut sum = compute_gwa(&sem.subjects, exclude_nstp, exclude_pe, &scale);
        if is_sum && scale == "pup" {
            let total_acad = sum.graded_units + sum.pending_units;
            if total_acad > 6.0 {
                sum.standing = format!("Summer / Midyear ({:.0}u — exceeds 6u max)", total_acad);
                sum.tone = "bad".to_string();
            } else if total_acad < 2.0 {
                sum.standing = format!("Summer / Midyear ({:.0}u — min 2u required)", total_acad);
                sum.tone = "warn".to_string();
            } else if let Some(val) = sum.gwa {
                if val <= 1.75 && !sum.has_fail_or_inc {
                    sum.standing = format!("Summer Honors Pace ({:.0}u · 2–6u)", total_acad);
                    sum.tone = "good".to_string();
                } else if val <= 3.00 && !sum.has_fail_or_inc {
                    sum.standing = format!("Summer Good Standing ({:.0}u · 2–6u)", total_acad);
                    sum.tone = "good".to_string();
                }
            }
        }
        term_summaries.push((sem.id.clone(), sem.name.clone(), is_sum, sum));
    }

    // Best term GWA across all semesters (lower is better for PUP, higher for 4.0)
    let best_gwa = term_summaries
        .iter()
        .filter_map(|(_, _, _, s)| s.gwa)
        .reduce(|a, b| if scale == "pup" { a.min(b) } else { a.max(b) });

    let active_is_summer = active_sem
        .map(|s| is_summer_term(&s.name, &s.term_type))
        .unwrap_or(false);
    let active_summary = active_sem
        .and_then(|sem| term_summaries.iter().find(|(id, _, _, _)| id == &sem.id).map(|(_, _, _, s)| s.clone()))
        .unwrap_or_else(|| compute_gwa(&[], exclude_nstp, exclude_pe, &scale));

    let active_acad_units = active_summary.graded_units + active_summary.pending_units;
    let (load_status, load_message, min_units, max_units) = if active_is_summer {
        if active_acad_units < 2.0 {
            ("under", format!("Summer/Midyear requires 2–6 units (currently {:.0}u)", active_acad_units), 2.0, 6.0)
        } else if active_acad_units > 6.0 {
            ("over", format!("Exceeds PUP Summer/Midyear 6-unit maximum ({:.0}u / 6u)", active_acad_units), 2.0, 6.0)
        } else {
            ("valid", format!("Valid PUP Summer/Midyear load ({:.0}u of 2–6u)", active_acad_units), 2.0, 6.0)
        }
    } else {
        ("valid", format!("Regular semester ({:.0} academic units)", active_acad_units), 15.0, 24.0)
    };

    let is_personal_best = match (active_summary.gwa, best_gwa) {
        (Some(cur), Some(best)) => (cur - best).abs() < 0.0005 && term_summaries.len() >= 1,
        _ => false,
    };

    // Overall cumulative across all semesters
    let all_subjects: Vec<Subject> = semesters.iter().flat_map(|s| s.subjects.clone()).collect();
    let overall = compute_gwa(&all_subjects, exclude_nstp, exclude_pe, &scale);

    // Build chronological trend (oldest -> newest; UI stores newest first so reverse!)
    let mut trend = Vec::new();
    for (id, name, is_sum, sum) in term_summaries.iter().rev() {
        if let Some(g) = sum.gwa {
            trend.push(JsonValue::obj(vec![
                ("id", JsonValue::s(id.clone())),
                ("label", JsonValue::s(short_term_label(name))),
                ("fullName", JsonValue::s(name.clone())),
                ("isSummer", JsonValue::b(*is_sum)),
                ("gwa", JsonValue::n((g * 100.0).round() / 100.0)),
                ("units", JsonValue::n(sum.graded_units)),
            ]));
        }
    }

    // Grade distribution buckets (PUP scale)
    let mut b_top = 0_i64; // 1.00 - 1.25
    let mut b_high = 0_i64; // 1.50 - 1.75
    let mut b_mid = 0_i64; // 2.00 - 2.50
    let mut b_pass = 0_i64; // 2.75 - 3.00
    let mut b_other = 0_i64; // INC / 5.00 / Pending

    for s in &all_subjects {
        let g = s.grade_raw.trim().to_uppercase();
        if let Ok(v) = g.parse::<f64>() {
            if v <= 1.25 {
                b_top += 1;
            } else if v <= 1.75 {
                b_high += 1;
            } else if v <= 2.50 {
                b_mid += 1;
            } else if v <= 3.00 {
                b_pass += 1;
            } else {
                b_other += 1;
            }
        } else {
            b_other += 1;
        }
    }

    let remaining_program = (program_units - overall.graded_units).max(0.0);
    let program_solver = solve_target_gwa(
        overall.gwa,
        overall.graded_units,
        remaining_program,
        target_gwa,
        &scale,
    );
    let term_solver = solve_target_gwa(
        active_summary.gwa,
        active_summary.graded_units,
        active_summary.pending_units,
        target_gwa,
        &scale,
    );

    let trend_delta_text = if trend.len() >= 2 {
        let prev = trend[trend.len() - 2].f64_or("gwa", 0.0);
        let curr = trend[trend.len() - 1].f64_or("gwa", 0.0);
        let diff = curr - prev;
        if diff.abs() < 0.005 {
            format!("Steady at {:.2} from last term", curr)
        } else if (scale == "pup" && diff < 0.0) || (scale != "pup" && diff > 0.0) {
            format!("Improved by {:.2} from {:.2}", diff.abs(), prev)
        } else {
            format!("Shifted {:.2} from {:.2}", diff.abs(), prev)
        }
    } else {
        "Add previous terms to unlock your GPA trend curve".to_string()
    };

    JsonValue::obj(vec![
        ("scale", JsonValue::s(scale)),
        ("activeSemesterId", JsonValue::s(active_sem.map(|s| s.id.as_str()).unwrap_or(""))),
        ("activeSemesterName", JsonValue::s(active_sem.map(|s| s.name.as_str()).unwrap_or("This term"))),
        ("activeIsSummer", JsonValue::b(active_is_summer)),
        ("minUnits", JsonValue::n(min_units)),
        ("maxUnits", JsonValue::n(max_units)),
        ("loadStatus", JsonValue::s(load_status)),
        ("loadMessage", JsonValue::s(load_message)),
        ("current", summary_to_json(&active_summary)),
        ("overall", summary_to_json(&overall)),
        ("isPersonalBest", JsonValue::b(is_personal_best)),
        ("bestGwa", best_gwa.map(JsonValue::n).unwrap_or(JsonValue::Null)),
        ("targetGwa", JsonValue::n(target_gwa)),
        ("programUnits", JsonValue::n(program_units)),
        ("programProgressPct", JsonValue::n(if program_units > 0.0 {
            ((overall.graded_units / program_units) * 100.0).min(100.0).round()
        } else {
            0.0
        })),
        ("programSolver", program_solver),
        ("termSolver", term_solver),
        ("trend", JsonValue::Array(trend)),
        ("trendSummary", JsonValue::s(trend_delta_text)),
        (
            "distribution",
            JsonValue::Array(vec![
                JsonValue::obj(vec![("label", JsonValue::s("1.00–1.25")), ("count", JsonValue::i(b_top)), ("tone", JsonValue::s("good"))]),
                JsonValue::obj(vec![("label", JsonValue::s("1.50–1.75")), ("count", JsonValue::i(b_high)), ("tone", JsonValue::s("accent"))]),
                JsonValue::obj(vec![("label", JsonValue::s("2.00–2.50")), ("count", JsonValue::i(b_mid)), ("tone", JsonValue::s("info"))]),
                JsonValue::obj(vec![("label", JsonValue::s("2.75–3.00")), ("count", JsonValue::i(b_pass)), ("tone", JsonValue::s("warn"))]),
                JsonValue::obj(vec![("label", JsonValue::s("Pending/Other")), ("count", JsonValue::i(b_other)), ("tone", JsonValue::s("muted"))]),
            ]),
        ),
        (
            "semesters",
            JsonValue::Array(
                term_summaries
                    .into_iter()
                    .map(|(id, name, is_sum, s)| {
                        JsonValue::obj(vec![
                            ("id", JsonValue::s(id)),
                            ("name", JsonValue::s(name.clone())),
                            ("shortLabel", JsonValue::s(short_term_label(&name))),
                            ("isSummer", JsonValue::b(is_sum)),
                            ("gwa", s.gwa.map(|g| JsonValue::n((g * 100.0).round() / 100.0)).unwrap_or(JsonValue::Null)),
                            ("units", JsonValue::n(s.graded_units)),
                            ("posted", JsonValue::i(s.posted_count as i64)),
                            ("total", JsonValue::i(s.total_count as i64)),
                            ("allPassed", JsonValue::b(s.all_passed)),
                        ])
                    })
                    .collect(),
            ),
        ),
    ])
}

fn summary_to_json(s: &GwaSummary) -> JsonValue {
    JsonValue::obj(vec![
        (
            "gwa",
            s.gwa
                .map(|g| JsonValue::n((g * 100.0).round() / 100.0))
                .unwrap_or(JsonValue::Null),
        ),
        (
            "gwaText",
            JsonValue::s(s.gwa.map(|g| format!("{g:.2}")).unwrap_or_else(|| "--".to_string())),
        ),
        ("postedCount", JsonValue::i(s.posted_count as i64)),
        ("totalCount", JsonValue::i(s.total_count as i64)),
        ("gradedUnits", JsonValue::n(s.graded_units)),
        ("pendingUnits", JsonValue::n(s.pending_units)),
        ("allUnits", JsonValue::n(s.all_units)),
        ("worstGrade", s.worst_grade.map(JsonValue::n).unwrap_or(JsonValue::Null)),
        ("hasFailOrInc", JsonValue::b(s.has_fail_or_inc)),
        ("allPassed", JsonValue::b(s.all_passed)),
        ("standing", JsonValue::s(s.standing.clone())),
        ("tone", JsonValue::s(s.tone.clone())),
        ("latin", JsonValue::s(s.latin.clone())),
    ])
}

fn short_term_label(name: &str) -> String {
    let trimmed = name.trim();
    let low = trimmed.to_lowercase();
    let sem_tag = if low.contains("1st") || low.contains("first") {
        "1st"
    } else if low.contains("2nd") || low.contains("second") {
        "2nd"
    } else if low.contains("3rd") || low.contains("third") {
        "3rd"
    } else if low.contains("sum") || low.contains("mid") {
        "Sum"
    } else {
        ""
    };
    let year: String = trimmed
        .split(|c: char| !c.is_ascii_digit())
        .find(|s| s.len() == 4 && (s.starts_with("20") || s.starts_with("19")))
        .map(|y| y[2..4].to_string())
        .unwrap_or_default();

    if !sem_tag.is_empty() && !year.is_empty() {
        format!("{sem_tag} '{year}")
    } else if low.contains("current") || low == "this term" {
        if !year.is_empty() {
            format!("Cur '{year}")
        } else {
            "Current".to_string()
        }
    } else if !sem_tag.is_empty() {
        sem_tag.to_string()
    } else if trimmed.chars().count() <= 8 {
        trimmed.to_string()
    } else {
        let mut s: String = trimmed.chars().take(7).collect();
        s = s.trim_end().to_string();
        s.push('…');
        s
    }
}

/// Parses pasted PUPSIS Grades tables (Desktop TSV, Mobile expanded rows, or space/pipe rows).
pub fn parse_pupsis_grades(raw: &str) -> JsonValue {
    let lines: Vec<&str> = raw
        .lines()
        .map(|l| l.trim())
        .filter(|l| !l.is_empty())
        .collect();

    let mut out = Vec::new();
    let mut idx = 0_usize;

    while idx < lines.len() {
        let line = lines[idx];
        let low = line.to_lowercase();
        if low.starts_with("subject code")
            || low.starts_with("school year")
            || low.starts_with("gpa (")
            || low.starts_with("faculty name")
            || low.starts_with("course code")
            || low.starts_with("final grade")
            || low.starts_with("grade status")
        {
            idx += 1;
            continue;
        }

        // Strategy A: Tab-separated PUPSIS table
        if line.contains('\t') {
            let cols: Vec<&str> = line
                .split('\t')
                .map(|c| c.trim())
                .filter(|c| !c.is_empty() && *c != "+" && *c != "-")
                .collect();
            if let Some(code_pos) = cols.iter().position(|c| looks_like_subject_code(c)) {
                let code = normalize_code(cols[code_pos]);
                let title = cols.get(code_pos + 1).copied().unwrap_or(&code).to_string();
                let mut units = 3.0_f64;
                let mut grade_str = "1.50".to_string();
                let mut nums = Vec::new();
                for cell in &cols[code_pos + 2..] {
                    let up = cell.to_uppercase();
                    if matches!(up.as_str(), "INC" | "W" | "D" | "DRP") {
                        grade_str = up;
                    } else if let Ok(v) = cell.parse::<f64>() {
                        if v > 0.0 && v <= 6.0 {
                            nums.push(v);
                        }
                    }
                }
                if nums.len() >= 2 {
                    units = nums[0];
                    grade_str = format!("{:.2}", nums[1]);
                } else if nums.len() == 1 {
                    if (nums[0] * 4.0 - (nums[0] * 4.0).round()).abs() < 1e-6 && nums[0] <= 5.0 {
                        grade_str = format!("{:.2}", nums[0]);
                    } else {
                        units = nums[0];
                    }
                }
                out.push(subject_json(&code, &title, units, &grade_str));
                idx += 1;
                continue;
            }
        }

        // Strategy B: Plain line or Mobile expanded block
        let cleaned = strip_leading_row_num(line);
        if let Some((code, rest)) = extract_leading_code(cleaned) {
            let mut found_grade: Option<String> = None;
            let mut found_units: Option<f64> = None;
            let mut title_parts = Vec::new();

            for tok in rest.split(|c: char| c.is_whitespace() || c == '|' || c == ',') {
                let t = tok.trim();
                if t.is_empty() || t == "P" || t == "F" {
                    continue;
                }
                let up = t.to_uppercase();
                if matches!(up.as_str(), "INC" | "W" | "DRP") {
                    found_grade = Some(up);
                } else if is_pup_grade_token(t) && found_grade.is_none() {
                    if let Ok(g) = t.parse::<f64>() {
                        found_grade = Some(format!("{g:.2}"));
                    }
                } else if is_units_token(t) && found_units.is_none() {
                    if let Ok(u) = t.trim_end_matches('u').trim_end_matches('U').parse::<f64>() {
                        found_units = Some(u);
                    }
                } else {
                    title_parts.push(t);
                }
            }

            if found_grade.is_none() && found_units.is_none() {
                // Peek ahead up to 6 lines for mobile expanded PUPSIS layout
                for k in 1..=6 {
                    if idx + k >= lines.len() {
                        break;
                    }
                    let nxt = lines[idx + k];
                    let nxt_low = nxt.to_lowercase();
                    if extract_leading_code(strip_leading_row_num(nxt)).is_some() {
                        break;
                    }
                    if nxt_low.contains("units") {
                        if let Some(u) = first_number_in(nxt) {
                            found_units = Some(u);
                        }
                    }
                    if nxt_low.contains("final grade") || nxt_low.contains("grade") {
                        for tok in nxt.split_whitespace() {
                            let up = tok.to_uppercase();
                            if matches!(up.as_str(), "INC" | "W" | "DRP") {
                                found_grade = Some(up);
                            } else if is_pup_grade_token(tok) {
                                if let Ok(g) = tok.parse::<f64>() {
                                    found_grade = Some(format!("{g:.2}"));
                                }
                            }
                        }
                    }
                }
            }

            if found_grade.is_some() || found_units.is_some() {
                let title = if title_parts.is_empty() {
                    code.clone()
                } else {
                    title_parts.join(" ")
                };
                out.push(subject_json(
                    &code,
                    &title,
                    found_units.unwrap_or(3.0),
                    found_grade.as_deref().unwrap_or("1.50"),
                ));
            }
        }
        idx += 1;
    }

    JsonValue::Array(out)
}

fn subject_json(code: &str, title: &str, units: f64, grade: &str) -> JsonValue {
    let grade_val = if let Ok(n) = grade.parse::<f64>() {
        JsonValue::n((n * 100.0).round() / 100.0)
    } else {
        JsonValue::s(grade)
    };
    JsonValue::obj(vec![
        ("code", JsonValue::s(code)),
        ("title", JsonValue::s(title)),
        ("units", JsonValue::n(units)),
        ("grade", grade_val),
        ("excluded", JsonValue::b(is_nstp(code, title))),
    ])
}

fn strip_leading_row_num(s: &str) -> &str {
    let s = s.trim_start_matches(|c: char| c == '+' || c == '-' || c.is_whitespace());
    let mut chars = s.char_indices().peekable();
    let mut saw_digit = false;
    while let Some((_, c)) = chars.peek().copied() {
        if c.is_ascii_digit() {
            saw_digit = true;
            chars.next();
        } else {
            break;
        }
    }
    if saw_digit {
        if let Some((i, c)) = chars.peek().copied() {
            if c.is_whitespace() || c == '.' || c == ')' {
                return s[i..].trim_start_matches(|ch: char| ch.is_whitespace() || ch == '.' || ch == ')');
            }
        }
    }
    s
}

fn looks_like_subject_code(s: &str) -> bool {
    let trimmed = s.trim();
    if trimmed.len() < 4 || trimmed.len() > 14 {
        return false;
    }
    let mut letters = 0;
    let mut digits = 0;
    let mut saw_digit = false;
    for ch in trimmed.chars() {
        if ch.is_ascii_alphabetic() {
            if !saw_digit {
                letters += 1;
            }
        } else if ch.is_ascii_digit() {
            saw_digit = true;
            digits += 1;
        } else if ch != ' ' && ch != '-' {
            return false;
        }
    }
    (2..=8).contains(&letters) && (1..=5).contains(&digits)
}

fn normalize_code(s: &str) -> String {
    s.split_whitespace().collect::<Vec<_>>().join(" ").to_uppercase()
}

fn extract_leading_code(s: &str) -> Option<(String, String)> {
    let tokens: Vec<&str> = s.split_whitespace().collect();
    if tokens.is_empty() {
        return None;
    }
    // Single token like "MATH014" or "COMP-006"
    if looks_like_subject_code(tokens[0]) {
        return Some((normalize_code(tokens[0]), tokens[1..].join(" ")));
    }
    // Two tokens like "MATH 014" or "COMP 20073"
    if tokens.len() >= 2 {
        let combined = format!("{} {}", tokens[0], tokens[1]);
        if tokens[0].chars().all(|c| c.is_ascii_alphabetic())
            && tokens[0].len() >= 2
            && tokens[0].len() <= 8
            && tokens[1].chars().any(|c| c.is_ascii_digit())
            && looks_like_subject_code(&combined)
        {
            return Some((normalize_code(&combined), tokens[2..].join(" ")));
        }
    }
    None
}

fn is_pup_grade_token(t: &str) -> bool {
    if !t.contains('.') {
        return false;
    }
    let Ok(v) = t.parse::<f64>() else {
        return false;
    };
    (1.00..=3.00).contains(&v) && ((v * 4.0) - (v * 4.0).round()).abs() < 1e-6
        || (v - 5.00).abs() < 1e-6
}

fn is_units_token(t: &str) -> bool {
    let clean = t.trim_end_matches('u').trim_end_matches('U');
    let Ok(v) = clean.parse::<f64>() else {
        return false;
    };
    (1.0..=6.0).contains(&v) && (v - v.round()).abs() < 1e-6
}

fn first_number_in(s: &str) -> Option<f64> {
    for tok in s.split_whitespace() {
        if let Ok(v) = tok.trim_end_matches(':').parse::<f64>() {
            return Some(v);
        }
    }
    None
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn computes_pup_gwa_excluding_nstp() {
        let subs = vec![
            Subject { id: "1".into(), code: "COMP 006".into(), title: "DSA".into(), units: 3.0, grade_raw: "1.25".into(), excluded: false },
            Subject { id: "2".into(), code: "MATH 014".into(), title: "Calc".into(), units: 3.0, grade_raw: "1.50".into(), excluded: false },
            Subject { id: "3".into(), code: "CWTS 002".into(), title: "NSTP".into(), units: 3.0, grade_raw: "1.00".into(), excluded: false },
        ];
        let res = compute_gwa(&subs, true, false, "pup");
        assert!((res.gwa.unwrap() - 1.375).abs() < 1e-4);
        assert_eq!(res.graded_units, 6.0);
        assert!(res.all_passed);
    }

    #[test]
    fn target_gwa_solver_computes_exact_needed_grade() {
        // 30 units at 1.60, 30 units remaining, target 1.50 -> need 1.40
        let res = solve_target_gwa(Some(1.60), 30.0, 30.0, 1.50, "pup");
        assert!(res.bool_or("reachable", false));
        assert!((res.f64_or("needed", 0.0) - 1.40).abs() < 0.01);
    }

    #[test]
    fn parses_pupsis_tsv_and_plain_lines() {
        let sample = "COMP 20073\tData Structures and Algorithms\t3.0\t1.25\nMATH 014 Differential Calculus 3 1.50";
        let arr = parse_pupsis_grades(sample);
        let items = arr.as_array().unwrap();
        assert_eq!(items.len(), 2);
        assert_eq!(items[0].str_or("code", ""), "COMP 20073");
        assert!((items[0].f64_or("grade", 0.0) - 1.25).abs() < 1e-6);
        assert_eq!(items[1].str_or("code", ""), "MATH 014");
    }

    #[test]
    fn summer_term_enforces_two_to_six_unit_guide() {
        let ok_state = crate::json::parse(r#"{
            "academics": {
                "activeSemesterId": "sum1",
                "semesters": [{
                    "id": "sum1",
                    "name": "AY 2025-2026 · Summer / Midyear",
                    "termType": "summer",
                    "subjects": [
                        {"id":"1","code":"GEED 008","title":"Ethics","units":3,"grade":1.25},
                        {"id":"2","code":"GEED 009","title":"Rizal","units":3,"grade":1.50}
                    ]
                }]
            }
        }"#).unwrap();
        let rep = compute_grades_report(&ok_state);
        assert!(rep.bool_or("activeIsSummer", false));
        assert_eq!(rep.str_or("loadStatus", ""), "valid");
        assert_eq!(rep.f64_or("minUnits", 0.0), 2.0);
        assert_eq!(rep.f64_or("maxUnits", 0.0), 6.0);

        let over_state = crate::json::parse(r#"{
            "academics": {
                "activeSemesterId": "sum2",
                "semesters": [{
                    "id": "sum2",
                    "name": "Summer 2026",
                    "termType": "summer",
                    "subjects": [
                        {"id":"1","code":"SUB 1","title":"A","units":3,"grade":1.25},
                        {"id":"2","code":"SUB 2","title":"B","units":3,"grade":1.25},
                        {"id":"3","code":"SUB 3","title":"C","units":3,"grade":1.25}
                    ]
                }]
            }
        }"#).unwrap();
        assert_eq!(compute_grades_report(&over_state).str_or("loadStatus", ""), "over");
    }
}
