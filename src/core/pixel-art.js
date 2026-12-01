/* ==========================================================================
   YUJIN's Desk v5 — Hand-Crafted Pixel Numerals & Section Desk Icons
   Sharp crispEdges SVG sprites inspired by pixel-bridged typography:
   hero numbers in pixel numerals, section icons as distinct desk items.
   ========================================================================== */

const DIGIT_BITMAPS = {
  '0': ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
  '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00001', '00110', '01000', '10000', '11111'],
  '3': ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  '6': ['01110', '10000', '11110', '10001', '10001', '10001', '01110'],
  '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  '9': ['01110', '10001', '10001', '01111', '00001', '00010', '01100'],
  '.': ['00', '00', '00', '00', '00', '11', '11'],
  ',': ['00', '00', '00', '00', '00', '01', '10'],
  ':': ['00', '11', '11', '00', '11', '11', '00'],
  '-': ['0000', '0000', '0000', '1111', '0000', '0000', '0000'],
  '+': ['00000', '00100', '00100', '11111', '00100', '00100', '00000'],
  '%': ['11001', '11010', '00100', '01000', '10011', '00011', '00000'],
  'A': ['00000', '01110', '10001', '11111', '10001', '10001', '00000'],
  'P': ['00000', '11110', '10001', '11110', '10000', '10000', '00000'],
  'M': ['00000', '10001', '11011', '10101', '10001', '10001', '00000'],
  'h': ['0000', '1000', '1000', '1110', '1001', '1001', '1001'],
  'm': ['00000', '00000', '11010', '10101', '10101', '10001', '10001'],
  'u': ['0000', '0000', '1001', '1001', '1001', '1001', '0111'],
  '₱': ['11110', '10001', '11111', '11110', '11111', '10000', '10000'],
  '$': ['00100', '01111', '10100', '01110', '00101', '11110', '00100'],
  ' ': ['00', '00', '00', '00', '00', '00', '00'],
};

/**
 * Renders crisp tabular SVG pixel numerals (e.g. "1.28", "8AM", "42m", "₱7,200").
 * Accessible via aria-label and crisp at any DPI!
 */
export function renderPixelNum(text, { height = 36, className = '' } = {}) {
  const str = String(text ?? '--');
  let cursorX = 0;
  const rects = [];

  for (const ch of str) {
    const glyph = DIGIT_BITMAPS[ch] || DIGIT_BITMAPS[ch.toUpperCase()] || DIGIT_BITMAPS['-'];
    const w = glyph[0].length;
    for (let y = 0; y < glyph.length; y++) {
      const row = glyph[y];
      for (let x = 0; x < w; x++) {
        if (row[x] === '1') {
          rects.push(`<rect x="${cursorX + x}" y="${y}" width="1" height="1"/>`);
        }
      }
    }
    cursorX += w + 1;
  }

  const totalW = Math.max(cursorX - 1, 1);
  const scale = height / 7;
  const pxW = Math.round(totalW * scale);
  const safeAria = str.replace(/"/g, '&quot;');

  return `<svg class="yd-pixnum ${className}" width="${pxW}" height="${height}" viewBox="0 0 ${totalW} 7" shape-rendering="crispEdges" role="img" aria-label="${safeAria}" fill="currentColor">${rects.join('')}</svg>`;
}

const ICONS_16 = {
  // Today: Cozy Brass Desk Lamp
  today: `
    <rect x="3" y="13" width="6" height="2"/>
    <rect x="4" y="12" width="4" height="1"/>
    <rect x="4" y="7" width="2" height="5"/>
    <rect x="5" y="4" width="4" height="2"/>
    <rect x="8" y="2" width="5" height="2"/>
    <rect x="7" y="4" width="7" height="2"/>
    <rect x="9" y="7" width="3" height="1" opacity="0.7"/>
    <rect x="10" y="9" width="2" height="1" opacity="0.45"/>
  `,
  // Schedule: Pixel Wall Calendar
  schedule: `
    <rect x="2" y="3" width="12" height="11" fill="none" stroke="currentColor" stroke-width="1.5"/>
    <rect x="2" y="3" width="12" height="3"/>
    <rect x="4" y="1" width="2" height="3"/>
    <rect x="10" y="1" width="2" height="3"/>
    <rect x="4" y="8" width="2" height="2"/>
    <rect x="7" y="8" width="2" height="2"/>
    <rect x="10" y="8" width="2" height="2"/>
    <rect x="4" y="11" width="2" height="2"/>
    <rect x="7" y="11" width="2" height="2" opacity="0.6"/>
  `,
  // Grades: Pixel Mortarboard / Honor Cap
  grades: `
    <rect x="6" y="2" width="4" height="2"/>
    <rect x="3" y="4" width="10" height="2"/>
    <rect x="1" y="6" width="14" height="2"/>
    <rect x="4" y="8" width="8" height="3"/>
    <rect x="5" y="11" width="6" height="2"/>
    <rect x="13" y="8" width="2" height="5"/>
    <rect x="12" y="13" width="3" height="2"/>
  `,
  // Tasks: Corkboard / Checklist
  tasks: `
    <rect x="2" y="2" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.5"/>
    <rect x="4" y="5" width="2" height="2"/>
    <rect x="7" y="5" width="5" height="2"/>
    <rect x="4" y="9" width="2" height="2"/>
    <rect x="7" y="9" width="5" height="2"/>
  `,
  // Finance: Coin Vault / Ledger
  finance: `
    <rect x="5" y="2" width="6" height="2"/>
    <rect x="3" y="4" width="10" height="10" fill="none" stroke="currentColor" stroke-width="1.5"/>
    <rect x="5" y="9" width="6" height="3" opacity="0.85"/>
    <rect x="7" y="6" width="2" height="2"/>
  `,
  // Notes: Open Notebook
  notes: `
    <rect x="1" y="3" width="6" height="10" fill="none" stroke="currentColor" stroke-width="1.5"/>
    <rect x="9" y="3" width="6" height="10" fill="none" stroke="currentColor" stroke-width="1.5"/>
    <rect x="7" y="3" width="2" height="11"/>
    <rect x="3" y="6" width="3" height="1"/>
    <rect x="3" y="8" width="3" height="1"/>
    <rect x="10" y="6" width="3" height="1"/>
    <rect x="10" y="8" width="2" height="1"/>
  `,
  // Desk / Themes: Room Swatches
  desk: `
    <rect x="2" y="2" width="5" height="5"/>
    <rect x="9" y="2" width="5" height="5" opacity="0.7"/>
    <rect x="2" y="9" width="5" height="5" opacity="0.5"/>
    <rect x="9" y="9" width="5" height="5" fill="none" stroke="currentColor" stroke-width="1.5"/>
  `,
  // Bell: Reminders Outside the App
  bell: `
    <rect x="7" y="1" width="2" height="2"/>
    <rect x="5" y="3" width="6" height="2"/>
    <rect x="4" y="5" width="8" height="5"/>
    <rect x="2" y="10" width="12" height="2"/>
    <rect x="6" y="13" width="4" height="2"/>
  `,
  // Sync
  sync: `
    <rect x="4" y="3" width="8" height="2"/>
    <rect x="10" y="2" width="2" height="4"/>
    <rect x="3" y="5" width="2" height="3"/>
    <rect x="4" y="11" width="8" height="2"/>
    <rect x="4" y="10" width="2" height="4"/>
    <rect x="11" y="8" width="2" height="3"/>
  `,
  // Plus
  plus: `
    <rect x="7" y="2" width="2" height="12"/>
    <rect x="2" y="7" width="12" height="2"/>
  `,
  // Check
  check: `
    <rect x="2" y="8" width="2" height="2"/>
    <rect x="4" y="10" width="2" height="2"/>
    <rect x="6" y="10" width="2" height="2"/>
    <rect x="8" y="8" width="2" height="2"/>
    <rect x="10" y="6" width="2" height="2"/>
    <rect x="12" y="4" width="2" height="2"/>
  `,
  // Sound
  sound: `
    <rect x="2" y="6" width="3" height="4"/>
    <rect x="5" y="4" width="2" height="8"/>
    <rect x="7" y="2" width="2" height="12"/>
    <rect x="11" y="5" width="2" height="6"/>
    <rect x="14" y="4" width="1" height="8"/>
  `,
  // Dice (Random Theme)
  dice: `
    <rect x="2" y="2" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.5"/>
    <rect x="4" y="4" width="2" height="2"/>
    <rect x="10" y="4" width="2" height="2"/>
    <rect x="7" y="7" width="2" height="2"/>
    <rect x="4" y="10" width="2" height="2"/>
    <rect x="10" y="10" width="2" height="2"/>
  `,
  // Clock / Timer
  clock: `
    <rect x="4" y="2" width="8" height="2"/>
    <rect x="2" y="4" width="2" height="8"/>
    <rect x="12" y="4" width="2" height="8"/>
    <rect x="4" y="12" width="8" height="2"/>
    <rect x="7" y="5" width="2" height="4"/>
    <rect x="9" y="8" width="2" height="2"/>
  `,
};

export function pixelIcon(name, size = 18, className = '') {
  const body = ICONS_16[name] || ICONS_16.today;
  return `<svg class="yd-icon ${className}" width="${size}" height="${size}" viewBox="0 0 16 16" shape-rendering="crispEdges" fill="currentColor" aria-hidden="true">${body}</svg>`;
}

export const DESK_SECTIONS = [
  { id: 'today',    sceneId: 0, label: 'Today',    shortLabel: 'Today',  icon: 'today',    placeName: "YUJIN's Study Desk",       placeHint: 'Lamp · Live Clock · Steaming Mug' },
  { id: 'schedule', sceneId: 1, label: 'Schedule', shortLabel: 'Sched',  icon: 'schedule', placeName: 'Wall Planner & Clock Shelf', placeHint: 'Flip Calendar · Timetable LED' },
  { id: 'grades',   sceneId: 2, label: 'Grades',   shortLabel: 'Grades', icon: 'grades',   placeName: 'Honor Shelf & Monitor',    placeHint: 'Live GWA Plot · Brass Trophy' },
  { id: 'tasks',    sceneId: 3, label: 'Tasks',    shortLabel: 'Tasks',  icon: 'tasks',    placeName: 'Corkboard Workbench',      placeHint: 'Pinned Cards · Focus Timer · Stamp' },
  { id: 'finance',  sceneId: 4, label: 'Finance',  shortLabel: 'Money',  icon: 'finance',  placeName: 'Ledger & Coin Vault',      placeHint: 'Glass Savings Jar · Market Bar' },
  { id: 'notes',    sceneId: 5, label: 'Notes',    shortLabel: 'Notes',  icon: 'notes',    placeName: 'Open Notebook & Nook',     placeHint: 'Reading Lamp · Fountain Pen' },
  { id: 'desk',     sceneId: 6, label: 'Desk',     shortLabel: 'Desk',   icon: 'desk',     placeName: 'Room & Theme Bench',       placeHint: 'Window Sky · Swatches · Reminders' },
];
