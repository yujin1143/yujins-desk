/* ==========================================================================
   Mingming — Local State Store
   Everything saves automatically to localStorage (100% private & offline).
   Future upgrade path: swap saveState()/loadState() for Supabase or Firebase!
   ========================================================================== */

import { DEFAULT_CAT_SQUAD } from './cat.js';
import { createStarterFitness } from '../modules/fitness.js';

export const STORAGE_KEY = 'mingming_life_desk_v1';

export function todayISO(offsetDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function uid(prefix = 'id') {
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

// Preserves the user's exact 16 Academic Tips + practical action links inside the app
export const DEFAULT_TIPS = [
  { id: 'tip_1',  num: 1,  title: 'Get enough of sleep 💤', note: 'Your brain consolidates formulas and reading while you sleep. Cramming on 3 hours wipes out recall.', action: { label: 'Log Sleep', tab: 'health' }, pinned: true },
  { id: 'tip_2',  num: 2,  title: 'Practice Tests', note: 'Simulate exam pressure early — close the notes and solve under a timer.', action: { label: 'Open Practice Drill', tab: 'academics', sub: 'study' } },
  { id: 'tip_3',  num: 3,  title: 'An extra learning resource.', note: 'If the prof’s slides don’t click, grab 1 solid YouTube playlist, textbook, or reviewer instead of rereading the same confusing slide.', action: { label: 'Add Resource Note', tab: 'notes' } },
  { id: 'tip_4',  num: 4,  title: 'Spaced Repetition', note: 'Review hard items sooner and easy items later (1d → 3d → 7d → 14d). Built into Flashcards here.', action: { label: 'Review Flashcards', tab: 'academics', sub: 'study' }, pinned: true },
  { id: 'tip_5',  num: 5,  title: 'Active Recall', note: 'Test yourself from blank memory before checking the answer. Struggling to pull it out is what builds memory.', action: { label: 'Flip Flashcards', tab: 'academics', sub: 'study' } },
  { id: 'tip_6',  num: 6,  title: 'Always prepare for an exam (weeks prior)', note: 'Auto-priority markers here start nudging you 14 days before any Exam task so you never panic-cram.', action: { label: 'Check Priority List', tab: 'academics', sub: 'priority' } },
  { id: 'tip_7',  num: 7,  title: "Parkinson's Law", note: 'Work expands to fill the time you give it. Shrink a 3-hour "study session" into a tight 25-minute target.', action: { label: 'Start 25m Limit', timer: 25 } },
  { id: 'tip_8',  num: 8,  title: 'Sunk Cost Fallacy', note: 'Spent 2 hours making pretty notes that aren’t helping? Drop it and switch to practice problems. Don’t defend wasted time.', action: null },
  { id: 'tip_9',  num: 9,  title: "Don't think about the hours", note: 'Track finished outputs ("5 calc problems", "1 deck reviewed") instead of staring at how long you sat at your desk.', action: null },
  { id: 'tip_10', num: 10, title: 'Embrace AI', note: 'Use AI to quiz you, break down confusing steps, and pressure-test your decisions — not to blindly copy-paste.', action: { label: 'Open AI Helper', tab: 'ai' } },
  { id: 'tip_11', num: 11, title: 'Give yourself a time limit', note: 'Set a hard stop before starting a task. Even 15 focused minutes beats 2 hours of half-scrolling.', action: { label: 'Start 15m Sprint', timer: 15 } },
  { id: 'tip_12', num: 12, title: 'Tag notes', note: 'Use simple #tags (#math, #formula, #org, #exam) so you can find any reviewer in 2 seconds.', action: { label: 'Open Tagged Notes', tab: 'notes' } },
  { id: 'tip_13', num: 13, title: 'Batching (group similar tasks, and start with easiest tasks)', note: 'Knock out small emails, org replies, or doc uploads in one batch starting from the easiest to build momentum.', action: { label: 'Open Batch View', tab: 'academics', sub: 'tasks' } },
  { id: 'tip_14', num: 14, title: 'Do fixed tasks first', note: 'Lock in non-negotiable deadlines and fixed classes first — mark tasks as Fixed to boost their priority marker.', action: { label: 'View Fixed Tasks', tab: 'academics', sub: 'priority' } },
  { id: 'tip_15', num: 15, title: 'Fix your documents early', note: 'COR, COG, resume, endorsement letters, and IDs take days to process. Track doc readiness inside Applications.', action: { label: 'Check Applications', tab: 'academics', sub: 'apps' } },
  { id: 'tip_16', num: 16, title: 'make a daily journal.', note: '3 honest lines a night clears mental clutter and helps you spot patterns in mood, sleep, and focus.', action: { label: "Write Today's Journal", tab: 'notes', sub: 'journal' } },
];

export function createStarterState() {
  const prefersDark = typeof document !== 'undefined' && document.documentElement?.classList?.contains('dark');
  const deviceName = detectDeviceName();
  return {
    version: 4,
    settings: {
      theme: prefersDark ? 'night' : 'oat', // 'oat' | 'matcha' | 'night'
      currency: '₱',
      sfxEnabled: true,
      sfxVolume: 0.55,
      pawSfx: false,
      ambience: 'off', // 'off' | 'jazz' | 'rainjazz' | 'lofi' | 'rain' | 'fireplace' | 'brown'
      gradeScale: 'pup', // 'pup' (1.00-5.00) | 'us4' (4.00)
      excludeNstp: true,
      excludePe: false,
      aiProvider: 'local', // 'local' | 'gemini' | 'openai' | 'ollama'
      aiApiKey: '',
      aiModel: 'gemini-2.0-flash',
      aiEndpoint: 'http://localhost:11434/api/chat',
    },
    sync: {
      provider: 'github', // 'github' | 'supabase'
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
    cat: {
      name: 'Mingming',
      coat: 'tabby',
      hat: 'beanie',
      roaming: true,
      hidden: false,
      xp: 65,
      level: 2,
      treats: 4,
      petsToday: 0,
      lastMood: 'idle',
      unlockedProps: ['mug', 'plant'],
    },
    catSquad: JSON.parse(JSON.stringify(DEFAULT_CAT_SQUAD)),
    academics: {
      semesters: [
        {
          id: 'sem_cur',
          name: 'AY 2026-2027 · 1st Sem',
          subjects: [
            { id: 'sub_1', code: 'MATH 014', title: 'Differential Calculus', units: 3, grade: 1.50, excluded: false },
            { id: 'sub_2', code: 'COMP 006', title: 'Data Structures & Algorithms', units: 3, grade: 1.25, excluded: false },
            { id: 'sub_3', code: 'ECON 101', title: 'Introductory Economics', units: 3, grade: 1.75, excluded: false },
            { id: 'sub_4', code: 'GEED 004', title: 'Mathematics in the Modern World', units: 3, grade: 1.25, excluded: false },
            { id: 'sub_5', code: 'GEED 002', title: 'Readings in Philippine History', units: 3, grade: 1.50, excluded: false },
            { id: 'sub_6', code: 'PATHFIT 2', title: 'Physical Activity Towards Health 2', units: 2, grade: 1.00, excluded: false },
            { id: 'sub_7', code: 'CWTS 002', title: 'Civic Welfare Training Service 2', units: 3, grade: 1.25, excluded: true },
          ],
        },
        {
          id: 'sem_prev',
          name: 'AY 2025-2026 · 2nd Sem',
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
      activeSemesterId: 'sem_cur',
      schedule: [
        { id: 'cls_1', code: 'MATH 014', title: 'Differential Calculus', day: 'Mon', start: '07:30', end: '09:00', mode: 'F2F', room: 'S404', prof: 'Prof. Santos', note: 'Bring sci-cal', cancelledToday: false },
        { id: 'cls_2', code: 'COMP 006', title: 'Data Structures & Algo', day: 'Mon', start: '10:30', end: '13:30', mode: 'F2F', room: 'Lab 302', prof: 'Prof. Reyes', note: 'Lab activity', cancelledToday: false },
        { id: 'cls_3', code: 'ECON 101', title: 'Intro Economics', day: 'Tue', start: '09:00', end: '10:30', mode: 'Online', room: 'MS Teams', prof: 'Prof. Dela Cruz', note: 'Async if prof messages', cancelledToday: false },
        { id: 'cls_4', code: 'GEED 004', title: 'Math in Modern World', day: 'Wed', start: '13:30', end: '16:30', mode: 'Async', room: 'LMS / Moodle', prof: 'Prof. Lim', note: 'Check weekly quiz', cancelledToday: false },
        { id: 'cls_5', code: 'MATH 014', title: 'Differential Calculus', day: 'Thu', start: '07:30', end: '09:00', mode: 'F2F', room: 'S404', prof: 'Prof. Santos', note: '', cancelledToday: false },
        { id: 'cls_6', code: 'PATHFIT 2', title: 'PATHFIT 2', day: 'Fri', start: '08:00', end: '10:00', mode: 'F2F', room: 'Oval / Gym', prof: 'Coach Ramos', note: 'PE uniform', cancelledToday: false },
        { id: 'cls_7', code: 'GEED 002', title: 'Readings in PH History', day: 'TBA', start: '', end: '', mode: 'TBA', room: 'Prof announces via GC', prof: 'Prof. Villanueva', note: 'Inconsistent sched — updates weekly', cancelledToday: false },
      ],
      tasks: [
        // Academic tasks
        { id: 't_1', bucket: 'academic', title: 'MATH 014 Midterm Exam — Derivatives & Chain Rule', context: 'MATH 014', kind: 'Exam', dueDate: todayISO(10), fixed: true, effortMins: 45, batchTag: 'math', pinned: false, done: false },
        { id: 't_2', bucket: 'academic', title: 'COMP 006 Linked List Lab Submission', context: 'COMP 006', kind: 'Lab', dueDate: todayISO(1), fixed: true, effortMins: 60, batchTag: 'coding', pinned: false, done: false },
        { id: 't_3', bucket: 'academic', title: 'Read ECON 101 Chapter 3 (Supply & Demand)', context: 'ECON 101', kind: 'Reading', dueDate: todayISO(4), fixed: false, effortMins: 25, batchTag: 'reading', pinned: false, done: false },
        { id: 't_4', bucket: 'academic', title: 'Upload GEED 004 Reflection Form', context: 'GEED 004', kind: 'Assignment', dueDate: todayISO(2), fixed: false, effortMins: 15, batchTag: 'quick-admin', pinned: false, done: false },
        // Work / Student Organization tasks (strictly separated!)
        { id: 't_5', bucket: 'org', title: 'Finalize pubmat & caption for Org General Assembly', context: 'Student Org · Creatives', kind: 'Org Deliverable', dueDate: todayISO(1), fixed: true, effortMins: 30, batchTag: 'org-comms', pinned: false, done: false },
        { id: 't_6', bucket: 'org', title: 'Reply to sponsorship email draft', context: 'Student Org · Externals', kind: 'Comms', dueDate: todayISO(2), fixed: false, effortMins: 10, batchTag: 'quick-admin', pinned: false, done: false },
        { id: 't_7', bucket: 'org', title: 'Update freelance portfolio case study screenshot', context: 'Part-time / Freelance', kind: 'Work', dueDate: todayISO(6), fixed: false, effortMins: 40, batchTag: 'coding', pinned: false, done: false },
      ],
      applications: [
        {
          id: 'app_1',
          title: 'DOST-JLSS Scholarship Renewal / Docs',
          org: 'DOST-SEI',
          category: 'Scholarship',
          status: 'Preparing Docs',
          deadline: todayISO(5),
          minGwa: 2.50,
          link: '',
          notes: 'Need certified true copy of grades from registrar early.',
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
          notes: 'Highlight Mingming app & GitHub projects!',
          docs: [
            { name: '1-Page Updated Resume', done: true },
            { name: 'GitHub Portfolio Links', done: false },
            { name: 'Cover Note', done: false },
          ],
        },
        {
          id: 'app_3',
          title: 'DICT Free Python & Data Analytics Bootcamp',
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
      flashcards: [
        { id: 'fc_1', deck: 'MATH 014', front: 'Power Rule for Derivatives', back: '$$\\frac{d}{dx}[x^n] = n \\cdot x^{n-1}$$', nextReview: todayISO(0), box: 1 },
        { id: 'fc_2', deck: 'MATH 014', front: 'Chain Rule Formula', back: '$$\\frac{d}{dx}[f(g(x))] = f\'(g(x)) \\cdot g\'(x)$$', nextReview: todayISO(0), box: 1 },
        { id: 'fc_3', deck: 'COMP 006', front: 'Time complexity of Binary Search (sorted array)', back: '$O(\\log n)$ worst & average; $O(1)$ best case.', nextReview: todayISO(0), box: 2 },
        { id: 'fc_4', deck: 'ECON 101', front: 'Opportunity Cost (definition)', back: 'The value of the next best alternative forgone when making a choice.', nextReview: todayISO(1), box: 2 },
      ],
      practiceProblems: [
        {
          id: 'pp_1',
          topic: 'MATH 014 · Derivatives',
          question: 'Find $\\frac{dy}{dx}$ for $y = (3x^2 + 2x)^4$.',
          hint: 'Use the Chain Rule: outer power $u^4$ with inner function $u = 3x^2 + 2x$.',
          solution: 'Outer derivative: $4(3x^2 + 2x)^3$\nInner derivative: $\\frac{d}{dx}(3x^2 + 2x) = 6x + 2$\n$$\\frac{dy}{dx} = 4(6x + 2)(3x^2 + 2x)^3$$',
          timeMins: 5,
          solvedCount: 1,
        },
        {
          id: 'pp_2',
          topic: 'ECON 101 · Elasticity',
          question: 'Price rises from ₱50 to ₱60 and quantity demanded drops from $100$ to $80$. Compute midpoint Price Elasticity of Demand ($PED$).',
          hint: 'Use midpoint formula: $PED = \\left|\\frac{\\%\\Delta Q}{\\%\\Delta P}\\right|$ where $\\%\\Delta Q = \\frac{Q_2 - Q_1}{(Q_1 + Q_2)/2}$.',
          solution: '$$\\%\\Delta Q = \\frac{80 - 100}{90} = -22.22\\%, \\quad \\%\\Delta P = \\frac{60 - 50}{55} = +18.18\\%$$\n$$PED = \\left|\\frac{-22.22}{18.18}\\right| \\approx 1.22 \\text{ (Elastic)}$$',
          timeMins: 6,
          solvedCount: 0,
        },
      ],
    },
    notes: {
      items: [
        {
          id: 'n_1',
          title: 'MATH 014 — Derivative Cheat Sheet',
          tags: ['math', 'formula', 'exam'],
          body: '- Product rule: $\\frac{d}{dx}[f(x)g(x)] = f\'(x)g(x) + f(x)g\'(x)$\n- Quotient rule: $\\frac{d}{dx}\\left[\\frac{f(x)}{g(x)}\\right] = \\frac{f\'(x)g(x) - f(x)g\'(x)}{[g(x)]^2}$\n- Quadratic formula: $x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}$\n- Extra resource: Prof Leonard & Organic Chemistry Tutor on YouTube\n- Tip: Drill 5 problems instead of re-reading notes!',
          updatedAt: todayISO(-1),
        },
        {
          id: 'n_2',
          title: 'Ideas to upgrade this app later',
          tags: ['dev', 'ideas'],
          body: '- Add Chrome extension to sync PUPSIS automatically\n- Connect free Gemini API key for weekly reviews\n- Make it installable on phone as a PWA\n- Draw more seasonal pixel cat hats (barong / graduation toga!)',
          updatedAt: todayISO(0),
        },
      ],
      journal: [
        {
          id: 'j_1',
          date: todayISO(-1),
          mood: 'okay',
          done: 'Finished lab outline and attended morning calc lecture.',
          mind: 'A bit tired from commute, need to sleep before 11:30pm tonight.',
          tomorrow: 'Submit COMP 006 lab early so I can chill.',
        },
      ],
    },
    finance: {
      monthlyBudget: 6500,
      transactions: [
        { id: 'tx_1', date: todayISO(-5), type: 'income', category: 'Allowance / Baon', amount: 4500, note: 'Monthly allowance' },
        { id: 'tx_2', date: todayISO(-3), type: 'income', category: 'Side Hustle', amount: 2000, note: 'Small layout gig' },
        { id: 'tx_3', date: todayISO(-4), type: 'expense', category: 'Food & Coffee', amount: 420, note: 'Carinderia meals + kape' },
        { id: 'tx_4', date: todayISO(-2), type: 'expense', category: 'Commute (LRT/Jeep)', amount: 260, note: 'Beep card reload + jeep' },
        { id: 'tx_5', date: todayISO(-1), type: 'expense', category: 'School / Printing', amount: 185, note: 'Photocopy + yellow pad' },
        { id: 'tx_6', date: todayISO(0), type: 'expense', category: 'Load / Data', amount: 150, note: 'Weekly prepaid data' },
      ],
      goals: [
        { id: 'g_1', name: 'Student Emergency Fund', target: 10000, saved: 3800 },
        { id: 'g_2', name: 'OJT / Laptop Upgrade Fund', target: 25000, saved: 6500 },
      ],
      investments: [
        { id: 'inv_1', name: 'Digital Bank HYSA (SeaBank / Maya)', type: 'Digital Bank', invested: 5000, current: 5140, apy: 4.5, note: 'Liquid emergency stash' },
        { id: 'inv_2', name: 'Pag-IBIG MP2 Starter', type: 'MP2 / Bond', invested: 3000, current: 3180, apy: 7.0, note: '5-year tax-free compounding' },
        { id: 'inv_3', name: 'Index ETF / FMETF Study Lot', type: 'Stocks / ETF', invested: 2000, current: 2095, apy: 8.0, note: 'Long-term learning position' },
      ],
    },
    health: {
      waterToday: { date: todayISO(0), cups: 4, goal: 8 },
      sleepLogs: [
        { date: todayISO(-4), hours: 7.0, quality: 'Good' },
        { date: todayISO(-3), hours: 6.0, quality: 'Okay' },
        { date: todayISO(-2), hours: 5.5, quality: 'Tired' },
        { date: todayISO(-1), hours: 7.5, quality: 'Good' },
      ],
      workouts: [
        { id: 'w_1', date: todayISO(-2), activity: '20-min brisk walk around campus', mins: 20 },
        { id: 'w_2', date: todayISO(-1), activity: '10-min desk stretching', mins: 10 },
      ],
      moodLogs: [
        { id: 'm_1', date: todayISO(0), mood: 'calm', triggers: ['acads'], note: 'Feeling steady as long as I chip away early.' },
      ],
      fitness: createStarterFitness(),
    },
  };
}

export function createBlankState() {
  const base = createStarterState();
  base.academics.semesters = [{ id: 'sem_1', name: 'Current Semester', subjects: [] }];
  base.academics.activeSemesterId = 'sem_1';
  base.academics.schedule = [];
  base.academics.tasks = [];
  base.academics.applications = [];
  base.academics.flashcards = [];
  base.academics.practiceProblems = [];
  base.notes.items = [];
  base.notes.journal = [];
  base.finance.transactions = [];
  base.finance.goals = [];
  base.finance.investments = [];
  base.health.sleepLogs = [];
  base.health.workouts = [];
  base.health.moodLogs = [];
  base.health.fitness.history = [];
  base.health.fitness.prs = [];
  base.health.waterToday = { date: todayISO(0), cups: 0, goal: 8 };
  return base;
}

export function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createStarterState();
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return createStarterState();
    // Ensure water date rolls over cleanly
    if (!parsed.health?.waterToday || parsed.health.waterToday.date !== todayISO(0)) {
      parsed.health = parsed.health || {};
      parsed.health.waterToday = { date: todayISO(0), cups: 0, goal: parsed.health?.waterToday?.goal || 8 };
    }
    parsed.cat = { hat: 'beanie', roaming: true, hidden: false, ...parsed.cat };
    parsed.catSquad = {
      ...JSON.parse(JSON.stringify(DEFAULT_CAT_SQUAD)),
      ...(parsed.catSquad || {}),
    };
    if (!parsed.health.fitness) {
      parsed.health.fitness = createStarterFitness();
    }
    const inferredProvider = parsed.sync?.provider || (parsed.sync?.url && parsed.sync?.anonKey ? 'supabase' : 'github');
    parsed.sync = {
      provider: inferredProvider,
      autoSync: true,
      deviceName: detectDeviceName(),
      ghToken: '',
      gistId: '',
      url: '',
      anonKey: '',
      syncId: '',
      lastSynced: '',
      lastSyncedAt: 0,
      ...parsed.sync,
    };
    parsed.meta = {
      updatedAt: parsed.meta?.updatedAt || Date.now(),
      lastDevice: parsed.meta?.lastDevice || parsed.sync.deviceName || detectDeviceName(),
    };
    parsed.settings = { pawSfx: false, ...parsed.settings };
    return parsed;
  } catch {
    return createStarterState();
  }
}

export function saveState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota / restricted iframe errors gracefully
  }
}
