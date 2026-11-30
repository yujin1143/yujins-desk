/* ==========================================================================
   Mingming — Automated Priority Marker Engine
   Transparent rule-based scoring inspired by the user's Academic Tips:
   - Tip #6: Prepare weeks prior for exams (14-day radar)
   - Tip #13: Batching & easiest-first quick wins
   - Tip #14: Do fixed tasks first
   - Tip #15: Fix application documents early
   ========================================================================== */

export function daysUntil(dateStr) {
  if (!dateStr) return null;
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3) return null;
  const target = new Date(parts[0], parts[1] - 1, parts[2]);
  return Math.round((target - today) / 86400000);
}

export function scoreTask(task) {
  let score = 10;
  const reasons = [];

  const days = daysUntil(task.dueDate);
  if (days !== null) {
    if (days < 0) {
      score += 55;
      reasons.push(`Overdue ${Math.abs(days)}d`);
    } else if (days === 0) {
      score += 48;
      reasons.push('Due today');
    } else if (days === 1) {
      score += 40;
      reasons.push('Due tomorrow');
    } else if (days <= 3) {
      score += 30;
      reasons.push(`${days}d left`);
    } else if (days <= 7) {
      score += 18;
      reasons.push(`${days}d left`);
    } else if (task.kind === 'Exam' && days <= 14) {
      // Tip #6: Always prepare for an exam (weeks prior)
      score += 24;
      reasons.push(`Exam in ${days}d · prep early`);
    }
  }

  // Tip #14: Do fixed tasks first
  if (task.fixed) {
    score += 16;
    reasons.push('Fixed');
  }

  // Weight by task kind
  const kindBonus = {
    Exam: 24,
    Project: 20,
    Lab: 14,
    'Org Deliverable': 14,
    Quiz: 13,
    Assignment: 10,
    Work: 10,
    Comms: 8,
    Reading: 6,
  };
  if (kindBonus[task.kind]) {
    score += kindBonus[task.kind];
  }

  if (task.pinned) {
    score += 25;
    reasons.push('Pinned');
  }

  // Quick-win hint for Tip #13
  const quickWin = task.effortMins && task.effortMins <= 15;
  if (quickWin) {
    reasons.push(`Quick ${task.effortMins}m`);
  }

  score = Math.min(100, score);

  let level = 'low';
  let label = 'CHILL';
  if (score >= 75) {
    level = 'crit';
    label = 'DO NOW';
  } else if (score >= 52) {
    level = 'high';
    label = 'HIGH';
  } else if (score >= 30) {
    level = 'med';
    label = 'MED';
  }

  return { score, level, label, reasons, days, quickWin };
}

export function scoreApplication(app) {
  const days = daysUntil(app.deadline);
  const docs = app.docs || [];
  const remainingDocs = docs.filter((d) => !d.done).length;
  let score = 12;
  const reasons = [];

  if (app.status === 'Accepted' || app.status === 'Rejected' || app.status === 'Applied') {
    return { score: 5, level: 'low', label: app.status.toUpperCase(), reasons: [], days, remainingDocs };
  }

  if (days !== null) {
    if (days < 0) { score += 50; reasons.push('Deadline passed'); }
    else if (days <= 3) { score += 45; reasons.push(`Due in ${days}d`); }
    else if (days <= 7) { score += 32; reasons.push(`${days}d left`); }
    else if (days <= 14) { score += 18; reasons.push(`${days}d left`); }
  }

  // Tip #15: Fix your documents early
  if (remainingDocs > 0) {
    score += Math.min(25, remainingDocs * 8);
    reasons.push(`${remainingDocs} doc${remainingDocs > 1 ? 's' : ''} missing`);
  }

  score = Math.min(100, score);
  let level = 'low';
  let label = 'TRACK';
  if (score >= 70) { level = 'crit'; label = 'DOCS ASAP'; }
  else if (score >= 48) { level = 'high'; label = 'PREP NOW'; }
  else if (score >= 28) { level = 'med'; label = 'UPCOMING'; }

  return { score, level, label, reasons, days, remainingDocs };
}

// Unified auto-prioritized queue across Academic, Org/Work, and active Applications
export function buildPriorityQueue(state, { fixedOnly = false } = {}) {
  const items = [];

  for (const t of state.academics.tasks) {
    if (t.done) continue;
    if (fixedOnly && !t.fixed) continue;
    const meta = scoreTask(t);
    items.push({
      source: t.bucket === 'org' ? 'Org / Work' : 'Academic',
      itemType: 'task',
      id: t.id,
      title: t.title,
      context: t.context,
      kind: t.kind,
      effortMins: t.effortMins || 25,
      fixed: !!t.fixed,
      batchTag: t.batchTag || 'general',
      ...meta,
    });
  }

  if (!fixedOnly) {
    for (const app of state.academics.applications) {
      if (['Applied', 'Accepted', 'Rejected'].includes(app.status)) continue;
      const meta = scoreApplication(app);
      if (meta.score >= 30) {
        items.push({
          source: app.category,
          itemType: 'app',
          id: app.id,
          title: `${app.title} (${app.org})`,
          context: `${app.status}`,
          kind: 'Application',
          effortMins: 30,
          fixed: meta.days !== null && meta.days <= 7,
          batchTag: 'docs',
          ...meta,
        });
      }
    }
  }

  return items.sort((a, b) => b.score - a.score || (a.effortMins - b.effortMins));
}

// Tip #13: Group similar tasks by batchTag, starting with the easiest (shortest effortMins)
export function groupTasksForBatching(tasks) {
  const groups = new Map();
  for (const t of tasks.filter((x) => !x.done)) {
    const key = (t.batchTag || 'misc').toLowerCase();
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(t);
  }
  const result = [];
  for (const [tag, list] of groups.entries()) {
    list.sort((a, b) => (a.effortMins || 25) - (b.effortMins || 25));
    const totalMins = list.reduce((s, x) => s + (x.effortMins || 25), 0);
    result.push({ tag, list, totalMins });
  }
  // Easiest / smallest batch first to kick off momentum
  result.sort((a, b) => a.totalMins - b.totalMins);
  return result;
}
