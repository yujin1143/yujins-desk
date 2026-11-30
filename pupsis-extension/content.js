/* ==========================================================================
   Mingming PUPSIS Bridge — Content Script
   Runs ONLY on PUPSIS pages. Never reads credentials or submits forms.
   Extracts visible grade/schedule table rows cleanly into clipboard or
   opens Mingming's Desk with a local URL-hash payload for 1-click import!
   ========================================================================== */

(() => {
  if (document.getElementById('mm-pupsis-bridge-bar')) return;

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

    chrome.storage.sync.get(['mingmingUrl'], (res) => {
      const baseUrl = (res.mingmingUrl || '').trim();
      if (baseUrl) {
        const hashKey = kind === 'sched' ? 'pupsis-sched' : 'pupsis-grades';
        const cleanBase = baseUrl.split('#')[0];
        window.open(`${cleanBase}#${hashKey}=${encodeURIComponent(tsv)}`, '_blank', 'noopener');
      } else {
        alert("Copied clean PUPSIS rows to your clipboard! Paste them into YUJIN's Desk -> Academics (or set your URL in the extension popup for 1-click auto-open).");
      }
    });
  }

  const bar = document.createElement('div');
  bar.id = 'mm-pupsis-bridge-bar';
  Object.assign(bar.style, {
    position: 'fixed',
    bottom: '16px',
    right: '16px',
    zIndex: '99999',
    display: 'flex',
    gap: '6px',
    alignItems: 'center',
    padding: '8px 10px',
    background: '#fffbf4',
    color: '#342923',
    border: '2px solid #4a3b32',
    borderRadius: '10px',
    boxShadow: '4px 4px 0 #d8cbb8',
    fontFamily: '"Trebuchet MS", system-ui, sans-serif',
    fontSize: '12px',
    fontWeight: '700',
  });

  const makeBtn = (label, bg, onClick) => {
    const b = document.createElement('button');
    b.textContent = label;
    Object.assign(b.style, {
      padding: '5px 9px',
      borderRadius: '6px',
      border: '2px solid #4a3b32',
      background: bg,
      color: '#fffbf4',
      cursor: 'pointer',
      fontWeight: '700',
      fontSize: '12px',
    });
    b.addEventListener('click', onClick);
    return b;
  };

  const title = document.createElement('span');
  title.textContent = "🐾 YUJIN's Desk:";
  bar.appendChild(title);
  bar.appendChild(makeBtn('Send Grades', '#c7694c', () => sendPayload('grades')));
  bar.appendChild(makeBtn('Send Schedule', '#5c7d5a', () => sendPayload('sched')));

  document.body.appendChild(bar);
})();
