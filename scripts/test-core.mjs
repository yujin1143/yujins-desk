#!/usr/bin/env node
/**
 * Comprehensive verification test suite for YUJIN's Desk v5.6 (Rust WASM + You Hub + UX Suite)
 */
import assert from 'node:assert/strict';
import {
  createStarterState,
  createFreshEmptyState,
  hydrateState,
  markDeletedId,
  unmarkDeletedId,
  todayISO,
  MOOD_OPTIONS,
  encodeScheduleBlock,
  decodeScheduleBlock,
} from '../src/core/store.js';
import { renderQrSvg } from '../src/core/qr.js';
import {
  parseIcsCalendar,
  buildGoogleCalendarTemplateUrl,
} from '../src/core/gcal.js';
import {
  smartMergeStates,
  createPairingCode,
  parsePairingCode,
  encodeDeskTransferCode,
  decodeDeskTransferCode,
} from '../src/core/sync.js';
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
assert.ok(/class="yd-secto-head"/.test(todayHtml) && /class="yd-secto-head-info"/.test(todayHtml), 'Sectograph must use responsive .yd-secto-head & .yd-secto-head-info header wrapper');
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
  renderDeskView(state, snap, { ...ui, deskSub: 'account' }, { presets, activeTheme: presets[0], shareCode: code }),
];

for (const [idx, html] of renders.entries()) {
  assert.ok(html.length > 400, `Render #${idx} unexpectedly short`);
  assert.ok(
    !/Mingming|Body & Mind|Personal Trainer|Flashcards|Decision Helper|Ask AI|LaTeX|PUPSIS Sync|open-pupsis-hub|Sign in with Google|google-signin|save-google-config|appDataFolder|data-provider="gdrive"/i.test(html),
    `Removed feature or Google OAuth leaked in render #${idx}`,
  );
}
assert.equal(DESK_SECTIONS.length, 7);
assert.ok(renderPixelNum('₱42,500').includes('<svg'));
console.log(`✓ 8. All ${renders.length} views & subtabs verified cleanly with ZERO removed feature or Google OAuth leaks`);

// 9. Calendar (.ics + Deep Link) & Conflict-Free Multi-Platform Smart Merge (GitHub Gist / Supabase / Zero-Cloud)
const todayCompact = todayISO(0).replace(/-/g, '');
const sampleIcs = [
  'BEGIN:VCALENDAR',
  'VERSION:2.0',
  'BEGIN:VEVENT',
  'UID:gcal-oneoff-1@google.com',
  `DTSTART:${todayCompact}T130000`,
  `DTEND:${todayCompact}T143000`,
  'SUMMARY:Thesis Advising with Prof. Reyes',
  'LOCATION:PUP Main Room 405',
  'DESCRIPTION:Bring Chapter 2 draft\\, printed.',
  'END:VEVENT',
  'BEGIN:VEVENT',
  'UID:gcal-weekly-1@google.com',
  `DTSTART:${todayCompact}T160000`,
  `DTEND:${todayCompact}T173000`,
  'RRULE:FREQ=WEEKLY;BYDAY=MO,WE',
  'SUMMARY:Org Weekly Sync',
  'LOCATION:Google Meet',
  'END:VEVENT',
  'END:VCALENDAR',
].join('\r\n');

const parsedIcs = parseIcsCalendar(sampleIcs);
assert.equal(parsedIcs.length, 3, 'Should parse 1 one-off event + 2 weekly recurring instances (Mon, Wed)');
assert.equal(parsedIcs[0].title, 'Thesis Advising with Prof. Reyes');
assert.equal(parsedIcs[0].start, '13:00');
assert.equal(parsedIcs[0].end, '14:30');
assert.ok(parsedIcs.some((e) => e.day === 'Mon' && e.title === 'Org Weekly Sync'));
assert.ok(parsedIcs.some((e) => e.day === 'Wed' && e.title === 'Org Weekly Sync'));

const gcalUrl = buildGoogleCalendarTemplateUrl({
  title: 'MATH 014',
  date: '2026-12-06',
  start: '07:30',
  end: '09:00',
  location: 'Room 302',
  details: 'Quiz prep',
});
assert.ok(gcalUrl.startsWith('https://calendar.google.com/calendar/render?'));
assert.ok(gcalUrl.includes('20261206T073000%2F20261206T090000') || gcalUrl.includes('20261206T073000/20261206T090000'));

// Simulate concurrent offline edits on Device A (Windows) & Device B (Android)
const devA = createStarterState();
const devB = createStarterState();
const sharedTaskToDelete = devA.academics.tasks[0].id;
markDeletedId(devA, sharedTaskToDelete);
devA.academics.tasks = devA.academics.tasks.filter((t) => t.id !== sharedTaskToDelete);
devA.academics.tasks.push({ id: 't_win_only', title: 'Windows Task', bucket: 'academic', dueDate: '2026-12-10', done: false });
devA.growth.habits[0].doneDates.push('2026-12-01');
devA.growth.moods.push({ date: '2026-12-01', mood: 'calm', note: 'Windows check-in' });
devA.sync.ghToken = 'ghp_secret_local_token_never_leak';

devB.finance.transactions.push({ id: 'tx_android_only', type: 'expense', amount: 85, category: 'Food', note: 'Jeep & coffee', date: '2026-12-02' });
devB.growth.habits[0].graceDates.push('2026-12-02');
devB.growth.moods.push({ date: '2026-12-02', mood: 'focused', note: 'Android check-in' });
devB.academics.gcalEvents.push(parsedIcs[0]);

const merged = smartMergeStates(devA, devB, Date.now() + 5000);
assert.ok(merged.academics.tasks.some((t) => t.id === 't_win_only'), 'Windows task must survive merge');
assert.ok(!merged.academics.tasks.some((t) => t.id === sharedTaskToDelete), 'Deleted task tombstone must prevent resurrection');
assert.ok(merged.finance.transactions.some((t) => t.id === 'tx_android_only'), 'Android expense must survive merge');
assert.ok(merged.growth.habits[0].doneDates.includes('2026-12-01'), 'Windows habit check-in must survive merge');
assert.ok(merged.growth.habits[0].graceDates.includes('2026-12-02'), 'Android habit grace day must survive merge');
assert.ok(merged.growth.moods.some((m) => m.date === '2026-12-01') && merged.growth.moods.some((m) => m.date === '2026-12-02'), 'Both devices moods must union cleanly');
assert.ok(merged.academics.gcalEvents.some((e) => e.title === 'Thesis Advising with Prof. Reyes'), 'Imported .ics events must merge cleanly');

// Instant Zero-Cloud Transfer Code (YJD-DESK1.) strips secret tokens & roundtrips cleanly
const transferCode = encodeDeskTransferCode(devA);
assert.ok(transferCode.startsWith('YJD-DESK1.'), 'Transfer code must use YJD-DESK1. prefix');
const decodedTransfer = decodeDeskTransferCode(transferCode);
assert.ok(!JSON.stringify(decodedTransfer).includes('ghp_secret_local_token_never_leak'), 'Transfer code must NEVER embed secret sync tokens');
assert.ok(decodedTransfer.academics.tasks.some((t) => t.id === 't_win_only'));

// Legacy gdrive state hydrates cleanly to github and strips clientId
const legacyGdrive = hydrateState({
  sync: { provider: 'gdrive', deviceName: 'Old Phone' },
  google: { clientId: 'legacy.apps.googleusercontent.com', icsUrl: 'https://calendar.google.com/calendar/ical/test/basic.ics' },
});
assert.equal(legacyGdrive.sync.provider, 'github', 'Legacy gdrive provider must migrate cleanly to github');
assert.equal(legacyGdrive.google.clientId, undefined, 'Legacy OAuth clientId must be stripped on hydrate');
assert.equal(legacyGdrive.google.icsUrl, 'https://calendar.google.com/calendar/ical/test/basic.ics');

// Pairing Code supports GitHub Private Gist + Calendar .ics URL
devA.sync.provider = 'github';
devA.sync.gistId = 'gist_abc123';
devA.google.icsUrl = 'https://calendar.google.com/calendar/ical/test/basic.ics';
const pairCode = createPairingCode(devA);
const parsedPair = parsePairingCode(pairCode);
assert.equal(parsedPair.provider, 'github');
assert.equal(parsedPair.ghToken, 'ghp_secret_local_token_never_leak');
assert.equal(parsedPair.gistId, 'gist_abc123');
assert.equal(parsedPair._google.icsUrl, 'https://calendar.google.com/calendar/ical/test/basic.ics');

// UI Assertions: Sync & Calendar view + Sectograph GCAL event + "+ GCal ↗"
const deskSyncHtml = renders[renders.length - 1];
assert.ok(/data-action="import-gcal-ics"/.test(deskSyncHtml) && /data-form="sync-gcal-ics-url"/.test(deskSyncHtml), 'Account & Sync view must render 0-setup .ics import & URL sync');
assert.ok(/data-action="sync-provider" data-provider="github"/.test(deskSyncHtml) && /data-action="sync-provider" data-provider="supabase"/.test(deskSyncHtml) && /data-action="copy-transfer-code"/.test(deskSyncHtml), 'Account & Sync view must render GitHub Gist, Supabase & Instant Transfer Code');

const gcalState = createStarterState();
gcalState.academics.gcalEvents = parsedIcs;
const sectoGcalHtml = renderTodayView(gcalState, snap, {
  ...ui,
  sectoDay: 'Mon',
  sectoMode: 'pm',
  sectoSelectedId: parsedIcs.find((e) => e.day === 'Mon').id,
});
assert.ok(/Org Weekly Sync/.test(sectoGcalHtml) && /is-gcal/.test(sectoGcalHtml), 'Sectograph must plot imported calendar events with GCAL badge');
assert.ok(/data-action="delete-gcal-event"/.test(sectoGcalHtml), 'Sectograph inspector must allow hiding an imported calendar event');
assert.ok(/calendar\.google\.com\/calendar\/render/.test(todaySectoMonScrubHtml), 'Sectograph inspector must offer 1-tap + GCal link on classes/blocks');
console.log('✓ 9. Calendar (.ics + Deep Link), Conflict-Free Smart Merge, Legacy Migration, YJD-DESK1. Transfer & UI verified');

// 10. v5.6.1 You Hub, Offline QR SVG Generator, Fresh Empty State, Collapsible Today & Sectograph Resize Knob
const qrShort = renderQrSvg(pairCode, { size: 196 });
assert.ok(qrShort.startsWith('<svg') && qrShort.includes('yd-qr-svg') && qrShort.includes('<path'), 'QR generator must render crisp SVG for pairing codes');
const qrBlock = renderQrSvg(blockCode, { size: 176 });
assert.ok(qrBlock.startsWith('<svg') && qrBlock.includes('yd-qr-svg'), 'QR generator must render crisp SVG for Blockmate schedule codes');
assert.equal(renderQrSvg('X'.repeat(2000)), '', 'QR generator must gracefully return empty string for oversized payloads');

const fresh = createFreshEmptyState(devA);
assert.equal(fresh.settings.isDemoData, false);
assert.equal(fresh.settings.dismissedWelcome, true);
assert.equal(fresh.academics.schedule.length, 0);
assert.equal(fresh.academics.tasks.length, 0);
assert.equal(fresh.finance.transactions.length, 0);
assert.equal(fresh.google.icsUrl, 'https://calendar.google.com/calendar/ical/test/basic.ics', 'Fresh Empty State must preserve Calendar .ics & Sync settings');
assert.equal(fresh.sync.ghToken, 'ghp_secret_local_token_never_leak', 'Fresh Empty State must preserve Sync credentials');

markDeletedId(fresh, 'undo_test_1');
assert.ok(fresh.meta.deletedIds.includes('undo_test_1'));
unmarkDeletedId(fresh, 'undo_test_1');
assert.ok(!fresh.meta.deletedIds.includes('undo_test_1'), 'unmarkDeletedId must remove tombstone for Universal Undo');

assert.equal(DESK_SECTIONS[6].label, 'You', '7th navigation section must be dedicated You hub');
assert.equal(DESK_SECTIONS[6].icon, 'user');

const youDefaultHtml = renderDeskView(state, snap, { ...ui, deskSub: '' }, { presets, activeTheme: presets[0], shareCode: code });
assert.ok(/<h1 class="yd-title">You<\/h1>/.test(youDefaultHtml), 'You section must render You title');
assert.ok(/data-form="save-profile"/.test(youDefaultHtml) && /data-action="show-pairing-qr"/.test(youDefaultHtml) && /data-action="start-fresh-desk"/.test(youDefaultHtml), 'You Account hub must render Profile form, Pairing QR & Fresh Start');

assert.ok(/WELCOME · SAMPLE SEMESTER LOADED/.test(todayHtml) && /data-action="start-fresh-desk"/.test(todayHtml), 'Today must show First-Time Sample Data Fresh Start banner by default');
const collapsedState = structuredClone(state);
collapsedState.settings.todayCollapsed = ['milestones', 'growth', 'wins', 'classes'];
const todayCollapsedHtml = renderTodayView(collapsedState, snap, ui);
assert.ok((todayCollapsedHtml.match(/yd-ribbon-card/g) || []).length >= 3, 'Collapsed Today sections must render sleek 1-line summary ribbons');
assert.ok(/id="yd-secto-resize-knob"/.test(todaySectoMonScrubHtml), 'Selected Time Block on Sectograph must render direct end-edge drag resize knob');
console.log('✓ 10. You Hub, Offline QR SVG, Fresh Start, Universal Undo, Collapsible Ribbons & Sectograph Resize Knob verified');
console.log('\nALL V5.6.1 RUST WASM + YOU HUB + ZERO-OAUTH + SECTOGRAPH TESTS PASSED! ✓');
