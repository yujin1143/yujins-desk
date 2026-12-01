/* ==========================================================================
   YUJIN's Desk v5.1 — Local-First State Store & Lossless Migration
   Zero LaTeX · Zero Cats · Academic + Life Tips · Summer/Midyear 2-6u Ready
   ========================================================================== */

export const STORAGE_KEY = 'yujins_desk_v5';
export const LEGACY_STORAGE_KEY = 'mingming_life_desk_v1';

export function todayISO(offsetDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function uid(prefix = 'yd') {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

export function detectDeviceName() {
  if (typeof navigator === 'undefined') return 'Desktop';
  const ua = navigator.userAgent || '';
  if (/Android/i.test(ua)) return 'Android Phone';
  if (/iPhone/i.test(ua)) return 'iPhone';
  if (/iPad/i.test(ua)) return 'iPad';
  if (/Windows/i.test(ua)) return 'Windows PC';
  if (/Macintosh|Mac OS/i.test(ua)) return 'Mac';
  if (/Linux/i.test(ua)) return 'Linux PC';
  return 'Web Browser';
}

export const DEFAULT_TIPS = [
  // Academic Tips (all 16 student study rules preserved!)
  { id: 'tip_1',  num: 1,  category: 'academic', title: 'Get enough sleep', note: 'Your brain consolidates formulas and reading while you sleep. Cramming on 3 hours wipes out recall.', action: null, pinned: true },
  { id: 'tip_2',  num: 2,  category: 'academic', title: 'Practice tests', note: 'Simulate exam pressure early — close your notes and solve past problems under a hard timer.', action: { label: 'Start 25m Sprint', timer: 25 } },
  { id: 'tip_3',  num: 3,  category: 'academic', title: 'An extra learning resource', note: 'If the prof’s slides don’t click, grab 1 solid YouTube playlist, textbook, or reviewer instead of rereading the same slide.', action: { label: 'Save Note', tab: 'notes' } },
  { id: 'tip_4',  num: 4,  category: 'academic', title: 'Spaced repetition', note: 'Revisit tough concepts at expanding gaps (1d → 3d → 7d → 14d) instead of cramming once.', action: null, pinned: true },
  { id: 'tip_5',  num: 5,  category: 'academic', title: 'Active recall', note: 'Close the page and write out definitions or derivations from blank memory before checking.', action: { label: 'Open Notes', tab: 'notes' } },
  { id: 'tip_6',  num: 6,  category: 'academic', title: 'Always prepare for an exam weeks prior', note: 'Auto-priority markers start nudging you 14 days before any Exam task so you never panic-cram.', action: { label: 'Priority Queue', tab: 'tasks', sub: 'priority' } },
  { id: 'tip_7',  num: 7,  category: 'academic', title: "Parkinson's Law", note: 'Work expands to fill the time you give it. Shrink a 3-hour study block into a tight 25-minute sprint.', action: { label: 'Start 25m Limit', timer: 25 } },
  { id: 'tip_8',  num: 8,  category: 'academic', title: 'Sunk Cost Fallacy', note: 'Spent 2 hours making pretty notes that aren’t helping? Drop it and switch to solving problems.', action: null },
  { id: 'tip_9',  num: 9,  category: 'academic', title: "Don't think about the hours", note: 'Track finished outputs ("5 calc problems", "1 lab done") instead of staring at the clock.', action: null },
  { id: 'tip_10', num: 10, category: 'academic', title: 'Teach it out loud', note: 'Explain a topic in simple words on paper or out loud. Any gap shows exactly what to review.', action: { label: 'Write Summary', tab: 'notes' } },
  { id: 'tip_11', num: 11, category: 'academic', title: 'Give yourself a time limit', note: 'Set a hard stop before starting a task. Even 15 focused minutes beats 2 hours of half-scrolling.', action: { label: 'Start 15m Sprint', timer: 15 } },
  { id: 'tip_12', num: 12, category: 'academic', title: 'Tag notes', note: 'Use simple #tags (#math, #exam, #org) so you can find any reviewer in 2 seconds.', action: { label: 'Tagged Notes', tab: 'notes' } },
  { id: 'tip_13', num: 13, category: 'academic', title: 'Batching (start with easiest tasks)', note: 'Knock out small emails, org replies, or doc uploads in one batch starting from the easiest.', action: { label: 'Split & Batch', tab: 'tasks', sub: 'split' } },
  { id: 'tip_14', num: 14, category: 'academic', title: 'Do fixed tasks first', note: 'Lock in non-negotiable deadlines and fixed classes first — mark tasks as Fixed to boost priority.', action: { label: 'Priority Queue', tab: 'tasks', sub: 'priority' } },
  { id: 'tip_15', num: 15, category: 'academic', title: 'Fix your documents early', note: 'COR, COG, resume, endorsement letters, and IDs take days to process. Track them in Applications.', action: { label: 'Applications', tab: 'tasks', sub: 'apps' } },
  { id: 'tip_16', num: 16, category: 'academic', title: 'Make a daily journal', note: '3 honest lines a night clears mental clutter and helps you spot patterns in focus and energy.', action: { label: "Today's Journal", tab: 'notes', sub: 'journal' } },
  // Starter Life Tips
  { id: 'life_1', num: 1, category: 'life', title: 'Pay yourself first', note: 'Move your savings share into MP2 or a separate digital bank the same day allowance or freelance pay arrives.', action: { label: 'Open Money', tab: 'finance' }, pinned: true },
  { id: 'life_2', num: 2, category: 'life', title: 'Sunday 15-minute desk reset', note: 'Clear loose tabs, review next week’s schedule, check upcoming bills, and pack your bag before Monday hits.', action: { label: 'Week Schedule', tab: 'schedule' } },
  { id: 'life_3', num: 3, category: 'life', title: '2-minute rule for tiny chores', note: 'If replying to a message, washing your mug, or logging an expense takes under 2 minutes, do it immediately.', action: null },
  { id: 'life_4', num: 4, category: 'life', title: 'Build a commute & energy buffer', note: 'Leave 15 minutes early for F2F classes and carry water — arriving calm changes the whole morning.', action: null },
];

export const SUBJECT_COLORS = [
  '#ecb44a', '#67d494', '#6abcf6', '#f48eae', '#e58f48', '#a48bf4', '#55d2c4', '#ee6b72',
];

export function createStarterState() {
  const deviceName = detectDeviceName();
  return {
    version: 5,
    settings: {
      currency: '₱',
      sfxEnabled: true,
      sfxVolume: 0.52,
      musicVolume: 0.55,
      ambience: 'off', // 'off' | 'lofi' | 'jazz' | 'bossa' | 'piano' | 'rainjazz' | 'arcade'
      gradeScale: 'pup',
      excludeNstp: true,
      excludePe: false,
      reduceMotion: false,
      compactMode: false,
      hideVacant: false,
      deskOwner: 'YUJIN',
      timeOverride: 'auto', // 'auto' | 'morning' | 'noon' | 'sunset' | 'midnight'
      lampOn: null,         // null = automatic based on time of day
    },
    theme: {
      id: 'midnight',
      name: 'Midnight Desk',
      accentHue: 38,
      lightness: 10,
      pattern: 'dots',
      corners: 'pixel',
      cardStyle: 'filled',
      glow: 'full',
      savedThemes: [],
    },
    reminders: {
      enabled: true,
      classAlerts: true,
      classLeadMins: 15,
      deadlineAlerts: true,
      deadlineTime: '20:00',
      liveClassBar: true,
      quietStart: '23:00',
      quietEnd: '06:30',
      custom: [
        { id: 'rem_1', title: 'Check PUPSIS / eMabini deadlines', note: 'Quick 5-min desk check before sleeping', date: todayISO(0), time: '20:30', done: false },
      ],
    },
    sync: {
      provider: 'github',
      autoSync: true,
      deviceName,
      ghToken: '',
      gistId: '',
      url: '',
      anonKey: '',
      syncId: '',
      lastSynced: '',
      lastSyncedAt: 0,
    },
    meta: {
      updatedAt: Date.now(),
      lastDevice: deviceName,
    },
    doneHistory: [
      { id: 'dh_1', title: 'Submit GEED 002 Reading Outline', context: 'GEED 002', doneDate: todayISO(-3) },
      { id: 'dh_2', title: 'Confirm Org GA Venue', context: 'Student Org', doneDate: todayISO(-2) },
      { id: 'dh_3', title: 'Review MATH 014 Limits Worksheet', context: 'MATH 014', doneDate: todayISO(-1) },
      { id: 'dh_4', title: 'Download COR PDF Backup', context: 'PUPSIS', doneDate: todayISO(-1) },
    ],
    academics: {
      activeSemesterId: 'sem_cur',
      targetGwa: 1.45,
      programUnits: 150,
      semesters: [
        {
          id: 'sem_cur',
          name: 'AY 2026-2027 · 1st Sem',
          termType: 'regular',
          subjects: [
            { id: 'sub_1', code: 'MATH 014', title: 'Differential Calculus', units: 3, grade: 1.50, excluded: false },
            { id: 'sub_2', code: 'COMP 006', title: 'Data Structures & Algorithms', units: 3, grade: 1.25, excluded: false },
            { id: 'sub_3', code: 'ECON 101', title: 'Introductory Economics', units: 3, grade: 1.50, excluded: false },
            { id: 'sub_4', code: 'GEED 004', title: 'Mathematics in the Modern World', units: 3, grade: 1.25, excluded: false },
            { id: 'sub_5', code: 'GEED 002', title: 'Readings in Philippine History', units: 3, grade: 1.25, excluded: false },
            { id: 'sub_6', code: 'PATHFIT 2', title: 'Physical Activity Towards Health 2', units: 2, grade: 1.00, excluded: false },
            { id: 'sub_7', code: 'CWTS 002', title: 'Civic Welfare Training Service 2', units: 3, grade: 1.25, excluded: true },
          ],
        },
        {
          id: 'sem_sum',
          name: 'AY 2025-2026 · Summer / Midyear',
          termType: 'summer',
          subjects: [
            { id: 'sub_s1', code: 'GEED 008', title: 'Ethics', units: 3, grade: 1.25, excluded: false },
            { id: 'sub_s2', code: 'GEED 009', title: 'Life and Works of Rizal', units: 3, grade: 1.50, excluded: false },
          ],
        },
        {
          id: 'sem_prev',
          name: 'AY 2025-2026 · 2nd Sem',
          termType: 'regular',
          subjects: [
            { id: 'sub_p1', code: 'MATH 013', title: 'College Algebra & Trig', units: 3, grade: 1.50, excluded: false },
            { id: 'sub_p2', code: 'COMP 002', title: 'Computer Programming 1', units: 3, grade: 1.25, excluded: false },
            { id: 'sub_p3', code: 'GEED 001', title: 'Understanding the Self', units: 3, grade: 1.50, excluded: false },
            { id: 'sub_p4', code: 'GEED 005', title: 'Purposive Communication', units: 3, grade: 1.75, excluded: false },
            { id: 'sub_p5', code: 'PATHFIT 1', title: 'Movement Competency Training', units: 2, grade: 1.25, excluded: false },
            { id: 'sub_p6', code: 'CWTS 001', title: 'Civic Welfare Training Service 1', units: 3, grade: 1.25, excluded: true },
          ],
        },
      ],
      schedule: [
        { id: 'cls_1', code: 'MATH 014', title: 'Differential Calculus', day: 'Mon', start: '07:30', end: '09:00', mode: 'F2F', room: 'S404', prof: 'Prof. Santos', color: '#6abcf6', note: 'Bring sci-cal', cancelledToday: false },
        { id: 'cls_2', code: 'COMP 006', title: 'Data Structures & Algo', day: 'Mon', start: '10:30', end: '13:30', mode: 'F2F', room: 'Lab 302', prof: 'Prof. Reyes', color: '#ecb44a', note: 'Lab activity', cancelledToday: false },
        { id: 'cls_3', code: 'ECON 101', title: 'Introductory Economics', day: 'Tue', start: '09:00', end: '10:30', mode: 'Online', room: 'MS Teams', prof: 'Prof. Dela Cruz', color: '#67d494', note: 'Async if prof messages', cancelledToday: false },
        { id: 'cls_4', code: 'GEED 004', title: 'Math in the Modern World', day: 'Wed', start: '13:30', end: '16:30', mode: 'Async', room: 'eMabini LMS', prof: 'Prof. Lim', color: '#a48bf4', note: 'Check weekly quiz', cancelledToday: false },
        { id: 'cls_5', code: 'MATH 014', title: 'Differential Calculus', day: 'Thu', start: '07:30', end: '09:00', mode: 'F2F', room: 'S404', prof: 'Prof. Santos', color: '#6abcf6', note: '', cancelledToday: false },
        { id: 'cls_6', code: 'PATHFIT 2', title: 'PATHFIT 2', day: 'Fri', start: '08:00', end: '10:00', mode: 'F2F', room: 'Oval / Gym', prof: 'Coach Ramos', color: '#55d2c4', note: 'PE uniform', cancelledToday: false },
        { id: 'cls_7', code: 'GEED 002', title: 'Readings in PH History', day: 'Sat', start: '10:00', end: '12:00', mode: 'Online', room: 'Zoom', prof: 'Prof. Villanueva', color: '#f48eae', note: 'Weekly announcement via GC', cancelledToday: false },
      ],
      tasks: [
        { id: 't_1', bucket: 'academic', title: 'MATH 014 Midterm Exam — Derivatives & Chain Rule', context: 'MATH 014', kind: 'Exam', dueDate: todayISO(9), fixed: true, effortMins: 45, batchTag: 'math', pinned: false, done: false },
        { id: 't_2', bucket: 'academic', title: 'COMP 006 Linked List Lab Submission', context: 'COMP 006', kind: 'Lab', dueDate: todayISO(1), fixed: true, effortMins: 60, batchTag: 'coding', pinned: false, done: false },
        { id: 't_3', bucket: 'academic', title: 'Read ECON 101 Chapter 3 (Supply & Demand)', context: 'ECON 101', kind: 'Reading', dueDate: todayISO(3), fixed: false, effortMins: 25, batchTag: 'reading', pinned: false, done: false },
        { id: 't_4', bucket: 'academic', title: 'Upload GEED 004 Problem Set 2', context: 'GEED 004', kind: 'Assignment', dueDate: todayISO(2), fixed: false, effortMins: 15, batchTag: 'quick-admin', pinned: false, done: false },
        { id: 't_5', bucket: 'org', title: 'Finalize pubmat & caption for Org General Assembly', context: 'Student Org · Creatives', kind: 'Org Deliverable', dueDate: todayISO(1), fixed: true, effortMins: 30, batchTag: 'org-comms', pinned: false, done: false },
        { id: 't_6', bucket: 'org', title: 'Reply to sponsorship email draft', context: 'Student Org · Externals', kind: 'Comms', dueDate: todayISO(2), fixed: false, effortMins: 10, batchTag: 'quick-admin', pinned: false, done: false },
        { id: 't_7', bucket: 'org', title: 'Update freelance portfolio case study', context: 'Part-time / Freelance', kind: 'Work', dueDate: todayISO(6), fixed: false, effortMins: 40, batchTag: 'coding', pinned: false, done: false },
      ],
      applications: [
        {
          id: 'app_1',
          title: 'DOST-JLSS Scholarship Renewal',
          org: 'DOST-SEI',
          category: 'Scholarship',
          status: 'Preparing Docs',
          deadline: todayISO(5),
          minGwa: 2.50,
          link: '',
          notes: 'Request certified true copy of grades early from registrar.',
          docs: [
            { name: 'Certificate of Registration (COR)', done: true },
            { name: 'Certified Copy of Grades (COG)', done: false },
            { name: 'School ID Copy', done: true },
            { name: 'Signed Renewal Form', done: false },
          ],
        },
        {
          id: 'app_2',
          title: 'Summer Software Engineering Intern',
          org: 'Local Tech Startup (Hybrid)',
          category: 'Internship',
          status: 'Saved',
          deadline: todayISO(14),
          minGwa: 2.00,
          link: '',
          notes: 'Highlight YUJIN’s Desk Rust + WASM architecture!',
          docs: [
            { name: '1-Page Updated Resume', done: true },
            { name: 'GitHub Portfolio Links', done: false },
            { name: 'Cover Note', done: false },
          ],
        },
        {
          id: 'app_3',
          title: 'DICT Data & Systems Bootcamp',
          org: 'DICT Philippines',
          category: 'Training',
          status: 'Applied',
          deadline: todayISO(20),
          minGwa: null,
          link: '',
          notes: 'Waiting for confirmation email.',
          docs: [
            { name: 'Registration Form', done: true },
            { name: 'Valid Student ID', done: true },
          ],
        },
      ],
      tips: DEFAULT_TIPS,
    },
    finance: {
      transactions: [
        { id: 'tx_1', type: 'income', amount: 8500, category: 'Allowance', note: 'Monthly allowance + scholarship stipend', date: todayISO(-10) },
        { id: 'tx_2', type: 'income', amount: 2500, category: 'Freelance', note: 'Mini web design commission', date: todayISO(-4) },
        { id: 'tx_3', type: 'expense', amount: 1450, category: 'Food', note: 'Campus meals & coffee', date: todayISO(-5) },
        { id: 'tx_4', type: 'expense', amount: 680, category: 'Commute', note: 'LRT-2 / jeepney beep load', date: todayISO(-3) },
        { id: 'tx_5', type: 'expense', amount: 540, category: 'School', note: 'Printing, reviewers & lab supplies', date: todayISO(-2) },
        { id: 'tx_6', type: 'expense', amount: 350, category: 'Org', note: 'Student org shirt & share', date: todayISO(-1) },
      ],
      budgets: [
        { category: 'Food', limit: 3500 },
        { category: 'Commute', limit: 1500 },
        { category: 'School', limit: 1200 },
        { category: 'Org', limit: 800 },
        { category: 'Personal', limit: 1500 },
      ],
      investments: [
        { id: 'inv_1', name: 'Pag-IBIG MP2 Savings', type: 'Savings', cost: 6000, value: 6420, note: 'Long-term tax-free dividend' },
        { id: 'inv_2', name: 'SeaBank / Maya Emergency Fund', type: 'Digital Bank', cost: 8500, value: 8740, note: 'High-yield liquid fund' },
        { id: 'inv_3', name: 'PSEi / Global Index ETF', type: 'ETF', cost: 5000, value: 5380, note: 'Monthly peso-cost averaging' },
      ],
    },
    notes: {
      items: [
        {
          id: 'n_1',
          title: 'MATH 014 — Derivative Rules Reviewer',
          subject: 'MATH 014',
          tags: ['math', 'exam'],
          pinned: true,
          body: '- Product Rule: (f * g)\' = f\'g + fg\'\n- Quotient Rule: (f / g)\' = (f\'g - fg\') / g^2\n- Chain Rule: outer derivative times inner derivative\n- Extra resource: Prof Leonard & Organic Chemistry Tutor\n- [ ] Drill 5 timed past-exam items before Friday',
          updatedAt: todayISO(-1),
        },
        {
          id: 'n_2',
          title: 'COMP 006 — Data Structures Complexity Notes',
          subject: 'COMP 006',
          tags: ['coding', 'exam'],
          pinned: false,
          body: '- Binary Search (sorted array): O(log n)\n- Hash Table Lookup (average): O(1)\n- Merge Sort (worst case): O(n log n)\n- [x] Implement linked list insert & reverse\n- [ ] Write unit tests before Lab submission',
          updatedAt: todayISO(0),
        },
      ],
      journal: [
        {
          id: 'j_1',
          date: todayISO(-1),
          mood: 'focused',
          done: 'Wrapped up calc worksheet and organized weekly schedule.',
          mind: 'Keeping tabs clean and finishing fixed tasks early makes evenings way calmer.',
          tomorrow: 'Submit COMP 006 lab early and review Econ Ch. 3.',
        },
      ],
    },
  };
}

export function loadState() {
  try {
    const rawV5 = localStorage.getItem(STORAGE_KEY);
    if (rawV5) return hydrateState(JSON.parse(rawV5));
    const rawLegacy = localStorage.getItem(LEGACY_STORAGE_KEY);
    if (rawLegacy) return hydrateState(JSON.parse(rawLegacy));
  } catch (_) {}
  return createStarterState();
}

export function hydrateState(parsed) {
  const base = createStarterState();
  if (!parsed || typeof parsed !== 'object') return base;

  // Preserve both default tips and any user-added custom Academic/Life tips!
  const incomingTips = Array.isArray(parsed.academics?.tips) ? parsed.academics.tips : [];
  const defaultMap = new Map(DEFAULT_TIPS.map((t) => [t.id, t]));
  const mergedTips = DEFAULT_TIPS.map((def) => {
    const old = incomingTips.find((x) => x.id === def.id);
    return { ...def, pinned: old ? Boolean(old.pinned) : Boolean(def.pinned) };
  });
  for (const t of incomingTips) {
    if (t && t.id && !defaultMap.has(t.id)) {
      mergedTips.push({
        id: t.id,
        num: t.num || mergedTips.length + 1,
        category: t.category === 'life' ? 'life' : 'academic',
        title: String(t.title || 'Tip'),
        note: String(t.note || ''),
        action: t.action || null,
        pinned: Boolean(t.pinned),
        custom: true,
      });
    }
  }

  const merged = {
    version: 5,
    settings: { ...base.settings, ...(parsed.settings || {}) },
    theme: {
      ...base.theme,
      ...(parsed.theme || {}),
      savedThemes: Array.isArray(parsed.theme?.savedThemes) ? parsed.theme.savedThemes : [],
    },
    reminders: {
      ...base.reminders,
      ...(parsed.reminders || {}),
      custom: Array.isArray(parsed.reminders?.custom) ? parsed.reminders.custom : base.reminders.custom,
    },
    sync: { ...base.sync, ...(parsed.sync || {}) },
    meta: { ...base.meta, ...(parsed.meta || {}) },
    doneHistory: Array.isArray(parsed.doneHistory) ? parsed.doneHistory : base.doneHistory,
    academics: {
      activeSemesterId: parsed.academics?.activeSemesterId || base.academics.activeSemesterId,
      targetGwa: Number(parsed.academics?.targetGwa) || base.academics.targetGwa,
      programUnits: Number(parsed.academics?.programUnits) || base.academics.programUnits,
      semesters: Array.isArray(parsed.academics?.semesters) && parsed.academics.semesters.length
        ? parsed.academics.semesters.map((s) => ({
            ...s,
            termType: s.termType || (/summer|midyear|mid-year/i.test(s.name || '') ? 'summer' : 'regular'),
          }))
        : base.academics.semesters,
      schedule: Array.isArray(parsed.academics?.schedule)
        ? parsed.academics.schedule.map((c, idx) => ({ ...c, color: c.color || SUBJECT_COLORS[idx % SUBJECT_COLORS.length] }))
        : base.academics.schedule,
      tasks: Array.isArray(parsed.academics?.tasks) ? parsed.academics.tasks : base.academics.tasks,
      applications: Array.isArray(parsed.academics?.applications) ? parsed.academics.applications : base.academics.applications,
      tips: mergedTips,
    },
    finance: {
      transactions: Array.isArray(parsed.finance?.transactions) ? parsed.finance.transactions : base.finance.transactions,
      budgets: Array.isArray(parsed.finance?.budgets) ? parsed.finance.budgets : base.finance.budgets,
      investments: Array.isArray(parsed.finance?.investments) ? parsed.finance.investments : base.finance.investments,
    },
    notes: {
      items: Array.isArray(parsed.notes?.items) ? parsed.notes.items : base.notes.items,
      journal: Array.isArray(parsed.notes?.journal) ? parsed.notes.journal : base.notes.journal,
    },
  };

  delete merged.settings.aiProvider;
  delete merged.settings.aiApiKey;
  delete merged.settings.aiModel;
  delete merged.settings.aiEndpoint;
  delete merged.settings.pawSfx;

  return merged;
}

export function saveState(state, { touch = true } = {}) {
  try {
    if (touch) {
      state.meta = {
        updatedAt: Date.now(),
        lastDevice: state.sync?.deviceName || detectDeviceName(),
      };
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (_) {}
}
