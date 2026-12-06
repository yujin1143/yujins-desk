/* ==========================================================================
   YUJIN's Desk v5.2 — Clean Notes, Daily Journal & Mood/Growth Tracker
   Zero LaTeX · Tagged Notes · Clickable Checklists · 3-Line Daily Journal ·
   14-Day Mood Rhythm & Full Editable "Trying To Be Better" Tracker
   ========================================================================== */

import { esc } from '../core/utils.js';
import { pixelIcon } from '../core/pixel-art.js';
import { renderDeskBanner } from './desk-banner.js';
import { todayISO, MOOD_OPTIONS } from '../core/store.js';

function renderNoteBody(note) {
  const lines = String(note.body || '').split('\n');
  return lines.map((line, idx) => {
    const chk = line.match(/^\s*-\s*\[( |x|X)\]\s*(.*)$/);
    if (chk) {
      const checked = chk[1].toLowerCase() === 'x';
      return `
        <label class="yd-note-check">
          <input type="checkbox" class="yd-pix-check" data-action="toggle-note-check" data-id="${esc(note.id)}" data-line="${idx}" ${checked ? 'checked' : ''}/>
          <span class="${checked ? 'yd-strike yd-muted' : ''}">${esc(chk[2])}</span>
        </label>
      `;
    }
    const trimmed = line.trim();
    if (!trimmed) return '<div style="height:6px;"></div>';
    return `<div class="yd-note-line">${esc(line)}</div>`;
  }).join('');
}

export function renderNotesView(state, snap, ui) {
  const sub = ui.notesSub || 'notes';
  const notes = state.notes?.items || [];
  const journal = state.notes?.journal || [];
  const moods = Array.isArray(state.growth?.moods) ? state.growth.moods : [];
  const habits = Array.isArray(state.growth?.habits) ? state.growth.habits : [];
  const query = (ui.noteQuery || '').trim().toLowerCase();
  const tagFilter = ui.noteTag || 'all';

  let bodyHtml = '';
  if (sub === 'notes') {
    const allTags = [...new Set(notes.flatMap((n) => n.tags || []))];
    const filtered = notes.filter((n) => {
      if (tagFilter !== 'all' && !(n.tags || []).includes(tagFilter)) return false;
      if (!query) return true;
      return (n.title || '').toLowerCase().includes(query)
        || (n.body || '').toLowerCase().includes(query)
        || (n.tags || []).some((t) => t.toLowerCase().includes(query));
    });

    bodyHtml = `
      <div class="yd-toolbar-row">
        <input class="yd-input" type="search" placeholder="Search notes or #tags..." value="${esc(ui.noteQuery || '')}" data-action="note-search" style="max-width:340px;"/>
        <div class="yd-row-gap yd-wrap">
          <button type="button" class="yd-btn yd-btn-ghost yd-btn-sm" data-action="export-notes-md">Export .md</button>
          <button type="button" class="yd-btn yd-btn-accent yd-btn-sm" data-action="open-add-note">${pixelIcon('plus', 14)} New Note</button>
        </div>
      </div>

      <div class="yd-chip-strip">
        <button type="button" class="yd-chip ${tagFilter === 'all' ? 'is-active' : ''}" data-action="note-tag" data-tag="all">All (${notes.length})</button>
        ${allTags.map((tg) => `
          <button type="button" class="yd-chip ${tagFilter === tg ? 'is-active' : ''}" data-action="note-tag" data-tag="${esc(tg)}">#${esc(tg)}</button>
        `).join('')}
      </div>

      <div class="yd-notes-grid">
        ${filtered.length === 0 ? `
          <div class="yd-card yd-empty-card">
            <div class="yd-hero-title">No matching notes</div>
            <div class="yd-caption yd-muted">Create a tagged note with bullet points or checklists (- [ ]).</div>
          </div>
        ` : filtered.map((n) => `
          <article class="yd-card yd-notch yd-note-card">
            <div class="yd-card-head">
              <div class="yd-grow">
                <div class="yd-hero-title" style="font-size:16px;">${esc(n.title)}</div>
                <div class="yd-caption yd-muted">${n.subject ? `${esc(n.subject)} · ` : ''}Updated ${esc(n.updatedAt || '')}</div>
              </div>
              <div class="yd-row-gap">
                <button type="button" class="yd-btn yd-btn-ghost yd-btn-xs" data-action="edit-note" data-id="${esc(n.id)}">Edit</button>
                <button type="button" class="yd-icon-btn" data-action="delete-note" data-id="${esc(n.id)}" aria-label="Delete note">×</button>
              </div>
            </div>
            ${(n.tags || []).length ? `
              <div class="yd-chip-strip" style="margin:8px 0 10px;">
                ${(n.tags || []).map((tg) => `<span class="yd-tag-mini">#${esc(tg)}</span>`).join('')}
              </div>
            ` : ''}
            <div class="yd-note-body">${renderNoteBody(n)}</div>
          </article>
        `).join('')}
      </div>
    `;
  } else if (sub === 'journal') {
    bodyHtml = `
      <section class="yd-card yd-notch">
        <div class="yd-label yd-muted" style="margin-bottom:10px;">TODAY'S 3-LINE JOURNAL (${todayISO(0)})</div>
        <form class="yd-form-stack" data-form="add-journal">
          <div class="yd-form-row">
            <input class="yd-input" type="date" name="date" value="${todayISO(0)}"/>
            <select class="yd-select" name="mood">
              ${MOOD_OPTIONS.map((m) => `<option value="${m.id}">${m.label}</option>`).join('')}
            </select>
          </div>
          <input class="yd-input" type="text" name="done" placeholder="1. What got done today?" required/>
          <input class="yd-input" type="text" name="mind" placeholder="2. What's on my mind?"/>
          <input class="yd-input" type="text" name="tomorrow" placeholder="3. One clear priority for tomorrow"/>
          <button class="yd-btn yd-btn-accent" type="submit">Save Journal Entry</button>
        </form>
      </section>

      <div class="yd-journal-list" style="margin-top:14px;">
        ${journal.map((j) => `
          <article class="yd-card yd-notch">
            <div class="yd-card-head">
              <span class="yd-label yd-accent-text">${esc(j.date)}</span>
              <div class="yd-row-gap">
                <span class="yd-pill yd-pill-muted">${esc(j.mood || 'calm')}</span>
                <button type="button" class="yd-icon-btn" data-action="delete-journal" data-id="${esc(j.id)}" aria-label="Delete journal">×</button>
              </div>
            </div>
            <div class="yd-journal-lines">
              <div><strong>Done:</strong> ${esc(j.done || '')}</div>
              ${j.mind ? `<div><strong>Mind:</strong> ${esc(j.mind)}</div>` : ''}
              ${j.tomorrow ? `<div><strong>Next:</strong> ${esc(j.tomorrow)}</div>` : ''}
            </div>
          </article>
        `).join('')}
      </div>
    `;
  } else {
    // Full Mood Tracker + Editable "Trying To Be Better" Tracker
    const today = todayISO(0);
    const todayMood = moods.find((m) => m.date === today) || null;
    const last14 = Array.from({ length: 14 }, (_, i) => todayISO(i - 13));
    const last7 = last14.slice(-7);
    const recentMoods = [...moods].sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, 10);

    bodyHtml = `
      <section class="yd-card yd-notch">
        <div class="yd-card-head">
          <div class="yd-grow">
            <div class="yd-label yd-accent-text">MOOD TRACKER · 14-DAY RHYTHM</div>
            <div class="yd-caption yd-muted">Notice your energy patterns kindly — zero judgment, just awareness.</div>
          </div>
        </div>

        <div class="yd-mood-pills" style="margin-top:10px;">
          ${MOOD_OPTIONS.map((m) => `
            <button type="button"
                    class="yd-mood-pill ${todayMood?.mood === m.id ? 'is-active' : ''}"
                    style="--mood-c:${m.color};"
                    data-action="log-mood"
                    data-mood="${esc(m.id)}">
              <span class="yd-mood-dot" style="background:${m.color};"></span>
              <span>${esc(m.label)}</span>
            </button>
          `).join('')}
        </div>

        <form class="yd-mood-note-form" data-form="save-mood-note">
          <input class="yd-input yd-input-sm" type="text" name="note" value="${esc(todayMood?.note || '')}" placeholder="What shaped your mood today? (optional)"/>
          <button type="submit" class="yd-btn yd-btn-accent yd-btn-xs">Save check-in</button>
        </form>

        <div class="yd-mood-grid-14">
          ${last14.map((d) => {
            const entry = moods.find((m) => m.date === d);
            const meta = entry ? MOOD_OPTIONS.find((x) => x.id === entry.mood) : null;
            return `
              <div class="yd-mood-cell ${d === today ? 'is-today' : ''}" title="${esc(d)}: ${esc(meta ? meta.label : 'No log')}${entry?.note ? ' — ' + esc(entry.note) : ''}">
                <span class="yd-day-mood-pip is-lg" style="background:${meta ? meta.color : 'var(--surface-2)'};border-color:${meta ? meta.color : 'var(--border)'};"></span>
                <span class="yd-caption yd-muted yd-mono" style="font-size:10px;">${esc(d.slice(8))}</span>
              </div>
            `;
          }).join('')}
        </div>

        ${recentMoods.length ? `
          <div class="yd-tx-list" style="margin-top:12px;">
            ${recentMoods.map((entry) => {
              const meta = MOOD_OPTIONS.find((x) => x.id === entry.mood) || { label: entry.mood, color: 'var(--accent)' };
              return `
                <div class="yd-tx-row">
                  <span class="yd-mood-dot" style="background:${meta.color};width:10px;height:10px;flex-shrink:0;"></span>
                  <div class="yd-grow">
                    <div class="yd-due-title">${esc(meta.label)} <span class="yd-caption yd-muted yd-mono">· ${esc(entry.date)}</span></div>
                    ${entry.note ? `<div class="yd-caption yd-muted">${esc(entry.note)}</div>` : ''}
                  </div>
                  <button type="button" class="yd-icon-btn" data-action="delete-mood" data-date="${esc(entry.date)}" aria-label="Delete mood log">×</button>
                </div>
              `;
            }).join('')}
          </div>
        ` : ''}
      </section>

      <section class="yd-card yd-notch" style="margin-top:14px;">
        <div class="yd-card-head">
          <div class="yd-grow">
            <div class="yd-label yd-accent-text">TRYING TO BE BETTER TRACKER (${habits.length})</div>
            <div class="yd-caption yd-muted">Tap any day number below to cycle: Open → Done (green) → Grace Rest (blue). Grace days protect your streak when life gets heavy.</div>
          </div>
          <button type="button" class="yd-btn yd-btn-accent yd-btn-sm" data-action="open-add-habit">
            ${pixelIcon('plus', 13)} New Goal
          </button>
        </div>

        <div class="yd-habit-list" style="margin-top:12px;">
          ${habits.length === 0 ? `
            <div class="yd-empty-card" style="padding:18px;">
              <div class="yd-hero-title">No goals added yet</div>
              <div class="yd-caption yd-muted">Tap "+ New Goal" to track anything you want to get better at.</div>
            </div>
          ` : habits.map((h) => {
            const doneToday = (h.doneDates || []).includes(today);
            const graceToday = !doneToday && (h.graceDates || []).includes(today);
            const doneSet = new Set(h.doneDates || []);
            const graceSet = new Set(h.graceDates || []);
            let streak = 0;
            for (let off = 0; off < 60; off++) {
              const iso = todayISO(-off);
              if (doneSet.has(iso) || graceSet.has(iso)) streak++;
              else if (off === 0) continue;
              else break;
            }
            return `
              <div class="yd-habit-card ${doneToday ? 'is-done' : ''} ${graceToday ? 'is-grace' : ''}">
                <div class="yd-card-head">
                  <button type="button" class="yd-habit-check" data-action="toggle-habit" data-id="${esc(h.id)}">
                    <span class="yd-checkbox ${doneToday ? 'is-checked' : ''} ${graceToday ? 'is-grace' : ''}">${doneToday ? pixelIcon('check', 12) : (graceToday ? '✦' : '')}</span>
                    <div class="yd-grow" style="text-align:left;">
                      <div class="yd-habit-title ${doneToday ? 'yd-strike yd-muted' : ''}">
                        ${h.weeklyFocus ? '<span class="yd-accent-text">★</span> ' : ''}${esc(h.title)}
                      </div>
                      ${h.why ? `<div class="yd-caption yd-muted">${esc(h.why)}</div>` : ''}
                    </div>
                  </button>
                  <div class="yd-row-gap yd-wrap">
                    ${streak > 0 ? `<span class="yd-tag-mini">${streak}d streak</span>` : ''}
                    <button type="button" class="yd-btn yd-btn-ghost yd-btn-xs ${graceToday ? 'is-grace-btn' : ''}" data-action="toggle-habit-grace" data-id="${esc(h.id)}">${graceToday ? 'Grace ✓' : 'Grace'}</button>
                    <button type="button" class="yd-btn yd-btn-ghost yd-btn-xs" data-action="edit-habit" data-id="${esc(h.id)}">Edit</button>
                    <button type="button" class="yd-icon-btn" data-action="delete-habit" data-id="${esc(h.id)}" aria-label="Delete goal">×</button>
                  </div>
                </div>
                <div class="yd-habit-week">
                  ${last7.map((d) => {
                    const hit = doneSet.has(d);
                    const grc = !hit && graceSet.has(d);
                    return `
                      <button type="button"
                              class="yd-habit-day-btn ${hit ? 'is-hit' : ''} ${grc ? 'is-grace' : ''}"
                              data-action="toggle-habit-day"
                              data-id="${esc(h.id)}"
                              data-date="${esc(d)}"
                              title="${esc(d)}: ${hit ? 'Done' : (grc ? 'Grace / Rest Day' : 'Not logged')}">
                        ${esc(d.slice(8))}${grc ? '✦' : ''}
                      </button>
                    `;
                  }).join('')}
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </section>
    `;
  }

  return `
    <div class="yd-page">
      <header class="yd-page-head">
        <div class="yd-grow">
          <h1 class="yd-title">Notes, Journal &amp; Growth</h1>
          <div class="yd-caption yd-muted">${notes.length} notes · ${journal.length} journal · ${habits.length} personal goals</div>
        </div>
      </header>

      ${renderDeskBanner('notes', {
        badgeText: `${notes.length} BOOKS · ${journal.length} JOURNAL`,
        metricPct: Math.min(100, notes.length * 18 + 24),
        itemCount: notes.length,
        accentCount: journal.length,
        timeOverride: state.settings?.timeOverride || 'auto',
      })}

      <div class="yd-subtabs">
        <button type="button" class="yd-subtab ${sub === 'notes' ? 'is-active' : ''}" data-action="notes-sub" data-sub="notes">Notes (${notes.length})</button>
        <button type="button" class="yd-subtab ${sub === 'journal' ? 'is-active' : ''}" data-action="notes-sub" data-sub="journal">Daily Journal (${journal.length})</button>
        <button type="button" class="yd-subtab ${sub === 'growth' ? 'is-active' : ''}" data-action="notes-sub" data-sub="growth">Mood &amp; Better Me (${habits.length})</button>
      </div>

      ${bodyHtml}
    </div>
  `;
}
