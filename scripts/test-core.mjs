#!/usr/bin/env node
/**
 * Comprehensive verification test suite for YUJIN's Desk v5.3 (Rust WASM + All 7 Desk Views)
 */
import assert from 'node:assert/strict';
import {
  createStarterState,
  hydrateState,
  MOOD_OPTIONS,
  encodeScheduleBlock,
  decodeScheduleBlock,
} from '../src/core/store.js';
import {
  initRustEngine,
  computeSnapshot,
  parseQuickDeadline,
  exportIcs,
  resolveTheme,
  listThemePresets,
  encodeThemeCode,
  decodeThemeCode,
} from '../src/core/wasm-bridge.js';
import { DESK_SECTIONS, renderPixelNum, pixelIcon } from '../src/core/pixel-art.js';
import { MUSIC_TRACKS, NOISE_COLORS } from '../src/core/sound.js';
import { TIME_PHASES, resolveTimePhase } from '../src/modules/desk-banner.js';
import { renderTodayView } from '../src/modules/today.js';
import { renderScheduleView } from '../src/modules/schedule.js';
import { renderGradesView } from '../src/modules/grades.js';
import { renderTasksView } from '../src/modules/tasks.js';
import { renderFinanceView } from '../src/modules/finance.js';
import { renderNotesView } from '../src/modules/notes.js';
import { renderDeskView } from '../src/modules/desk.js';

const mode = await initRustEngine();
assert.equal(mode, 'rust-wasm', 'Must initialize real Rust WebAssembly engine');
console.log('✓ 1. Rust WebAssembly engine instantiated cleanly (rust-wasm)');

const state = createStarterState();
const snap = computeSnapshot(state, { todayIso: '2026-11-30', wdIdx: 0, nowMins: 8 * 60 });
assert.equal(snap.ok, true);
assert.equal(snap.engine, 'rust-core-5.0');
assert.ok(snap.grades.current.gwa > 1.0 && snap.grades.current.gwa < 1.6);
assert.equal(snap.grades.isPersonalBest, true);
assert.ok(snap.grades.trend.length >= 3);
assert.equal(snap.schedule.hero.status, 'in_session');
assert.equal(snap.schedule.heatmap.length, 28);
assert.ok(snap.deadlines.ranked.length >= 5);
assert.ok(snap.finance.netWorth > 0);
assert.ok(snap.reminders.upcoming.length >= 1);
console.log('✓ 2. Full Rust snapshot verified (Grades, Trend, Schedule, Heatmap, Deadlines, Finance, Reminders)');

// 3. PUP Summer / Midyear term 2u-6u guide validation & clean Current Semester label
const summerState = structuredClone(state);
const summerSem = summerState.academics.semesters.find((s) => s.termType === 'summer' || /summer|midyear/i.test(s.name));
assert.ok(summerSem, 'Starter state should include a Summer / Midyear term');
summerState.academics.activeSemesterId = summerSem.id;
const summerSnapValid = computeSnapshot(summerState, { todayIso: '2026-11-30', wdIdx: 0, nowMins: 8 * 60 });
assert.equal(summerSnapValid.grades.activeIsSummer, true);
assert.equal(summerSnapValid.grades.minUnits, 2);
assert.equal(summerSnapValid.grades.maxUnits, 6);
assert.equal(summerSnapValid.grades.loadStatus, 'valid');

const curLabelState = structuredClone(state);
curLabelState.academics.semesters[0].name = 'Current Semester';
const curLabelSnap = computeSnapshot(curLabelState, { todayIso: '2026-11-30', wdIdx: 0, nowMins: 8 * 60 });
assert.equal(curLabelSnap.grades.semesters[0].shortLabel, 'Current');

summerSem.subjects = [{ id: 's-u1', code: 'PE 001', title: 'Mini', units: 1, grade: 1.25 }];
assert.equal(computeSnapshot(summerState, { todayIso: '2026-11-30', wdIdx: 0, nowMins: 8 * 60 }).grades.loadStatus, 'under');

summerSem.subjects = [
  { id: 's-o1', code: 'COMP 101', title: 'Course A', units: 3, grade: 1.25 },
  { id: 's-o2', code: 'COMP 102', title: 'Course B', units: 3, grade: 1.50 },
  { id: 's-o3', code: 'GEED 103', title: 'Course C', units: 2, grade: 1.25 },
];
assert.equal(computeSnapshot(summerState, { todayIso: '2026-11-30', wdIdx: 0, nowMins: 8 * 60 }).grades.loadStatus, 'over');
console.log('✓ 3. PUP Summer / Midyear 2u–6u guide & compact short term labels verified in Rust WASM');

// 4. Natural language quick deadline parser + ICS export
const q = parseQuickDeadline('quiz MATH 014 fri', ['MATH 014', 'COMP 006']);
assert.equal(q.kind, 'Quiz');
assert.equal(q.subject, 'MATH 014');
const ics = exportIcs(state, 15);
assert.ok(ics.includes('BEGIN:VCALENDAR') && ics.includes('TRIGGER:-PT15M'));
console.log('✓ 4. Natural-language deadline parser & ICS VALARM export verified in Rust WASM');

// 5. Theme Picker presets, WCAG contrast clamping & YJD1 share code
const presets = listThemePresets();
assert.equal(presets.length, 8);
for (const p of presets) {
  assert.ok(p.contrast.ink >= 7.0);
  assert.ok(p.contrast.muted >= 4.5);
  assert.ok(p.contrast.accent >= 3.2);
}
const code = encodeThemeCode({ name: 'Study Gold', accentHue: 42, lightness: 12, pattern: 'dots', corners: 'pixel', cardStyle: 'filled', glow: 'full' });
assert.equal(decodeThemeCode(code).name, 'Study Gold');
console.log('✓ 5. All 8 Desk Rooms + WCAG contrast clamp + YJD1 share code verified');

// 6. Lossless hydration normalizes applications (id/notes/docs), preserves custom tips & Mood/Growth/Grace + Quick Presets + Waitlist
const migrated = hydrateState({
  settings: { aiApiKey: 'secret', pawSfx: true, gradeScale: 'pup', lowBatteryMode: true, commuteBufferMins: 30 },
  cat: { name: 'Mingming' },
  growth: {
    moods: [{ date: '2026-11-30', mood: 'grateful', note: 'Great study session' }],
    habits: [{ id: 'my_h1', title: 'Read 10 pages', why: 'Wind down gently', doneDates: ['2026-11-29'], graceDates: ['2026-11-30'], weeklyFocus: true }],
    lastSundayReset: '2026-11-29',
  },
  academics: {
    semesters: state.academics.semesters,
    applications: [{ title: 'Legacy App Without ID', docs: ['COR', { name: 'COG', done: true }] }],
    tips: [{ id: 'custom-tip-1', category: 'life', title: 'Stretch Every Hour', note: 'Walk 2 mins.', custom: true }],
  },
});
assert.equal(migrated.cat, undefined);
assert.equal(migrated.settings.lowBatteryMode, true);
assert.equal(migrated.settings.commuteBufferMins, 30);
assert.ok(migrated.academics.applications[0].id.length > 3, 'Legacy app without ID must receive normalized ID');
assert.equal(migrated.academics.applications[0].docs.length, 2);
assert.equal(migrated.academics.applications[0].docs[0].name, 'COR');
assert.ok(migrated.growth.habits.some((h) => h.id === 'my_h1' && h.graceDates.includes('2026-11-30') && h.weeklyFocus === true));
assert.equal(migrated.growth.lastSundayReset, '2026-11-29');
assert.ok(migrated.finance.quickPresets.length >= 5);
assert.ok(migrated.finance.waitlist.length >= 1);
assert.ok(migrated.academics.tips.some((t) => t.id === 'custom-tip-1' && t.category === 'life'));
console.log('✓ 6. Lossless hydration preserves Low-Battery, Commute Buffer, Grace Days, Weekly Focus, Quick Presets & Waitlist');

// 7. Time-of-Day, 9+ Music Tracks, 6 Calibrated Color Noises & Privacy-Safe Blockmate Schedule Codec
assert.equal(TIME_PHASES.length, 4);
assert.ok(MUSIC_TRACKS.length >= 10, 'Must have Off + at least 9 musical tracks');
assert.ok(NOISE_COLORS.length >= 7, 'Must have Off + 6 noise colors (White, Pink, Brown, Green, Blue, Violet)');
for (const nc of NOISE_COLORS.filter((x) => x.id !== 'off')) {
  assert.ok(nc.when && nc.when.length > 20, `Noise color ${nc.id} must have clear when-to-use description`);
}
assert.equal(MOOD_OPTIONS.length, 6);

const blockCode = encodeScheduleBlock(state.academics.schedule, 'BSCS 2-1 Block');
assert.ok(blockCode.startsWith('YJD-SCHED1.'), 'Schedule block code must use YJD-SCHED1. prefix');
const decodedBlock = decodeScheduleBlock(blockCode);
assert.equal(decodedBlock.label, 'BSCS 2-1 Block');
assert.equal(decodedBlock.classes.length, state.academics.schedule.length);
assert.equal(decodedBlock.classes[0].code, state.academics.schedule[0].code);
// Ensure ZERO private data (grades, finance, notes) is inside the encoded payload
const rawDecodedJson = Buffer.from(blockCode.slice('YJD-SCHED1.'.length).replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8');
assert.ok(!/Pag-IBIG|allowance|journal|minGwa/i.test(rawDecodedJson), 'Schedule share code must contain ONLY class schedules');
console.log(`✓ 7. Audio library + Privacy-safe Blockmate Schedule Codec (${decodedBlock.classes.length} classes roundtrip) verified`);

// 8. Render EVERY single view + subtab and enforce v5.4 contracts
const ui = { schedMode: 'day', schedDay: 'Mon', tasksSub: 'priority', tipsCat: 'all', finSub: 'cashflow', notesSub: 'notes', deskSub: 'themes' };
const todayHtml = renderTodayView(state, snap, ui);
const todaySectoMonScrubHtml = renderTodayView(state, snap, {
  ...ui,
  sectoDay: 'Mon',
  sectoMode: '24h',
  sectoScrubMins: 8 * 60 + 15, // inside MATH 014 (7:30-9:00) -> elapsed-vs-remaining split!
  sectoSelectedId: 'tb_mon_study',
});
const lowBatState = structuredClone(state);
lowBatState.settings.lowBatteryMode = true;
const todayLowBatHtml = renderTodayView(lowBatState, snap, ui);
const schedDayHtml = renderScheduleView(state, snap, { ...ui, schedMode: 'day' });
const gradesHtml = renderGradesView(state, snap);
const summerGradesHtml = renderGradesView(summerState, summerSnapValid);
const tasksAppsHtml = renderTasksView(state, snap, { ...ui, tasksSub: 'apps' });
const tasksTipsHtml = renderTasksView(state, snap, { ...ui, tasksSub: 'tips' });
const financeCashHtml = renderFinanceView(state, snap, { ...ui, finSub: 'cashflow' });
const financeInvHtml = renderFinanceView(state, snap, { ...ui, finSub: 'invest' });
const notesHtml = renderNotesView(state, snap, { ...ui, notesSub: 'notes' });
const notesGrowthHtml = renderNotesView(state, snap, { ...ui, notesSub: 'growth' });
const deskMotionHtml = renderDeskView(state, snap, { ...ui, deskSub: 'motion' }, { presets, activeTheme: presets[0], shareCode: code });

assert.ok(/SECTOGRAPH/i.test(todayHtml) && /yd-secto-svg/.test(todayHtml) && /yd-secto-hatch/.test(todayHtml), 'Today must render Sectograph with hatched commute buffers');
assert.ok(/data-action="secto-mode" data-mode="live"/.test(todayHtml), 'Sectograph must include 12h Live rolling mode');
assert.ok(/data-action="cycle-commute-buffer"/.test(todayHtml) && /data-action="secto-style"/.test(todayHtml), 'Sectograph must include commute buffer & Rounded/Crisp toggles');
assert.ok(/data-action="secto-scrub"/.test(todayHtml) && /data-action="open-add-block"/.test(todayHtml), 'Sectograph must include time scrubber & Time Block creator');
assert.ok(/yd-secto-elapsed/.test(todaySectoMonScrubHtml) && /yd-secto-inspector/.test(todaySectoMonScrubHtml) && /data-action="nudge-block"/.test(todaySectoMonScrubHtml), 'Sectograph must render elapsed split & in-place Sector Inspector with live -15m/+15m controls');
assert.ok(/DAY BALANCE/.test(todaySectoMonScrubHtml) && /free gap/.test(todaySectoMonScrubHtml), 'Sectograph must render Day Balance bar and free-gap timeline rows');
assert.ok(/data-action="toggle-low-battery"/.test(todayHtml) && /data-action="open-sunday-reset"/.test(todayHtml), 'Today must include Low-Battery & Sunday Reset buttons');
assert.ok(/LOW-BATTERY DAY MODE/i.test(todayLowBatHtml) && /TODAY'S ESSENTIALS \(TOP 2\)/.test(todayLowBatHtml), 'Low-Battery mode must collapse Due Soon to top 2 essentials');
assert.ok(/UPCOMING MILESTONES/i.test(todayHtml) && /THIS WEEK'S SMALL WINS/i.test(todayHtml), 'Today must render Exam Quiet Pace & Small Wins cards');
assert.ok(/data-action="toggle-habit-grace"/.test(todayHtml), 'Today must render compassionate Grace day button');
assert.ok(/data-action="open-share-block"/.test(schedDayHtml), 'Schedule must include Share Block button');
assert.ok(/data-action="sort-semesters"/.test(gradesHtml) && /data-action="arrange-semesters"/.test(gradesHtml), 'Grades must include Auto-Sort & Arrange terms');
assert.ok(!/FINANCE\s*(&amp;|&)\s*SAVINGS SNAPSHOT/i.test(gradesHtml), 'Finance Snapshot must NOT appear in Grades');
assert.ok(/data-action="edit-app"/.test(tasksAppsHtml) && /data-action="add-app-doc"/.test(tasksAppsHtml) && /yd-app-notes/.test(tasksAppsHtml), 'Applications must show Notes, Edit & Add doc');
assert.ok(/1-TAP QUICK EXPENSES/i.test(financeCashHtml) && /data-action="tap-expense-preset"/.test(financeCashHtml), 'Finance must render 1-Tap Quick Expense Presets');
assert.ok(/48-HOUR IMPULSE PAUSE WAITLIST/i.test(financeCashHtml) && /data-action="waitlist-skip"/.test(financeCashHtml), 'Finance must render 48-Hour Impulse Waitlist');
assert.ok(/MOOD TRACKER/i.test(notesGrowthHtml) && /Grace Rest/i.test(notesGrowthHtml), 'Notes Growth subtab must render Grace Rest 3-state habit tracker');
assert.ok(/COLOR NOISE LAB/i.test(deskMotionHtml) && /Pink Noise/.test(deskMotionHtml) && /Brown Noise/.test(deskMotionHtml) && /Green Noise/.test(deskMotionHtml), 'Desk Music & FX must render Color Noise Lab');

const renders = [
  todayHtml,
  todaySectoMonScrubHtml,
  todayLowBatHtml,
  schedDayHtml,
  renderScheduleView(state, snap, { ...ui, schedMode: 'week' }),
  gradesHtml,
  summerGradesHtml,
  renderTasksView(state, snap, { ...ui, tasksSub: 'priority' }),
  renderTasksView(state, snap, { ...ui, tasksSub: 'split' }),
  tasksAppsHtml,
  tasksTipsHtml,
  financeCashHtml,
  financeInvHtml,
  notesHtml,
  renderNotesView(state, snap, { ...ui, notesSub: 'journal' }),
  notesGrowthHtml,
  renderDeskView(state, snap, { ...ui, deskSub: 'themes' }, { presets, activeTheme: presets[0], shareCode: code }),
  renderDeskView(state, snap, { ...ui, deskSub: 'reminders' }, { presets, activeTheme: presets[0], shareCode: code }),
  deskMotionHtml,
  renderDeskView(state, snap, { ...ui, deskSub: 'sync' }, { presets, activeTheme: presets[0], shareCode: code }),
];

for (const [idx, html] of renders.entries()) {
  assert.ok(html.length > 400, `Render #${idx} unexpectedly short`);
  assert.ok(!/Mingming|Body & Mind|Personal Trainer|Flashcards|Decision Helper|Ask AI|LaTeX|PUPSIS Sync|open-pupsis-hub/i.test(html), `Removed feature leaked in render #${idx}`);
}
assert.equal(DESK_SECTIONS.length, 7);
assert.ok(renderPixelNum('₱42,500').includes('<svg'));
console.log(`✓ 8. All ${renders.length} views & subtabs verified cleanly with ZERO removed feature leaks`);
console.log('\nALL V5.4.0 RUST WASM + HOROLOGICAL SECTOGRAPH TESTS PASSED! ✓');
