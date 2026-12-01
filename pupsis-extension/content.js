/* ==========================================================================
   YUJIN's Desk v5.1 — PUPSIS Bridge Content Script
   Runs ONLY on PUPSIS pages. Never reads credentials or submits forms.
   Extracts visible grade/schedule table rows cleanly into clipboard or
   opens YUJIN's Desk with a local URL-hash payload for 1-click import!
   ========================================================================== */

(() => {
  if (document.getElementById('yd-pupsis-bridge-bar')) return;

  function extractTableTSV() {
    const tables = [...document.querySelectorAll('table')];
    const rows = [];
    for (const table of tables) {
      for (const tr of table.querySelectorAll('tr')) {
        const cells = [...tr.querySelectorAll('td, th')]
          .map((el) => el.innerText.replace(/\s+/g, ' ').trim())
          .filter(Boolean);
        if (cells.length >= 2) rows.push(cells.join('\t'));
      }
    }
    return rows.join('\n');
  }

  function sendPayload(kind) {
    const tsv = extractTableTSV();
    if (!tsv) {
      alert("YUJIN's Desk couldn't find any visible table on this PUPSIS page yet. Open your Grades or Schedule page first!");
      return;
    }

    navigator.clipboard?.writeText(tsv).catch(() => {});

    chrome.storage.sync.get(['yujinDeskUrl', 'mingmingUrl'], (res) => {
      const baseUrl = (res.yujinDeskUrl || res.mingmingUrl || '').trim();
      if (baseUrl) {
        const hashKey = kind === 'sched' ? 'pupsis-sched' : 'pupsis-grades';
        const cleanBase = baseUrl.split('#')[0];
        window.open(`${cleanBase}#${hashKey}=${encodeURIComponent(tsv)}`, '_blank', 'noopener');
      } else {
        alert("Copied clean PUPSIS rows to your clipboard! Open YUJIN's Desk -> PUPSIS Sync and paste (or set your URL in the extension popup for 1-click auto-open).");
      }
    });
  }

  const bar = document.createElement('div');
  bar.id = 'yd-pupsis-bridge-bar';
  Object.assign(bar.style, {
    position: 'fixed',
    bottom: '16px',
    right: '16px',
    zIndex: '99999',
    display: 'flex',
    gap: '8px',
    alignItems: 'center',
    padding: '9px 12px',
    background: '#17151f',
    color: '#ede7de',
    border: '1.5px solid #443e5c',
    borderRadius: '10px',
    boxShadow: '0 8px 24px rgba(0,0,0,0.45)',
    fontFamily: '"DM Sans", system-ui, sans-serif',
    fontSize: '12px',
    fontWeight: '700',
  });

  const makeBtn = (label, bg, ink, onClick) => {
    const b = document.createElement('button');
    b.textContent = label;
    Object.assign(b.style, {
      padding: '6px 10px',
      borderRadius: '7px',
      border: '1px solid rgba(255,255,255,0.16)',
      background: bg,
      color: ink,
      cursor: 'pointer',
      fontWeight: '700',
      fontSize: '12px',
    });
    b.addEventListener('click', onClick);
    return b;
  };

  const title = document.createElement('span');
  title.textContent = "YUJIN's Desk:";
  title.style.color = '#f0b86e';
  bar.appendChild(title);
  bar.appendChild(makeBtn('Send Grades', '#f0b86e', '#14121b', () => sendPayload('grades')));
  bar.appendChild(makeBtn('Send Schedule', '#38bdf8', '#14121b', () => sendPayload('sched')));

  document.body.appendChild(bar);
})();
