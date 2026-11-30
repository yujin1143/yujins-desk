#!/usr/bin/env node
/**
 * Verification tests for Mingming v3 core logic:
 * - PUP GWA & Honors calculation + mobile PUPSIS parser + MWF/TTH/12:00NN schedule parser
 * - Chrome Extension URL-hash PUPSIS import
 * - Automated Priority Marker & Tip #13 Batching
 * - Notes -> Flashcards & Practice Problems generator
 * - 5-Cat Section Squad (Mingming, Mochi, Chai, Oreo, Matcha) + 8 pixel gear items
 * - Personal Trainer (plan generator, sleep/mood readiness, live workout UI, Coach Matcha AI)
 */

import assert from 'node:assert/strict';
import { createStarterState, detectDeviceName, todayISO } from '../src/core/store.js';
import {
  createPairingCode,
  isSyncConfigured,
  parsePairingCode,
  smartSync,
} from '../src/core/sync.js';
import {
  SAMPLE_PUPSIS_GRADES,
  SAMPLE_PUPSIS_MULTI_SEM,
  SAMPLE_PUPSIS_SCHEDULE,
  computeCumulativeGWA,
  computeGWA,
  detectSemesterHeader,
  parseHashPupsisPayload,
  parsePupsisGrades,
  parsePupsisMultiSemester,
  parsePupsisSchedule,
} from '../src/core/pupsis.js';
import { renderLatexExpr, renderMathHTML } from '../src/core/latex.js';
import { applyStudyIntegrationToState, extractStudyFile, integrateStudyTextOffline } from '../src/core/file-ai.js';
import { buildPriorityQueue, groupTasksForBatching, scoreTask } from '../src/core/priority.js';
import { CAT_COATS, CAT_HATS, getSectionCat, renderPixelCatSVG } from '../src/core/cat.js';
import { buildGoogleCalendarClassUrl, generateScheduleICS, parseICSFile } from '../src/core/calendar.js';
import {
  computeAllSectionStats,
  computeGpaStats,
  renderAcademicsStatsTab,
  renderFinanceStatsTab,
  renderGpaStatsCard,
  renderHealthStatsTab,
  renderNotesStatsTab,
  renderOverallProgressStrip,
} from '../src/core/stats.js';
import { computeFitnessReadiness, detectAndLogNewPRs, generateWorkoutPlan } from '../src/modules/fitness.js';
import { renderHome } from '../src/modules/home.js';
import { renderAcademics } from '../src/modules/academics.js';
import { renderNotes } from '../src/modules/notes.js';
import { renderFinance } from '../src/modules/finance.js';
import { renderHealth } from '../src/modules/health.js';
import { chatWithCat, generateStudyFromNotesOffline, renderAI, runLocalDecision } from '../src/modules/ai.js';

// 1. Desktop PUPSIS grades + NSTP exclusion
const parsedGrades = parsePupsisGrades(SAMPLE_PUPSIS_GRADES);
assert.equal(parsedGrades.length, 5, 'Should parse 5 sample PUPSIS grade rows');
assert.equal(parsedGrades.find((s) => s.code === 'CWTS 002').excluded, true);

const gwaRes = computeGWA(parsedGrades, { excludeNstp: true, excludePe: false, scale: 'pup' });
assert.equal(gwaRes.totalUnits, 11);
assert.ok(Math.abs(gwaRes.gwa - 14 / 11) < 0.0001);

// 2. Mobile expanded PUPSIS grades block
const mobilePaste = `
- 7 MATH 014 Differential Calculus
Faculty Name NOBLES, B.
Units 3.0
Sect Code BSE 1-2
Final Grade 1.50
Grade Status P
`;
const parsedMobile = parsePupsisGrades(mobilePaste);
assert.equal(parsedMobile.length, 1, 'Should parse mobile expanded PUPSIS block');
assert.equal(parsedMobile[0].code, 'MATH 014');
assert.equal(parsedMobile[0].units, 3);
assert.equal(parsedMobile[0].grade, 1.5);

// 3. PUPSIS Schedule parser (M/TH, TTH, MWF, 12:00NN, TBA)
const parsedSched = parsePupsisSchedule(SAMPLE_PUPSIS_SCHEDULE);
assert.equal(parsedSched.length, 8, 'M/TH(2) + TTH(2) + MWF(3) + TBA(1) = 8 slots');
assert.ok(parsedSched.some((c) => c.code === 'COMP 006' && c.day === 'Thu' && c.end === '12:00'), 'Should parse 12:00NN noon');
assert.ok(parsedSched.some((c) => c.code === 'ECON 101' && c.day === 'Fri' && c.mode === 'Online'), 'Should expand MWF');
assert.ok(parsedSched.some((c) => c.day === 'TBA' && c.mode === 'TBA'), 'Should detect TBA');

// 4. Chrome Extension URL-hash payload
const hashRes = parseHashPupsisPayload(`#pupsis-grades=${encodeURIComponent(SAMPLE_PUPSIS_GRADES)}`);
assert.equal(hashRes.kind, 'grades');
assert.equal(parsePupsisGrades(hashRes.raw).length, 5);

// 5. Starter state honors + priority + batching
const starter = createStarterState();
const curSemRes = computeGWA(starter.academics.semesters[0].subjects, { excludeNstp: true, excludePe: false, scale: 'pup' });
assert.ok(curSemRes.standing.includes("President's Lister"));
const cumRes = computeCumulativeGWA(starter.academics.semesters, { excludeNstp: true, excludePe: false, scale: 'pup' });
assert.ok(cumRes.latin.includes('Laude'));

const examScore = scoreTask({ title: 'Midterm', kind: 'Exam', dueDate: todayISO(10), fixed: true, effortMins: 45 });
assert.ok(examScore.score >= 70 && examScore.reasons.some((r) => r.includes('prep early')));
assert.ok(buildPriorityQueue(starter).length >= 6);
assert.ok(groupTasksForBatching(starter.academics.tasks).length >= 3);

// 6. Notes -> Flashcards & Practice Problems generator
const studyGen = generateStudyFromNotesOffline(starter.notes.items[0]);
assert.ok(studyGen.flashcards.length >= 2, `Expected >=2 flashcards from cheat sheet, got ${studyGen.flashcards.length}`);
assert.ok(studyGen.problems.length >= 1, 'Expected at least 1 math drill from derivative note');

// 7. 5-Cat Section Squad + multi-frame sprites & 8 gear items (incl. headband & bowtie)
const expectedSquad = [
  ['home', 'Mingming', 'tabby', 'beanie'],
  ['academics', 'Mochi', 'calico', 'glasses'],
  ['notes', 'Chai', 'chai', 'sprout'],
  ['finance', 'Oreo', 'tuxedo', 'bowtie'],
  ['health', 'Matcha', 'matcha', 'headband'],
];
for (const [tab, name, coat, hat] of expectedSquad) {
  const c = getSectionCat(starter, tab);
  assert.equal(c.name, name, `Expected ${name} on ${tab}`);
  assert.equal(c.coat, coat, `Expected coat ${coat} on ${tab}`);
  assert.equal(c.hat, hat, `Expected hat ${hat} on ${tab}`);
}
assert.ok(CAT_HATS.headband && CAT_HATS.bowtie, 'Should include gym sweatband and finance bowtie');
for (const coat of Object.keys(CAT_COATS)) {
  for (const hat of Object.keys(CAT_HATS)) {
    for (const pose of ['sit', 'blink', 'walk0', 'walk1', 'sleep', 'study', 'happy', 'think', 'drag']) {
      const svg = renderPixelCatSVG({ coat, hat, pose });
      assert.ok(svg.includes('<svg'), `Bad SVG for ${coat}/${hat}/${pose}`);
    }
  }
}

// 8. Personal Trainer: workout plan generator, readiness, per-set weight logging & Auto-PR detection
const bw3 = generateWorkoutPlan({ goal: 'general', equipment: 'bodyweight', daysPerWeek: 3 });
const db4 = generateWorkoutPlan({ goal: 'strength', equipment: 'dumbbells', daysPerWeek: 4 });
const gym5 = generateWorkoutPlan({ goal: 'strength', equipment: 'gym', daysPerWeek: 5 });
assert.equal(bw3.length, 3);
assert.equal(db4.length, 4);
assert.equal(gym5.length, 5);
assert.ok(gym5.every((d) => d.exercises.length >= 3), 'Every generated workout day should have >=3 exercises');

const readyDefault = computeFitnessReadiness(starter);
assert.ok(readyDefault.status.includes('GREEN') || readyDefault.status.includes('READY'));

const tiredState = structuredClone(starter);
tiredState.health.sleepLogs = [{ id: 'sl_low', date: todayISO(0), hours: 4.5, quality: 2 }];
const readyTired = computeFitnessReadiness(tiredState);
assert.equal(readyTired.status, 'LIGHT / RECOVERY DAY', 'Should recommend recovery day when sleep < 5.8h');

const trainerHtml = renderHealth(starter, { healthSub: 'trainer', workoutSession: null, restTimer: { active: false, remainingSec: 0 } });
assert.ok(trainerHtml.includes('Personal Trainer') && trainerHtml.includes('Start Session'));

const firstDay = starter.health.fitness.plan[0];
const activeSession = {
  dayId: firstDay.id,
  title: firstDay.title,
  startedAt: Date.now() - 60000,
  exercises: [
    {
      ...firstDay.exercises[0],
      name: 'Bench Press',
      setRows: [
        { done: true, weight: '40kg', reps: '8' },
        { done: true, weight: '45kg', reps: '6' },
      ],
    },
    {
      ...firstDay.exercises[1],
      name: 'Push-ups',
      setRows: [{ done: true, weight: 'BW', reps: '24' }], // beats starter PR of 18 reps!
    },
  ],
};
const activeHtml = renderHealth(starter, {
  healthSub: 'trainer',
  workoutSession: activeSession,
  restTimer: { active: true, remainingSec: 45 },
});
assert.ok(activeHtml.includes('Live Session:') && activeHtml.includes('data-set-field="weight"') && activeHtml.includes('mm-rest-readout'));

const prState = structuredClone(starter);
const prRes = detectAndLogNewPRs(prState, activeSession);
assert.equal(prRes.totalVolumeKg, 40 * 8 + 45 * 6, 'Should calculate exact total kg volume');
assert.ok(prRes.newPrs.some((p) => p.exercise === 'Bench Press' && p.value === 45 && p.unit === 'kg'), 'Should auto-log weighted Bench Press PR');
assert.ok(prRes.newPrs.some((p) => p.value === 24 && p.unit === 'reps'), 'Should auto-upgrade Push-ups rep PR from 18 to 24');

// 9. Google Calendar integration (.ics export + round-trip import + 1-click GCal URL)
const gcalUrl = buildGoogleCalendarClassUrl(starter.academics.schedule[0]);
assert.ok(gcalUrl.startsWith('https://calendar.google.com/calendar/render?action=TEMPLATE') && gcalUrl.includes('RRULE%3AFREQ%3DWEEKLY'), 'Bad GCal template URL: ' + gcalUrl);
const icsOut = generateScheduleICS(starter.academics.schedule, starter.academics.tasks, { includeTasks: true });
assert.ok(icsOut.includes('BEGIN:VCALENDAR') && icsOut.includes('RRULE:FREQ=WEEKLY') && icsOut.includes('MATH 014'));
const parsedFromIcs = parseICSFile(icsOut);
assert.ok(parsedFromIcs.length >= 5, `Expected >=5 class events round-tripped from ICS, got ${parsedFromIcs.length}`);
assert.ok(parsedFromIcs.some((c) => c.code === 'MATH 014' && c.start === '07:30'));

// 10. GPA Statistics & All-Section Progress Analytics
const gpaStats = computeGpaStats(starter);
assert.equal(gpaStats.chronological.length, 2, 'Should include both semesters chronologically');
assert.ok(gpaStats.gradedCount >= 10, 'Should count all graded non-excluded subjects across semesters');
const allStats = computeAllSectionStats(starter);
assert.ok(allStats.academics.tasksTotal > 0 && allStats.finance.netStash > 0 && allStats.health.prCount >= 3);
assert.ok(renderOverallProgressStrip(starter).includes('Overall Life Progress'));
assert.ok(renderGpaStatsCard(starter).includes('Semester-by-Semester'));
assert.ok(renderAcademicsStatsTab(starter).includes('Spaced Repetition Mastery'));
assert.ok(renderNotesStatsTab(starter).includes('Top Note #Tags'));
assert.ok(renderFinanceStatsTab(starter).includes('Investment Allocation'));
assert.ok(renderHealthStatsTab(starter).includes('Recent Workout Volume'));

// 11. Section-Specialist Roaming Cat AI chat & Offline Decision Helper
const buyReply = await chatWithCat(starter, 'can I buy headphones for 9500?', 'finance');
assert.ok(buyReply.reply.includes('SKIP / WAIT'), `Unexpected Oreo buy reply: ${buyReply.reply}`);
const stressReply = await chatWithCat(starter, "I'm so overwhelmed and tired", 'health');
assert.ok(stressReply.action?.nav === 'health');
const gwaReply = await chatWithCat(starter, 'what moves my GWA?', 'academics');
assert.ok(gwaReply.reply.includes('GWA'));
const dormWorkoutReply = await chatWithCat(starter, 'give me a 10m dorm workout', 'health');
assert.ok(dormWorkoutReply.reply.includes('10-Min') || dormWorkoutReply.reply.includes('Push-ups'), `Unexpected Matcha dorm workout reply: ${dormWorkoutReply.reply}`);
const postureReply = await chatWithCat(starter, 'fix my study desk posture', 'health');
assert.ok(postureReply.reply.includes('Wall Angels') || postureReply.reply.includes('Posture'), `Unexpected Matcha posture reply: ${postureReply.reply}`);
assert.equal(runLocalDecision(starter, 'buy', { item: 'Pad', price: 50, need: 'need' }).verdict, 'SAFE TO BUY');

// 12. Previous / Multi-Semester PUPSIS Transcript Parser
assert.equal(detectSemesterHeader('School Year 2425 - First Semester'), 'AY 2024-2025 · 1st Sem');
assert.equal(detectSemesterHeader('Second Semester AY 2023-2024'), 'AY 2023-2024 · 2nd Sem');
assert.equal(detectSemesterHeader('Summer 2025'), 'AY 2025 · Summer');
const multiGroups = parsePupsisMultiSemester(SAMPLE_PUPSIS_MULTI_SEM);
assert.equal(multiGroups.length, 2, 'Should parse 2 separate previous semesters from multi-sem paste');
assert.equal(multiGroups[0].name, 'AY 2024-2025 · 1st Sem');
assert.equal(multiGroups[1].name, 'AY 2024-2025 · 2nd Sem');
assert.equal(multiGroups[0].subjects.length, 5);
assert.equal(multiGroups[1].subjects.length, 5);

// 13. Offline LaTeX Math Renderer (fractions, roots, integrals, summations, matrices, currency & XSS safety)
const quadHtml = renderLatexExpr('x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}', true);
assert.ok(quadHtml.includes('mm-math-display') && quadHtml.includes('mm-frac') && quadHtml.includes('mm-sqrt') && quadHtml.includes('±'));
const intHtml = renderMathHTML('Evaluate $$\\int_{0}^{\\pi} \\sin(x)\\,dx = 2$$ and $\\sum_{i=1}^{n} i = \\frac{n(n+1)}{2}$.');
assert.ok(intHtml.includes('∫') && intHtml.includes('π') && intHtml.includes('∑') && intHtml.includes('mm-frac'));
const matHtml = renderLatexExpr('\\begin{bmatrix} 1 & 2 \\\\ 3 & 4 \\end{bmatrix}', true);
assert.ok(matHtml.includes('mm-mat') && matHtml.includes('mm-mat-cell'));
const safeHtml = renderMathHTML('<script>alert(1)</script> Price is $50 to $60 and $x^2 + 1$.');
assert.ok(!safeHtml.includes('<script>') && safeHtml.includes('&lt;script&gt;') && safeHtml.includes('$50 to $60') && safeHtml.includes('<sup'));

// 14. Student File Upload Extractor & AI/Offline Study Integrator (Notes + Flashcards + Practice Problems)
const mockTxt = `MATH 014 Integrals Reviewer
Power Rule for Integrals: \\int x^n dx = \\frac{x^{n+1}}{n+1} + C
Fundamental Theorem of Calculus: Connects differentiation and integration on [a, b].
Q: What is the derivative of sin(x)?
A: cos(x)
Problem 1: Evaluate $\\int_0^2 3x^2\\,dx$.
Hint: Use the reverse power rule.
Solution: $$[x^3]_0^2 = 8 - 0 = 8$$
`;
const extractedTxt = await extractStudyFile({ name: 'MATH014_Integrals.md', type: 'text/markdown', size: mockTxt.length, text: async () => mockTxt });
const integrated = integrateStudyTextOffline(extractedTxt, { targetDeck: 'MATH 014', makeNote: true, makeCards: true, makeProblems: true });
assert.ok(integrated.note && integrated.note.tags.includes('math'), 'Should create tagged math note');
assert.ok(integrated.flashcards.length >= 2, `Expected >=2 flashcards from uploaded file, got ${integrated.flashcards.length}`);
assert.ok(integrated.problems.length >= 1, `Expected >=1 practice problem from uploaded file, got ${integrated.problems.length}`);

const testState = structuredClone(starter);
const counts = applyStudyIntegrationToState(testState, integrated);
assert.equal(counts.addedNote, true);
assert.ok(counts.addedCards >= 2 && counts.addedProblems >= 1);

// 15. v4.2 Multi-Platform Auto-Sync (GitHub Private Gist, Supabase, 1-Tap Pairing, Bi-Directional smartSync)
assert.ok(typeof detectDeviceName() === 'string' && detectDeviceName().length > 0);
const syncBase = createStarterState();
assert.equal(isSyncConfigured(syncBase), false, 'Fresh state should start local-only');

// GitHub Gist 1-Tap Pairing Code round-trip
syncBase.sync.provider = 'github';
syncBase.sync.ghToken = 'ghp_test_token_123456';
syncBase.sync.gistId = 'abc987gist';
assert.equal(isSyncConfigured(syncBase), true);
const ghPair = createPairingCode(syncBase);
assert.ok(ghPair.startsWith('YUJIN-PAIR:'));
const ghParsed = parsePairingCode(ghPair);
assert.equal(ghParsed.provider, 'github');
assert.equal(ghParsed.ghToken, 'ghp_test_token_123456');
assert.equal(ghParsed.gistId, 'abc987gist');

// Supabase 1-Tap Pairing Code round-trip
syncBase.sync.provider = 'supabase';
syncBase.sync.url = 'https://demo.supabase.co';
syncBase.sync.anonKey = 'anon_demo_key';
syncBase.sync.syncId = 'yujin-sync-2026';
assert.equal(isSyncConfigured(syncBase), true);
const sbPair = createPairingCode(syncBase);
const sbParsed = parsePairingCode(sbPair);
assert.equal(sbParsed.provider, 'supabase');
assert.equal(sbParsed.url, 'https://demo.supabase.co');
assert.equal(sbParsed.anonKey, 'anon_demo_key');
assert.equal(sbParsed.syncId, 'yujin-sync-2026');

// Mocked Bi-Directional smartSync (newest wins + never uploads local API keys/tokens)
const origFetch = globalThis.fetch;
let uploadedBody = null;
let mockRemote = null;
globalThis.fetch = async (url, opts = {}) => {
  const method = (opts.method || 'GET').toUpperCase();
  if (method === 'PATCH' || method === 'POST') {
    uploadedBody = JSON.parse(opts.body);
    mockRemote = JSON.parse(uploadedBody.files['yujins-desk-sync.json'].content);
    return { ok: true, status: 200, json: async () => ({ id: 'gist_mock_1', updated_at: new Date().toISOString() }) };
  }
  if (!mockRemote) return { ok: false, status: 404, json: async () => ({}) };
  return {
    ok: true,
    status: 200,
    json: async () => ({
      id: 'gist_mock_1',
      updated_at: new Date(mockRemote.meta.updatedAt).toISOString(),
      files: { 'yujins-desk-sync.json': { content: JSON.stringify(mockRemote), truncated: false } },
    }),
  };
};

try {
  // 15a. Local push when cloud is empty + secret stripping check
  const pcState = createStarterState();
  pcState.sync = { ...pcState.sync, provider: 'github', ghToken: 'ghp_secret', gistId: 'gist_mock_1', deviceName: 'Windows PC' };
  pcState.settings.aiApiKey = 'AIza_DO_NOT_UPLOAD';
  pcState.meta = { updatedAt: 100000, lastDevice: 'Windows PC' };
  const r1 = await smartSync(pcState);
  assert.equal(r1.action, 'pushed');
  assert.equal(mockRemote.settings.aiApiKey, '', 'AI API key must NEVER be uploaded');
  assert.equal(mockRemote.sync.ghToken, '', 'GitHub token must NEVER be uploaded');

  // 15b. Phone with older timestamp auto-pulls PC state while keeping its own local secrets
  const phoneState = createStarterState();
  phoneState.sync = { ...phoneState.sync, provider: 'github', ghToken: 'ghp_phone_secret', gistId: 'gist_mock_1', deviceName: 'Android Phone' };
  phoneState.settings.aiApiKey = 'local_phone_ai_key';
  phoneState.meta = { updatedAt: 50000, lastDevice: 'Android Phone' };
  const r2 = await smartSync(phoneState);
  assert.equal(r2.action, 'pulled');
  assert.equal(r2.fromDevice, 'Windows PC');
  assert.equal(r2.state.settings.aiApiKey, 'local_phone_ai_key', 'Local AI key must be preserved on pull');
  assert.equal(r2.state.sync.ghToken, 'ghp_phone_secret', 'Local GitHub token must be preserved on pull');

  // 15c. Equal timestamps -> noop
  const r3 = await smartSync(pcState);
  assert.equal(r3.action, 'noop');
} finally {
  globalThis.fetch = origFetch;
}

// 16. Exhaustive Render Coverage: every tab & every subtab (catches template-literal / GWA regressions!)
const mockUi = {
  acadSub: 'priority', notesSub: 'notes', financeSub: 'budget', healthSub: 'trainer',
  prioFixedOnly: false, taskBatchMode: false, appCategory: 'All', noteTag: '', noteQuery: '',
  selectedMood: 'calm', fcDeck: 'All', fcIdx: 0, fcFlipped: false, ppIdx: 0, ppShowHint: false, ppShowSol: false, ppScratch: '',
  whatIfTarget: 1.50, whatIfUnits: 18, simMonthly: 1000, simRate: 7, simYears: 5,
  aiDecisionMode: 'next', aiBuyInputs: {}, aiDecisionResult: null, aiLastQuestion: '', aiChatReply: '', aiLoading: false,
  fileUploadBusy: false, fileUploadStatus: '', workoutSession: null, restTimer: { active: false, remainingSec: 0 },
  breathing: { active: false, phase: 'Ready', cls: '', sec: 4, step: 0 },
};
assert.ok(renderHome(starter).includes("Today's Desk"));
for (const acadSub of ['priority', 'tasks', 'gwa', 'schedule', 'apps', 'study', 'tips', 'stats']) {
  const html = renderAcademics(starter, { ...mockUi, acadSub });
  assert.ok(html.length > 500, `Academics subtab ${acadSub} rendered empty`);
  if (acadSub === 'gwa') {
    assert.ok(html.includes('Cumulative') && html.includes('All Semesters'), 'GWA tab missing core content');
  }
}
for (const notesSub of ['notes', 'journal', 'stats']) {
  assert.ok(renderNotes(starter, { ...mockUi, notesSub }).length > 300);
}
for (const financeSub of ['budget', 'goals', 'invest', 'stats']) {
  assert.ok(renderFinance(starter, { ...mockUi, financeSub }).length > 300);
}
for (const healthSub of ['trainer', 'physical', 'mental', 'stats']) {
  assert.ok(renderHealth(starter, { ...mockUi, healthSub }).length > 300);
}
assert.ok(renderAI(starter, mockUi).includes('AI Lab'));

console.log('ALL V4.2.1 CORE, SYNC & FULL-RENDER TESTS PASSED! ✓');
