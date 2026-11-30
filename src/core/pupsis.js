/* ==========================================================================
   Mingming — PUP GWA Calculator & PUPSIS Smart Parser
   Handles:
   1. Official PUP 1.00 - 5.00 GWA computation (and optional 4.00 GPA mode)
   2. President's List (<=1.50), Dean's List (<=1.75), Latin Honors checks
   3. Smart Paste from PUPSIS Grades & Class Schedule / COR tables
   4. Safe client-side Bookmarklet generator (never asks for your password!)
   ========================================================================== */

import { uid } from './store.js';

export const PUP_GRADES = [1.00, 1.25, 1.50, 1.75, 2.00, 2.25, 2.50, 2.75, 3.00, 5.00];

const NSTP_RE = /\b(CWTS|ROTC|LTS|NSTP)\b/i;
const PE_RE = /\b(PATHFIT|PHED|PE\s*\d|PED)\b/i;

export function isNstpSubject(code = '', title = '') {
  return NSTP_RE.test(code) || NSTP_RE.test(title);
}

export function isPeSubject(code = '', title = '') {
  return PE_RE.test(code) || PE_RE.test(title);
}

export function computeGWA(subjects, { excludeNstp = true, excludePe = false, scale = 'pup' } = {}) {
  let weightedSum = 0;
  let totalUnits = 0;
  let allUnits = 0;
  let worstGrade = null;
  let hasFailOrInc = false;

  for (const s of subjects) {
    const units = Number(s.units) || 0;
    allUnits += units;

    const autoExcluded =
      s.excluded ||
      (excludeNstp && isNstpSubject(s.code, s.title)) ||
      (excludePe && isPeSubject(s.code, s.title));

    const gRaw = String(s.grade ?? '').trim().toUpperCase();
    if (['INC', 'W', 'D', 'DRP', 'F'].includes(gRaw)) {
      if (!autoExcluded) hasFailOrInc = true;
      continue;
    }

    const grade = Number(gRaw);
    if (!Number.isFinite(grade) || grade <= 0) continue;

    if (scale === 'pup' && grade >= 4.0) hasFailOrInc = true;
    if (autoExcluded || units <= 0) continue;

    weightedSum += grade * units;
    totalUnits += units;
    if (worstGrade === null || (scale === 'pup' ? grade > worstGrade : grade < worstGrade)) {
      worstGrade = grade;
    }
  }

  const gwa = totalUnits > 0 ? weightedSum / totalUnits : null;

  let standing = 'No graded units yet';
  let standingTone = 'muted';

  if (gwa !== null && scale === 'pup') {
    const floorOk = worstGrade !== null && worstGrade <= 2.50 && !hasFailOrInc;
    const loadOk = totalUnits >= 15;
    if (gwa <= 1.50 && floorOk && loadOk) {
      standing = "President's Lister Range (≤ 1.50)";
      standingTone = 'sage';
    } else if (gwa <= 1.75 && floorOk && loadOk) {
      standing = "Dean's Lister Range (≤ 1.75)";
      standingTone = 'honey';
    } else if (gwa <= 1.75 && !floorOk) {
      standing = 'GWA ≤ 1.75 (check grade floor ≤ 2.50 / INC)';
      standingTone = 'honey';
    } else if (gwa <= 1.75 && !loadOk) {
      standing = `GWA ≤ 1.75 (need ≥ 15 academic units; currently ${totalUnits})`;
      standingTone = 'honey';
    } else if (gwa <= 3.00 && !hasFailOrInc) {
      standing = 'Good Academic Standing';
      standingTone = 'sky';
    } else {
      standing = 'Needs Attention (check failing / INC mark)';
      standingTone = 'berry';
    }
  } else if (gwa !== null) {
    if (gwa >= 3.7) { standing = 'High Honors Range'; standingTone = 'sage'; }
    else if (gwa >= 3.3) { standing = "Dean's List Range"; standingTone = 'honey'; }
    else { standing = 'Good Standing'; standingTone = 'sky'; }
  }

  return { gwa, totalUnits, allUnits, worstGrade, hasFailOrInc, standing, standingTone };
}

export function computeCumulativeGWA(semesters, opts) {
  const all = semesters.flatMap((sem) => sem.subjects || []);
  const res = computeGWA(all, opts);
  let latin = '';
  if (res.gwa !== null && (opts.scale || 'pup') === 'pup' && !res.hasFailOrInc) {
    if (res.gwa <= 1.20) latin = 'Summa Cum Laude pace (≤ 1.20)';
    else if (res.gwa <= 1.45) latin = 'Magna Cum Laude pace (≤ 1.45)';
    else if (res.gwa <= 1.75) latin = 'Cum Laude pace (≤ 1.75)';
  }
  return { ...res, latin };
}

/**
 * Parses pasted text directly copied from PUPSIS Grades page:
 * - Strategy A: Desktop tab-separated PUPSIS table rows
 * - Strategy B: Mobile expanded PUPSIS blocks ("Units 3.0" / "Final Grade 1.50" on following lines)
 * - Strategy C: Plain space/comma/pipe separated lines ("MATH 014 Differential Calculus 3.0 1.50")
 */
export function parsePupsisGrades(rawText) {
  const lines = rawText
    .replace(/\r/g, '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  const parsed = [];
  const codeRe = /^([A-Z]{2,8}[\s-]?\d{1,5}[A-Z]?)\b/i;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    // Skip obvious header/metadata lines
    if (/^(#|\+)?\s*(subject\s*code|code|school\s*year|gpa\s*\(|course\s*code|faculty\s*name|admission\s*status|scholastic\s*status|sect\s*code|units\b|final\s*grade|grade\s*status)/i.test(line)) {
      continue;
    }

    // Strategy A: Tab-separated desktop PUPSIS table row
    if (line.includes('\t')) {
      const cols = line.split('\t').map((c) => c.trim()).filter((c) => c !== '' && c !== '+' && c !== '-');
      const codeIdx = cols.findIndex((c) => /^[A-Z]{2,8}[\s-]?\d{1,5}[A-Z]?$/i.test(c));
      if (codeIdx !== -1) {
        const code = cols[codeIdx].toUpperCase();
        const title = cols[codeIdx + 1] || code;
        let units = 3;
        let grade = 1.50;
        const tail = cols.slice(codeIdx + 2);
        const numericCols = [];
        for (const cell of tail) {
          if (/^(INC|W|D|DRP)$/i.test(cell)) {
            grade = cell.toUpperCase();
          } else if (/^\d(\.\d{1,2})?$/.test(cell)) {
            numericCols.push(Number(cell));
          }
        }
        if (numericCols.length >= 2) {
          units = numericCols[0];
          grade = numericCols[1];
        } else if (numericCols.length === 1) {
          if (numericCols[0] % 0.25 === 0 && numericCols[0] <= 5) grade = numericCols[0];
          else units = numericCols[0];
        }
        parsed.push({
          id: uid('sub'),
          code,
          title,
          units,
          grade,
          excluded: isNstpSubject(code, title),
        });
        continue;
      }
    }

    // Strategy B/C: Mobile expanded block OR single-line space/pipe text
    const cleaned = line.replace(/^[+\-]?\s*\d+\s+/, '');
    const mCode = cleaned.match(codeRe);
    if (mCode) {
      const code = mCode[1].toUpperCase().replace(/\s+/, ' ');
      const rest = cleaned.slice(mCode[0].length).trim();
      const gradeMatch = rest.match(/\b([1-3]\.(?:00|25|50|75)|5\.00|INC|W|DRP)\b/i);
      const unitsMatch = rest.match(/\b([1-6](?:\.0)?)\s*(?:units?)?\b/i);

      if (gradeMatch || unitsMatch) {
        let title = rest
          .replace(/\b([1-3]\.(?:00|25|50|75)|5\.00|INC|W|DRP)\b/gi, '')
          .replace(/\b\d(?:\.0)?\s*(?:units?)?\b/gi, '')
          .replace(/\b[PF]\b$/g, '')
          .replace(/[|,]+/g, ' ')
          .replace(/\s+/g, ' ')
          .trim();
        if (!title) title = code;
        const grade = gradeMatch
          ? (/^\d/.test(gradeMatch[1]) ? Number(gradeMatch[1]) : gradeMatch[1].toUpperCase())
          : 1.50;
        const units = unitsMatch ? Number(unitsMatch[1]) : 3;
        parsed.push({ id: uid('sub'), code, title, units, grade, excluded: isNstpSubject(code, title) });
      } else {
        // Peek ahead up to 6 lines for mobile expanded PUPSIS ("Units 3.0" / "Final Grade 1.50")
        let units = null;
        let grade = null;
        for (let k = 1; k <= 6 && i + k < lines.length; k++) {
          const next = lines[i + k];
          if (/^[+\-]?\s*\d+\s+[A-Z]{2,8}/i.test(next)) break;
          const uM = next.match(/units\s*:?\s*(\d(?:\.\d)?)/i);
          if (uM) units = Number(uM[1]);
          const gM = next.match(/final\s*grade\s*:?\s*([1-3]\.(?:00|25|50|75)|5\.00|INC|W|DRP)/i);
          if (gM) grade = /^\d/.test(gM[1]) ? Number(gM[1]) : gM[1].toUpperCase();
        }
        if (units !== null || grade !== null) {
          parsed.push({
            id: uid('sub'),
            code,
            title: rest || code,
            units: units ?? 3,
            grade: grade ?? 1.50,
            excluded: isNstpSubject(code, rest || code),
          });
        }
      }
    }
  }

  return parsed;
}

const DAY_TOKEN_MAP = {
  M: 'Mon', MON: 'Mon', MONDAY: 'Mon',
  T: 'Tue', TUE: 'Tue', TUES: 'Tue', TUESDAY: 'Tue',
  W: 'Wed', WED: 'Wed', WEDNESDAY: 'Wed',
  TH: 'Thu', THU: 'Thu', THUR: 'Thu', THURSDAY: 'Thu',
  F: 'Fri', FRI: 'Fri', FRIDAY: 'Fri',
  S: 'Sat', SAT: 'Sat', SATURDAY: 'Sat',
};

function expandDayGroup(raw) {
  const up = raw.toUpperCase().trim();
  // Handle glued PH codes like MWF, TTH, TF, MTH, WS
  if (/^[MTWHFS]+$/.test(up) && !DAY_TOKEN_MAP[up]) {
    const out = [];
    for (let i = 0; i < up.length; i++) {
      if (up.slice(i, i + 2) === 'TH') { out.push('Thu'); i += 1; }
      else if (DAY_TOKEN_MAP[up[i]]) out.push(DAY_TOKEN_MAP[up[i]]);
    }
    if (out.length) return [...new Set(out)];
  }
  const tokens = up.split(/[\/,\s-]+/).filter(Boolean);
  const mapped = tokens.map((tok) => DAY_TOKEN_MAP[tok]).filter(Boolean);
  return mapped.length ? [...new Set(mapped)] : ['Mon'];
}

function to24h(timeStr) {
  const m = timeStr.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM|NN)?$/i);
  if (!m) return '08:00';
  let h = Number(m[1]);
  const min = m[2];
  const mer = (m[3] || '').toUpperCase();
  if (mer === 'NN') h = 12;
  else if (mer === 'PM' && h < 12) h += 12;
  else if (mer === 'AM' && h === 12) h = 0;
  return `${String(h).padStart(2, '0')}:${min}`;
}

/**
 * Parses pasted PUPSIS schedule / COR lines:
 * Supports M/TH, MWF, TTH, 12:00NN, ONLINE, ASYNC, and TBA.
 */
export function parsePupsisSchedule(rawText) {
  const lines = rawText
    .replace(/\r/g, '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  const classes = [];
  const timeRangeRe = /(\d{1,2}:\d{2}\s*(?:AM|PM|NN)?)\s*[-–]\s*(\d{1,2}:\d{2}\s*(?:AM|PM|NN)?)/i;

  for (const line of lines) {
    if (/^(subject\s*code|code|schedule|#)/i.test(line)) continue;
    const cols = line.includes('\t')
      ? line.split('\t').map((c) => c.trim()).filter(Boolean)
      : line.split(/\s{2,}|\|/).map((c) => c.trim()).filter(Boolean);

    const codeMatch = line.match(/\b([A-Z]{2,8}[\s-]?\d{1,5}[A-Z]?)\b/i);
    const code = codeMatch ? codeMatch[1].toUpperCase() : (cols[0] || 'SUBJ');
    const title = cols.length >= 2 && cols[1] !== code ? cols[1] : code;

    const tm = line.match(timeRangeRe);
    const isOnline = /\b(online|zoom|teams|sync|meet)\b/i.test(line);
    const isAsync = /\b(async|lms|moodle)\b/i.test(line);
    const isTba = !tm || /\bTBA\b/i.test(line);

    const roomMatch = line.match(/\b([NSEW]\d{3}|LAB\s*\d+|ROOM\s*\w+|ONLINE|MS\s*TEAMS|ZOOM|GYM|OVAL)\b/i);
    const room = roomMatch ? roomMatch[0] : (isOnline ? 'Online' : isTba ? 'TBA' : 'Main Bldg');
    const mode = isTba ? 'TBA' : isAsync ? 'Async' : isOnline ? 'Online' : 'F2F';

    if (isTba) {
      classes.push({
        id: uid('cls'),
        code,
        title,
        day: 'TBA',
        start: '',
        end: '',
        mode: 'TBA',
        room,
        prof: '',
        note: 'Imported from PUPSIS (TBA)',
        cancelledToday: false,
      });
      continue;
    }

    const beforeTime = line.slice(0, tm.index);
    const dayGroupMatch = beforeTime.match(/\b((?:MWF|TTH|MTH|TF|WS)|(?:TH|MON|TUE|TUES|WED|THU|THUR|FRI|SAT|M|T|W|F|S)(?:[\/,\s-]+(?:TH|MON|TUE|TUES|WED|THU|THUR|FRI|SAT|M|T|W|F|S))*)\s*$/i);
    const days = dayGroupMatch ? expandDayGroup(dayGroupMatch[1]) : ['Mon'];

    const start = to24h(tm[1]);
    const end = to24h(tm[2]);

    for (const day of days) {
      classes.push({
        id: uid('cls'),
        code,
        title,
        day,
        start,
        end,
        mode,
        room,
        prof: '',
        note: '',
        cancelledToday: false,
      });
    }
  }

  return classes;
}

/**
 * Reads an incoming Chrome Extension URL hash payload:
 * #pupsis-grades=<uriEncodedText> OR #pupsis-sched=<uriEncodedText>
 */
export function parseHashPupsisPayload(hashStr = '') {
  if (!hashStr) return null;
  if (hashStr.startsWith('#pupsis-grades=')) {
    try {
      return { kind: 'grades', raw: decodeURIComponent(hashStr.slice('#pupsis-grades='.length)) };
    } catch { return null; }
  }
  if (hashStr.startsWith('#pupsis-sched=')) {
    try {
      return { kind: 'sched', raw: decodeURIComponent(hashStr.slice('#pupsis-sched='.length)) };
    } catch { return null; }
  }
  return null;
}

/**
 * Detects a PUPSIS / university semester header line and normalizes its name, e.g.:
 * - "School Year 2425 - First Semester" -> "AY 2024-2025 · 1st Sem"
 * - "Second Semester AY 2023-2024"      -> "AY 2023-2024 · 2nd Sem"
 * - "Summer 2025" / "Midyear 2024-2025" -> "AY 2025 · Summer"
 */
export function detectSemesterHeader(line = '') {
  const s = String(line || '').trim();
  if (!s || s.length > 95) return null;
  // Ignore subject rows that start with course code + grade
  if (/^[+\-]?\s*\d+\s+[A-Z]{2,8}[\s-]?\d{2,4}/i.test(s)) return null;
  if (/^(subject\s*code|gpa\s*\(|total\s+units)/i.test(s)) return null;

  const hasTerm = /\b(first|1st|second|2nd|third|3rd|summer|midyear|mid-year)\s*(sem|semester|term|trimester)?\b/i.test(s);
  const hasYear = /\b(20\d{2}\s*[-–/]\s*20\d{2}|20\d{2}|SY\s*\d{4}|AY\s*\d{4}|School\s*Year\s*\d{4})\b/i.test(s);
  if (!hasTerm && !/^(?:AY|SY|School\s*Year)\s*\d{2,4}/i.test(s)) return null;
  if (!hasYear && !/\b(1st|2nd|3rd|first|second|summer|midyear)\s+(sem|semester|term)\b/i.test(s)) return null;

  let term = '1st Sem';
  if (/\b(second|2nd)\b/i.test(s)) term = '2nd Sem';
  else if (/\b(third|3rd)\b/i.test(s)) term = '3rd Sem';
  else if (/\b(summer|midyear|mid-year)\b/i.test(s)) term = 'Summer';

  let ay = '';
  const fullAy = s.match(/(20\d{2})\s*[-–/]\s*(20\d{2}|\d{2})/);
  const shortSy = s.match(/(?:SY|AY|School\s*Year)\s*(\d{2})(\d{2})\b/i);
  const singleYr = s.match(/\b(20\d{2})\b/);
  if (fullAy) {
    const y2 = fullAy[2].length === 2 ? `20${fullAy[2]}` : fullAy[2];
    ay = `AY ${fullAy[1]}-${y2}`;
  } else if (shortSy) {
    ay = `AY 20${shortSy[1]}-20${shortSy[2]}`;
  } else if (singleYr) {
    ay = `AY ${singleYr[1]}`;
  }

  return ay ? `${ay} · ${term}` : s.replace(/\s+/g, ' ');
}

/**
 * Parses a multi-semester PUPSIS Grades / Transcript copy-paste into grouped
 * semesters: [{ name: "AY 2024-2025 · 1st Sem", subjects: [...] }, ...]
 */
export function parsePupsisMultiSemester(rawText = '') {
  const lines = String(rawText || '').replace(/\r/g, '').split('\n');
  const groups = [];
  let currentName = null;
  let buffer = [];

  const flush = () => {
    if (!buffer.length) return;
    const subjects = parsePupsisGrades(buffer.join('\n'));
    if (subjects.length) {
      groups.push({ name: currentName || 'Imported Semester', subjects });
    }
    buffer = [];
  };

  for (const rawLine of lines) {
    const header = detectSemesterHeader(rawLine);
    if (header) {
      flush();
      currentName = header;
    } else {
      buffer.push(rawLine);
    }
  }
  flush();
  return groups;
}

export const SAMPLE_PUPSIS_GRADES = `1\tMATH 014\tDifferential Calculus\tSANTOS, M.\t3.0\tBSCS 2-1\t1.25\tP
2\tCOMP 006\tData Structures and Algorithms\tREYES, J.\t3.0\tBSCS 2-1\t1.50\tP
3\tGEED 004\tMathematics in the Modern World\tLIM, A.\t3.0\tBSCS 2-1\t1.25\tP
4\tPATHFIT 2\tPhysical Activity Towards Health 2\tRAMOS, C.\t2.0\tBSCS 2-1\t1.00\tP
5\tCWTS 002\tCivic Welfare Training Service 2\tCRUZ, R.\t3.0\tBSCS 2-1\t1.25\tP`;

export const SAMPLE_PUPSIS_MULTI_SEM = `School Year 2425 - First Semester
1\tCOMP 001\tIntroduction to Computing\tREYES, J.\t3.0\tBSCS 1-1\t1.25\tP
2\tMATH 011\tPre-Calculus\tSANTOS, M.\t3.0\tBSCS 1-1\t1.50\tP
3\tGEED 003\tThe Contemporary World\tLIM, A.\t3.0\tBSCS 1-1\t1.25\tP
4\tPATHFIT 1\tMovement Competency Training\tRAMOS, C.\t2.0\tBSCS 1-1\t1.00\tP
5\tCWTS 001\tCivic Welfare Training Service 1\tCRUZ, R.\t3.0\tBSCS 1-1\t1.25\tP

School Year 2425 - Second Semester
1\tCOMP 002\tComputer Programming 1\tREYES, J.\t3.0\tBSCS 1-1\t1.25\tP
2\tMATH 013\tCollege Algebra & Trigonometry\tSANTOS, M.\t3.0\tBSCS 1-1\t1.50\tP
3\tGEED 005\tPurposive Communication\tDELA CRUZ, L.\t3.0\tBSCS 1-1\t1.75\tP
4\tPATHFIT 2\tExercise-based Fitness Activities\tRAMOS, C.\t2.0\tBSCS 1-1\t1.25\tP
5\tCWTS 002\tCivic Welfare Training Service 2\tCRUZ, R.\t3.0\tBSCS 1-1\t1.25\tP`;

export const SAMPLE_PUPSIS_SCHEDULE = `MATH 014\tDifferential Calculus\tM/TH 07:30AM-09:00AM\tS404
COMP 006\tData Structures & Algo\tTTH 10:30AM-12:00NN\tLAB 302
ECON 101\tIntroductory Economics\tMWF 01:30PM-02:30PM\tONLINE
GEED 002\tReadings in PH History\tTBA\tTBA`;

export const PUPSIS_BOOKMARKLET = `javascript:(()=>{const rows=[...document.querySelectorAll('table tr')].map(tr=>[...tr.querySelectorAll('td,th')].map(td=>td.innerText.replace(/\\s+/g,' ').trim()).join('\\t')).filter(Boolean).join('\\n');navigator.clipboard.writeText(rows).then(()=>alert("Copied PUPSIS table! Paste it into YUJIN's Desk -> Academics.")).catch(()=>prompt('Copy this PUPSIS text:',rows));})();`;


