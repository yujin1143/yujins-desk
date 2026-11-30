/* ==========================================================================
   Mingming — AI Decision Helper Module
   1. Works 100% OFFLINE out of the box using live cross-module student logic
      (Tasks, Sleep, Mood, GWA, Budget, Applications).
   2. Plug-in Real AI (BYOK): Gemini API, OpenAI-compatible, or Local Ollama!
   3. 1-Click Copy Life-Context Prompt for pasting into any external AI chat.
   ========================================================================== */

import { getSectionCat } from '../core/cat.js';
import { renderFileStudyUploader } from '../core/file-ai.js';
import { renderMathHTML } from '../core/latex.js';
import { buildPriorityQueue } from '../core/priority.js';
import { computeGWA } from '../core/pupsis.js';
import { todayISO } from '../core/store.js';
import { esc, fmtMoney } from '../core/utils.js';
import { computeFitnessReadiness } from './fitness.js';

export function buildLifeContextSnapshot(state) {
  const curSem = state.academics.semesters.find((s) => s.id === state.academics.activeSemesterId) || state.academics.semesters[0];
  const gwa = computeGWA(curSem?.subjects || [], {
    excludeNstp: state.settings.excludeNstp,
    excludePe: state.settings.excludePe,
    scale: state.settings.gradeScale,
  });
  const queue = buildPriorityQueue(state);
  const acadOpen = state.academics.tasks.filter((t) => !t.done && t.bucket === 'academic').length;
  const orgOpen = state.academics.tasks.filter((t) => !t.done && t.bucket === 'org').length;

  const recentSleep = state.health.sleepLogs.slice(-3);
  const avgSleep = recentSleep.length
    ? (recentSleep.reduce((s, x) => s + Number(x.hours || 0), 0) / recentSleep.length).toFixed(1)
    : 'unknown';
  const latestMood = state.health.moodLogs[state.health.moodLogs.length - 1]?.mood || 'not logged';
  const fitReady = computeFitnessReadiness(state);

  const curMonth = todayISO(0).slice(0, 7);
  const spent = state.finance.transactions
    .filter((t) => t.type === 'expense' && (t.date || '').startsWith(curMonth))
    .reduce((s, t) => s + Number(t.amount || 0), 0);
  const budgetLeft = (state.finance.monthlyBudget || 0) - spent;
  const cur = state.settings.currency || '₱';

  const topLines = queue.slice(0, 5).map((q, i) =>
    `${i + 1}. [${q.label} ${q.score}] (${q.source}) ${q.title} — ${q.reasons.join(', ') || 'normal'} (~${q.effortMins}m)`
  ).join('\n');

  return `Student Life Snapshot (${todayISO(0)}):
- Current ${state.settings.gradeScale === 'pup' ? 'PUP GWA' : 'GPA'}: ${gwa.gwa !== null ? gwa.gwa.toFixed(2) : 'N/A'} (${gwa.totalUnits} graded units, ${gwa.standing})
- Open Tasks: ${acadOpen} Academic, ${orgOpen} Work/Org
- Top Auto-Prioritized Items:\n${topLines || '  (None)'}
- Health & Fitness: Avg sleep ${avgSleep}h, water ${state.health.waterToday?.cups || 0}/${state.health.waterToday?.goal || 8} cups, mood: ${latestMood}, training ${fitReady.weekSessions}/${fitReady.targetDays} sessions this week (${fitReady.status})
- Money: ${fmtMoney(budgetLeft, cur)} left in monthly budget (${fmtMoney(spent, cur)} spent of ${fmtMoney(state.finance.monthlyBudget, cur)})

Please act like a practical, grounded peer mentor (no fluff) and help me decide what to do next.`;
}

// Local deterministic decision engine — genuinely reads live data across all modules
export function runLocalDecision(state, mode, inputs = {}) {
  const cur = state.settings.currency || '₱';
  const queue = buildPriorityQueue(state);
  const recentSleep = state.health.sleepLogs.slice(-3);
  const avgSleep = recentSleep.length
    ? recentSleep.reduce((s, x) => s + Number(x.hours || 0), 0) / recentSleep.length
    : 7;
  const latestMood = state.health.moodLogs[state.health.moodLogs.length - 1]?.mood || 'okay';

  if (mode === 'next') {
    const lowEnergy = avgSleep < 6 || ['tired', 'overwhelmed'].includes(latestMood);
    const fixedFirst = queue.filter((q) => q.fixed);
    const quickWins = queue.filter((q) => q.effortMins <= 20);
    const top = queue[0];

    const bullets = [];
    if (lowEnergy) {
      bullets.push(`Energy check: Your recent sleep avg is ${avgSleep.toFixed(1)}h and mood is "${latestMood}". Don't try a 3-hour grind right now.`);
      if (quickWins[0]) {
        bullets.push(`Start tiny (Tip #13): Clear "${quickWins[0].title}" (~${quickWins[0].effortMins}m) just to break inertia.`);
      }
      if (fixedFirst[0] && fixedFirst[0].id !== quickWins[0]?.id) {
        bullets.push(`Then protect your fixed deadline (Tip #14): Spend one strict 25-min limit on "${fixedFirst[0].title}".`);
      }
      bullets.push(`Hard stop tonight for sleep (Tip #1). Tired studying has awful return.`);
    } else {
      bullets.push(`Energy looks solid (avg ${avgSleep.toFixed(1)}h sleep, mood "${latestMood}"). Good window for deep work.`);
      if (top) {
        bullets.push(`#1 Priority (${top.label} · ${top.score}): "${top.title}" (${top.reasons.join(', ')}). Give yourself a strict ${Math.min(45, top.effortMins || 25)}-min limit (Tip #7 & #11).`);
      }
      if (queue[1]) {
        bullets.push(`Next up: "${queue[1].title}" (${queue[1].source}).`);
      }
      if (quickWins.length >= 2) {
        bullets.push(`Batch tip: You have ${quickWins.length} small tasks (≤20m) — batch them together after your main block.`);
      }
    }
    if (!top) {
      return {
        title: 'All clear — take a real rest!',
        verdict: 'CHILL',
        tone: 'sage',
        bullets: ['No urgent tasks or missing application docs right now. Review a few flashcards or actually enjoy your free time guilt-free.'],
      };
    }
    return {
      title: lowEnergy ? 'Low-Battery Game Plan' : 'Focused Next-Step Plan',
      verdict: lowEnergy ? 'GO GENTLE' : 'LOCK IN',
      tone: lowEnergy ? 'honey' : 'sage',
      bullets,
    };
  }

  if (mode === 'buy') {
    const item = (inputs.item || 'this item').trim();
    const price = Number(inputs.price) || 0;
    const isNeed = inputs.need === 'need';
    const curMonth = todayISO(0).slice(0, 7);
    const spent = state.finance.transactions
      .filter((t) => t.type === 'expense' && (t.date || '').startsWith(curMonth))
      .reduce((s, t) => s + Number(t.amount || 0), 0);
    const remaining = (state.finance.monthlyBudget || 0) - spent;
    const now = new Date();
    const daysLeft = Math.max(1, new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate() - now.getDate() + 1);
    const safeDaily = Math.max(0, remaining) / daysLeft;
    const newDaily = Math.max(0, remaining - price) / daysLeft;
    const daysCost = safeDaily > 0 ? (price / safeDaily).toFixed(1) : '∞';

    if (price <= 0) {
      return { title: 'Enter a price first', verdict: 'WAIT', tone: 'honey', bullets: ['Type an item name and amount to check it against your real budget.'] };
    }
    if (price > remaining) {
      return {
        title: `Buying "${item}" blows past your monthly cap`,
        verdict: 'SKIP / WAIT',
        tone: 'berry',
        bullets: [
          `Price (${fmtMoney(price, cur)}) exceeds your remaining monthly budget (${fmtMoney(remaining, cur)}).`,
          isNeed ? 'Since you marked this as a Need, see if you can split cost, borrow, or pull intentionally from a Savings Goal.' : 'Put it on a 72-hour cooldown. If you still want it next allowance cycle, add it as a mini savings goal.',
        ],
      };
    }
    if (!isNeed && price > safeDaily * 2.5) {
      return {
        title: `Pause 24 hours before buying "${item}"`,
        verdict: '24H COOLDOWN',
        tone: 'honey',
        bullets: [
          `${fmtMoney(price, cur)} equals ~${daysCost} days of your safe daily spend.`,
          `Buying it drops your daily allowance from ${fmtMoney(Math.floor(safeDaily), cur)}/day to ${fmtMoney(Math.floor(newDaily), cur)}/day for the remaining ${daysLeft} days.`,
          'Wait until tomorrow morning. Impulse wants fade fast; real wants survive 24 hours.',
        ],
      };
    }
    return {
      title: `"${item}" fits cleanly inside your budget`,
      verdict: 'SAFE TO BUY',
      tone: 'sage',
      bullets: [
        `Leaves ${fmtMoney(remaining - price, cur)} for the next ${daysLeft} days (${fmtMoney(Math.floor(newDaily), cur)}/day).`,
        isNeed ? 'Marked as a Need and well within cap — go for it and log it in Money.' : 'Affordable treat — enjoy it guilt-free, just remember to log it!',
      ],
    };
  }

  if (mode === 'load') {
    const curSem = state.academics.semesters.find((s) => s.id === state.academics.activeSemesterId) || state.academics.semesters[0];
    const units = (curSem?.subjects || []).reduce((s, x) => s + Number(x.units || 0), 0);
    const acadOpen = state.academics.tasks.filter((t) => !t.done && t.bucket === 'academic').length;
    const orgOpen = state.academics.tasks.filter((t) => !t.done && t.bucket === 'org').length;
    const heavy = units >= 20 || orgOpen >= acadOpen + 2 || avgSleep < 6.2;

    return {
      title: 'Extra Org / Commitment Capacity Check',
      verdict: heavy ? 'SAY NO / DELEGATE' : 'MANAGEABLE',
      tone: heavy ? 'berry' : 'sage',
      bullets: [
        `Current load: ${units} total units, ${acadOpen} open academic tasks, ${orgOpen} open org/work tasks.`,
        `Recent sleep average: ${avgSleep.toFixed(1)}h/night.`,
        heavy
          ? 'Your plate is already near full. Saying yes to another committee or gig right now will probably steal from sleep or acads. Ask for a smaller role or pass this sem.'
          : 'Your balance looks healthy right now. If the new commitment helps your resume/OJT and has clear hours/week, you have room for it.',
      ],
    };
  }

  // GWA Strategy
  const curSem = state.academics.semesters.find((s) => s.id === state.academics.activeSemesterId) || state.academics.semesters[0];
  const subjects = (curSem?.subjects || []).filter((s) => !s.excluded && Number(s.grade) > 0);
  const gwa = computeGWA(curSem?.subjects || [], {
    excludeNstp: state.settings.excludeNstp,
    excludePe: state.settings.excludePe,
    scale: state.settings.gradeScale,
  });
  const sortedWorst = [...subjects].sort((a, b) =>
    state.settings.gradeScale === 'pup'
      ? (Number(b.grade) * Number(b.units)) - (Number(a.grade) * Number(a.units))
      : (Number(a.grade) - Number(b.grade))
  );
  const topLeverage = sortedWorst[0];

  return {
    title: 'Highest-Leverage Subject for Your GWA',
    verdict: gwa.gwa !== null ? `${gwa.gwa.toFixed(2)} GWA` : 'NO DATA',
    tone: gwa.standingTone === 'muted' ? 'honey' : gwa.standingTone,
    bullets: topLeverage ? [
      `Current standing: ${gwa.standing}.`,
      `Biggest GWA mover: ${topLeverage.code} (${topLeverage.title}) — ${topLeverage.units} units currently at ${Number(topLeverage.grade).toFixed(2)}.`,
      `Improving a ${topLeverage.units}-unit subject by 0.25 improves your semester GWA by ${(0.25 * topLeverage.units / Math.max(1, gwa.totalUnits)).toFixed(3)} points.`,
      'Pair it with Tip #2 (Practice Tests) and Tip #4 (Spaced Repetition) before midterms/finals.',
    ] : ['Add subjects to your GWA calculator first so I can calculate your highest-leverage classes!'],
  };
}

// Optional real AI API call (Gemini / OpenAI / Local Ollama)
export async function askRealAI(state, question) {
  const { aiProvider, aiApiKey, aiModel, aiEndpoint } = state.settings;
  const context = buildLifeContextSnapshot(state);
  const fullPrompt = `${context}\n\nMy question: ${question}`;

  if (aiProvider === 'gemini') {
    if (!aiApiKey) throw new Error('Add your Gemini API key in AI Settings first (or use Offline Helper).');
    const model = aiModel || 'gemini-2.0-flash';
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(aiApiKey)}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contents: [{ parts: [{ text: fullPrompt }] }] }),
    });
    if (!res.ok) throw new Error(`Gemini API returned HTTP ${res.status}`);
    const data = await res.json();
    return data.candidates?.[0]?.content?.parts?.[0]?.text || 'No response text returned.';
  }

  if (aiProvider === 'openai') {
    if (!aiApiKey) throw new Error('Add your OpenAI-compatible API key first.');
    const endpoint = aiEndpoint || 'https://api.openai.com/v1/chat/completions';
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${aiApiKey}` },
      body: JSON.stringify({
        model: aiModel || 'gpt-4o-mini',
        messages: [
          { role: 'system', content: 'You are a grounded, concise student mentor helping make practical daily decisions.' },
          { role: 'user', content: fullPrompt },
        ],
      }),
    });
    if (!res.ok) throw new Error(`API returned HTTP ${res.status}`);
    const data = await res.json();
    return data.choices?.[0]?.message?.content || 'No response returned.';
  }

  if (aiProvider === 'ollama') {
    const endpoint = aiEndpoint || 'http://localhost:11434/api/chat';
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: aiModel || 'llama3.2',
        stream: false,
        messages: [{ role: 'user', content: fullPrompt }],
      }),
    });
    if (!res.ok) throw new Error(`Ollama returned HTTP ${res.status}`);
    const data = await res.json();
    return data.message?.content || 'No response returned.';
  }

  // Fallback smart local response
  const q = question.toLowerCase();
  const mode = /buy|spend|afford|gastos|price/.test(q) ? 'buy'
    : /org|commit|busy|load|club/.test(q) ? 'load'
    : /gwa|gpa|grade|exam|subject/.test(q) ? 'gwa' : 'next';
  const r = runLocalDecision(state, mode, {});
  return `${r.title} [${r.verdict}]\n\n${r.bullets.map((b) => '• ' + b).join('\n')}`;
}

/**
 * Generates Flashcards (definitions/formulas) and Practice Problems (math/computation)
 * from a tagged note. Works 100% offline using clean pattern extraction, and upgrades
 * automatically if a real AI provider is configured!
 */
export function generateStudyFromNotesOffline(note) {
  const deck = ((note.tags && note.tags[0]) || note.title.split(/[-–:]/)[0] || 'NOTES').toUpperCase().slice(0, 14);
  const lines = String(note.body || '')
    .split('\n')
    .map((l) => l.replace(/^[-*•\d.)\s]+/, '').trim())
    .filter((l) => l.length > 5);

  const flashcards = [];
  const problems = [];

  for (const line of lines) {
    // Skip meta lines like "Extra resource:" or "Tip:"
    if (/^(extra\s+resource|tip|source|link)\s*:/i.test(line)) continue;

    // Pattern 1: "Term: Definition" or "Formula: expr"
    const colonIdx = line.indexOf(':');
    if (colonIdx > 2 && colonIdx < 65) {
      const front = line.slice(0, colonIdx).trim();
      const back = line.slice(colonIdx + 1).trim();
      if (back.length >= 3) {
        flashcards.push({ deck, front, back });
        if (/[=^*/+\-]\s*[\dx]|derivative|integral|elasticity|solve|compute/i.test(line)) {
          problems.push({
            topic: `${deck} · Drill`,
            question: `Write out and apply ${front} on a quick example from memory.`,
            hint: `Recall the exact structure of ${front}.`,
            solution: `${front}: ${back}`,
            timeMins: 5,
          });
        }
        continue;
      }
    }

    // Pattern 2: "LHS = RHS" formula line
    const eqIdx = line.indexOf('=');
    if (eqIdx > 2 && eqIdx < 50) {
      const lhs = line.slice(0, eqIdx).trim();
      const rhs = line.slice(eqIdx + 1).trim();
      if (rhs.length >= 2) {
        flashcards.push({ deck, front: `Formula for ${lhs}`, back: `${lhs} = ${rhs}` });
        continue;
      }
    }

    // Pattern 3: "Term — explanation" or "Term - explanation"
    const dashM = line.match(/^([^—–-]{3,50})\s+[—–-]\s+(.{4,})$/);
    if (dashM) {
      flashcards.push({ deck, front: dashM[1].trim(), back: dashM[2].trim() });
    }
  }

  // Fallback card so a short note still creates 1 active-recall prompt
  if (flashcards.length === 0 && lines.length > 0) {
    flashcards.push({
      deck,
      front: `Key takeaways from "${note.title}"`,
      back: lines.slice(0, 3).join('\n'),
    });
  }

  return { flashcards, problems };
}

/**
 * Powers the Roaming Cat Squad's live AI companion bubble.
 * Each section cat answers with its own role expertise & live app data!
 */
export async function chatWithCat(state, message, currentTab = 'home') {
  const q = String(message || '').trim();
  const lower = q.toLowerCase();
  const cat = getSectionCat(state, currentTab);

  // If user configured a real external AI provider, send with the specialist cat persona!
  if (state.settings.aiProvider && state.settings.aiProvider !== 'local') {
    const reply = await askRealAI(
      state,
      `[Respond concisely as ${cat.name}, the student's ${cat.role} pixel-cat buddy on the "${currentTab}" section] ${q}`
    );
    return { reply, action: null };
  }

  // 1. Personal Trainer / Fitness queries (Coach Matcha's specialty!)
  if (/dorm|10\s*min|quick\s*workout|no\s*equip|express/.test(lower)) {
    return {
      reply: `Coach ${cat.name} · 10-Min Dorm Express (No Equipment):\n• 2 rounds, 30s rest between moves:\n  1. 10–12 Push-ups (or Incline on desk)\n  2. 15 Bodyweight Squats (slow 3s down)\n  3. 12 Prone Y-T-W back squeezes\n  4. 35s Plank Hold\nDone in 10 mins — zero excuses, big energy boost!`,
      action: { label: 'Start 10m Timer', timer: 10 },
    };
  }
  if (/posture|neck|back\s*pain|stiff|stretch|sore|desk\s*pain|mobility/.test(lower)) {
    return {
      reply: `Coach ${cat.name} · Study-Posture Reset (4 mins):\n• 10 Chin Tucks (pull head gently back over shoulders)\n• 10 Wall Angels (opens tight chest from laptop hunch)\n• 6/side World's Greatest Stretch\n• 10 slow Cat-Cows\nYour spine will thank you after long lectures.`,
      action: { label: 'Open Trainer', nav: 'health', sub: 'trainer' },
    };
  }
  if (/workout|train|gym|muscle|lift|overload|pr\b|readiness|fitness|exercise|pushup|squat|cardio/.test(lower) || (cat.key === 'health' && /today|plan|next|tip/.test(lower))) {
    const ready = computeFitnessReadiness(state);
    const plan = state.health.fitness?.plan || [];
    const hist = state.health.fitness?.history || [];
    const nextDay = plan[hist.length % Math.max(1, plan.length)];
    return {
      reply: `Coach ${cat.name} [${ready.status}]:\n• ${ready.advice}\n• Weekly consistency: ${ready.weekSessions}/${ready.targetDays} sessions logged.\n${nextDay ? `• Suggested next session: "${nextDay.title}" (${nextDay.exercises.length} exercises).` : ''}\n• Progressive overload rule: Once you hit the top rep range cleanly, add +1–2 reps or +2.5kg next session!`,
      action: { label: 'Open Personal Trainer', nav: 'health', sub: 'trainer' },
    };
  }

  // 2. Purchase / spending check (Oreo's specialty!)
  if (/buy|afford|spend|gastos|cost|worth/.test(lower) || (cat.key === 'finance' && /budget|money|save|invest|check/.test(lower))) {
    const numM = q.match(/(\d+(?:,\d{3})*(?:\.\d+)?)/);
    const price = numM ? Number(numM[1].replace(/,/g, '')) : 0;
    const item = q.replace(/should i|can i|buy|afford|spend|on|for|worth|it|a|an|\?/gi, '').replace(/(\d+(?:,\d{3})*(?:\.\d+)?)/g, '').trim() || 'that item';
    if (price > 0) {
      const r = runLocalDecision(state, 'buy', { item, price, need: /need|school|food|load|commute|book/.test(lower) ? 'need' : 'want' });
      return {
        reply: `${cat.name} [${r.verdict}] ${r.title}\n${r.bullets.map((b) => '• ' + b).join('\n')}`,
        action: { label: 'Open Budget', nav: 'finance', sub: 'budget' },
      };
    }
    const cur = state.settings.currency || '₱';
    const curM = todayISO(0).slice(0, 7);
    const spent = state.finance.transactions.filter((t) => t.type === 'expense' && (t.date || '').startsWith(curM)).reduce((s, t) => s + Number(t.amount || 0), 0);
    const left = (state.finance.monthlyBudget || 0) - spent;
    return {
      reply: `${cat.name} checking your ledger:\n• You have ${fmtMoney(left, cur)} left in your monthly cap (${fmtMoney(spent, cur)} spent).\n• Tell me any item + price (like "can I buy shoes for 1800?") and I’ll run a budol check!`,
      action: { label: 'Open Money & Invest', nav: 'finance', sub: 'budget' },
    };
  }

  // 3. Stress / overwhelm / sleep
  if (/stress|overwhelm|burnout|anxious|tired|cry|exhaust|sleep|pagod/.test(lower)) {
    const lastSleep = state.health.sleepLogs[state.health.sleepLogs.length - 1];
    return {
      reply: `${cat.name}: hey, pause for a second.${lastSleep ? ` (last logged sleep: ${lastSleep.hours}h)` : ''}\n• Drop shoulders, drink 1 cup of water.\n• Do 1 round of 4-4-4-4 breathing or toss thoughts into Brain Dump.\n• Pick ONE tiny 10-min task — or call it a night and protect Tip #1 (sleep).`,
      action: { label: 'Open Calm Breathing', nav: 'health', sub: 'mental' },
    };
  }

  // 4. Flashcards / Notes / Study generation (Chai & Mochi)
  if (/flashcard|quiz|review|study|note|practice/.test(lower)) {
    return {
      reply: `${cat.name}: active recall > rereading! want me to generate flashcards from your tagged notes right now?`,
      action: { label: 'Generate from Notes', genNotes: true },
    };
  }

  // 5. GWA / Grades / Honors (Mochi's specialty!)
  if (/gwa|gpa|grade|dean|president|honor|pupsis|calc|subject/.test(lower)) {
    const r = runLocalDecision(state, 'gwa');
    return {
      reply: `${cat.name} [${r.verdict}] ${r.title}\n${r.bullets.map((b) => '• ' + b).join('\n')}`,
      action: { label: 'Open GWA Calc', nav: 'academics', sub: 'gwa' },
    };
  }

  // 6. Org / Workload capacity
  if (/org|club|commit|gig|busy|workload|overload/.test(lower)) {
    const r = runLocalDecision(state, 'load');
    return {
      reply: `${cat.name} [${r.verdict}] ${r.title}\n${r.bullets.map((b) => '• ' + b).join('\n')}`,
      action: { label: 'Check Org Tasks', nav: 'academics', sub: 'tasks' },
    };
  }

  // 7. Default: Next priority
  const r = runLocalDecision(state, 'next');
  return {
    reply: `${cat.name} [${r.verdict}] ${r.title}\n${r.bullets.map((b) => '• ' + b).join('\n')}`,
    action: { label: 'Start 15m Sprint', timer: 15 },
  };
}

export function renderAI(state, ui) {
  const mode = ui.aiDecisionMode || 'next';
  const result = ui.aiDecisionResult || runLocalDecision(state, mode, ui.aiBuyInputs || {});
  const contextPreview = buildLifeContextSnapshot(state);

  return `
    <div class="mm-page-head">
      <div>
        <h1 class="mm-page-title">Decision Helper &amp; AI</h1>
        <p class="mm-page-sub">Works offline right now using your real tasks, sleep, GWA &amp; budget — plus optional plug-in for real AI (Gemini / Ollama / OpenAI).</p>
      </div>
    </div>

    <div class="mm-grid-2" style="align-items:start;">
      <!-- Left: Built-in Practical Decision Checkers -->
      <section class="mm-card">
        <div class="mm-card-head">
          <h2 class="mm-card-title">Instant Offline Decision Checkers</h2>
          <span class="mm-tag">Reads your live data</span>
        </div>

        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px;">
          <button class="mm-btn is-sm ${mode === 'next' ? 'is-primary' : ''}" data-action="ai-mode" data-mode="next">What should I do now?</button>
          <button class="mm-btn is-sm ${mode === 'buy' ? 'is-primary' : ''}" data-action="ai-mode" data-mode="buy">Should I buy this?</button>
          <button class="mm-btn is-sm ${mode === 'load' ? 'is-primary' : ''}" data-action="ai-mode" data-mode="load">Can I take this org/gig?</button>
          <button class="mm-btn is-sm ${mode === 'gwa' ? 'is-primary' : ''}" data-action="ai-mode" data-mode="gwa">GWA Strategy</button>
        </div>

        ${mode === 'buy' ? `
          <form data-form="ai-buy-check" class="mm-form-row" style="margin-bottom:12px;">
            <div class="mm-field">
              <label class="mm-label">What item?</label>
              <input class="mm-input" name="item" placeholder="e.g. Mechanical keyboard" value="${esc(ui.aiBuyInputs?.item || '')}" required />
            </div>
            <div class="mm-field">
              <label class="mm-label">Price (${state.settings.currency})</label>
              <input class="mm-input" type="number" name="price" placeholder="1200" value="${esc(ui.aiBuyInputs?.price || '')}" required />
            </div>
            <div class="mm-field">
              <label class="mm-label">Need or Want?</label>
              <select class="mm-select" name="need">
                <option value="want" ${(ui.aiBuyInputs?.need || 'want') === 'want' ? 'selected' : ''}>Want</option>
                <option value="need" ${ui.aiBuyInputs?.need === 'need' ? 'selected' : ''}>Need</option>
              </select>
            </div>
            <button class="mm-btn is-primary" type="submit">Check</button>
          </form>
        ` : ''}

        <div style="background:var(--bg-recess);border:2px solid var(--line-strong);border-radius:var(--radius-sm);padding:12px;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;flex-wrap:wrap;">
            <strong>${esc(result.title)}</strong>
            <span class="mm-pill is-${result.tone || 'sage'}">${esc(result.verdict)}</span>
          </div>
          <ul style="margin:0;padding-left:18px;display:flex;flex-direction:column;gap:6px;font-size:0.86rem;">
            ${result.bullets.map((b) => `<li>${esc(b)}</li>`).join('')}
          </ul>
        </div>
      </section>

      <!-- Right: Connect Real AI (BYOK) or Copy Prompt -->
      <section class="mm-card">
        <div class="mm-card-head">
          <h2 class="mm-card-title">Ask AI with Your Life Context</h2>
          <span class="mm-tag">${esc(state.settings.aiProvider.toUpperCase())}</span>
        </div>

        <form data-form="ask-ai" style="display:flex;flex-direction:column;gap:8px;margin-bottom:12px;">
          <textarea class="mm-textarea" style="min-height:68px;" name="question" placeholder="e.g. I have 2 exams next week and an org event Friday. Help me split my study plan without losing sleep.">${esc(ui.aiLastQuestion || '')}</textarea>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <button class="mm-btn is-primary" type="submit" ${ui.aiLoading ? 'disabled' : ''}>${ui.aiLoading ? 'Thinking...' : 'Ask Helper'}</button>
            <button type="button" class="mm-btn is-sm" data-action="copy-ai-prompt">Copy Prompt for Any AI Chat</button>
          </div>
        </form>

        ${ui.aiChatReply ? `
          <div style="margin-bottom:12px;background:var(--bg-paper);border:1.5px solid var(--line-strong);border-radius:var(--radius-sm);padding:10px 12px;font-size:0.86rem;white-space:pre-wrap;line-height:1.55;">${renderMathHTML(ui.aiChatReply)}</div>
        ` : ''}

        <details style="border-top:1.5px dashed var(--line);padding-top:10px;">
          <summary style="cursor:pointer;font-weight:700;font-size:0.84rem;">Plug in Real AI (Gemini free tier / OpenAI / Local Ollama)</summary>
          <form data-form="save-ai-settings" style="display:flex;flex-direction:column;gap:8px;margin-top:8px;">
            <div class="mm-form-row">
              <div class="mm-field">
                <label class="mm-label">Provider</label>
                <select class="mm-select" name="aiProvider">
                  <option value="local" ${state.settings.aiProvider === 'local' ? 'selected' : ''}>Offline Smart Rules (No key)</option>
                  <option value="gemini" ${state.settings.aiProvider === 'gemini' ? 'selected' : ''}>Google Gemini API (BYOK)</option>
                  <option value="openai" ${state.settings.aiProvider === 'openai' ? 'selected' : ''}>OpenAI / OpenRouter (BYOK)</option>
                  <option value="ollama" ${state.settings.aiProvider === 'ollama' ? 'selected' : ''}>Local Ollama (Free on PC)</option>
                </select>
              </div>
              <div class="mm-field">
                <label class="mm-label">Model</label>
                <input class="mm-input" name="aiModel" value="${esc(state.settings.aiModel || 'gemini-2.0-flash')}" placeholder="gemini-2.0-flash / llama3.2" />
              </div>
            </div>
            <div class="mm-field">
              <label class="mm-label">API Key (stored only in your browser's localStorage)</label>
              <input class="mm-input" type="password" name="aiApiKey" value="${esc(state.settings.aiApiKey || '')}" placeholder="Leave empty for Offline or Ollama" />
            </div>
            <div class="mm-field">
              <label class="mm-label">Custom Endpoint (for Ollama / OpenRouter)</label>
              <input class="mm-input" name="aiEndpoint" value="${esc(state.settings.aiEndpoint || '')}" placeholder="http://localhost:11434/api/chat" />
            </div>
            <button class="mm-btn is-sm is-sage" type="submit">Save AI Config</button>
          </form>
        </details>

        <details style="margin-top:8px;">
          <summary style="cursor:pointer;font-size:0.8rem;color:var(--ink-soft);">Inspect exact context snapshot sent to AI (learn how it works)</summary>
          <pre class="mm-code" style="margin-top:6px;">${esc(contextPreview)}</pre>
        </details>
      </section>
    </div>

    ${renderFileStudyUploader(state, ui, { compact: false, defaultNote: true, defaultCards: true, defaultProblems: true })}
  `;
}
