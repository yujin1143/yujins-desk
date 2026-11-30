/* ==========================================================================
   Mingming — Animated Multi-Frame Pixel Cat Squad & Wearable Gear
   Different specialist pixel cat for each management section:
   - home / ai : Mingming (Orange Tabby · Desk Buddy)
   - academics : Mochi    (Calico · Study & GWA Coach, Study Specs)
   - notes     : Chai     (Chai Siamese · Archivist, Leaf Sprout)
   - finance   : Oreo     (Tuxedo · Money & Invest Cat, Bowtie)
   - health    : Matcha   (Matcha Mochi · Personal Trainer, Gym Sweatband)
   ========================================================================== */

export const CAT_COATS = {
  tabby:  { label: 'Orange Tabby', body: '#e59a54', shade: '#c47435', belly: '#fbf0dc', stripe: '#a85a24', innerEar: '#f0a6a6' },
  tuxedo: { label: 'Tuxedo',       body: '#3e3a3c', shade: '#272426', belly: '#f7f3ed', stripe: '#221f21', innerEar: '#e39fa4' },
  calico: { label: 'Calico',       body: '#faf4ea', shade: '#ded3c3', belly: '#ffffff', stripe: '#d47c42', innerEar: '#f0a6a6', patch2: '#3f3835' },
  chai:   { label: 'Chai Siamese', body: '#e9dcc6', shade: '#cbb89c', belly: '#f9f3e8', stripe: '#6f5544', innerEar: '#d89b9b' },
  matcha: { label: 'Matcha Mochi', body: '#9ab88f', shade: '#76966b', belly: '#f2f7ee', stripe: '#56754d', innerEar: '#e8b0a8' },
};

export const CAT_HATS = {
  none:       { label: 'No Gear' },
  glasses:    { label: 'Study Specs' },
  headband:   { label: 'Gym Sweatband' },
  bowtie:     { label: 'Finance Bowtie' },
  beanie:     { label: 'Cozy Beanie' },
  grad:       { label: 'Grad Toga Cap' },
  sprout:     { label: 'Leaf Sprout' },
  headphones: { label: 'Lo-Fi Cans' },
};

export const DEFAULT_CAT_SQUAD = {
  home:      { key: 'home',      name: 'Mingming', role: 'Desk Buddy',       coat: 'tabby',  hat: 'beanie' },
  academics: { key: 'academics', name: 'Mochi',    role: 'Study Coach',      coat: 'calico', hat: 'glasses' },
  notes:     { key: 'notes',     name: 'Chai',     role: 'Note Archivist',   coat: 'chai',   hat: 'sprout' },
  finance:   { key: 'finance',   name: 'Oreo',     role: 'Money Cat',        coat: 'tuxedo', hat: 'bowtie' },
  health:    { key: 'health',    name: 'Matcha',   role: 'Personal Trainer', coat: 'matcha', hat: 'headband' },
};

export function getSectionKey(tab = 'home') {
  return tab === 'ai' ? 'home' : (DEFAULT_CAT_SQUAD[tab] ? tab : 'home');
}

export function getSectionCat(state, tab = 'home') {
  const key = getSectionKey(tab);
  const squad = state?.catSquad || DEFAULT_CAT_SQUAD;
  const fallback = DEFAULT_CAT_SQUAD[key] || DEFAULT_CAT_SQUAD.home;
  const cat = squad[key] || fallback;
  return { ...fallback, ...cat, key };
}

export const LEVEL_TITLES = [
  'Sleepy Kitten',
  'Desk Buddy',
  'Study Loaf',
  'Library Cat',
  'Iskolar Pusa',
  "Dean's List Cat",
  'Cozy Sage',
];

export function xpForNextLevel(level) {
  return 80 + (level - 1) * 40;
}

export function getLevelTitle(level) {
  return LEVEL_TITLES[Math.min(level - 1, LEVEL_TITLES.length - 1)];
}

function renderHatSVG(hat, headY = 0) {
  const y = (v) => v + headY;
  if (hat === 'headband') {
    return `
      <rect x="7" y="${y(5)}" width="14" height="2" fill="#c75243"/>
      <rect x="9" y="${y(5)}" width="10" height="1" fill="#f7e7d4"/>
      <rect x="21" y="${y(5)}" width="2" height="1" fill="#c75243"/>
      <rect x="22" y="${y(6)}" width="2" height="1" fill="#a83f32"/>
    `;
  }
  if (hat === 'bowtie') {
    return `
      <rect x="11" y="13" width="2" height="2" fill="#c7694c"/>
      <rect x="15" y="13" width="2" height="2" fill="#c7694c"/>
      <rect x="13" y="13" width="2" height="2" fill="#e3ad52"/>
    `;
  }
  if (hat === 'beanie') {
    return `
      <rect x="8" y="${y(2)}" width="12" height="3" fill="#b85446"/>
      <rect x="10" y="${y(1)}" width="8" height="2" fill="#c96556"/>
      <rect x="13" y="${y(0)}" width="2" height="1" fill="#fbf0dc"/>
      <rect x="7" y="${y(4)}" width="14" height="2" fill="#923f34"/>
    `;
  }
  if (hat === 'grad') {
    return `
      <rect x="6" y="${y(2)}" width="16" height="2" fill="#2b2628"/>
      <rect x="9" y="${y(1)}" width="10" height="1" fill="#3e383b"/>
      <rect x="10" y="${y(4)}" width="8" height="1" fill="#2b2628"/>
      <rect x="20" y="${y(3)}" width="1" height="4" fill="#d99b38"/>
      <rect x="20" y="${y(7)}" width="2" height="2" fill="#e6b04a"/>
    `;
  }
  if (hat === 'sprout') {
    return `
      <rect x="13" y="${y(2)}" width="2" height="3" fill="#5c7d5a"/>
      <rect x="10" y="${y(1)}" width="3" height="2" fill="#779e73"/>
      <rect x="15" y="${y(0)}" width="3" height="2" fill="#689164"/>
    `;
  }
  if (hat === 'headphones') {
    return `
      <rect x="8" y="${y(2)}" width="12" height="1" fill="#3b312b"/>
      <rect x="6" y="${y(3)}" width="2" height="5" fill="#3b312b"/>
      <rect x="20" y="${y(3)}" width="2" height="5" fill="#3b312b"/>
      <rect x="5" y="${y(6)}" width="2" height="4" fill="#c7694c"/>
      <rect x="21" y="${y(6)}" width="2" height="4" fill="#c7694c"/>
    `;
  }
  if (hat === 'glasses') {
    return `
      <rect x="9" y="${y(7)}" width="3" height="3" fill="none" stroke="#2e241e" stroke-width="0.9"/>
      <rect x="16" y="${y(7)}" width="3" height="3" fill="none" stroke="#2e241e" stroke-width="0.9"/>
      <rect x="12" y="${y(8)}" width="4" height="1" fill="#2e241e"/>
    `;
  }
  return '';
}

export function renderPixelCatSVG({
  coat = 'tabby',
  hat = 'none',
  pose = 'sit',
  mood = null,
  tailUp = false,
  className = 'mm-roam-svg',
} = {}) {
  const c = CAT_COATS[coat] || CAT_COATS.tabby;
  const ink = '#2e241e';
  const p = mood ? (mood === 'idle' ? 'sit' : mood === 'sleepy' ? 'sleep' : mood === 'celebrate' ? 'happy' : mood) : pose;

  if (p === 'sleep') {
    return `
      <svg class="${className}" viewBox="0 0 28 24" shape-rendering="crispEdges" role="img" aria-label="Sleeping pixel cat">
        <rect x="5" y="21" width="18" height="2" fill="${ink}" opacity="0.18"/>
        <rect x="6" y="13" width="16" height="8" fill="${c.body}"/>
        <rect x="5" y="15" width="1" height="5" fill="${c.shade}"/>
        <rect x="22" y="15" width="1" height="5" fill="${c.shade}"/>
        <rect x="10" y="14" width="3" height="2" fill="${c.stripe}"/>
        <rect x="15" y="14" width="3" height="2" fill="${c.stripe}"/>
        <rect x="18" y="18" width="5" height="2" fill="${c.shade}"/>
        <rect x="5" y="11" width="10" height="7" fill="${c.body}"/>
        <rect x="6" y="9" width="2" height="2" fill="${c.body}"/>
        <rect x="12" y="9" width="2" height="2" fill="${c.body}"/>
        <rect x="7" y="14" width="2" height="1" fill="${ink}"/>
        <rect x="11" y="14" width="2" height="1" fill="${ink}"/>
        <rect x="9" y="15" width="2" height="1" fill="#d97b84"/>
        <rect x="19" y="6" width="3" height="1" fill="#7a6b60"/>
        <rect x="20" y="7" width="1" height="1" fill="#7a6b60"/>
        <rect x="19" y="8" width="3" height="1" fill="#7a6b60"/>
        <rect x="23" y="3" width="2" height="1" fill="#96867b"/>
        <rect x="23" y="4" width="2" height="1" fill="#96867b"/>
      </svg>
    `;
  }

  const isDrag = p === 'drag';
  const headY = p === 'walk1' ? -1 : 0;

  let eyes = `
    <rect x="10" y="${8 + headY}" width="2" height="2" fill="${ink}"/>
    <rect x="10" y="${8 + headY}" width="1" height="1" fill="#ffffff"/>
    <rect x="16" y="${8 + headY}" width="2" height="2" fill="${ink}"/>
    <rect x="16" y="${8 + headY}" width="1" height="1" fill="#ffffff"/>
  `;
  if (p === 'blink') {
    eyes = `<rect x="9" y="${9 + headY}" width="3" height="1" fill="${ink}"/><rect x="16" y="${9 + headY}" width="3" height="1" fill="${ink}"/>`;
  } else if (p === 'happy') {
    eyes = `<rect x="9" y="${9 + headY}" width="1" height="1" fill="${ink}"/><rect x="10" y="${8 + headY}" width="1" height="1" fill="${ink}"/><rect x="11" y="${9 + headY}" width="1" height="1" fill="${ink}"/><rect x="16" y="${9 + headY}" width="1" height="1" fill="${ink}"/><rect x="17" y="${8 + headY}" width="1" height="1" fill="${ink}"/><rect x="18" y="${9 + headY}" width="1" height="1" fill="${ink}"/>`;
  } else if (isDrag) {
    eyes = `<rect x="10" y="${8 + headY}" width="2" height="2" fill="${ink}"/><rect x="16" y="${8 + headY}" width="2" height="2" fill="${ink}"/><rect x="13" y="${11 + headY}" width="2" height="2" fill="#d97b84"/>`;
  }

  let paws = `<rect x="9" y="20" width="3" height="2" fill="${c.belly}"/><rect x="16" y="20" width="3" height="2" fill="${c.belly}"/>`;
  if (p === 'walk0') paws = `<rect x="8" y="20" width="3" height="2" fill="${c.belly}"/><rect x="17" y="19" width="3" height="2" fill="${c.belly}"/><rect x="12" y="21" width="2" height="1" fill="${c.shade}"/>`;
  else if (p === 'walk1') paws = `<rect x="10" y="19" width="3" height="2" fill="${c.belly}"/><rect x="15" y="20" width="3" height="2" fill="${c.belly}"/><rect x="19" y="20" width="2" height="2" fill="${c.shade}"/>`;
  else if (isDrag) paws = `<rect x="9" y="21" width="2" height="3" fill="${c.belly}"/><rect x="17" y="21" width="2" height="3" fill="${c.belly}"/>`;

  const tail = (tailUp || p === 'walk1')
    ? `<rect x="19" y="17" width="3" height="2" fill="${c.shade}"/><rect x="22" y="13" width="2" height="5" fill="${c.body}"/><rect x="23" y="12" width="2" height="2" fill="${c.stripe}"/>`
    : `<rect x="19" y="18" width="3" height="2" fill="${c.shade}"/><rect x="21" y="15" width="2" height="4" fill="${c.body}"/><rect x="20" y="14" width="2" height="2" fill="${c.stripe}"/>`;

  const fx = p === 'happy'
    ? '<rect x="12" y="0" width="1" height="1" fill="#cf5a6b"/><rect x="14" y="0" width="1" height="1" fill="#cf5a6b"/><rect x="11" y="1" width="5" height="1" fill="#cf5a6b"/><rect x="12" y="2" width="3" height="1" fill="#cf5a6b"/><rect x="13" y="3" width="1" height="1" fill="#cf5a6b"/>'
    : p === 'think'
      ? '<rect x="22" y="3" width="2" height="2" fill="#c78b2e"/><rect x="24" y="1" width="2" height="2" fill="#c7694c"/><rect x="20" y="5" width="1" height="1" fill="#5c7d5a"/>'
      : '';

  const calicoPatch = c.patch2
    ? `<rect x="16" y="${5 + headY}" width="4" height="3" fill="${c.patch2}"/><rect x="9" y="14" width="3" height="3" fill="${c.patch2}"/>`
    : '';

  const studyGear = p === 'study'
    ? `${renderHatSVG('glasses', headY)}<rect x="10" y="18" width="8" height="3" fill="#fffbf4"/><rect x="10" y="20" width="8" height="1" fill="#4e7894"/><rect x="14" y="18" width="1" height="3" fill="#cfc1ad"/>`
    : '';

  const effectiveHat = p === 'study' && hat === 'glasses' ? 'none' : hat;

  return `
    <svg class="${className}" viewBox="0 0 28 24" shape-rendering="crispEdges" role="img" aria-label="Pixel cat AI companion">
      ${!isDrag ? `<rect x="7" y="22" width="14" height="2" fill="${ink}" opacity="0.18"/>` : ''}
      ${fx}
      ${tail}
      <rect x="8" y="13" width="12" height="8" fill="${c.body}"/>
      <rect x="7" y="15" width="1" height="5" fill="${c.shade}"/>
      <rect x="20" y="15" width="1" height="5" fill="${c.shade}"/>
      <rect x="11" y="15" width="6" height="5" fill="${c.belly}"/>
      <rect x="8" y="${3 + headY}" width="3" height="3" fill="${c.body}"/>
      <rect x="9" y="${2 + headY}" width="1" height="1" fill="${c.body}"/>
      <rect x="9" y="${4 + headY}" width="1" height="1" fill="${c.innerEar}"/>
      <rect x="17" y="${3 + headY}" width="3" height="3" fill="${c.body}"/>
      <rect x="18" y="${2 + headY}" width="1" height="1" fill="${c.body}"/>
      <rect x="18" y="${4 + headY}" width="1" height="1" fill="${c.innerEar}"/>
      <rect x="7" y="${5 + headY}" width="14" height="8" fill="${c.body}"/>
      <rect x="8" y="${13 + headY}" width="12" height="1" fill="${c.shade}"/>
      <rect x="13" y="${5 + headY}" width="2" height="2" fill="${c.stripe}"/>
      <rect x="11" y="${5 + headY}" width="1" height="1" fill="${c.stripe}"/>
      <rect x="16" y="${5 + headY}" width="1" height="1" fill="${c.stripe}"/>
      ${calicoPatch}
      <rect x="5" y="${9 + headY}" width="2" height="1" fill="${ink}" opacity="0.55"/>
      <rect x="5" y="${11 + headY}" width="2" height="1" fill="${ink}" opacity="0.55"/>
      <rect x="21" y="${9 + headY}" width="2" height="1" fill="${ink}" opacity="0.55"/>
      <rect x="21" y="${11 + headY}" width="2" height="1" fill="${ink}" opacity="0.55"/>
      <rect x="8" y="${10 + headY}" width="2" height="1" fill="#e89a9a" opacity="0.8"/>
      <rect x="18" y="${10 + headY}" width="2" height="1" fill="#e89a9a" opacity="0.8"/>
      ${eyes}
      <rect x="13" y="${10 + headY}" width="2" height="1" fill="#d97b84"/>
      <rect x="12" y="${11 + headY}" width="1" height="1" fill="${ink}"/>
      <rect x="15" y="${11 + headY}" width="1" height="1" fill="${ink}"/>
      <rect x="13" y="${11 + headY}" width="2" height="1" fill="${c.belly}"/>
      ${paws}
      ${studyGear}
      ${renderHatSVG(effectiveHat, headY)}
    </svg>
  `;
}

// Per-specialist natural student-cat voice
export function getCatRemark(state, { event = null, tab = 'home' } = {}) {
  const cat = getSectionCat(state, tab);

  if (event === 'pet') {
    const lines = [
      'purrrr... okay back to one small task.',
      'mrrp. thanks for the ear scratch.',
      'unclench your jaw and drop your shoulders.',
      'petting your coach gives +1 morale. probably.',
    ];
    return lines[Math.floor(Math.random() * lines.length)];
  }
  if (event === 'treat') return 'cronch cronch 🐟 best student ever. tap me whenever you want advice!';
  if (event === 'task_done') return 'nice!! one less thing living rent-free in your head.';
  if (event === 'workout_done') return 'SOLID session!! hydrate and stretch your shoulders — gains incoming.';
  if (event === 'drag') return 'woah easy!! where are we going?';
  if (event === 'drop') return 'soft landing. tap me anytime!';

  if (cat.key === 'academics') {
    const fixed = state.academics.tasks.filter((t) => !t.done && t.fixed).length;
    return fixed
      ? `${cat.name} here: ${fixed} fixed acad/org task${fixed > 1 ? 's' : ''} waiting. want a study game plan?`
      : `${cat.name} on duty — tap me for GWA leverage or active-recall drills!`;
  }
  if (cat.key === 'finance') {
    return `${cat.name} checking the books: before buying anything, tap me for a real safe-spend check.`;
  }
  if (cat.key === 'notes') {
    return `${cat.name} here — hit "Make Cards" on any tagged note and I’ll turn it into flashcards!`;
  }
  if (cat.key === 'health') {
    const ls = state.health.sleepLogs[state.health.sleepLogs.length - 1];
    if (ls && ls.hours < 6) return `Coach ${cat.name}: only ${ls.hours}h sleep logged — let’s do light mobility & a walk today.`;
    return `Coach ${cat.name} ready! tap me for a 10m dorm workout, posture fix, or readiness check.`;
  }

  const hr = new Date().getHours();
  if (hr >= 23 || hr < 5) return "it's late. tip #1 exists for a reason — sleep beats zombie-cramming.";
  return `tap ${cat.name} anytime — each section has its own specialist cat buddy!`;
}
