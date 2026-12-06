/* ==========================================================================
   YUJIN's Desk v5.1 — Crisp Pixel Numerals (Fixed Peso Sign ₱!) & Desk Icons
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
  ',': ['00', '00', '00', '00', '00', '11', '01'],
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
  // Clean 7x7 Philippine Peso Sign (₱): crisp P bowl + protruding double crossbar!
  '₱': [
    '0111100',
    '1111111',
    '0100010',
    '1111111',
    '0111100',
    '0100000',
    '0100000',
  ],
  '$': ['00100', '01111', '10100', '01110', '00101', '11110', '00100'],
  ' ': ['00', '00', '00', '00', '00', '00', '00'],
};

export function renderPixelNum(text, { height = 34, className = '' } = {}) {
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
    cursorX += w + (ch === '₱' ? 2 : 1);
  }

  const totalW = Math.max(cursorX - 1, 1);
  const scale = height / 7;
  const pxW = Math.round(totalW * scale);
  const safeAria = str.replace(/"/g, '&quot;');

  return `<svg class="yd-pixnum ${className}" width="${pxW}" height="${height}" viewBox="0 0 ${totalW} 7" shape-rendering="crispEdges" role="img" aria-label="${safeAria}" fill="currentColor">${rects.join('')}</svg>`;
}

const ICONS_16 = {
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
  grades: `
    <rect x="6" y="2" width="4" height="2"/>
    <rect x="3" y="4" width="10" height="2"/>
    <rect x="1" y="6" width="14" height="2"/>
    <rect x="4" y="8" width="8" height="3"/>
    <rect x="5" y="11" width="6" height="2"/>
    <rect x="13" y="8" width="2" height="5"/>
    <rect x="12" y="13" width="3" height="2"/>
  `,
  tasks: `
    <rect x="2" y="2" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.5"/>
    <rect x="4" y="5" width="2" height="2"/>
    <rect x="7" y="5" width="5" height="2"/>
    <rect x="4" y="9" width="2" height="2"/>
    <rect x="7" y="9" width="5" height="2"/>
  `,
  finance: `
    <rect x="5" y="2" width="6" height="2"/>
    <rect x="3" y="4" width="10" height="10" fill="none" stroke="currentColor" stroke-width="1.5"/>
    <rect x="5" y="9" width="6" height="3" opacity="0.85"/>
    <rect x="7" y="6" width="2" height="2"/>
  `,
  notes: `
    <rect x="1" y="3" width="6" height="10" fill="none" stroke="currentColor" stroke-width="1.5"/>
    <rect x="9" y="3" width="6" height="10" fill="none" stroke="currentColor" stroke-width="1.5"/>
    <rect x="7" y="3" width="2" height="11"/>
    <rect x="3" y="6" width="3" height="1"/>
    <rect x="3" y="8" width="3" height="1"/>
    <rect x="10" y="6" width="3" height="1"/>
    <rect x="10" y="8" width="2" height="1"/>
  `,
  desk: `
    <rect x="2" y="2" width="5" height="5"/>
    <rect x="9" y="2" width="5" height="5" opacity="0.7"/>
    <rect x="2" y="9" width="5" height="5" opacity="0.5"/>
    <rect x="9" y="9" width="5" height="5" fill="none" stroke="currentColor" stroke-width="1.5"/>
  `,
  bell: `
    <rect x="7" y="1" width="2" height="2"/>
    <rect x="5" y="3" width="6" height="2"/>
    <rect x="4" y="5" width="8" height="5"/>
    <rect x="2" y="10" width="12" height="2"/>
    <rect x="6" y="13" width="4" height="2"/>
  `,
  sync: `
    <rect x="4" y="3" width="8" height="2"/>
    <rect x="10" y="2" width="2" height="4"/>
    <rect x="3" y="5" width="2" height="3"/>
    <rect x="4" y="11" width="8" height="2"/>
    <rect x="4" y="10" width="2" height="4"/>
    <rect x="11" y="8" width="2" height="3"/>
  `,
  plus: `
    <rect x="7" y="2" width="2" height="12"/>
    <rect x="2" y="7" width="12" height="2"/>
  `,
  check: `
    <rect x="2" y="8" width="2" height="2"/>
    <rect x="4" y="10" width="2" height="2"/>
    <rect x="6" y="10" width="2" height="2"/>
    <rect x="8" y="8" width="2" height="2"/>
    <rect x="10" y="6" width="2" height="2"/>
    <rect x="12" y="4" width="2" height="2"/>
  `,
  sound: `
    <rect x="6" y="2" width="7" height="2"/>
    <rect x="6" y="4" width="2" height="7"/>
    <rect x="11" y="4" width="2" height="6"/>
    <rect x="3" y="10" width="5" height="4"/>
    <rect x="8" y="9" width="5" height="4"/>
  `,
  dice: `
    <rect x="2" y="2" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.5"/>
    <rect x="4" y="4" width="2" height="2"/>
    <rect x="10" y="4" width="2" height="2"/>
    <rect x="7" y="7" width="2" height="2"/>
    <rect x="4" y="10" width="2" height="2"/>
    <rect x="10" y="10" width="2" height="2"/>
  `,
  sun: `
    <rect x="6" y="6" width="4" height="4"/>
    <rect x="7" y="2" width="2" height="2"/>
    <rect x="7" y="12" width="2" height="2"/>
    <rect x="2" y="7" width="2" height="2"/>
    <rect x="12" y="7" width="2" height="2"/>
    <rect x="4" y="4" width="1" height="1"/>
    <rect x="11" y="4" width="1" height="1"/>
    <rect x="4" y="11" width="1" height="1"/>
    <rect x="11" y="11" width="1" height="1"/>
  `,
  moon: `
    <rect x="6" y="2" width="4" height="2"/>
    <rect x="4" y="4" width="4" height="2"/>
    <rect x="3" y="6" width="4" height="4"/>
    <rect x="4" y="10" width="5" height="2"/>
    <rect x="6" y="12" width="6" height="2"/>
    <rect x="11" y="4" width="2" height="2" opacity="0.7"/>
  `,
  edit: `
    <rect x="10" y="2" width="3" height="3"/>
    <rect x="8" y="4" width="3" height="3"/>
    <rect x="6" y="6" width="3" height="3"/>
    <rect x="4" y="8" width="3" height="3"/>
    <rect x="2" y="11" width="3" height="3"/>
  `,
  user: `
    <rect x="6" y="2" width="4" height="2"/>
    <rect x="5" y="4" width="6" height="3"/>
    <rect x="6" y="7" width="4" height="1"/>
    <rect x="4" y="9" width="8" height="2"/>
    <rect x="3" y="11" width="10" height="3"/>
  `,
  search: `
    <rect x="4" y="2" width="5" height="2"/>
    <rect x="2" y="4" width="2" height="5"/>
    <rect x="9" y="4" width="2" height="5"/>
    <rect x="4" y="9" width="5" height="2"/>
    <rect x="10" y="10" width="2" height="2"/>
    <rect x="12" y="12" width="2" height="2"/>
  `,
  qr: `
    <rect x="2" y="2" width="5" height="5" fill="none" stroke="currentColor" stroke-width="1.5"/>
    <rect x="4" y="4" width="1" height="1"/>
    <rect x="9" y="2" width="5" height="5" fill="none" stroke="currentColor" stroke-width="1.5"/>
    <rect x="11" y="4" width="1" height="1"/>
    <rect x="2" y="9" width="5" height="5" fill="none" stroke="currentColor" stroke-width="1.5"/>
    <rect x="4" y="11" width="1" height="1"/>
    <rect x="9" y="9" width="2" height="2"/>
    <rect x="12" y="9" width="2" height="2"/>
    <rect x="10" y="12" width="4" height="2"/>
  `,
  pause: `
    <rect x="4" y="3" width="3" height="10"/>
    <rect x="9" y="3" width="3" height="10"/>
  `,
  play: `
    <rect x="4" y="2" width="2" height="12"/>
    <rect x="6" y="4" width="2" height="8"/>
    <rect x="8" y="5" width="2" height="6"/>
    <rect x="10" y="7" width="2" height="2"/>
  `,
  stop: `
    <rect x="4" y="4" width="8" height="8"/>
  `,
};

export function pixelIcon(name, size = 18, className = '') {
  const body = ICONS_16[name] || ICONS_16.today;
  return `<svg class="yd-icon ${className}" width="${size}" height="${size}" viewBox="0 0 16 16" shape-rendering="crispEdges" fill="currentColor" aria-hidden="true">${body}</svg>`;
}

export const DESK_SECTIONS = [
  { id: 'today',    sceneId: 0, label: 'Today',    shortLabel: 'Today',  icon: 'today',    placeName: "YUJIN's Study Desk",       tapHint: 'Tap window, lamp, monitor, clock or mug' },
  { id: 'schedule', sceneId: 1, label: 'Schedule', shortLabel: 'Sched',  icon: 'schedule', placeName: 'Wall Planner & Shelf',     tapHint: 'Tap calendar for Week, board to add class' },
  { id: 'grades',   sceneId: 2, label: 'Grades',   shortLabel: 'Grades', icon: 'grades',   placeName: 'Honor Shelf & Monitor',    tapHint: 'Tap trophy to celebrate, monitor to add subject' },
  { id: 'tasks',    sceneId: 3, label: 'Tasks',    shortLabel: 'Tasks',  icon: 'tasks',    placeName: 'Corkboard Workbench',      tapHint: 'Tap board to add task, cube for 25m sprint' },
  { id: 'finance',  sceneId: 4, label: 'Finance',  shortLabel: 'Money',  icon: 'finance',  placeName: 'Ledger & Coin Vault',      tapHint: 'Tap jar to drop a coin, monitor for Vault' },
  { id: 'notes',    sceneId: 5, label: 'Notes',    shortLabel: 'Notes',  icon: 'notes',    placeName: 'Open Notebook & Nook',     tapHint: 'Tap notebook to write, shelf for Journal' },
  { id: 'desk',     sceneId: 6, label: 'You',      shortLabel: 'You',    icon: 'user',     placeName: 'You · Account & Studio',   tapHint: 'Tap window for Time of Day, swatches for Dice' },
];
