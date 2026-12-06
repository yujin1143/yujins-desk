/* ==========================================================================
   YUJIN's Desk v5.2 — Local-First State Store & Lossless Migration
   Zero LaTeX · Zero Cats · Academic + Life Tips · Summer 2-6u · Mood & Growth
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

export const MOOD_OPTIONS = [
  { id: 'energized', label: 'Energized', color: '#f5b84c', desc: 'High energy & ready to build' },
  { id: 'focused',   label: 'Focused',   color: '#67d494', desc: 'Clear head & steady flow' },
  { id: 'calm',      label: 'Calm',      color: '#6abcf6', desc: 'Grounded & peaceful pace' },
  { id: 'grateful',  label: 'Grateful',  color: '#f48eae', desc: 'Warm & appreciative today' },
  { id: 'tired',     label: 'Tired',     color: '#a48bf4', desc: 'Low battery — be gentle today' },
  { id: 'stressed',  label: 'Stressed',  color: '#ee6b72', desc: 'Heavy load — take 1 small step' },
];

export const DEFAULT_GROWTH_HABITS = [
  {
    id: 'gh_1',
    title: 'Sleep before 11:30 PM',
    why: 'Better recall in morning classes and calmer mood all day.',
    doneDates: [todayISO(-3), todayISO(-2), todayISO(-1)],
  },
  {
    id: 'gh_2',
    title: 'Drink 6 glasses of water',
    why: 'Prevents afternoon study headaches and sluggishness.',
    doneDates: [todayISO(-2), todayISO(-1)],
  },
  {
    id: 'gh_3',
    title: '10-minute desk & bag reset',
    why: 'Starting tomorrow on a clear desk removes morning friction.',
    doneDates: [todayISO(-1)],
  },
  {
    id: 'gh_4',
    title: 'No doomscrolling first 20 mins awake',
    why: 'Protects attention before the day even begins.',
    doneDates: [todayISO(-3), todayISO(-1)],
  },
];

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

function normalizeAppRecord(app, idx = 0) {
  const rawDocs = Array.isArray(app?.docs) ? app.docs : [];
  const docs = rawDocs
    .map((d) => {
      if (typeof d === 'string') return { name: d.trim(), done: false };
      if (d && typeof d === 'object') return { name: String(d.name || d.title || '').trim(), done: Boolean(d.done) };
      return null;
    })
    .filter((d) => d && d.name);

  return {
    id: String(app?.id || `app_norm_${idx}_${Date.now().toString(36)}`),
    title: String(app?.title || 'Untitled Application'),
    org: String(app?.org || ''),
    category: String(app?.category || 'Application'),
    status: String(app?.status || 'Preparing Docs'),
    deadline: String(app?.deadline || ''),
    minGwa: app?.minGwa != null && app.minGwa !== '' && Number.isFinite(Number(app.minGwa)) ? Number(app.minGwa) : null,
    link: String(app?.link || ''),
    notes: String(app?.notes || ''),
    docs,
  };
}

export function createStarterState() {
  const deviceName = detectDeviceName();
  return {
    version: 5,
    settings: {
      currency: '₱',
      sfxEnabled: true,
      sfxVolume: 0.52,
      musicVolume: 0.55,
      ambience: 'off',       // 'off' | 'lofi' | 'jazz' | 'bossa' | 'piano' | 'rainjazz' | 'arcade' | 'synthwave' | 'guitar' | 'celesta'
      noiseColor: 'off',     // 'off' | 'white' | 'pink' | 'brown' | 'green' | 'blue' | 'violet'
      noiseVolume: 0.32,
      gradeScale: 'pup',
      excludeNstp: true,
      excludePe: false,
      reduceMotion: false,
      compactMode: false,
      hideVacant: false,
      deskOwner: 'YUJIN',
      profileCourse: 'BSCS · PUP',
      profileTagline: 'Building steadily, one calm block at a time.',
      timeOverride: 'auto',  // 'auto' | 'morning' | 'noon' | 'sunset' | 'midnight'
      lampOn: null,
      lowBatteryMode: false,
      commuteBufferMins: 45, // F2F commute/prep buffer on Sectograph (0 = off, 30, 45, 60; Online uses 15m max)
      sectoStyle: 'rounded', // 'rounded' | 'crisp' sector corners on Sectograph dial
      todayCollapsed: [],    // Persisted collapsed card IDs on Today ('milestones', 'growth', 'wins', 'classes', 'glance')
      isDemoData: true,      // Shows gentle 1-tap "Fresh Start" banner until cleared or dismissed
      dismissedWelcome: false,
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
        { id: 'rem_1', title: 'Evening 5-min desk check', note: 'Review tomorrow’s classes and deadlines before bed', date: todayISO(0), time: '20:30', done: false },
      ],
    },
    google: {
      icsUrl: '',
      lastSynced: '',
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
      lastMergeSummary: '',
    },
    meta: {
      updatedAt: Date.now(),
      lastDevice: deviceName,
      deletedIds: [],
    },
    doneHistory: [
      { id: 'dh_1', title: 'Submit GEED 002 Reading Outline', context: 'GEED 002', doneDate: todayISO(-3) },
      { id: 'dh_2', title: 'Confirm Org GA Venue', context: 'Student Org', doneDate: todayISO(-2) },
      { id: 'dh_3', title: 'Review MATH 014 Limits Worksheet', context: 'MATH 014', doneDate: todayISO(-1) },
      { id: 'dh_4', title: 'Download COR PDF Backup', context: 'Admin', doneDate: todayISO(-1) },
    ],
    growth: {
      moods: [
        { date: todayISO(-3), mood: 'calm',      note: 'Finished readings early and took a quiet walk.' },
        { date: todayISO(-2), mood: 'tired',     note: 'Late lab night, reminded myself to rest.' },
        { date: todayISO(-1), mood: 'focused',   note: 'Solid morning sprint — felt on top of classes.' },
      ],
      habits: DEFAULT_GROWTH_HABITS.map((h, i) => ({
        ...h,
        doneDates: [...h.doneDates],
        graceDates: i === 0 ? [todayISO(-4)] : [],
        weeklyFocus: i === 0,
      })),
      lastSundayReset: '',
    },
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
        { id: 'cls_1', code: 'MATH 014', title: 'Differential Calculus', day: 'Mon', start: '07:30', end: '09:00', mode: 'F2F', room: 'Main S404', prof: 'Prof. Santos', color: '#ecb44a', note: 'Bring scientific calculator', cancelledToday: false },
        { id: 'cls_2', code: 'COMP 006', title: 'Data Structures & Algorithms', day: 'Mon', start: '10:30', end: '12:00', mode: 'F2F', room: 'Lab 302', prof: 'Prof. Reyes', color: '#67d494', note: 'Lab check every Monday', cancelledToday: false },
        { id: 'cls_3', code: 'ECON 101', title: 'Introductory Economics', day: 'Tue', start: '09:00', end: '10:30', mode: 'Online', room: 'MS Teams', prof: 'Prof. Dela Cruz', color: '#6abcf6', note: 'Check slide deck before lecture', cancelledToday: false },
        { id: 'cls_4', code: 'GEED 004', title: 'Math in the Modern World', day: 'Tue', start: '13:30', end: '15:00', mode: 'F2F', room: 'East E205', prof: 'Prof. Mendoza', color: '#f48eae', note: '', cancelledToday: false },
        { id: 'cls_5', code: 'MATH 014', title: 'Differential Calculus', day: 'Wed', start: '07:30', end: '09:00', mode: 'F2F', room: 'Main S404', prof: 'Prof. Santos', color: '#ecb44a', note: '', cancelledToday: false },
        { id: 'cls_6', code: 'COMP 006', title: 'Data Structures & Algorithms', day: 'Wed', start: '10:30', end: '12:00', mode: 'F2F', room: 'Lab 302', prof: 'Prof. Reyes', color: '#67d494', note: '', cancelledToday: false },
        { id: 'cls_7', code: 'ECON 101', title: 'Introductory Economics', day: 'Thu', start: '09:00', end: '10:30', mode: 'Online', room: 'MS Teams', prof: 'Prof. Dela Cruz', color: '#6abcf6', note: '', cancelledToday: false },
        { id: 'cls_8', code: 'GEED 002', title: 'Readings in PH History', day: 'Thu', start: '14:00', end: '15:30', mode: 'F2F', room: 'South W310', prof: 'Prof. Bautista', color: '#a48bf4', note: '', cancelledToday: false },
        { id: 'cls_9', code: 'PATHFIT 2', title: 'Physical Activity Towards Health', day: 'Fri', start: '08:00', end: '10:00', mode: 'F2F', room: 'PUP Gym', prof: 'Coach Ramos', color: '#55d2c4', note: 'Bring PE uniform & water', cancelledToday: false },
        { id: 'cls_10', code: 'CWTS 002', title: 'Civic Welfare Training Service', day: 'Sat', start: '08:00', end: '11:00', mode: 'F2F', room: 'Oval / Field', prof: 'NSTP Coord', color: '#e58f48', note: '', cancelledToday: false },
      ],
      timeBlocks: [
        { id: 'tb_daily_lunch', day: 'Daily', title: 'Lunch & Recharge', start: '12:15', end: '13:15', color: '#f48eae', tag: 'Routine', note: 'Eat well and rest your eyes away from screens' },
        { id: 'tb_mon_study', day: 'Mon', title: 'Deep Study · MATH 014', start: '14:00', end: '15:30', color: '#a48bf4', tag: 'Focus', note: 'Timed derivative practice problems' },
        { id: 'tb_mon_walk', day: 'Mon', title: 'Unwind Walk & Stretch', start: '17:30', end: '18:30', color: '#55d2c4', tag: 'Break', note: 'Reset energy before evening review' },
        { id: 'tb_tue_code', day: 'Tue', title: 'COMP 006 Coding Sprint', start: '16:00', end: '17:30', color: '#67d494', tag: 'Focus', note: 'Linked list edge cases & unit tests' },
        { id: 'tb_sun_reset', day: 'Sun', title: 'Weekly Reset & Preview', start: '15:00', end: '16:30', color: '#a48bf4', tag: 'Plan', note: 'Review upcoming classes, anchors, and money pace' },
      ],
      gcalEvents: [],
      tasks: [
        { id: 't_1', bucket: 'academic', kind: 'Exam', title: 'MATH 014 Midterm Exam (Derivatives)', subject: 'MATH 014', dueDate: todayISO(4), fixed: true, easy: false, batchTag: 'Study', mins: 90, done: false },
        { id: 't_2', bucket: 'academic', kind: 'Lab', title: 'COMP 006 Linked List Lab Submission', subject: 'COMP 006', dueDate: todayISO(1), fixed: true, easy: false, batchTag: 'Coding', mins: 60, done: false },
        { id: 't_3', bucket: 'academic', kind: 'Quiz', title: 'ECON 101 Demand & Supply Quiz', subject: 'ECON 101', dueDate: todayISO(2), fixed: false, easy: false, batchTag: 'Study', mins: 40, done: false },
        { id: 't_4', bucket: 'academic', kind: 'Reading', title: 'GEED 002 Primary Source Reflection', subject: 'GEED 002', dueDate: todayISO(6), fixed: false, easy: true, batchTag: 'Writing', mins: 30, done: false },
        { id: 't_5', bucket: 'org', kind: 'Org', title: 'Finalize pubmat & caption for Org General Assembly', subject: 'Student Org', dueDate: todayISO(1), fixed: true, easy: true, batchTag: 'Creative', mins: 25, done: false },
        { id: 't_6', bucket: 'org', kind: 'Work', title: 'Reply to sponsor & alumni emails', subject: 'Org Comms', dueDate: todayISO(2), fixed: false, easy: true, batchTag: 'Emails', mins: 15, done: false },
        { id: 't_7', bucket: 'org', kind: 'Docs', title: 'Upload signed venue request form', subject: 'Admin', dueDate: todayISO(3), fixed: false, easy: true, batchTag: 'Docs', mins: 15, done: false },
      ],
      applications: [
        {
          id: 'app_1',
          title: 'CHED / LGU Academic Scholarship Renewal',
          org: 'City Scholarship Office',
          category: 'Scholarship',
          status: 'Preparing Docs',
          deadline: todayISO(5),
          minGwa: 2.50,
          link: '',
          notes: 'Request certified true copy of grades early from registrar. Office hours: Mon–Fri 8AM–4PM.',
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
          notes: 'Highlight YUJIN’s Desk Rust + WASM architecture and portfolio projects.',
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
          notes: 'Waiting for confirmation email (check spam folder on Friday).',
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
        { id: 'tx_1', type: 'income', amount: 8500, category: 'Allowance', note: 'Monthly allowance + scholarship stipend', date: `${todayISO(0).slice(0, 7)}-01` },
        { id: 'tx_2', type: 'income', amount: 2500, category: 'Freelance', note: 'Mini web design commission', date: `${todayISO(0).slice(0, 7)}-02` },
        { id: 'tx_3', type: 'expense', amount: 1450, category: 'Food', note: 'Campus meals & coffee', date: `${todayISO(0).slice(0, 7)}-02` },
        { id: 'tx_4', type: 'expense', amount: 680, category: 'Commute', note: 'LRT-2 / jeepney beep load', date: todayISO(0) },
        { id: 'tx_5', type: 'expense', amount: 540, category: 'School', note: 'Printing, reviewers & lab supplies', date: todayISO(0) },
        { id: 'tx_6', type: 'expense', amount: 350, category: 'Org', note: 'Student org shirt & share', date: todayISO(0) },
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
      quickPresets: [
        { id: 'qp_1', label: 'Jeep / LRT', amount: 35, category: 'Commute' },
        { id: 'qp_2', label: 'Campus Lunch', amount: 95, category: 'Food' },
        { id: 'qp_3', label: 'Coffee', amount: 60, category: 'Food' },
        { id: 'qp_4', label: 'Print / Xerox', amount: 25, category: 'School' },
        { id: 'qp_5', label: 'Snacks', amount: 50, category: 'Food' },
      ],
      waitlist: [
        {
          id: 'wl_1',
          item: 'Mechanical Keycap Set',
          price: 890,
          note: 'Wait 48h to see if I still really want it or prefer saving for MP2.',
          addedAt: Date.now() - 20 * 3600 * 1000,
          status: 'waiting',
        },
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

  // Normalize applications so every entry has a valid id, notes, link, and docs array!
  const rawApps = Array.isArray(parsed.academics?.applications)
    ? parsed.academics.applications
    : base.academics.applications;
  const normalizedApps = rawApps.map((a, idx) => normalizeAppRecord(a, idx));

  // Hydrate Mood & "Trying To Be Better" habits safely (with compassionate Grace Days!)
  const rawMoods = Array.isArray(parsed.growth?.moods) ? parsed.growth.moods : base.growth.moods;
  const rawHabits = Array.isArray(parsed.growth?.habits) ? parsed.growth.habits : base.growth.habits;
  const normalizedHabits = rawHabits
    .filter((h) => h && typeof h === 'object')
    .map((h, idx) => ({
      id: String(h.id || `gh_${idx}_${Date.now().toString(36)}`),
      title: String(h.title || 'Personal goal').trim(),
      why: String(h.why || '').trim(),
      doneDates: Array.isArray(h.doneDates) ? [...new Set(h.doneDates.map(String))] : [],
      graceDates: Array.isArray(h.graceDates) ? [...new Set(h.graceDates.map(String))] : [],
      weeklyFocus: Boolean(h.weeklyFocus),
    }));

  const rawPresets = Array.isArray(parsed.finance?.quickPresets)
    ? parsed.finance.quickPresets
    : base.finance.quickPresets;
  const normalizedPresets = rawPresets
    .filter((p) => p && p.label && Number(p.amount) > 0)
    .map((p, idx) => ({
      id: String(p.id || `qp_${idx}`),
      label: String(p.label).trim(),
      amount: Number(p.amount),
      category: String(p.category || 'Food'),
    }));

  const rawWaitlist = Array.isArray(parsed.finance?.waitlist)
    ? parsed.finance.waitlist
    : base.finance.waitlist;
  const normalizedWaitlist = rawWaitlist
    .filter((w) => w && w.item)
    .map((w, idx) => ({
      id: String(w.id || `wl_${idx}`),
      item: String(w.item).trim(),
      price: Math.max(0, Number(w.price || 0)),
      note: String(w.note || '').trim(),
      addedAt: Number(w.addedAt || Date.now()),
      status: ['waiting', 'skipped', 'bought'].includes(w.status) ? w.status : 'waiting',
    }));

  const merged = {
    version: 5,
    settings: {
      ...base.settings,
      ...(parsed.settings || {}),
      todayCollapsed: Array.isArray(parsed.settings?.todayCollapsed)
        ? parsed.settings.todayCollapsed.map(String)
        : [],
    },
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
    google: {
      icsUrl: String(parsed.google?.icsUrl || base.google.icsUrl || ''),
      lastSynced: String(parsed.google?.lastSynced || base.google.lastSynced || ''),
    },
    sync: {
      ...base.sync,
      ...(parsed.sync || {}),
      provider: parsed.sync?.provider === 'supabase' ? 'supabase' : 'github',
    },
    meta: {
      ...base.meta,
      ...(parsed.meta || {}),
      deletedIds: Array.isArray(parsed.meta?.deletedIds) ? parsed.meta.deletedIds.slice(-200) : [],
    },
    doneHistory: Array.isArray(parsed.doneHistory) ? parsed.doneHistory : base.doneHistory,
    growth: {
      moods: rawMoods.filter((m) => m && m.date && m.mood).map((m) => ({
        date: String(m.date),
        mood: String(m.mood),
        note: String(m.note || ''),
      })),
      habits: normalizedHabits,
      lastSundayReset: String(parsed.growth?.lastSundayReset || ''),
    },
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
      timeBlocks: Array.isArray(parsed.academics?.timeBlocks)
        ? parsed.academics.timeBlocks
            .filter((b) => b && b.title && b.start && b.end)
            .map((b, idx) => ({
              id: String(b.id || `tb_${idx}`),
              day: ['Daily', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].includes(b.day) ? b.day : 'Daily',
              title: String(b.title).trim(),
              start: String(b.start),
              end: String(b.end),
              color: String(b.color || SUBJECT_COLORS[(idx + 3) % SUBJECT_COLORS.length]),
              tag: String(b.tag || 'Focus'),
              note: String(b.note || '').trim(),
            }))
        : base.academics.timeBlocks,
      gcalEvents: Array.isArray(parsed.academics?.gcalEvents)
        ? parsed.academics.gcalEvents
            .filter((ev) => ev && ev.title && ev.start && ev.end)
            .map((ev, idx) => ({
              id: String(ev.id || `gc_${idx}`),
              gcalId: String(ev.gcalId || ''),
              title: String(ev.title).trim(),
              date: String(ev.date || ''),
              day: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].includes(ev.day) ? ev.day : 'Mon',
              start: String(ev.start),
              end: String(ev.end),
              location: String(ev.location || '').trim(),
              note: String(ev.note || '').trim(),
              color: String(ev.color || '#6abcf6'),
              source: String(ev.source || 'ics'),
            }))
        : [],
      tasks: Array.isArray(parsed.academics?.tasks) ? parsed.academics.tasks : base.academics.tasks,
      applications: normalizedApps,
      tips: mergedTips,
    },
    finance: {
      transactions: Array.isArray(parsed.finance?.transactions) ? parsed.finance.transactions : base.finance.transactions,
      budgets: Array.isArray(parsed.finance?.budgets) ? parsed.finance.budgets : base.finance.budgets,
      investments: Array.isArray(parsed.finance?.investments) ? parsed.finance.investments : base.finance.investments,
      quickPresets: normalizedPresets,
      waitlist: normalizedWaitlist,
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

export function createFreshEmptyState(existing = null) {
  const base = createStarterState();
  const prev = existing || {};
  const semId = uid('sem');
  return {
    ...base,
    settings: {
      ...base.settings,
      ...(prev.settings || {}),
      isDemoData: false,
      dismissedWelcome: true,
    },
    theme: { ...base.theme, ...(prev.theme || {}) },
    google: {
      icsUrl: String(prev.google?.icsUrl || ''),
      lastSynced: String(prev.google?.lastSynced || ''),
    },
    sync: {
      ...base.sync,
      ...(prev.sync || {}),
      provider: prev.sync?.provider === 'supabase' ? 'supabase' : 'github',
    },
    reminders: {
      ...base.reminders,
      ...(prev.reminders || {}),
      custom: [],
    },
    doneHistory: [],
    growth: {
      moods: [],
      habits: [],
      lastSundayReset: '',
    },
    academics: {
      activeSemesterId: semId,
      targetGwa: Number(prev.academics?.targetGwa || 1.5),
      programUnits: Number(prev.academics?.programUnits || 156),
      semesters: [
        { id: semId, name: 'Current Semester', termType: 'regular', subjects: [] },
      ],
      schedule: [],
      timeBlocks: [],
      gcalEvents: Array.isArray(prev.academics?.gcalEvents) ? prev.academics.gcalEvents : [],
      tasks: [],
      applications: [],
      tips: base.academics.tips,
    },
    finance: {
      transactions: [],
      budgets: base.finance.budgets,
      investments: [],
      quickPresets: base.finance.quickPresets,
      waitlist: [],
    },
    notes: {
      items: [],
      journal: [],
    },
    meta: {
      updatedAt: Date.now(),
      lastDevice: prev.sync?.deviceName || detectDeviceName(),
      deletedIds: [],
    },
  };
}

export function markDeletedId(state, id) {
  if (!id || !state) return;
  if (!state.meta) state.meta = { updatedAt: Date.now(), lastDevice: 'Device', deletedIds: [] };
  if (!Array.isArray(state.meta.deletedIds)) state.meta.deletedIds = [];
  if (!state.meta.deletedIds.includes(id)) {
    state.meta.deletedIds.push(id);
    if (state.meta.deletedIds.length > 200) {
      state.meta.deletedIds = state.meta.deletedIds.slice(-200);
    }
  }
}

export function unmarkDeletedId(state, id) {
  if (!id || !state?.meta || !Array.isArray(state.meta.deletedIds)) return;
  state.meta.deletedIds = state.meta.deletedIds.filter((x) => x !== id);
}

export function saveState(state, { touch = true } = {}) {
  try {
    if (touch) {
      state.meta = {
        updatedAt: Date.now(),
        lastDevice: state.sync?.deviceName || detectDeviceName(),
        deletedIds: Array.isArray(state.meta?.deletedIds) ? state.meta.deletedIds.slice(-200) : [],
      };
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (_) {}
}

/**
 * Offline privacy-safe Blockmate Schedule share codec (`YJD-SCHED1.<base64>`).
 * Exports ONLY class schedules (zero grades, zero finances, zero personal notes!).
 */
export function encodeScheduleBlock(scheduleList, blockLabel = 'Shared Class Block') {
  const rows = (Array.isArray(scheduleList) ? scheduleList : [])
    .filter((c) => c && String(c.code || '').trim())
    .map((c) => {
      const tuple = [
        String(c.code || '').trim(),
        String(c.title || '').trim(),
        String(c.day || 'TBA'),
        String(c.start || ''),
        String(c.end || ''),
        String(c.mode || 'F2F'),
        String(c.room || ''),
        String(c.prof || ''),
        String(c.color || ''),
        String(c.note || ''),
      ];
      while (tuple.length > 5 && !tuple[tuple.length - 1]) tuple.pop();
      return tuple;
    });

  const payload = JSON.stringify({ v: 2, l: String(blockLabel || 'Class Block').slice(0, 48), r: rows });
  const bytes = new TextEncoder().encode(payload);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  const b64 = btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `YJD-SCHED1.${b64}`;
}

export function decodeScheduleBlock(rawInput) {
  const txt = String(rawInput || '').trim();
  if (!txt) throw new Error('Empty schedule block code.');
  let parsed = null;
  if (txt.startsWith('YJD-SCHED1.')) {
    const b64 = txt.slice('YJD-SCHED1.'.length).replace(/-/g, '+').replace(/_/g, '/');
    const pad = b64.length % 4 ? '='.repeat(4 - (b64.length % 4)) : '';
    const bin = atob(b64 + pad);
    const bytes = Uint8Array.from(bin, (ch) => ch.charCodeAt(0));
    parsed = JSON.parse(new TextDecoder().decode(bytes));
  } else if (txt.startsWith('{') || txt.startsWith('[')) {
    const obj = JSON.parse(txt);
    parsed = Array.isArray(obj) ? { label: 'Imported Block', classes: obj } : obj;
  } else {
    throw new Error('Expected a YJD-SCHED1. code or class schedule JSON.');
  }

  const rawRows = Array.isArray(parsed?.r)
    ? parsed.r.map((t) => ({
        code: t[0], title: t[1], day: t[2], start: t[3], end: t[4],
        mode: t[5], room: t[6], prof: t[7], color: t[8], note: t[9],
      }))
    : (Array.isArray(parsed?.classes) ? parsed.classes : []);

  const classes = rawRows
    .filter((c) => c && (c.code || c.title))
    .map((c, idx) => ({
      id: uid('cls'),
      code: String(c.code || 'CLASS').trim().toUpperCase().slice(0, 20),
      title: String(c.title || c.code || '').trim(),
      day: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun', 'TBA'].includes(c.day) ? c.day : 'TBA',
      start: String(c.start || ''),
      end: String(c.end || ''),
      mode: ['F2F', 'Online', 'Async', 'TBA'].includes(c.mode) ? c.mode : 'F2F',
      room: String(c.room || ''),
      prof: String(c.prof || ''),
      color: String(c.color || SUBJECT_COLORS[idx % SUBJECT_COLORS.length]),
      note: String(c.note || ''),
      cancelledToday: false,
    }));

  if (!classes.length) throw new Error('No classes found inside that schedule code.');
  return { label: String(parsed?.l || parsed?.label || 'Shared Block'), classes };
}
