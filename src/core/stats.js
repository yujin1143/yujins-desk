/* ==========================================================================
   YUJIN's Desk — Cross-Section Statistics & GPA Analytics Engine
   Pure, dependency-free analytics + cozy notebook bar/trend visualizations
   for Today's Desk, GPA/GWA, Academics, Notes, Finance, and Fitness & Mind.
   ========================================================================== */

import { computeCumulativeGWA, computeGWA } from './pupsis.js';
import { todayISO } from './store.js';
import { esc, fmtMoney } from './utils.js';

/**
 * Computes rich GPA/GWA analytics across all semesters:
 * - Semester-by-semester trend (ordered chronologically)
 * - Grade distribution counts (1.00, 1.25, 1.50, 1.75, 2.00, 2.25+)
 * - Units earned vs. excluded + honors gap
 */
export function computeGpaStats(state) {
  const opts = {
    excludeNstp: state.settings.excludeNstp,
    excludePe: state.settings.excludePe,
    scale: state.settings.gradeScale || 'pup',
  };
  const semesters = state.academics.semesters || [];
  // Most recent is index 0, so reverse for chronological left->right chart
  const chronological = [...semesters].reverse().map((sem) => {
    const res = computeGWA(sem.subjects || [], opts);
    return {
      id: sem.id,
      name: sem.name,
      shortName: sem.name.replace(/^AY\s*/i, '').slice(0, 18),
      gwa: res.gwa,
      totalUnits: res.totalUnits,
      allUnits: res.allUnits,
      standing: res.standing,
      standingTone: res.standingTone,
    };
  });

  const cum = computeCumulativeGWA(semesters, opts);

  // Grade distribution buckets across all semesters
  const buckets = opts.scale === 'pup'
    ? [
        { label: '1.00', test: (g) => g <= 1.05, count: 0, color: 'var(--sage)' },
        { label: '1.25', test: (g) => g > 1.05 && g <= 1.30, count: 0, color: 'var(--sage)' },
        { label: '1.50', test: (g) => g > 1.30 && g <= 1.60, count: 0, color: 'var(--sky)' },
        { label: '1.75', test: (g) => g > 1.60 && g <= 1.85, count: 0, color: 'var(--sky)' },
        { label: '2.00', test: (g) => g > 1.85 && g <= 2.10, count: 0, color: 'var(--honey)' },
        { label: '2.25+', test: (g) => g > 2.10, count: 0, color: 'var(--berry)' },
      ]
    : [
        { label: '3.7–4.0', test: (g) => g >= 3.7, count: 0, color: 'var(--sage)' },
        { label: '3.3–3.6', test: (g) => g >= 3.3 && g < 3.7, count: 0, color: 'var(--sky)' },
        { label: '3.0–3.2', test: (g) => g >= 3.0 && g < 3.3, count: 0, color: 'var(--honey)' },
        { label: '<3.0', test: (g) => g < 3.0, count: 0, color: 'var(--berry)' },
      ];

  let gradedCount = 0;
  let excludedUnits = 0;
  let totalAllUnits = 0;
  for (const sem of semesters) {
    for (const s of sem.subjects || []) {
      const u = Number(s.units) || 0;
      totalAllUnits += u;
      const g = Number(s.grade);
      if (s.excluded) {
        excludedUnits += u;
        continue;
      }
      if (!Number.isFinite(g) || g <= 0) continue;
      gradedCount += 1;
      const b = buckets.find((x) => x.test(g));
      if (b) b.count += 1;
    }
  }

  // Delta between latest two graded semesters
  const validTrend = chronological.filter((x) => x.gwa !== null);
  let deltaText = 'Add 2+ semesters to see trend';
  if (validTrend.length >= 2) {
    const prev = validTrend[validTrend.length - 2].gwa;
    const curr = validTrend[validTrend.length - 1].gwa;
    const diff = curr - prev;
    if (opts.scale === 'pup') {
      deltaText = diff < -0.005 ? `Improved by ${Math.abs(diff).toFixed(2)} pts ↑`
        : diff > 0.005 ? `Slipped by +${diff.toFixed(2)} pts ↓`
        : 'Steady GWA pace →';
    } else {
      deltaText = diff > 0.005 ? `Improved by +${diff.toFixed(2)} pts ↑`
        : diff < -0.005 ? `Slipped by ${diff.toFixed(2)} pts ↓`
        : 'Steady GPA pace →';
    }
  }

  return {
    scale: opts.scale,
    chronological,
    cum,
    buckets,
    gradedCount,
    excludedUnits,
    totalAllUnits,
    deltaText,
  };
}

/**
 * Computes normalized progress stats across every life management section.
 */
export function computeAllSectionStats(state) {
  const curMonth = todayISO(0).slice(0, 7);
  const cutoff7 = todayISO(-6);

  // 1. Academics
  const tasks = state.academics.tasks || [];
  const tasksDone = tasks.filter((t) => t.done).length;
  const tasksTotal = tasks.length;
  const acadTasks = tasks.filter((t) => t.bucket === 'academic');
  const orgTasks = tasks.filter((t) => t.bucket === 'org');
  const taskPct = tasksTotal ? Math.round((tasksDone / tasksTotal) * 100) : 100;

  const cards = state.academics.flashcards || [];
  const masteredCards = cards.filter((c) => (c.box || 1) >= 3).length;
  const cardMasteryPct = cards.length ? Math.round((masteredCards / cards.length) * 100) : 0;
  const problemsSolved = (state.academics.practiceProblems || []).reduce((s, p) => s + Number(p.solvedCount || 0), 0);

  const apps = state.academics.applications || [];
  const allDocs = apps.flatMap((a) => a.docs || []);
  const docsDone = allDocs.filter((d) => d.done).length;
  const docPct = allDocs.length ? Math.round((docsDone / allDocs.length) * 100) : 0;
  const gpa = computeGpaStats(state);

  // 2. Notes & Journal
  const notes = state.notes.items || [];
  const journal = state.notes.journal || [];
  const weekJournal = journal.filter((j) => (j.date || '') >= cutoff7).length;
  const tagMap = new Map();
  for (const n of notes) for (const tg of n.tags || []) tagMap.set(tg.toLowerCase(), (tagMap.get(tg.toLowerCase()) || 0) + 1);
  const topTags = [...tagMap.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
  const journalPct = Math.min(100, Math.round((weekJournal / 7) * 100));

  // 3. Finance & Investments
  const txs = state.finance.transactions || [];
  const monthIn = txs.filter((t) => t.type === 'income' && (t.date || '').startsWith(curMonth)).reduce((s, t) => s + Number(t.amount || 0), 0);
  const monthOut = txs.filter((t) => t.type === 'expense' && (t.date || '').startsWith(curMonth)).reduce((s, t) => s + Number(t.amount || 0), 0);
  const budget = Number(state.finance.monthlyBudget) || 0;
  const budgetUsedPct = budget > 0 ? Math.min(100, Math.round((monthOut / budget) * 100)) : 0;
  const budgetHealthPct = Math.max(0, 100 - budgetUsedPct);

  const goals = state.finance.goals || [];
  const goalSaved = goals.reduce((s, g) => s + Number(g.saved || 0), 0);
  const goalTarget = goals.reduce((s, g) => s + Number(g.target || 0), 0);
  const goalsPct = goalTarget > 0 ? Math.min(100, Math.round((goalSaved / goalTarget) * 100)) : 0;

  const invs = state.finance.investments || [];
  const invCost = invs.reduce((s, i) => s + Number(i.invested || 0), 0);
  const invNow = invs.reduce((s, i) => s + Number(i.current || 0), 0);
  const invGain = invNow - invCost;
  const invRoiPct = invCost > 0 ? (invGain / invCost) * 100 : 0;

  // 4. Fitness & Mind
  const fit = state.health.fitness || { profile: { daysPerWeek: 3 }, history: [], prs: [] };
  const weekSessions = (fit.history || []).filter((h) => (h.date || '') >= cutoff7).length;
  const targetSessions = Number(fit.profile?.daysPerWeek || 3);
  const fitPct = Math.min(100, Math.round((weekSessions / Math.max(1, targetSessions)) * 100));
  const totalSets = (fit.history || []).reduce((s, h) => s + Number(h.setsDone || 0), 0);

  const sleepLogs = (state.health.sleepLogs || []).slice(-7);
  const avgSleep = sleepLogs.length ? sleepLogs.reduce((s, x) => s + Number(x.hours || 0), 0) / sleepLogs.length : 0;
  const sleepPct = Math.min(100, Math.round((avgSleep / 7.5) * 100));
  const water = state.health.waterToday || { cups: 0, goal: 8 };
  const waterPct = Math.min(100, Math.round((water.cups / Math.max(1, water.goal)) * 100));

  const moodCounts = new Map();
  for (const ml of state.health.moodLogs || []) moodCounts.set(ml.mood, (moodCounts.get(ml.mood) || 0) + 1);

  return {
    academics: {
      gpa,
      tasksDone,
      tasksTotal,
      taskPct,
      acadOpen: acadTasks.filter((t) => !t.done).length,
      acadDone: acadTasks.filter((t) => t.done).length,
      orgOpen: orgTasks.filter((t) => !t.done).length,
      orgDone: orgTasks.filter((t) => t.done).length,
      cardsTotal: cards.length,
      masteredCards,
      cardMasteryPct,
      problemsSolved,
      appsCount: apps.length,
      docsDone,
      docsTotal: allDocs.length,
      docPct,
    },
    notes: {
      totalNotes: notes.length,
      totalJournal: journal.length,
      weekJournal,
      journalPct,
      topTags,
    },
    finance: {
      currency: state.settings.currency || '₱',
      monthIn,
      monthOut,
      budget,
      budgetUsedPct,
      budgetHealthPct,
      goalSaved,
      goalTarget,
      goalsPct,
      invCost,
      invNow,
      invGain,
      invRoiPct,
      netStash: goalSaved + invNow,
    },
    health: {
      weekSessions,
      targetSessions,
      fitPct,
      totalSessions: (fit.history || []).length,
      totalSets,
      prCount: (fit.prs || []).length,
      avgSleep,
      sleepPct,
      waterCups: water.cups,
      waterGoal: water.goal,
      waterPct,
      moodEntries: [...moodCounts.entries()].sort((a, b) => b[1] - a[1]),
    },
  };
}

/**
 * Compact cozy progress strip rendered on Today's Desk so Yujin can see
 * overall momentum across all 5 management sections at a glance.
 */
export function renderOverallProgressStrip(state) {
  const s = computeAllSectionStats(state);
  const gwaLabel = s.academics.gpa.cum.gwa !== null ? s.academics.gpa.cum.gwa.toFixed(2) : '—';
  const rows = [
    {
      label: 'Academics & GWA',
      val: `${gwaLabel} ${state.settings.gradeScale === 'pup' ? 'GWA' : 'GPA'} · ${s.academics.tasksDone}/${s.academics.tasksTotal} tasks`,
      pct: Math.max(12, s.academics.taskPct),
      color: 'var(--accent)',
      nav: 'academics',
      sub: 'stats',
    },
    {
      label: 'Notes & Journal',
      val: `${s.notes.totalNotes} notes · ${s.notes.weekJournal}/7 journal days`,
      pct: Math.max(8, s.notes.journalPct),
      color: 'var(--sky)',
      nav: 'notes',
      sub: 'stats',
    },
    {
      label: 'Money & Goals',
      val: `${s.finance.budgetHealthPct}% budget left · ${s.finance.goalsPct}% goals`,
      pct: Math.max(8, Math.round((s.finance.budgetHealthPct + s.finance.goalsPct) / 2)),
      color: 'var(--honey)',
      nav: 'finance',
      sub: 'stats',
    },
    {
      label: 'Personal Trainer',
      val: `${s.health.weekSessions}/${s.health.targetSessions} workouts/wk · ${s.health.prCount} PRs`,
      pct: Math.max(8, s.health.fitPct),
      color: 'var(--sage)',
      nav: 'health',
      sub: 'stats',
    },
    {
      label: 'Sleep & Hydration',
      val: `${s.health.avgSleep ? s.health.avgSleep.toFixed(1) + 'h' : '—'} avg sleep · ${s.health.waterCups}/${s.health.waterGoal} water`,
      pct: Math.max(8, Math.round((s.health.sleepPct + s.health.waterPct) / 2)),
      color: 'var(--sky)',
      nav: 'health',
      sub: 'stats',
    },
  ];

  return `
    <section class="mm-card">
      <div class="mm-card-head" style="margin-bottom:10px;">
        <div>
          <h2 class="mm-card-title">Overall Life Progress (All Sections)</h2>
          <p class="mm-muted" style="margin:2px 0 0;font-size:0.78rem;">Click any bar to jump to that section's detailed statistics.</p>
        </div>
        <span class="mm-pill is-sage">Squad Lv.${state.cat.level}</span>
      </div>
      <div style="display:flex;flex-direction:column;gap:9px;">
        ${rows.map((r) => `
          <div style="cursor:pointer;" data-nav="${r.nav}" data-sub="${r.sub}">
            <div style="display:flex;justify-content:space-between;gap:8px;font-size:0.82rem;margin-bottom:3px;flex-wrap:wrap;">
              <strong>${esc(r.label)}</strong>
              <span class="mm-mono mm-muted">${esc(r.val)}</span>
            </div>
            <div class="mm-xp-track" style="height:10px;">
              <div style="height:100%;width:${r.pct}%;background:${r.color};transition:width 0.3s ease;"></div>
            </div>
          </div>
        `).join('')}
      </div>
    </section>
  `;
}

/**
 * Renders the dedicated GPA / GWA Stats & Trend Chart card (embedded directly
 * inside GWA / PUPSIS AND inside Academics -> Stats).
 */
export function renderGpaStatsCard(state) {
  const gs = computeGpaStats(state);
  const maxBucket = Math.max(1, ...gs.buckets.map((b) => b.count));

  return `
    <section class="mm-card">
      <div class="mm-card-head">
        <div>
          <h2 class="mm-card-title">${gs.scale === 'pup' ? 'GWA' : 'GPA'} Statistics &amp; Semester Trend</h2>
          <p class="mm-muted" style="margin:2px 0 0;font-size:0.78rem;">${esc(gs.deltaText)} · ${gs.gradedCount} graded subjects · ${gs.cum.totalUnits} counted units (${gs.excludedUnits} excluded)</p>
        </div>
        <span class="mm-pill is-${gs.cum.standingTone === 'muted' ? 'honey' : gs.cum.standingTone}">
          ${gs.cum.gwa !== null ? `${gs.cum.gwa.toFixed(2)} ${gs.scale === 'pup' ? 'GWA' : 'GPA'}` : 'No grades yet'}
        </span>
      </div>

      <div class="mm-grid-2" style="align-items:start;">
        <!-- Semester GWA Trend Bars -->
        <div>
          <strong style="font-size:0.82rem;">Semester-by-Semester ${gs.scale === 'pup' ? 'GWA (lower is better)' : 'GPA (higher is better)'}</strong>
          <div style="display:flex;align-items:flex-end;gap:10px;height:122px;padding:12px 10px 6px;background:var(--bg-recess);border:1.5px solid var(--line);border-radius:var(--radius-sm);margin-top:6px;">
            ${gs.chronological.map((sem) => {
              // For PUP (1.00 best -> 5.00 worst), invert height so 1.00 is tallest bar!
              let pct = 20;
              if (sem.gwa !== null) {
                pct = gs.scale === 'pup'
                  ? Math.max(15, Math.min(100, Math.round(((3.2 - Math.min(3.0, sem.gwa)) / 2.2) * 100)))
                  : Math.max(15, Math.min(100, Math.round((sem.gwa / 4.0) * 100)));
              }
              const barColor = sem.standingTone === 'sage' ? 'var(--sage)' : sem.standingTone === 'sky' ? 'var(--sky)' : 'var(--honey)';
              return `
                <div style="flex:1;display:flex;flex-direction:column;align-items:center;height:100%;justify-content:flex-end;gap:3px;">
                  <span class="mm-mono" style="font-size:0.75rem;font-weight:800;">${sem.gwa !== null ? sem.gwa.toFixed(2) : '—'}</span>
                  <div style="width:100%;max-width:48px;height:${pct}%;background:${barColor};border:1.5px solid var(--line-strong);border-radius:4px 4px 0 0;" title="${esc(sem.name)}: ${sem.gwa !== null ? sem.gwa.toFixed(2) : 'N/A'} (${sem.totalUnits}u)"></div>
                  <span class="mm-mono mm-muted" style="font-size:0.75rem;text-align:center;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(sem.shortName)}</span>
                </div>
              `;
            }).join('') || '<p class="mm-muted">Add a semester to plot your trend.</p>'}
          </div>
        </div>

        <!-- Grade Distribution Histogram -->
        <div>
          <strong style="font-size:0.82rem;">Grade Distribution (All Semesters)</strong>
          <div style="display:flex;flex-direction:column;gap:6px;margin-top:6px;background:var(--bg-recess);border:1.5px solid var(--line);border-radius:var(--radius-sm);padding:10px;">
            ${gs.buckets.map((b) => {
              const w = Math.round((b.count / maxBucket) * 100);
              return `
                <div style="display:grid;grid-template-columns:48px 1fr 28px;gap:8px;align-items:center;font-size:0.78rem;">
                  <span class="mm-mono" style="font-weight:700;">${esc(b.label)}</span>
                  <div class="mm-xp-track" style="height:10px;">
                    <div style="height:100%;width:${w}%;background:${b.color};"></div>
                  </div>
                  <span class="mm-mono mm-muted" style="text-align:right;">${b.count}</span>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      </div>
    </section>
  `;
}

/**
 * Full Academics Section Statistics Tab
 */
export function renderAcademicsStatsTab(state) {
  const s = computeAllSectionStats(state).academics;
  const boxes = [1, 2, 3, 4, 5].map((b) => ({
    box: b,
    count: (state.academics.flashcards || []).filter((c) => (c.box || 1) === b).length,
  }));
  const maxBox = Math.max(1, ...boxes.map((x) => x.count));
  const appStatuses = ['Saved', 'Preparing Docs', 'Applied', 'Interview', 'Accepted'];

  return `
    ${renderGpaStatsCard(state)}

    <div class="mm-grid-4">
      <div class="mm-stat">
        <div class="mm-stat-label">Task Completion</div>
        <div class="mm-stat-val">${s.taskPct}%</div>
        <div class="mm-stat-note">${s.tasksDone} of ${s.tasksTotal} done</div>
      </div>
      <div class="mm-stat">
        <div class="mm-stat-label">Flashcard Mastery</div>
        <div class="mm-stat-val">${s.cardMasteryPct}%</div>
        <div class="mm-stat-note">${s.masteredCards}/${s.cardsTotal} in Box 3+</div>
      </div>
      <div class="mm-stat">
        <div class="mm-stat-label">Practice Drills Solved</div>
        <div class="mm-stat-val">${s.problemsSolved}</div>
        <div class="mm-stat-note">Active math/computation reps</div>
      </div>
      <div class="mm-stat">
        <div class="mm-stat-label">App Docs Ready</div>
        <div class="mm-stat-val">${s.docPct}%</div>
        <div class="mm-stat-note">${s.docsDone}/${s.docsTotal} docs checked</div>
      </div>
    </div>

    <div class="mm-grid-2" style="align-items:start;">
      <section class="mm-card">
        <div class="mm-card-head"><h2 class="mm-card-title">Academic vs. Work/Org Balance</h2></div>
        <div style="display:flex;flex-direction:column;gap:10px;">
          <div>
            <div style="display:flex;justify-content:space-between;font-size:0.82rem;margin-bottom:3px;">
              <strong>Academic Tasks</strong>
              <span class="mm-mono">${s.acadDone} done · ${s.acadOpen} open</span>
            </div>
            <div class="mm-xp-track" style="height:10px;"><div style="height:100%;width:${s.acadDone + s.acadOpen ? Math.round((s.acadDone / (s.acadDone + s.acadOpen)) * 100) : 100}%;background:var(--accent);"></div></div>
          </div>
          <div>
            <div style="display:flex;justify-content:space-between;font-size:0.82rem;margin-bottom:3px;">
              <strong>Work &amp; Student Org Tasks</strong>
              <span class="mm-mono">${s.orgDone} done · ${s.orgOpen} open</span>
            </div>
            <div class="mm-xp-track" style="height:10px;"><div style="height:100%;width:${s.orgDone + s.orgOpen ? Math.round((s.orgDone / (s.orgDone + s.orgOpen)) * 100) : 100}%;background:var(--sky);"></div></div>
          </div>
          <div style="padding-top:8px;border-top:1.5px dashed var(--line);">
            <strong style="font-size:0.82rem;">Applications Pipeline (${s.appsCount})</strong>
            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px;">
              ${appStatuses.map((st) => {
                const cnt = (state.academics.applications || []).filter((a) => a.status === st).length;
                return `<span class="mm-tag">${esc(st)}: <strong>${cnt}</strong></span>`;
              }).join('')}
            </div>
          </div>
        </div>
      </section>

      <section class="mm-card">
        <div class="mm-card-head"><h2 class="mm-card-title">Spaced Repetition Mastery (Boxes 1–5)</h2></div>
        <div style="display:flex;flex-direction:column;gap:7px;">
          ${boxes.map((b) => `
            <div style="display:grid;grid-template-columns:56px 1fr 30px;gap:8px;align-items:center;font-size:0.8rem;">
              <span class="mm-mono">Box ${b.box}</span>
              <div class="mm-xp-track" style="height:10px;"><div style="height:100%;width:${Math.round((b.count / maxBox) * 100)}%;background:${b.box >= 3 ? 'var(--sage)' : 'var(--honey)'};"></div></div>
              <span class="mm-mono mm-muted" style="text-align:right;">${b.count}</span>
            </div>
          `).join('')}
        </div>
      </section>
    </div>
  `;
}

/**
 * Notes & Journal Section Statistics View
 */
export function renderNotesStatsTab(state) {
  const s = computeAllSectionStats(state).notes;
  const maxTag = Math.max(1, ...s.topTags.map((x) => x[1]));
  const totalWords = (state.notes.items || []).reduce((sum, n) => sum + String(n.body || '').trim().split(/\s+/).filter(Boolean).length, 0);

  return `
    <div class="mm-grid-3">
      <div class="mm-stat">
        <div class="mm-stat-label">Tagged Notes</div>
        <div class="mm-stat-val">${s.totalNotes}</div>
        <div class="mm-stat-note">~${totalWords.toLocaleString()} study words captured</div>
      </div>
      <div class="mm-stat">
        <div class="mm-stat-label">Journal Consistency (7d)</div>
        <div class="mm-stat-val">${s.weekJournal} / 7</div>
        <div class="mm-stat-note">${s.journalPct}% weekly reflection rate</div>
      </div>
      <div class="mm-stat">
        <div class="mm-stat-label">Total Journal Entries</div>
        <div class="mm-stat-val">${s.totalJournal}</div>
        <div class="mm-stat-note">Tip #16 daily mental declutter</div>
      </div>
    </div>

    <section class="mm-card">
      <div class="mm-card-head"><h2 class="mm-card-title">Top Note #Tags</h2><span class="mm-muted">Tip #12 organization</span></div>
      ${s.topTags.length === 0 ? '<p class="mm-muted">Add #tags to your notes to see topic coverage here.</p>' : `
        <div style="display:flex;flex-direction:column;gap:8px;">
          ${s.topTags.map(([tag, cnt]) => `
            <div style="display:grid;grid-template-columns:100px 1fr 48px;gap:8px;align-items:center;font-size:0.82rem;">
              <span class="mm-mono">#${esc(tag)}</span>
              <div class="mm-xp-track" style="height:10px;"><div style="height:100%;width:${Math.round((cnt / maxTag) * 100)}%;background:var(--sky);"></div></div>
              <span class="mm-mono mm-muted" style="text-align:right;">${cnt} note${cnt > 1 ? 's' : ''}</span>
            </div>
          `).join('')}
        </div>
      `}
    </section>
  `;
}

/**
 * Money & Investments Section Statistics View
 */
export function renderFinanceStatsTab(state) {
  const s = computeAllSectionStats(state).finance;
  const cur = s.currency;
  const invs = state.finance.investments || [];
  const typeMap = new Map();
  for (const inv of invs) typeMap.set(inv.type || 'Other', (typeMap.get(inv.type || 'Other') || 0) + Number(inv.current || 0));
  const alloc = [...typeMap.entries()].sort((a, b) => b[1] - a[1]);
  const totalAlloc = Math.max(1, alloc.reduce((sum, x) => sum + x[1], 0));
  const savingsRate = s.monthIn > 0 ? Math.round(((s.monthIn - s.monthOut) / s.monthIn) * 100) : 0;

  return `
    <div class="mm-grid-4">
      <div class="mm-stat">
        <div class="mm-stat-label">Total Net Stash</div>
        <div class="mm-stat-val" style="color:var(--sage);">${esc(fmtMoney(s.netStash, cur))}</div>
        <div class="mm-stat-note">Savings Goals + Portfolio</div>
      </div>
      <div class="mm-stat">
        <div class="mm-stat-label">Budget Used</div>
        <div class="mm-stat-val">${s.budgetUsedPct}%</div>
        <div class="mm-stat-note">${esc(fmtMoney(s.monthOut, cur))} / ${esc(fmtMoney(s.budget, cur))}</div>
      </div>
      <div class="mm-stat">
        <div class="mm-stat-label">Est. Savings Rate</div>
        <div class="mm-stat-val">${savingsRate}%</div>
        <div class="mm-stat-note">Month net: ${esc(fmtMoney(s.monthIn - s.monthOut, cur))}</div>
      </div>
      <div class="mm-stat">
        <div class="mm-stat-label">Portfolio ROI</div>
        <div class="mm-stat-val" style="color:${s.invGain >= 0 ? 'var(--sage)' : 'var(--berry)'};">${s.invGain >= 0 ? '+' : ''}${s.invRoiPct.toFixed(1)}%</div>
        <div class="mm-stat-note">${s.invGain >= 0 ? '+' : ''}${esc(fmtMoney(s.invGain, cur))} gain</div>
      </div>
    </div>

    <div class="mm-grid-2" style="align-items:start;">
      <section class="mm-card">
        <div class="mm-card-head"><h2 class="mm-card-title">Savings Goals Progress (${s.goalsPct}%)</h2></div>
        <div style="display:flex;flex-direction:column;gap:9px;">
          ${(state.finance.goals || []).map((g) => {
            const p = g.target > 0 ? Math.min(100, Math.round((g.saved / g.target) * 100)) : 0;
            return `
              <div>
                <div style="display:flex;justify-content:space-between;font-size:0.82rem;margin-bottom:3px;">
                  <strong>${esc(g.name)}</strong>
                  <span class="mm-mono">${esc(fmtMoney(g.saved, cur))} / ${esc(fmtMoney(g.target, cur))} (${p}%)</span>
                </div>
                <div class="mm-xp-track" style="height:10px;"><div style="height:100%;width:${p}%;background:var(--sage);"></div></div>
              </div>
            `;
          }).join('') || '<p class="mm-muted">No savings goals yet.</p>'}
        </div>
      </section>

      <section class="mm-card">
        <div class="mm-card-head"><h2 class="mm-card-title">Investment Allocation</h2></div>
        ${alloc.length === 0 ? '<p class="mm-muted">Add holdings in Investments to view allocation.</p>' : `
          <div style="display:flex;flex-direction:column;gap:8px;">
            ${alloc.map(([type, val]) => {
              const p = Math.round((val / totalAlloc) * 100);
              return `
                <div>
                  <div style="display:flex;justify-content:space-between;font-size:0.82rem;margin-bottom:3px;">
                    <span>${esc(type)}</span>
                    <span class="mm-mono">${esc(fmtMoney(val, cur))} (${p}%)</span>
                  </div>
                  <div class="mm-xp-track" style="height:10px;"><div style="height:100%;width:${p}%;background:var(--honey);"></div></div>
                </div>
              `;
            }).join('')}
          </div>
        `}
      </section>
    </div>
  `;
}

/**
 * Fitness & Mind Section Statistics View
 */
export function renderHealthStatsTab(state) {
  const s = computeAllSectionStats(state).health;
  const maxMood = Math.max(1, ...s.moodEntries.map((m) => m[1]));
  const hist = (state.health.fitness?.history || []).slice(-6);
  const maxSets = Math.max(1, ...hist.map((h) => Number(h.setsDone || 0)));

  return `
    <div class="mm-grid-4">
      <div class="mm-stat">
        <div class="mm-stat-label">Weekly Training</div>
        <div class="mm-stat-val">${s.fitPct}%</div>
        <div class="mm-stat-note">${s.weekSessions}/${s.targetSessions} sessions this week</div>
      </div>
      <div class="mm-stat">
        <div class="mm-stat-label">Total Sets Logged</div>
        <div class="mm-stat-val">${s.totalSets}</div>
        <div class="mm-stat-note">Across ${s.totalSessions} sessions</div>
      </div>
      <div class="mm-stat">
        <div class="mm-stat-label">Avg Sleep (7d)</div>
        <div class="mm-stat-val">${s.avgSleep ? s.avgSleep.toFixed(1) + 'h' : '—'}</div>
        <div class="mm-stat-note">Target: 7.5h (Tip #1)</div>
      </div>
      <div class="mm-stat">
        <div class="mm-stat-label">Personal Records</div>
        <div class="mm-stat-val">${s.prCount}</div>
        <div class="mm-stat-note">Hydration today: ${s.waterPct}%</div>
      </div>
    </div>

    <div class="mm-grid-2" style="align-items:start;">
      <section class="mm-card">
        <div class="mm-card-head"><h2 class="mm-card-title">Recent Workout Volume (Sets)</h2></div>
        ${hist.length === 0 ? '<p class="mm-muted">Complete a Personal Trainer session to track volume!</p>' : `
          <div style="display:flex;align-items:flex-end;gap:8px;height:115px;padding:10px 8px 4px;background:var(--bg-recess);border:1.5px solid var(--line);border-radius:var(--radius-sm);">
            ${hist.map((h) => {
              const pct = Math.max(14, Math.round((Number(h.setsDone || 0) / maxSets) * 100));
              return `
                <div style="flex:1;display:flex;flex-direction:column;align-items:center;height:100%;justify-content:flex-end;gap:3px;">
                  <span class="mm-mono" style="font-size:0.75rem;font-weight:700;">${h.setsDone || 0}</span>
                  <div style="width:100%;max-width:36px;height:${pct}%;background:var(--sage);border:1.5px solid var(--line-strong);border-radius:4px 4px 0 0;" title="${esc(h.title)} (${h.date})"></div>
                  <span class="mm-mono mm-muted" style="font-size:0.75rem;">${esc((h.date || '').slice(5))}</span>
                </div>
              `;
            }).join('')}
          </div>
        `}
      </section>

      <section class="mm-card">
        <div class="mm-card-head"><h2 class="mm-card-title">Mood Check-In Distribution</h2></div>
        ${s.moodEntries.length === 0 ? '<p class="mm-muted">Log a mood check-in to spot stress patterns.</p>' : `
          <div style="display:flex;flex-direction:column;gap:7px;">
            ${s.moodEntries.map(([mood, cnt]) => `
              <div style="display:grid;grid-template-columns:96px 1fr 28px;gap:8px;align-items:center;font-size:0.82rem;">
                <span style="text-transform:capitalize;font-weight:700;">${esc(mood)}</span>
                <div class="mm-xp-track" style="height:10px;"><div style="height:100%;width:${Math.round((cnt / maxMood) * 100)}%;background:var(--accent);"></div></div>
                <span class="mm-mono mm-muted" style="text-align:right;">${cnt}</span>
              </div>
            `).join('')}
          </div>
        `}
      </section>
    </div>
  `;
}
