/* ==========================================================================
   YUJIN's Desk v5.6.1 — Zero-Setup Calendar .ics Parser & 1-Tap Event Links
   - 100% pure offline RFC-5545 .ics parser (one-off + weekly RRULE support)
   - Works identically across Windows .exe, Android .apk & Web (zero OAuth!)
   ========================================================================== */

const GCAL_WD_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const GCAL_BYDAY_MAP = { MO: 'Mon', TU: 'Tue', WE: 'Wed', TH: 'Thu', FR: 'Fri', SA: 'Sat', SU: 'Sun' };

function gcalPad2(n) {
  return String(n).padStart(2, '0');
}

function gcalLocalDateISO(d) {
  return `${d.getFullYear()}-${gcalPad2(d.getMonth() + 1)}-${gcalPad2(d.getDate())}`;
}

function gcalLocalHHMM(d) {
  return `${gcalPad2(d.getHours())}:${gcalPad2(d.getMinutes())}`;
}

function gcalParseIcsTimestamp(rawVal) {
  const clean = String(rawVal || '').trim();
  const m = clean.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})?(Z)?$/);
  if (!m) return null;
  const [, y, mo, da, hr, mi, sc = '00', isUtc] = m;
  const d = isUtc
    ? new Date(Date.UTC(Number(y), Number(mo) - 1, Number(da), Number(hr), Number(mi), Number(sc)))
    : new Date(Number(y), Number(mo) - 1, Number(da), Number(hr), Number(mi), Number(sc));
  if (Number.isNaN(d.getTime())) return null;
  return {
    date: gcalLocalDateISO(d),
    day: GCAL_WD_NAMES[d.getDay()],
    hhmm: gcalLocalHHMM(d),
    ms: d.getTime(),
  };
}

function gcalUnescapeIcs(str) {
  return String(str || '')
    .replace(/\\n/gi, ' ')
    .replace(/\\,/g, ',')
    .replace(/\\;/g, ';')
    .replace(/\\\\/g, '\\')
    .trim();
}

export function parseIcsCalendar(icsText) {
  const raw = String(icsText || '');
  if (!/BEGIN:VEVENT/i.test(raw)) {
    throw new Error('No calendar events (VEVENT) found in that .ics file.');
  }
  const unfolded = raw.replace(/\r?\n[ \t]/g, '');
  const blocks = unfolded.split(/BEGIN:VEVENT/i).slice(1);
  const nowMs = Date.now();
  const minMs = nowMs - 3 * 86400_000;
  const maxMs = nowMs + 21 * 86400_000;
  const events = [];

  blocks.forEach((blk, idx) => {
    const body = blk.split(/END:VEVENT/i)[0] || '';
    const lines = body.split(/\r?\n/).filter(Boolean);
    let summary = '';
    let location = '';
    let desc = '';
    let uidVal = '';
    let dtStartRaw = '';
    let dtEndRaw = '';
    let rrule = '';

    for (const line of lines) {
      const colon = line.indexOf(':');
      if (colon < 0) continue;
      const keyFull = line.slice(0, colon).toUpperCase();
      const key = keyFull.split(';')[0];
      const val = line.slice(colon + 1);
      if (key === 'SUMMARY') summary = gcalUnescapeIcs(val);
      else if (key === 'LOCATION') location = gcalUnescapeIcs(val);
      else if (key === 'DESCRIPTION') desc = gcalUnescapeIcs(val).slice(0, 140);
      else if (key === 'UID') uidVal = val.trim();
      else if (key === 'DTSTART') dtStartRaw = val.trim();
      else if (key === 'DTEND') dtEndRaw = val.trim();
      else if (key === 'RRULE') rrule = val.trim().toUpperCase();
    }

    const sParsed = gcalParseIcsTimestamp(dtStartRaw);
    if (!sParsed || !summary) return;
    const eParsed = gcalParseIcsTimestamp(dtEndRaw) || {
      date: sParsed.date,
      day: sParsed.day,
      hhmm: gcalLocalHHMM(new Date(sParsed.ms + 60 * 60 * 1000)),
      ms: sParsed.ms + 60 * 60 * 1000,
    };
    const endHHMM = eParsed.hhmm > sParsed.hhmm ? eParsed.hhmm : '23:55';

    if (rrule.includes('FREQ=WEEKLY')) {
      const byMatch = rrule.match(/BYDAY=([A-Z,]+)/);
      const days = byMatch
        ? byMatch[1].split(',').map((d) => GCAL_BYDAY_MAP[d.slice(-2)]).filter(Boolean)
        : [sParsed.day];
      for (const dName of days) {
        events.push({
          id: `ics_${(uidVal || idx).toString().slice(0, 20)}_${dName}`,
          title: summary,
          date: '',
          day: dName,
          start: sParsed.hhmm,
          end: endHHMM,
          location,
          note: desc,
          color: '#6abcf6',
          source: 'ics',
        });
      }
      return;
    }

    if (sParsed.ms >= minMs && sParsed.ms <= maxMs) {
      events.push({
        id: `ics_${(uidVal || idx).toString().slice(0, 24)}`,
        title: summary,
        date: sParsed.date,
        day: sParsed.day,
        start: sParsed.hhmm,
        end: endHHMM,
        location,
        note: desc,
        color: '#6abcf6',
        source: 'ics',
      });
    }
  });

  if (!events.length) {
    throw new Error('Parsed .ics cleanly, but found no timed events in the next 3 weeks or weekly recurring rules.');
  }
  return events;
}

export async function fetchIcsFeedUrl(url) {
  const clean = String(url || '').trim();
  if (!/^https?:\/\//i.test(clean)) throw new Error('Enter a valid https:// calendar .ics feed URL.');
  const res = await fetch(clean);
  if (!res.ok) throw new Error(`Could not fetch .ics feed (HTTP ${res.status}).`);
  const txt = await res.text();
  return parseIcsCalendar(txt);
}

export function buildGoogleCalendarTemplateUrl({ title, date, start, end, location = '', details = '' }) {
  const dStr = (date || gcalLocalDateISO(new Date())).replace(/-/g, '');
  const sClean = String(start || '09:00').replace(/:/g, '').slice(0, 4).padEnd(4, '0');
  const eClean = String(end || '10:00').replace(/:/g, '').slice(0, 4).padEnd(4, '0');
  const qs = new URLSearchParams({
    action: 'TEMPLATE',
    text: String(title || "YUJIN's Desk Block"),
    dates: `${dStr}T${sClean}00/${dStr}T${eClean}00`,
    location: String(location || ''),
    details: String(details || "Added from YUJIN's Desk"),
  });
  return `https://calendar.google.com/calendar/render?${qs.toString()}`;
}
