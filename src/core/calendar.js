/* ==========================================================================
   YUJIN's Desk — Google Calendar & .ics Schedule Integration
   Zero OAuth pain: works 100% client-side with:
   1. 1-click "Add to Google Calendar" template links (with weekly recurrence!)
   2. Full Schedule + Exam Deadlines .ics export (for Google/Apple/Outlook)
   3. Import .ics exported from Google Calendar straight into the weekly grid
   ========================================================================== */

import { uid } from './store.js';

const DAY_TO_INDEX = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
const DAY_TO_BYDAY = { Sun: 'SU', Mon: 'MO', Tue: 'TU', Wed: 'WE', Thu: 'TH', Fri: 'FR', Sat: 'SA' };
const BYDAY_TO_DAY = { SU: 'Sun', MO: 'Mon', TU: 'Tue', WE: 'Wed', TH: 'Thu', FR: 'Fri', SA: 'Sat' };

function pad2(n) {
  return String(n).padStart(2, '0');
}

function nextDateForDay(dayShort, refDate = new Date()) {
  const target = DAY_TO_INDEX[dayShort];
  const d = new Date(refDate.getFullYear(), refDate.getMonth(), refDate.getDate());
  if (target === undefined) return d;
  const diff = (target - d.getDay() + 7) % 7;
  d.setDate(d.getDate() + diff);
  return d;
}

function formatCalStamp(dateObj, hhmm = '08:00') {
  const [hStr = '08', mStr = '00'] = String(hhmm || '08:00').split(':');
  return `${dateObj.getFullYear()}${pad2(dateObj.getMonth() + 1)}${pad2(dateObj.getDate())}T${pad2(Number(hStr))}${pad2(Number(mStr))}00`;
}

function escapeICS(text = '') {
  return String(text)
    .replace(/\\/g, '\\\\')
    .replace(/\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

/**
 * Builds a 1-click Google Calendar "Create Event" URL for a weekly class slot.
 */
export function buildGoogleCalendarClassUrl(cls) {
  if (!cls || cls.day === 'TBA' || !cls.start || !cls.end) return '';
  const d = nextDateForDay(cls.day);
  const startStamp = formatCalStamp(d, cls.start);
  const endStamp = formatCalStamp(d, cls.end);
  const byDay = DAY_TO_BYDAY[cls.day] || 'MO';
  const title = `${cls.code}${cls.title ? ` — ${cls.title}` : ''} (${cls.mode || 'Class'})`;
  const details = [
    cls.prof ? `Instructor: ${cls.prof}` : '',
    cls.mode ? `Mode: ${cls.mode}` : '',
    cls.note ? `Notes: ${cls.note}` : '',
    "Added from YUJIN's Desk",
  ].filter(Boolean).join('\n');

  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: title,
    dates: `${startStamp}/${endStamp}`,
    recur: `RRULE:FREQ=WEEKLY;BYDAY=${byDay}`,
    location: cls.room || '',
    details,
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

/**
 * Builds a 1-click Google Calendar event URL for an exam or deadline task.
 */
export function buildGoogleCalendarTaskUrl(task) {
  if (!task || !task.dueDate) return '';
  const clean = String(task.dueDate).replace(/-/g, '');
  if (!/^\d{8}$/.test(clean)) return '';
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: `[${task.kind || 'Task'}] ${task.title}`,
    dates: `${clean}/${clean}`,
    details: `${task.context ? `Context: ${task.context}\n` : ''}Estimated effort: ~${task.effortMins || 25}m\nAdded from YUJIN's Desk`,
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

/**
 * Generates an RFC 5545 .ics calendar file containing all non-TBA classes
 * (recurring weekly for 16 weeks) and optionally open exam/deadline tasks.
 */
export function generateScheduleICS(schedule = [], tasks = [], { includeTasks = false, weeks = 16 } = {}) {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    "PRODID:-//YUJIN's Desk//Student Schedule//EN",
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    "X-WR-CALNAME:YUJIN's Desk Class Schedule",
  ];

  const dtStamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');

  for (const cls of schedule) {
    if (!cls || cls.day === 'TBA' || cls.mode === 'TBA' || !cls.start || !cls.end) continue;
    const d = nextDateForDay(cls.day);
    const byDay = DAY_TO_BYDAY[cls.day] || 'MO';
    const summary = `${cls.code}${cls.title ? ` - ${cls.title}` : ''} (${cls.mode || 'F2F'})`;
    const desc = [
      cls.prof ? `Prof: ${cls.prof}` : '',
      cls.mode ? `Mode: ${cls.mode}` : '',
      cls.note ? `Note: ${cls.note}` : '',
    ].filter(Boolean).join(' | ');

    lines.push(
      'BEGIN:VEVENT',
      `UID:${cls.id || uid('ev')}@yujins-desk`,
      `DTSTAMP:${dtStamp}`,
      `DTSTART:${formatCalStamp(d, cls.start)}`,
      `DTEND:${formatCalStamp(d, cls.end)}`,
      `RRULE:FREQ=WEEKLY;COUNT=${weeks};BYDAY=${byDay}`,
      `SUMMARY:${escapeICS(summary)}`,
      `LOCATION:${escapeICS(cls.room || 'Campus / Online')}`,
      `DESCRIPTION:${escapeICS(desc)}`,
      'END:VEVENT'
    );
  }

  if (includeTasks) {
    for (const t of tasks) {
      if (!t || t.done || !t.dueDate) continue;
      const clean = String(t.dueDate).replace(/-/g, '');
      if (!/^\d{8}$/.test(clean)) continue;
      lines.push(
        'BEGIN:VEVENT',
        `UID:${t.id || uid('task')}@yujins-desk`,
        `DTSTAMP:${dtStamp}`,
        `DTSTART;VALUE=DATE:${clean}`,
        `DTEND;VALUE=DATE:${clean}`,
        `SUMMARY:${escapeICS(`[${t.kind || 'Deadline'}] ${t.title}`)}`,
        `DESCRIPTION:${escapeICS(`${t.context || t.bucket || 'Academic'} · Est ${t.effortMins || 25}m`)}`,
        'END:VEVENT'
      );
    }
  }

  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

/**
 * Parses an imported .ics file (e.g. exported from Google Calendar) into
 * YUJIN's Desk class schedule items.
 */
export function parseICSFile(icsText = '') {
  const unfolded = String(icsText).replace(/\r\n[ \t]/g, '').replace(/\n[ \t]/g, '');
  const eventBlocks = unfolded.match(/BEGIN:VEVENT[\s\S]*?END:VEVENT/g) || [];
  const results = [];

  for (const block of eventBlocks) {
    const getProp = (name) => {
      const m = block.match(new RegExp(`^${name}(?:;[^:]*)?:(.*)$`, 'mi'));
      return m ? m[1].trim().replace(/\\n/g, ' ').replace(/\\,/g, ',').replace(/\\;/g, ';') : '';
    };

    const summary = getProp('SUMMARY');
    const dtStart = getProp('DTSTART');
    const dtEnd = getProp('DTEND');
    const rrule = getProp('RRULE');
    const location = getProp('LOCATION');
    const desc = getProp('DESCRIPTION');

    if (!summary || !dtStart) continue;

    // Parse start/end HH:MM from YYYYMMDDTHHMMSS(Z)
    const stM = dtStart.match(/(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})/);
    const enM = dtEnd.match(/(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})/);
    if (!stM) continue; // skip all-day non-timed events when importing class schedule

    const start = `${stM[4]}:${stM[5]}`;
    const end = enM ? `${enM[4]}:${enM[5]}` : `${pad2((Number(stM[4]) + 1) % 24)}:${stM[5]}`;

    // Determine days from RRULE BYDAY or DTSTART weekday
    const days = [];
    const byDayM = rrule.match(/BYDAY=([A-Z,]+)/i);
    if (byDayM) {
      for (const code of byDayM[1].toUpperCase().split(',')) {
        const clean = code.slice(-2);
        if (BYDAY_TO_DAY[clean]) days.push(BYDAY_TO_DAY[clean]);
      }
    }
    if (!days.length) {
      const dt = new Date(Number(stM[1]), Number(stM[2]) - 1, Number(stM[3]));
      const dayName = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][dt.getDay()];
      if (dayName && dayName !== 'Sun') days.push(dayName);
      else days.push('Mon');
    }

    // Split code + title if formatted like "MATH 014 - Differential Calculus"
    const codeM = summary.match(/^([A-Z]{2,6}\s?\d{2,4}[A-Z]?)\s*[-—:]\s*(.+)$/i);
    const code = codeM ? codeM[1].toUpperCase() : summary.slice(0, 12).toUpperCase();
    const title = codeM ? codeM[2].replace(/\s*\((F2F|Online|Async|TBA)\)\s*$/i, '').trim() : summary;

    const modeHint = `${summary} ${location} ${desc}`;
    const mode = /async|moodle|lms/i.test(modeHint) ? 'Async'
      : /online|zoom|teams|meet/i.test(modeHint) ? 'Online'
      : 'F2F';

    for (const day of days) {
      if (day === 'Sun') continue;
      results.push({
        id: uid('cls'),
        code,
        title,
        day,
        start,
        end,
        mode,
        room: location || (mode === 'Online' ? 'Online' : 'Campus'),
        prof: '',
        note: desc ? desc.slice(0, 90) : 'Imported from Google Calendar',
        cancelledToday: false,
      });
    }
  }

  return results;
}
