#!/usr/bin/env node
/**
 * Comprehensive verification test suite for YUJIN's Desk v5.1 (Rust WASM + All 7 Desk Views)
 */
import assert from 'node:assert/strict';
import { createStarterState, hydrateState } from '../src/core/store.js';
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
import { MUSIC_TRACKS } from '../src/core/sound.js';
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

// Verify "Current Semester" shortens cleanly to "Current" (never "Current Seme")
const curLabelState = structuredClone(state);
curLabelState.academics.semesters[0].name = 'Current Semester';
const curLabelSnap = computeSnapshot(curLabelState, { todayIso: '2026-11-30', wdIdx: 0, nowMins: 8 * 60 });
assert.equal(curLabelSnap.grades.semesters[0].shortLabel, 'Current');

// Test under-load (< 2u) and over-load (> 6u)
summerSem.subjects = [{ id: 's-u1', code: 'PE 001', title: 'Mini', units: 1, grade: 1.25 }];
const summerSnapUnder = computeSnapshot(summerState, { todayIso: '2026-11-30', wdIdx: 0, nowMins: 8 * 60 });
assert.equal(summerSnapUnder.grades.loadStatus, 'under');

summerSem.subjects = [
  { id: 's-o1', code: 'COMP 101', title: 'Course A', units: 3, grade: 1.25 },
  { id: 's-o2', code: 'COMP 102', title: 'Course B', units: 3, grade: 1.50 },
  { id: 's-o3', code: 'GEED 103', title: 'Course C', units: 2, grade: 1.25 },
];
const summerSnapOver = computeSnapshot(summerState, { todayIso: '2026-11-30', wdIdx: 0, nowMins: 8 * 60 });
assert.equal(summerSnapOver.grades.loadStatus, 'over');
console.log('✓ 3. PUP Summer / Midyear 2u–6u guide & compact short term labels verified in Rust WASM');

// 4. Natural language quick deadline parser
const q = parseQuickDeadline('quiz MATH 014 fri', ['MATH 014', 'COMP 006']);
assert.equal(q.kind, 'Quiz');
assert.equal(q.subject, 'MATH 014');
assert.ok(q.dueDate.length === 10);
console.log('✓ 4. Live natural-language deadline parser verified in Rust WASM');

// 5. ICS calendar export with VALARM reminders
const ics = exportIcs(state, 15);
assert.ok(ics.includes('BEGIN:VCALENDAR') && ics.includes('TRIGGER:-PT15M'));
console.log('✓ 5. ICS VALARM export verified in Rust WASM');

// 6. Theme Picker presets, WCAG contrast clamping & YJD1 share code
const presets = listThemePresets();
assert.equal(presets.length, 8);
for (const p of presets) {
  assert.ok(p.contrast.ink >= 7.0, `Ink contrast failed on ${p.id}`);
  assert.ok(p.contrast.muted >= 4.5, `Muted contrast failed on ${p.id}`);
  assert.ok(p.contrast.accent >= 3.2, `Accent contrast failed on ${p.id}`);
}
const customTheme = resolveTheme({ id: 'custom', accentHue: 210, lightness: 50, pattern: 'stars', corners: 'pixel', cardStyle: 'tinted', glow: 'full' });
assert.ok(customTheme.contrast.ink >= 7.0);
const code = encodeThemeCode({ name: 'Study Gold', accentHue: 42, lightness: 12, pattern: 'dots', corners: 'pixel', cardStyle: 'filled', glow: 'full' });
assert.ok(code.startsWith('YJD1.'));
const decoded = decodeThemeCode(code);
assert.equal(decoded.name, 'Study Gold');
console.log('✓ 6. All 8 Desk Rooms + WCAG contrast clamp + YJD1 share code verified');

// 7. Lossless v4 -> v5 migration strips deprecated cat/AI/health/flashcard fields & preserves custom tips
const migrated = hydrateState({
  settings: { aiApiKey: 'secret', pawSfx: true, gradeScale: 'pup' },
  cat: { name: 'Mingming' },
  academics: {
    semesters: state.academics.semesters,
    tips: [{ id: 'custom-tip-1', category: 'life', title: 'Stretch Every Hour', note: 'Walk 2 minutes between sprints.', custom: true }],
  },
});
assert.equal(migrated.version, 5);
assert.equal(migrated.cat, undefined);
assert.equal(migrated.settings.aiApiKey, undefined);
assert.equal(migrated.settings.pawSfx, undefined);
assert.ok(migrated.academics.tips.some((t) => t.id === 'custom-tip-1' && t.category === 'life'), 'Custom life tip must survive hydration');
console.log('✓ 7. Lossless migration removes legacy cat/AI fields while preserving custom tips');

// 8. Time-of-Day ambience & 6-track Music Jukebox
assert.equal(TIME_PHASES.length, 4);
assert.equal(resolveTimePhase('morning').id, 'morning');
assert.equal(resolveTimePhase('noon').id, 'noon');
assert.equal(resolveTimePhase('sunset').id, 'sunset');
assert.equal(resolveTimePhase('midnight').id, 'midnight');
assert.ok(MUSIC_TRACKS.length >= 6, 'Must have at least 6 lively music tracks');
console.log(`✓ 8. Time-of-Day ambience (4 phases) & ${MUSIC_TRACKS.length}-track Desk Jukebox verified`);

// 9. Render EVERY single view + subtab and enforce v5.1.1 layout/feature contracts
const ui = { schedMode: 'day', schedDay: 'Mon', tasksSub: 'priority', tipsCat: 'all', finSub: 'cashflow', notesSub: 'notes', deskSub: 'themes' };
const gradesHtml = renderGradesView(state, snap);
const summerGradesHtml = renderGradesView(summerState, summerSnapValid);
const tasksTipsHtml = renderTasksView(state, snap, { ...ui, tasksSub: 'tips' });
const financeCashHtml = renderFinanceView(state, snap, { ...ui, finSub: 'cashflow' });
const financeInvHtml = renderFinanceView(state, snap, { ...ui, finSub: 'invest' });
const notesHtml = renderNotesView(state, snap, { ...ui, notesSub: 'notes' });
const deskMotionHtml = renderDeskView(state, snap, { ...ui, deskSub: 'motion' }, { presets, activeTheme: presets[0], shareCode: code });

assert.ok(!/FINANCE\s*(&amp;|&)\s*SAVINGS SNAPSHOT/i.test(gradesHtml), 'Finance Snapshot must NOT appear in Grades');
assert.ok(!/PUPSIS Sync|open-pupsis-hub/i.test(gradesHtml), 'PUPSIS Sync must be removed from Grades');
assert.ok(/2u–6u|2u-6u|Summer|Midyear/i.test(summerGradesHtml), 'Summer Grades view must render 2u–6u guide banner');

assert.ok(/FINANCE\s*(&amp;|&)\s*SAVINGS SNAPSHOT/i.test(financeCashHtml), 'Finance Snapshot must live in Finance');
assert.ok(/data-action="edit-inv"/i.test(financeInvHtml), 'Finance Holdings must include Edit button');
assert.ok(/data-action="edit-budget"/i.test(financeCashHtml), 'Finance must allow editing budget cap');

assert.ok(/data-action="open-add-tip"/i.test(tasksTipsHtml), 'Tasks Tips must include + Add Tip button');
assert.ok(/Life Tips/i.test(tasksTipsHtml) && /Academic/i.test(tasksTipsHtml), 'Tasks Tips must support Academic & Life tips');

assert.ok(!/LaTeX|\\frac|\\int/i.test(notesHtml), 'Notes must have zero LaTeX syntax or references');
assert.ok(/Cozy Jazz Trio/i.test(deskMotionHtml) && /Sunny Bossa/i.test(deskMotionHtml), 'Desk Studio must render lively multi-track jukebox');
assert.ok(/Morning Sunlight/i.test(deskMotionHtml) && /Midnight/i.test(deskMotionHtml), 'Desk Studio must render Time-of-Day lighting picker');

const renders = [
  renderTodayView(state, snap, ui),
  renderScheduleView(state, snap, { ...ui, schedMode: 'day' }),
  renderScheduleView(state, snap, { ...ui, schedMode: 'week' }),
  gradesHtml,
  summerGradesHtml,
  renderTasksView(state, snap, { ...ui, tasksSub: 'priority' }),
  renderTasksView(state, snap, { ...ui, tasksSub: 'split' }),
  renderTasksView(state, snap, { ...ui, tasksSub: 'apps' }),
  tasksTipsHtml,
  financeCashHtml,
  financeInvHtml,
  notesHtml,
  renderNotesView(state, snap, { ...ui, notesSub: 'journal' }),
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
assert.ok(pixelIcon('today').includes('<svg'));
console.log(`✓ 9. All ${renders.length} views & subtabs verified with ZERO removed/LaTeX/PUPSIS-Sync leaks`);
console.log('\nALL V5.1.1 RUST WASM + FULL-VIEW TESTS PASSED! ✓');
