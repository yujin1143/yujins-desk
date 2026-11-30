/* ==========================================================================
   Mingming — Personal Trainer & Fitness Management Module (Coach Matcha)
   Features:
   - Smart Workout Plan Generator (Goal x Equipment x Days/Week)
   - Live Guided Workout Session Runner (per-set tracking + live Rest Timer!)
   - Sleep/Mood-Aware Readiness Coach (ties Tip #1 Sleep into training!)
   - Personal Records (PRs) & Progressive Overload nudges
   ========================================================================== */

import { todayISO, uid } from '../core/store.js';
import { esc } from '../core/utils.js';

const PLAN_LIBRARY = {
  bodyweight: {
    strength: [
      { dayLabel: 'Day 1', title: 'Push & Core', focus: 'Chest, Shoulders, Triceps', exercises: [
        { name: 'Push-ups (or Incline Push-ups)', sets: 3, reps: '10–14', restSec: 60, weight: 'BW', cue: 'Chest near floor, elbows ~45°' },
        { name: 'Pike Push-ups', sets: 3, reps: '8–10', restSec: 60, weight: 'BW', cue: 'Hips high, control down' },
        { name: 'Chair / Bed Dips', sets: 3, reps: '10–12', restSec: 60, weight: 'BW', cue: 'Keep shoulders down away from ears' },
        { name: 'Hollow Body / Plank Hold', sets: 3, reps: '35–45s', restSec: 45, weight: 'BW', cue: 'Brace core, flat lower back' },
      ]},
      { dayLabel: 'Day 2', title: 'Legs & Glutes', focus: 'Quads, Glutes, Balance', exercises: [
        { name: 'Bulgarian Split Squats (Chair)', sets: 3, reps: '10/leg', restSec: 75, weight: 'BW', cue: 'Lean slightly forward, steady knee' },
        { name: 'Tempo Bodyweight Squats', sets: 3, reps: '15', restSec: 60, weight: 'BW', cue: '3 seconds down, stand tall' },
        { name: 'Single-Leg Glute Bridges', sets: 3, reps: '12/leg', restSec: 45, weight: 'BW', cue: 'Pause 1s at top' },
        { name: 'Standing Calf Raises', sets: 3, reps: '20', restSec: 40, weight: 'BW', cue: 'Full stretch at bottom' },
      ]},
      { dayLabel: 'Day 3', title: 'Pull, Back & Posture', focus: 'Back, Rear Delts, Study Posture', exercises: [
        { name: 'Backpack Rows (Heavy Books)', sets: 3, reps: '12/arm', restSec: 60, weight: 'Bag', cue: 'Pull elbow to hip, squeeze back' },
        { name: 'Towel / Floor Pull-Aparts (Prone Y-T-W)', sets: 3, reps: '12', restSec: 45, weight: 'BW', cue: 'Fixes laptop hunch posture!' },
        { name: 'Superman Back Extensions', sets: 3, reps: '12', restSec: 45, weight: 'BW', cue: 'Slow squeeze, don’t crank neck' },
        { name: 'Dead Bug Core Control', sets: 3, reps: '10/side', restSec: 45, weight: 'BW', cue: 'Lower back glued to floor' },
      ]},
    ],
    conditioning: [
      { dayLabel: 'Day 1', title: 'Full Body Sweat Circuit', focus: 'Cardio + Endurance', exercises: [
        { name: 'Squat to Calf Raise', sets: 3, reps: '16', restSec: 40, weight: 'BW', cue: 'Smooth rhythm, breathe out up' },
        { name: 'Push-ups', sets: 3, reps: '10–12', restSec: 40, weight: 'BW', cue: 'Drop to incline if form breaks' },
        { name: 'Mountain Climbers', sets: 3, reps: '30s', restSec: 35, weight: 'BW', cue: 'Hands stacked under shoulders' },
        { name: 'Reverse Lunges', sets: 3, reps: '12/leg', restSec: 45, weight: 'BW', cue: 'Light touch with back knee' },
      ]},
      { dayLabel: 'Day 2', title: 'Oval / Street Walk-Jog', focus: 'Zone 2 Heart Health', exercises: [
        { name: 'Brisk Walk / Easy Jog', sets: 1, reps: '25–30m', restSec: 30, weight: 'Pace', cue: 'Conversational pace — builds stamina' },
        { name: 'Walking Lunges (Cooldown)', sets: 2, reps: '10/leg', restSec: 40, weight: 'BW', cue: 'Open tight hip flexors' },
        { name: 'Calf & Hamstring Stretch', sets: 2, reps: '45s', restSec: 20, weight: 'BW', cue: 'Relax breath' },
      ]},
      { dayLabel: 'Day 3', title: 'Core & Athletic Stamina', focus: 'Core + Agility', exercises: [
        { name: 'Jumping Jacks (or Step Jacks)', sets: 3, reps: '40s', restSec: 30, weight: 'BW', cue: 'Low-impact step option for dorms' },
        { name: 'Glute Bridge March', sets: 3, reps: '16', restSec: 40, weight: 'BW', cue: 'Keep hips level' },
        { name: 'Plank Shoulder Taps', sets: 3, reps: '16', restSec: 40, weight: 'BW', cue: 'Minimize hip sway' },
        { name: 'Burpee Walk-Outs', sets: 3, reps: '8', restSec: 50, weight: 'BW', cue: 'Controlled step back & stand' },
      ]},
    ],
    mobility: [
      { dayLabel: 'Day 1', title: 'Desk Posture Reset', focus: 'Neck, Chest, Upper Back', exercises: [
        { name: 'Thoracic Open-Book Rotations', sets: 2, reps: '8/side', restSec: 30, weight: 'BW', cue: 'Follow hand with eyes' },
        { name: 'Wall Angels', sets: 3, reps: '10', restSec: 30, weight: 'BW', cue: 'Keep wrists and ribs near wall' },
        { name: 'Cat-Cow Spine Waves', sets: 2, reps: '10', restSec: 20, weight: 'BW', cue: 'Inhale arch, exhale round' },
        { name: 'Chin Tucks & Neck Release', sets: 2, reps: '10', restSec: 20, weight: 'BW', cue: 'Undoes phone/laptop forward head' },
      ]},
      { dayLabel: 'Day 2', title: 'Hips & Commute Relief', focus: 'Hip Flexors, Hamstrings, Ankles', exercises: [
        { name: "World's Greatest Stretch", sets: 2, reps: '6/side', restSec: 30, weight: 'BW', cue: 'Lunge + elbow drop + sky twist' },
        { name: '90/90 Hip Switches', sets: 2, reps: '10', restSec: 30, weight: 'BW', cue: 'Sit tall while switching knees' },
        { name: 'Glute Bridges', sets: 3, reps: '15', restSec: 40, weight: 'BW', cue: 'Wake up glutes after sitting all day' },
        { name: 'Deep Squat Hold (Assisted)', sets: 2, reps: '40s', restSec: 30, weight: 'BW', cue: 'Hold doorframe if heels lift' },
      ]},
      { dayLabel: 'Day 3', title: 'Gentle Strength & Flow', focus: 'Full Body Stability', exercises: [
        { name: 'Bird-Dog Core Holds', sets: 3, reps: '8/side', restSec: 30, weight: 'BW', cue: 'Reach long, don’t arch back' },
        { name: 'Incline Push-ups', sets: 3, reps: '12', restSec: 45, weight: 'BW', cue: 'Crisp full range' },
        { name: 'Bodyweight Squats', sets: 3, reps: '15', restSec: 45, weight: 'BW', cue: 'Track knees over toes' },
        { name: 'Child’s Pose Deep Breaths', sets: 1, reps: '60s', restSec: 15, weight: 'BW', cue: 'Slow nasal exhale' },
      ]},
    ],
  },
  dumbbells: {
    strength: [
      { dayLabel: 'Day 1', title: 'Upper Push & Pull', focus: 'Chest, Back, Shoulders, Arms', exercises: [
        { name: 'Dumbbell Floor / Bench Press', sets: 3, reps: '8–12', restSec: 75, weight: '10kg', cue: 'Control down, press strong' },
        { name: 'One-Arm Dumbbell Row', sets: 3, reps: '10–12/arm', restSec: 60, weight: '10kg', cue: 'Pull to waist, pause at top' },
        { name: 'Dumbbell Overhead Press', sets: 3, reps: '8–10', restSec: 75, weight: '7.5kg', cue: 'Ribs stacked, no back arch' },
        { name: 'Hammer Curls + Overhead Ext.', sets: 3, reps: '12', restSec: 50, weight: '6kg', cue: 'Elbows locked steady' },
      ]},
      { dayLabel: 'Day 2', title: 'Lower Body Power', focus: 'Quads, Hamstrings, Glutes', exercises: [
        { name: 'Goblet Squats', sets: 4, reps: '10–12', restSec: 75, weight: '12kg', cue: 'Chest proud, elbows inside knees' },
        { name: 'Dumbbell Romanian Deadlifts', sets: 3, reps: '10–12', restSec: 75, weight: '10kg', cue: 'Push hips back, soft knees' },
        { name: 'Dumbbell Reverse Lunges', sets: 3, reps: '10/leg', restSec: 60, weight: '8kg', cue: 'Drive through front heel' },
        { name: 'Weighted Plank / Suitcase Carry', sets: 3, reps: '40s', restSec: 45, weight: '10kg', cue: 'Stand tall, resist leaning' },
      ]},
      { dayLabel: 'Day 3', title: 'Full Body Hypertrophy', focus: 'Balanced Progression', exercises: [
        { name: 'Dumbbell Thrusters (or Front Squat)', sets: 3, reps: '10', restSec: 75, weight: '8kg', cue: 'Smooth drive from legs' },
        { name: 'Chest-Supported / Bent-Over DB Row', sets: 3, reps: '12', restSec: 60, weight: '8kg', cue: 'Squeeze shoulder blades together' },
        { name: 'Lateral Raises', sets: 3, reps: '12–15', restSec: 45, weight: '4kg', cue: 'Slight lean forward, soft elbows' },
        { name: 'Push-up Finisher', sets: 2, reps: 'AMRAP-2', restSec: 60, weight: 'BW', cue: 'Stop 2 reps before form slips' },
      ]},
    ],
  },
  gym: {
    strength: [
      { dayLabel: 'Day 1', title: 'Push Day (Gym)', focus: 'Chest, Shoulders, Triceps', exercises: [
        { name: 'Bench Press (Barbell or DB)', sets: 3, reps: '6–10', restSec: 90, weight: '30kg', cue: 'Feet planted, touch mid-chest' },
        { name: 'Incline Dumbbell Press', sets: 3, reps: '8–12', restSec: 75, weight: '12kg', cue: '30° bench angle' },
        { name: 'Cable / Dumbbell Lateral Raises', sets: 3, reps: '12–15', restSec: 60, weight: '5kg', cue: 'Lead with elbows' },
        { name: 'Cable Tricep Pushdowns', sets: 3, reps: '12', restSec: 60, weight: '15kg', cue: 'Pin elbows to ribs' },
      ]},
      { dayLabel: 'Day 2', title: 'Pull Day (Gym)', focus: 'Back, Rear Delts, Biceps', exercises: [
        { name: 'Lat Pulldown (or Assisted Pull-ups)', sets: 3, reps: '8–12', restSec: 90, weight: '35kg', cue: 'Drive elbows down to pockets' },
        { name: 'Seated Cable Row', sets: 3, reps: '10–12', restSec: 75, weight: '30kg', cue: 'Full stretch, tall chest' },
        { name: 'Face Pulls', sets: 3, reps: '15', restSec: 45, weight: '12kg', cue: 'Awesome for student posture' },
        { name: 'EZ-Bar / Dumbbell Bicep Curls', sets: 3, reps: '10–12', restSec: 60, weight: '10kg', cue: 'Slow 2s negative' },
      ]},
      { dayLabel: 'Day 3', title: 'Leg Day (Gym)', focus: 'Quads, Hamstrings, Calves, Core', exercises: [
        { name: 'Squat / Leg Press', sets: 3, reps: '8–10', restSec: 105, weight: '60kg', cue: 'Brace core before descending' },
        { name: 'Romanian Deadlift', sets: 3, reps: '8–10', restSec: 90, weight: '40kg', cue: 'Bar close to shins, feel hamstrings' },
        { name: 'Leg Curl or Walking Lunges', sets: 3, reps: '12', restSec: 60, weight: '25kg', cue: 'Controlled squeeze' },
        { name: 'Hanging Knee Raises / Cable Crunch', sets: 3, reps: '12–15', restSec: 60, weight: 'BW', cue: 'Curl pelvis, don’t swing' },
      ]},
    ],
  },
};

export function generateWorkoutPlan({ goal = 'general', equipment = 'bodyweight', daysPerWeek = 3 } = {}) {
  const eqPack = PLAN_LIBRARY[equipment] || PLAN_LIBRARY.bodyweight;
  const key = goal === 'mobility' ? 'mobility' : goal === 'conditioning' ? 'conditioning' : 'strength';
  const baseDays = eqPack[key] || eqPack.strength || PLAN_LIBRARY.bodyweight.strength;

  const days = baseDays.map((d, idx) => ({
    id: uid('wday'),
    dayLabel: d.dayLabel || `Day ${idx + 1}`,
    title: d.title,
    focus: d.focus,
    exercises: d.exercises.map((ex) => ({ id: uid('ex'), ...ex })),
  }));

  if (Number(daysPerWeek) >= 4) {
    days.push({
      id: uid('wday'),
      dayLabel: 'Day 4',
      title: 'Active Recovery & Posture',
      focus: 'Mobility + 20m Walk',
      exercises: PLAN_LIBRARY.bodyweight.mobility[0].exercises.map((ex) => ({ id: uid('ex'), ...ex })),
    });
  }
  if (Number(daysPerWeek) >= 5) {
    days.push({
      id: uid('wday'),
      dayLabel: 'Day 5',
      title: 'Cardio & Core Finisher',
      focus: 'Stamina + Core',
      exercises: PLAN_LIBRARY.bodyweight.conditioning[2].exercises.map((ex) => ({ id: uid('ex'), ...ex })),
    });
  }
  return days;
}

export function createStarterFitness() {
  return {
    profile: { goal: 'general', equipment: 'bodyweight', daysPerWeek: 3, level: 'Beginner' },
    plan: generateWorkoutPlan({ goal: 'general', equipment: 'bodyweight', daysPerWeek: 3 }),
    history: [
      { id: 'fh_1', date: todayISO(-3), title: 'Push & Core', durationMins: 28, setsDone: 12, rpe: '7/10 · Solid', note: 'Clean form on push-ups!' },
      { id: 'fh_2', date: todayISO(-1), title: 'Legs & Glutes', durationMins: 32, setsDone: 12, rpe: '8/10 · Good burn', note: 'Split squats getting steadier.' },
    ],
    prs: [
      { id: 'pr_1', exercise: 'Clean Push-ups (1 set)', value: '18', unit: 'reps', date: todayISO(-3) },
      { id: 'pr_2', exercise: 'Plank Hold', value: '75', unit: 'sec', date: todayISO(-5) },
      { id: 'pr_3', exercise: 'Brisk 3K Campus Loop', value: '22:10', unit: 'min', date: todayISO(-7) },
    ],
  };
}

export function computeFitnessReadiness(state) {
  const recentSleep = state.health.sleepLogs.slice(-3);
  const avgSleep = recentSleep.length
    ? recentSleep.reduce((s, x) => s + Number(x.hours || 0), 0) / recentSleep.length
    : 7;
  const mood = state.health.moodLogs[state.health.moodLogs.length - 1]?.mood || 'okay';
  const water = state.health.waterToday?.cups || 0;

  // Sessions logged in the past 7 days
  const cutoff = todayISO(-6);
  const hist = state.health.fitness?.history || [];
  const weekSessions = hist.filter((h) => (h.date || '') >= cutoff).length;
  const targetDays = Number(state.health.fitness?.profile?.daysPerWeek || 3);

  if (avgSleep < 5.8 || mood === 'overwhelmed') {
    return {
      status: 'LIGHT / RECOVERY DAY',
      tone: 'honey',
      avgSleep,
      weekSessions,
      targetDays,
      advice: `Recent sleep is ${avgSleep.toFixed(1)}h and mood is "${mood}". Coach Matcha recommends swapping heavy sets for 15 mins of mobility + a walk today — recovery builds strength too.`,
    };
  }
  if (water < 3) {
    return {
      status: 'READY (HYDRATE FIRST)',
      tone: 'sky',
      avgSleep,
      weekSessions,
      targetDays,
      advice: `Sleep looks solid (${avgSleep.toFixed(1)}h), just drink 1–2 glasses of water before starting your warm-up!`,
    };
  }
  return {
    status: 'GREEN LIGHT · TRAIN',
    tone: 'sage',
    avgSleep,
    weekSessions,
    targetDays,
    advice: `Energy & sleep (${avgSleep.toFixed(1)}h avg) look great. Try adding +1 rep or cleaner slow tempo on your main lift today!`,
  };
}

/**
 * Scans completed sets in a finished workout session, computes total numeric
 * volume (kg * reps), updates split default weights when heavier, and
 * automatically detects & logs new Personal Records (PRs)!
 */
export function detectAndLogNewPRs(state, session) {
  if (!session || !Array.isArray(session.exercises)) return { newPrs: [], totalVolumeKg: 0 };
  state.health.fitness = state.health.fitness || createStarterFitness();
  const prs = state.health.fitness.prs || (state.health.fitness.prs = []);
  const planDay = (state.health.fitness.plan || []).find((d) => d.id === session.dayId);
  const newPrs = [];
  let totalVolumeKg = 0;

  for (const ex of session.exercises) {
    const doneSets = (ex.setRows || []).filter((r) => r.done);
    if (!doneSets.length) continue;

    let bestWeight = 0;
    let bestWeightUnit = 'kg';
    let bestReps = 0;

    for (const sr of doneSets) {
      const wStr = String(sr.weight ?? ex.weight ?? '').trim();
      const wNumM = wStr.match(/(\d+(?:\.\d+)?)/);
      const wNum = wNumM ? parseFloat(wNumM[1]) : 0;
      const wUnit = /lb/i.test(wStr) ? 'lb' : 'kg';

      const rStr = String(sr.reps ?? ex.reps ?? '').trim();
      const rNumM = rStr.match(/(\d+(?:\.\d+)?)/);
      const rNum = rNumM ? parseFloat(rNumM[1]) : 0;

      if (wNum > 0 && rNum > 0) totalVolumeKg += wNum * rNum;
      if (wNum > bestWeight) { bestWeight = wNum; bestWeightUnit = wUnit; }
      if (rNum > bestReps) bestReps = rNum;
    }

    // Update saved plan baseline weight if user logged a weighted lift
    if (bestWeight > 0 && planDay) {
      const planEx = (planDay.exercises || []).find((p) => p.id === ex.id);
      if (planEx) planEx.weight = `${bestWeight}${bestWeightUnit}`;
    }

    // Auto-PR check: weighted exercises track heaviest load, bodyweight tracks max reps
    const metricVal = bestWeight > 0 ? bestWeight : bestReps;
    const metricUnit = bestWeight > 0 ? bestWeightUnit : (/s\b|sec/i.test(String(ex.reps || '')) ? 'sec' : 'reps');
    if (metricVal <= 0) continue;

    const cleanName = ex.name.replace(/\s*\([^)]*\)\s*/g, '').trim() || ex.name;
    const isWeightPr = bestWeight > 0;
    const existing = prs.find((p) => {
      const sameCategory = isWeightPr ? /kg|lb/i.test(p.unit || '') : !/kg|lb/i.test(p.unit || '');
      if (!sameCategory) return false;
      const pe = p.exercise.toLowerCase();
      const cn = cleanName.toLowerCase();
      return pe === cn || pe.includes(cn) || cn.includes(pe.replace(/\s*\([^)]*\)\s*/g, '').trim());
    });

    if (existing) {
      const prevNum = parseFloat(String(existing.value || '0').replace(/[^0-9.]/g, '')) || 0;
      if (metricVal > prevNum) {
        existing.value = String(metricVal);
        existing.unit = metricUnit;
        existing.date = todayISO(0);
        newPrs.push({ exercise: existing.exercise, value: metricVal, unit: metricUnit });
      }
    } else if (bestWeight > 0) {
      // Automatically create a benchmark PR for newly logged weighted lifts!
      prs.unshift({ id: uid('pr'), exercise: cleanName, value: String(metricVal), unit: metricUnit, date: todayISO(0) });
      newPrs.push({ exercise: cleanName, value: metricVal, unit: metricUnit });
    }
  }

  return { newPrs, totalVolumeKg: Math.round(totalVolumeKg) };
}

export function renderFitnessTrainer(state, ui) {
  const fit = state.health.fitness || createStarterFitness();
  const readiness = computeFitnessReadiness(state);
  const activeSession = ui.workoutSession;
  const rest = ui.restTimer || { active: false, remainingSec: 0 };

  // Compute live session volume readout
  let liveVolume = 0;
  let liveSetsDone = 0;
  if (activeSession) {
    for (const ex of activeSession.exercises || []) {
      for (const sr of ex.setRows || []) {
        if (!sr.done) continue;
        liveSetsDone += 1;
        const w = parseFloat(String(sr.weight || '').match(/(\d+(?:\.\d+)?)/)?.[1] || '0');
        const r = parseFloat(String(sr.reps || '').match(/(\d+(?:\.\d+)?)/)?.[1] || '0');
        if (w > 0 && r > 0) liveVolume += w * r;
      }
    }
  }

  return `
    <!-- Coach Matcha Readiness Strip -->
    <div class="mm-grid-3">
      <div class="mm-stat">
        <div class="mm-stat-label">Coach Readiness</div>
        <div style="margin-top:4px;"><span class="mm-pill is-${readiness.tone}">${esc(readiness.status)}</span></div>
        <div class="mm-stat-note" style="margin-top:5px;">${esc(readiness.advice)}</div>
      </div>
      <div class="mm-stat">
        <div class="mm-stat-label">Weekly Consistency</div>
        <div class="mm-stat-val">${readiness.weekSessions} / ${readiness.targetDays}</div>
        <div class="mm-stat-note">sessions in last 7 days</div>
      </div>
      <div class="mm-stat">
        <div class="mm-stat-label">Active Program</div>
        <div class="mm-stat-val" style="font-size:1.05rem;">${esc(fit.profile.equipment.toUpperCase())} · ${fit.profile.daysPerWeek}d/wk</div>
        <div class="mm-stat-note">Goal: ${esc(fit.profile.goal)} · ${esc(fit.profile.level)}</div>
      </div>
    </div>

    <!-- Live Guided Workout Session Runner (Per-Set Weight & Reps Logging!) -->
    ${activeSession ? `
      <section class="mm-card" style="border-color:var(--sage);background:var(--sage-tint);">
        <div class="mm-card-head">
          <div>
            <h2 class="mm-card-title">Live Session: ${esc(activeSession.title)}</h2>
            <p class="mm-muted" style="margin:2px 0 0;">
              Log weight &amp; reps per set — beating a past lift auto-records a PR!
              <span class="mm-mono" style="margin-left:6px;font-weight:700;">(${liveSetsDone} sets done${liveVolume > 0 ? ` · ${Math.round(liveVolume)} kg vol` : ''})</span>
            </p>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
            ${rest.active ? `
              <span class="mm-pill is-honey" id="mm-rest-readout">Rest: ${rest.remainingSec}s</span>
              <button class="mm-btn is-sm is-ghost" data-action="stop-rest-timer">Skip Rest</button>
            ` : `
              <button class="mm-btn is-sm" data-action="start-rest-timer" data-sec="60">⏱ 60s Rest</button>
            `}
            <button class="mm-btn is-sm is-primary" data-action="finish-workout">Finish &amp; Log (+25 XP)</button>
            <button class="mm-btn is-sm is-danger" data-action="cancel-workout">Cancel</button>
          </div>
        </div>

        <div class="mm-list">
          ${activeSession.exercises.map((ex, exIdx) => `
            <div class="mm-item" style="flex-direction:column;gap:8px;background:var(--bg-paper);">
              <div style="width:100%;display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;">
                <div>
                  <strong>${esc(ex.name)}</strong>
                  <span class="mm-tag" style="margin-left:5px;">Target: ${ex.sets} × ${esc(ex.reps)}</span>
                  <span class="mm-tag">Rest ${ex.restSec}s</span>
                </div>
                ${ex.cue ? `<span class="mm-muted" style="font-size:12px;">Form cue: ${esc(ex.cue)}</span>` : ''}
              </div>
              <div style="display:flex;flex-direction:column;gap:6px;width:100%;">
                ${ex.setRows.map((sr, sIdx) => `
                  <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;padding:5px 8px;border-radius:6px;background:${sr.done ? 'var(--sage-tint)' : 'var(--bg-recess)'};border:1.5px solid ${sr.done ? 'var(--sage)' : 'var(--line)'};">
                    <button class="mm-btn is-sm ${sr.done ? 'is-sage' : ''}" style="min-width:74px;" data-action="toggle-workout-set" data-ex="${exIdx}" data-set="${sIdx}" data-rest="${ex.restSec || 60}">
                      ${sr.done ? '✓' : '○'} Set ${sIdx + 1}
                    </button>
                    <label style="display:inline-flex;align-items:center;gap:4px;font-size:12px;">
                      <span class="mm-muted">Load</span>
                      <input class="mm-input mm-mono" style="width:74px;padding:4px 6px;font-size:12px;" data-set-field="weight" data-ex="${exIdx}" data-set="${sIdx}" value="${esc(sr.weight || ex.weight || 'BW')}" placeholder="12kg / BW" />
                    </label>
                    <label style="display:inline-flex;align-items:center;gap:4px;font-size:12px;">
                      <span class="mm-muted">Reps</span>
                      <input class="mm-input mm-mono" style="width:64px;padding:4px 6px;font-size:12px;" data-set-field="reps" data-ex="${exIdx}" data-set="${sIdx}" value="${esc(sr.reps ?? (String(ex.reps || '10').replace(/[^\d].*$/, '') || '10'))}" placeholder="12" />
                    </label>
                  </div>
                `).join('')}
              </div>
            </div>
          `).join('')}
        </div>
      </section>
    ` : ''}

    <div class="mm-grid-2" style="align-items:start;">
      <!-- Left: Weekly Training Split + Customizer -->
      <div style="display:flex;flex-direction:column;gap:14px;">
        <section class="mm-card">
          <div class="mm-card-head">
            <h2 class="mm-card-title">Your Personal Training Split</h2>
            <span class="mm-muted">${(fit.plan || []).length} workouts</span>
          </div>

          <div class="mm-list">
            ${(fit.plan || []).map((day) => `
              <div class="mm-item" style="flex-direction:column;gap:7px;">
                <div style="width:100%;display:flex;justify-content:space-between;gap:8px;align-items:center;flex-wrap:wrap;">
                  <div>
                    <span class="mm-tag" style="background:var(--sage-tint);color:var(--sage);">${esc(day.dayLabel)}</span>
                    <strong style="margin-left:5px;">${esc(day.title)}</strong>
                    <div class="mm-muted" style="font-size:12px;">${esc(day.focus)}</div>
                  </div>
                  <button class="mm-btn is-sm is-primary" data-action="start-workout" data-day-id="${esc(day.id)}">Start Session →</button>
                </div>

                <div style="width:100%;display:flex;flex-direction:column;gap:4px;">
                  ${(day.exercises || []).map((ex) => `
                    <div style="display:flex;justify-content:space-between;align-items:center;font-size:0.82rem;padding:4px 7px;background:var(--bg-recess);border-radius:5px;">
                      <span><strong>${esc(ex.name)}</strong> · <span class="mm-mono">${ex.sets}×${esc(ex.reps)}</span> (${esc(ex.weight || 'BW')})</span>
                      <button class="mm-btn is-sm is-ghost" style="padding:1px 5px;" data-action="delete-plan-ex" data-day-id="${esc(day.id)}" data-ex-id="${esc(ex.id)}" title="Remove exercise">✕</button>
                    </div>
                  `).join('')}
                </div>

                <form data-form="add-plan-ex" data-day-id="${esc(day.id)}" style="display:flex;gap:5px;width:100%;flex-wrap:wrap;">
                  <input class="mm-input" style="flex:2;min-width:130px;padding:5px 7px;font-size:12px;" name="name" placeholder="+ Add exercise (e.g. Chin-ups)" required />
                  <input class="mm-input" style="width:54px;padding:5px 6px;font-size:12px;" type="number" min="1" max="10" name="sets" value="3" title="Sets" />
                  <input class="mm-input" style="width:68px;padding:5px 6px;font-size:12px;" name="reps" value="10–12" placeholder="Reps" />
                  <input class="mm-input" style="width:62px;padding:5px 6px;font-size:12px;" name="weight" value="BW" placeholder="kg/BW" />
                  <button class="mm-btn is-sm" type="submit">Add</button>
                </form>
              </div>
            `).join('')}
          </div>
        </section>

        <!-- Plan Builder -->
        <section class="mm-card">
          <div class="mm-card-head">
            <h2 class="mm-card-title">Rebuild Plan with Coach Matcha</h2>
          </div>
          <form data-form="gen-workout-plan" style="display:flex;flex-direction:column;gap:8px;">
            <div class="mm-form-row">
              <div class="mm-field">
                <label class="mm-label">Goal</label>
                <select class="mm-select" name="goal">
                  <option value="general" ${fit.profile.goal === 'general' ? 'selected' : ''}>General Strength &amp; Energy</option>
                  <option value="strength" ${fit.profile.goal === 'strength' ? 'selected' : ''}>Build Muscle / Strength</option>
                  <option value="conditioning" ${fit.profile.goal === 'conditioning' ? 'selected' : ''}>Fat Loss / Conditioning</option>
                  <option value="mobility" ${fit.profile.goal === 'mobility' ? 'selected' : ''}>Desk Posture &amp; Mobility</option>
                </select>
              </div>
              <div class="mm-field">
                <label class="mm-label">Equipment</label>
                <select class="mm-select" name="equipment">
                  <option value="bodyweight" ${fit.profile.equipment === 'bodyweight' ? 'selected' : ''}>No Equipment (Dorm/Home)</option>
                  <option value="dumbbells" ${fit.profile.equipment === 'dumbbells' ? 'selected' : ''}>Dumbbells Only</option>
                  <option value="gym" ${fit.profile.equipment === 'gym' ? 'selected' : ''}>Full Gym</option>
                </select>
              </div>
            </div>
            <div class="mm-form-row">
              <div class="mm-field">
                <label class="mm-label">Days / Week</label>
                <select class="mm-select" name="daysPerWeek">
                  ${[3, 4, 5].map((d) => `<option value="${d}" ${Number(fit.profile.daysPerWeek) === d ? 'selected' : ''}>${d} days / week</option>`).join('')}
                </select>
              </div>
              <div class="mm-field">
                <label class="mm-label">Experience</label>
                <select class="mm-select" name="level">
                  <option ${fit.profile.level === 'Beginner' ? 'selected' : ''}>Beginner</option>
                  <option ${fit.profile.level === 'Intermediate' ? 'selected' : ''}>Intermediate</option>
                </select>
              </div>
            </div>
            <button class="mm-btn is-sage" type="submit">Generate Personalized Split</button>
          </form>
        </section>
      </div>

      <!-- Right: Personal Records (PRs) & Training Log -->
      <div style="display:flex;flex-direction:column;gap:14px;">
        <section class="mm-card">
          <div class="mm-card-head">
            <h2 class="mm-card-title">Personal Records (PRs)</h2>
            <span class="mm-muted">${(fit.prs || []).length} milestones</span>
          </div>
          <div class="mm-list" style="margin-bottom:10px;">
            ${(fit.prs || []).map((pr) => `
              <div class="mm-item" style="padding:8px 10px;">
                <div>
                  <div class="mm-item-title" style="font-size:0.86rem;">${esc(pr.exercise)}</div>
                  <div class="mm-muted mm-mono" style="font-size:12px;">Logged ${esc(pr.date)}</div>
                </div>
                <div style="display:flex;align-items:center;gap:7px;">
                  <span class="mm-pill is-honey">${esc(pr.value)} ${esc(pr.unit)}</span>
                  <button class="mm-btn is-sm is-ghost" data-action="delete-pr" data-id="${esc(pr.id)}">✕</button>
                </div>
              </div>
            `).join('') || '<p class="mm-muted">No PRs tracked yet — log your first benchmark below!</p>'}
          </div>
          <form data-form="add-pr" class="mm-form-row" style="padding-top:8px;border-top:1.5px dashed var(--line);">
            <input class="mm-input" name="exercise" placeholder="Lift / Benchmark (e.g. Push-ups, 5K)" required />
            <input class="mm-input" name="value" placeholder="Value (e.g. 25)" required />
            <input class="mm-input" name="unit" value="reps" placeholder="kg / reps / min" required />
            <button class="mm-btn is-sm is-primary" type="submit">Log PR</button>
          </form>
        </section>

        <section class="mm-card">
          <div class="mm-card-head">
            <h2 class="mm-card-title">Completed Training Sessions</h2>
          </div>
          ${(fit.history || []).length === 0 ? '<p class="mm-muted">Hit "Start Session" on any workout day to log your first guided session!</p>' : `
            <div class="mm-list">
              ${[...fit.history].reverse().slice(0, 8).map((h) => `
                <div class="mm-item" style="padding:8px 10px;">
                  <div>
                    <div class="mm-item-title" style="font-size:0.86rem;">${esc(h.title)}</div>
                    <div class="mm-muted mm-mono" style="font-size:12px;">${esc(h.date)} · ${h.setsDone || 0} sets · ~${h.durationMins || 20}m · ${esc(h.rpe || '')}</div>
                    ${h.note ? `<div style="font-size:12px;margin-top:2px;">${esc(h.note)}</div>` : ''}
                  </div>
                  <button class="mm-btn is-sm is-ghost" data-action="delete-fit-hist" data-id="${esc(h.id)}">✕</button>
                </div>
              `).join('')}
            </div>
          `}
        </section>
      </div>
    </div>
  `;
}
