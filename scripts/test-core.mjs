#!/usr/bin/env node
/**
 * Comprehensive verification test suite for YUJIN's Desk v5.0 (Rust WASM + All 7 Desk Views)
 */
import assert from 'node:assert/strict';
import { createStarterState, hydrateState } from '../src/core/store.js';
import {
  initRustEngine,
  computeSnapshot,
  parseQuickDeadline,
  parsePupsisGrades,
  parsePupsisSchedule,
  exportIcs,
  resolveTheme,
  listThemePresets,
  encodeThemeCode,
  decodeThemeCode,
} from '../src/core/wasm-bridge.js';
import { DESK_SECTIONS, renderPixelNum, pixelIcon } from '../src/core/pixel-art.js';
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
assert.equal(snap.grades.trend.length, 3);
assert.equal(snap.schedule.hero.status, 'in_session');
assert.equal(snap.schedule.heatmap.length, 28);
assert.ok(snap.deadlines.ranked.length >= 5);
assert.ok(snap.finance.netWorth > 0);
assert.ok(snap.reminders.upcoming.length >= 1);
console.log('✓ 2. Full Rust snapshot verified (Grades, Trend, Schedule, Heatmap, Deadlines, Finance, Reminders)');

// 3. Natural language quick deadline parser
const q = parseQuickDeadline('quiz MATH 014 fri', ['MATH 014', 'COMP 006']);
assert.equal(q.kind, 'Quiz');
assert.equal(q.subject, 'MATH 014');
assert.ok(q.dueDate.length === 10);
console.log('✓ 3. Live natural-language deadline parser verified in Rust WASM');

// 4. PUPSIS Grades & Schedule parsers + ICS export
const parsedGrades = parsePupsisGrades('COMP 20073\tData Structures\t3.0\t1.25\nMATH 014 Calculus 3 1.50');
assert.equal(parsedGrades.length, 2);
const parsedSched = parsePupsisSchedule('COMP 006 | DSA | MWF 10:30AM-12:00PM | Lab 302');
assert.equal(parsedSched.length, 3);
const ics = exportIcs(state, 15);
assert.ok(ics.includes('BEGIN:VCALENDAR') && ics.includes('TRIGGER:-PT15M'));
console.log('✓ 4. PUPSIS Grades/Schedule Rust parsers & ICS VALARM export verified');

// 5. Theme Picker presets, WCAG contrast clamping & YJD1 share code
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
console.log('✓ 5. All 8 Desk Rooms + WCAG contrast clamp + YJD1 share code verified');

// 6. Lossless v4 -> v5 migration strips deprecated cat/AI/health/flashcard fields cleanly
const migrated = hydrateState({
  settings: { aiApiKey: 'secret', pawSfx: true, gradeScale: 'pup' },
  cat: { name: 'Mingming' },
  academics: { semesters: state.academics.semesters },
});
assert.equal(migrated.version, 5);
assert.equal(migrated.cat, undefined);
assert.equal(migrated.settings.aiApiKey, undefined);
assert.equal(migrated.settings.pawSfx, undefined);
console.log('✓ 6. Lossless v4→v5 migration cleanly removes deprecated cat/AI fields');

// 7. Render EVERY single view + subtab and verify zero removed features appear
const ui = { schedMode: 'day', schedDay: 'Mon', tasksSub: 'priority', finSub: 'cashflow', notesSub: 'notes', deskSub: 'themes' };
const renders = [
  renderTodayView(state, snap, ui),
  renderScheduleView(state, snap, { ...ui, schedMode: 'day' }),
  renderScheduleView(state, snap, { ...ui, schedMode: 'week' }),
  renderGradesView(state, snap),
  renderTasksView(state, snap, { ...ui, tasksSub: 'priority' }),
  renderTasksView(state, snap, { ...ui, tasksSub: 'split' }),
  renderTasksView(state, snap, { ...ui, tasksSub: 'apps' }),
  renderTasksView(state, snap, { ...ui, tasksSub: 'tips' }),
  renderFinanceView(state, snap, { ...ui, finSub: 'cashflow' }),
  renderFinanceView(state, snap, { ...ui, finSub: 'invest' }),
  renderNotesView(state, snap, { ...ui, notesSub: 'notes' }),
  renderNotesView(state, snap, { ...ui, notesSub: 'journal' }),
  renderDeskView(state, snap, { ...ui, deskSub: 'themes' }, { presets, activeTheme: presets[0], shareCode: code }),
  renderDeskView(state, snap, { ...ui, deskSub: 'reminders' }, { presets, activeTheme: presets[0], shareCode: code }),
  renderDeskView(state, snap, { ...ui, deskSub: 'motion' }, { presets, activeTheme: presets[0], shareCode: code }),
  renderDeskView(state, snap, { ...ui, deskSub: 'sync' }, { presets, activeTheme: presets[0], shareCode: code }),
];

for (const [idx, html] of renders.entries()) {
  assert.ok(html.length > 400, `Render #${idx} unexpectedly short`);
  assert.ok(!/Mingming|Body & Mind|Personal Trainer|Flashcards|Decision Helper|Ask AI/i.test(html), `Removed feature leaked in render #${idx}`);
}
assert.equal(DESK_SECTIONS.length, 7);
assert.ok(renderPixelNum('1.28').includes('<svg'));
assert.ok(pixelIcon('today').includes('<svg'));
console.log(`✓ 7. All ${renders.length} views & subtabs rendered cleanly with ZERO removed features`);
console.log('\nALL V5.0 RUST WASM + FULL-VIEW TESTS PASSED! ✓');
